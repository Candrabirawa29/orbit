"use server";

import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { prisma } from "@/lib/prisma";
import { getCurrentSession } from "@/lib/auth/session";
import { sanitizeRedirectNext } from "@/lib/auth/invite-logic";
import { isAlreadyRegisteredAuthError, mapRegisterErrorMessage } from "@/lib/auth/auth-errors";
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
} from "@/lib/validations";
import { logActivity } from "@/lib/activity";
import { ActivityAction, ActivityScope, PlatformRole } from "@prisma/client";
import { redirect } from "next/navigation";

export type AuthActionResult = {
  success: boolean;
  error?: string;
  message?: string;
  redirectTo?: string;
  requiresEmailVerification?: boolean;
};

async function resolveAppOrigin(): Promise<string> {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configured && configured.startsWith("http")) {
    return configured.replace(/\/+$/, "");
  }
  const hdrs = await headers();
  const host = hdrs.get("x-forwarded-host") || hdrs.get("host");
  const proto = hdrs.get("x-forwarded-proto") || (host?.includes("localhost") ? "http" : "https");
  if (host) {
    return `${proto}://${host}`.replace(/\/+$/, "");
  }
  return "http://localhost:3000";
}

export async function loginAction(
  prevState: AuthActionResult | null,
  formData: FormData
): Promise<AuthActionResult> {
  const email = formData.get("email") as string;
  const password = formData.get("password") as string;
  const nextRaw = formData.get("next") as string | null;
  const safeNext = sanitizeRedirectNext(nextRaw, "/app");

  const parsed = loginSchema.safeParse({ email, password });
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Input tidak valid",
    };
  }

  const supabase = await createClient();
  const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (authError || !authData.user) {
    return {
      success: false,
      error: "Email atau kata sandi salah, atau akun belum terverifikasi.",
    };
  }

  // Update last login di database
  const profile = await prisma.profile.findUnique({
    where: { email: parsed.data.email.toLowerCase() },
  });

  if (profile) {
    // Blokir jika akun telah dinonaktifkan atau dalam proses penghapusan
    if (!profile.isActive || profile.deletedAt) {
      await supabase.auth.signOut();
      return {
        success: false,
        error: "Akun Anda sedang nonaktif atau dijadwalkan untuk penghapusan.",
      };
    }

    await prisma.profile.update({
      where: { id: profile.id },
      data: { lastLoginAt: new Date() },
    });

    await logActivity({
      workspaceId: null,
      scope: ActivityScope.USER,
      actorId: profile.id,
      action: ActivityAction.USER_LOGIN,
      entityType: "Profile",
      entityId: profile.id,
    });

    // Jika mustChangePassword aktif, wajib redirect ke /change-password
    if (profile.mustChangePassword) {
      return { success: true, redirectTo: "/change-password" };
    }
  }

  return { success: true, redirectTo: safeNext };
}

export async function registerAction(
  prevState: AuthActionResult | null,
  formData: FormData
): Promise<AuthActionResult> {
  const name = formData.get("name") as string;
  const email = formData.get("email") as string;
  const password = formData.get("password") as string;
  const confirmPassword = formData.get("confirmPassword") as string;
  const nextRaw = formData.get("next") as string | null;
  const safeNext = sanitizeRedirectNext(nextRaw, "/app");

  const parsed = registerSchema.safeParse({ name, email, password, confirmPassword });
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Data pendaftaran tidak valid.",
    };
  }

  const origin = await resolveAppOrigin();
  const callbackUrl = `${origin}/auth/callback?next=${encodeURIComponent(safeNext)}`;

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: {
        full_name: parsed.data.name,
      },
      emailRedirectTo: callbackUrl,
    },
  });

  if (error) {
    if (isAlreadyRegisteredAuthError(error)) {
      return {
        success: true,
        requiresEmailVerification: true,
        redirectTo: "/verify-email",
        message:
          "Jika alamat email belum terdaftar, kami telah mengirimkan tautan verifikasi. Jika sudah memiliki akun, silakan masuk atau gunakan Lupa Kata Sandi.",
      };
    }
    return {
      success: false,
      error: mapRegisterErrorMessage({
        code: error.code,
        status: error.status,
        message: error.message,
      }),
    };
  }

  // Jika Supabase langsung mengembalikan sesi aktif (tanpa konfirmasi email tertunda), pastikan Profil tercipta
  if (data.session && data.user) {
    const bootstrapEmail = process.env.BOOTSTRAP_SUPERADMIN_EMAIL?.trim().toLowerCase();
    const isSuperadmin = Boolean(bootstrapEmail && parsed.data.email === bootstrapEmail);
    const existing = await prisma.profile.findUnique({
      where: { id: data.user.id },
      select: { id: true, deletedAt: true },
    });

    if (existing?.deletedAt) {
      await supabase.auth.signOut();
      return {
        success: false,
        error: "Akun dengan email ini sedang berada dalam masa penghapusan.",
      };
    }

    if (!existing) {
      await prisma.profile.upsert({
        where: { email: parsed.data.email },
        update: {
          name: parsed.data.name,
          isActive: true,
          mustChangePassword: false,
          activatedAt: new Date(),
          lastLoginAt: new Date(),
        },
        create: {
          id: data.user.id,
          email: parsed.data.email,
          name: parsed.data.name,
          platformRole: isSuperadmin ? PlatformRole.SUPERADMIN : PlatformRole.USER,
          mustChangePassword: false,
          isActive: true,
          activatedAt: new Date(),
          lastLoginAt: new Date(),
        },
      });
    }

    return {
      success: true,
      requiresEmailVerification: false,
      redirectTo: safeNext,
    };
  }

  // Konfirmasi email diperlukan (atau user sudah terdaftar; respons netral anti-enumerasi)
  return {
    success: true,
    requiresEmailVerification: true,
    redirectTo: "/verify-email",
    message:
      "Jika alamat email belum terdaftar, kami telah mengirimkan tautan verifikasi ke kotak masuk Anda. Silakan cek email sebelum masuk.",
  };
}

export async function forgotPasswordAction(
  prevState: AuthActionResult | null,
  formData: FormData
): Promise<AuthActionResult> {
  const email = formData.get("email") as string;
  const parsed = forgotPasswordSchema.safeParse({ email });
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Format email tidak valid.",
    };
  }

  const origin = await resolveAppOrigin();
  const redirectTo = `${origin}/auth/callback?next=${encodeURIComponent("/reset-password")}`;

  try {
    const supabase = await createClient();
    await supabase.auth.resetPasswordForEmail(parsed.data.email, { redirectTo });
  } catch {
    // Sengaja ditelan agar tidak membocorkan status keberadaan akun (anti-enumerasi)
  }

  return {
    success: true,
    message:
      "Jika alamat email terdaftar dan aktif di Orbit, tautan pemulihan kata sandi telah dikirim ke kotak masuk Anda.",
  };
}

export async function resetPasswordAction(
  prevState: AuthActionResult | null,
  formData: FormData
): Promise<AuthActionResult> {
  const newPassword = formData.get("newPassword") as string;
  const confirmPassword = formData.get("confirmPassword") as string;

  const parsed = changePasswordSchema.safeParse({ newPassword, confirmPassword });
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Kata sandi baru tidak memenuhi ketentuan.",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user || !user.email) {
    return {
      success: false,
      error: "Sesi pemulihan tidak valid atau sudah kedaluwarsa. Minta tautan baru melalui Lupa Kata Sandi.",
    };
  }

  const { error: updateError } = await supabase.auth.updateUser({
    password: parsed.data.newPassword,
  });

  if (updateError) {
    return {
      success: false,
      error: updateError.message || "Gagal memperbarui kata sandi.",
    };
  }

  const profile = await prisma.profile.findUnique({
    where: { id: user.id },
    select: { id: true, deletedAt: true },
  });

  if (profile && !profile.deletedAt) {
    await prisma.profile.update({
      where: { id: profile.id },
      data: {
        mustChangePassword: false,
        activatedAt: new Date(),
      },
    });

    await logActivity({
      workspaceId: null,
      scope: ActivityScope.USER,
      actorId: profile.id,
      action: ActivityAction.PASSWORD_RESET,
      entityType: "Profile",
      entityId: profile.id,
      metadata: { reason: "Password recovery reset" },
    });
  }

  return { success: true, redirectTo: "/app" };
}

export async function changePasswordAction(
  prevState: AuthActionResult | null,
  formData: FormData
): Promise<AuthActionResult> {
  const session = await getCurrentSession();
  if (!session.user || !session.profile) {
    return { success: false, error: "Sesi login tidak valid. Silakan login kembali." };
  }

  const newPassword = formData.get("newPassword") as string;
  const confirmPassword = formData.get("confirmPassword") as string;

  const parsed = changePasswordSchema.safeParse({ newPassword, confirmPassword });
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Password baru tidak memenuhi syarat",
    };
  }

  const supabase = await createClient();
  const { error: updateAuthError } = await supabase.auth.updateUser({
    password: parsed.data.newPassword,
  });

  if (updateAuthError) {
    return {
      success: false,
      error: updateAuthError.message || "Gagal memperbarui password di sistem.",
    };
  }

  // Update status mustChangePassword menjadi false di profil database, dan set activatedAt jika belum ada
  const currentProfile = await prisma.profile.findUnique({
    where: { id: session.profile.id },
    select: { activatedAt: true },
  });

  await prisma.profile.update({
    where: { id: session.profile.id },
    data: {
      mustChangePassword: false,
      ...(!currentProfile?.activatedAt ? { activatedAt: new Date() } : {}),
    },
  });

  await logActivity({
    workspaceId: null,
    scope: ActivityScope.USER,
    actorId: session.profile.id,
    action: ActivityAction.PASSWORD_RESET,
    entityType: "Profile",
    entityId: session.profile.id,
    metadata: { reason: "User changed password directly" },
  });

  return { success: true, redirectTo: "/app" };
}

export async function logoutAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();

  redirect("/login");
}
