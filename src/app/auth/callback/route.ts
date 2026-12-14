import { NextRequest, NextResponse } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { PlatformRole } from "@prisma/client";
import { createClient } from "@/lib/supabase/server";
import { prisma } from "@/lib/prisma";
import { sanitizeRedirectNext } from "@/lib/auth/invite-logic";
import { isPlatformFeatureEnabled } from "@/lib/platform/config-loader";

const ALLOWED_OTP_TYPES = new Set<EmailOtpType>([
  "signup",
  "invite",
  "magiclink",
  "recovery",
  "email_change",
  "email",
]);

export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const upstreamError = searchParams.get("error_code") || searchParams.get("error");
  const upstreamDesc = searchParams.get("error_description");
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const otpTypeRaw = searchParams.get("type");
  const safeNext = sanitizeRedirectNext(searchParams.get("next"), "/app");

  if (upstreamError) {
    const loginErrUrl = new URL("/login", origin);
    loginErrUrl.searchParams.set("error", upstreamError);
    if (upstreamDesc) {
      loginErrUrl.searchParams.set("error_description", upstreamDesc);
    }
    return NextResponse.redirect(loginErrUrl);
  }

  const supabase = await createClient();

  if (code) {
    const googleOAuthEnabled = await isPlatformFeatureEnabled("google_oauth");
    if (!googleOAuthEnabled) {
      return NextResponse.redirect(
        new URL("/login?error=oauth_disabled", origin)
      );
    }
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      return NextResponse.redirect(new URL("/login?error=callback_invalid", origin));
    }
  } else if (tokenHash && otpTypeRaw && ALLOWED_OTP_TYPES.has(otpTypeRaw as EmailOtpType)) {
    const { error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: otpTypeRaw as EmailOtpType,
    });
    if (error) {
      return NextResponse.redirect(new URL("/login?error=callback_invalid", origin));
    }
  } else {
    return NextResponse.redirect(new URL("/login?error=callback_missing_code", origin));
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user && user.email) {
    const normalizedEmail = user.email.trim().toLowerCase();
    const existingById = await prisma.profile.findUnique({
      where: { id: user.id },
      select: { id: true, isActive: true, deletedAt: true },
    });

    if (existingById && (!existingById.isActive || existingById.deletedAt)) {
      await supabase.auth.signOut();
      return NextResponse.redirect(new URL("/login?error=deactivated", origin));
    }

    if (!existingById) {
      const existingByEmail = await prisma.profile.findUnique({
        where: { email: normalizedEmail },
        select: { id: true, isActive: true, deletedAt: true },
      });

      if (existingByEmail && (!existingByEmail.isActive || existingByEmail.deletedAt)) {
        await supabase.auth.signOut();
        return NextResponse.redirect(new URL("/login?error=deactivated", origin));
      }

      const bootstrapEmail = process.env.BOOTSTRAP_SUPERADMIN_EMAIL?.trim().toLowerCase();
      const isBootstrapSuperadmin = Boolean(bootstrapEmail && normalizedEmail === bootstrapEmail);
      const fullName =
        typeof user.user_metadata?.full_name === "string" && user.user_metadata.full_name.trim()
          ? user.user_metadata.full_name.trim()
          : normalizedEmail.split("@")[0].replace(/[._]/g, " ");

      await prisma.profile.upsert({
        where: { email: normalizedEmail },
        update: {
          isActive: true,
          mustChangePassword: false,
          activatedAt: new Date(),
          lastLoginAt: new Date(),
        },
        create: {
          id: user.id,
          email: normalizedEmail,
          name: fullName,
          platformRole: isBootstrapSuperadmin ? PlatformRole.SUPERADMIN : PlatformRole.USER,
          mustChangePassword: false,
          isActive: true,
          activatedAt: new Date(),
          lastLoginAt: new Date(),
        },
      });
    } else {
      await prisma.profile.update({
        where: { id: existingById.id },
        data: { lastLoginAt: new Date() },
      });
    }
  }

  return NextResponse.redirect(new URL(safeNext, origin));
}
