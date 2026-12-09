import { NextRequest, NextResponse } from "next/server";
import { PlatformRole } from "@prisma/client";
import { createClient } from "@/lib/supabase/server";
import { prisma } from "@/lib/prisma";
import { sanitizeRedirectNext } from "@/lib/auth/invite-logic";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const safeNext = sanitizeRedirectNext(searchParams.get("next"), "/app");

  if (!code) {
    return NextResponse.redirect(new URL("/login?error=callback_missing_code", origin));
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    return NextResponse.redirect(new URL("/login?error=callback_invalid", origin));
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user && user.email) {
    const normalizedEmail = user.email.trim().toLowerCase();
    const existing = await prisma.profile.findUnique({
      where: { id: user.id },
      select: { id: true, isActive: true, deletedAt: true },
    });

    if (existing && (!existing.isActive || existing.deletedAt)) {
      await supabase.auth.signOut();
      return NextResponse.redirect(new URL("/login?error=deactivated", origin));
    }

    if (!existing) {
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
        where: { id: existing.id },
        data: { lastLoginAt: new Date() },
      });
    }
  }

  return NextResponse.redirect(new URL(safeNext, origin));
}
