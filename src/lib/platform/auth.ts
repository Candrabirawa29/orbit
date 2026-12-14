import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { assertCanMutate, CurrentUserSession, requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { LIMITS } from "@/lib/limits";
import {
  hasPlatformPermission,
  isPlatformStaffRole,
  PlatformPermission,
} from "./permissions";

export interface PlatformMfaStatus {
  currentLevel: "aal1" | "aal2" | null;
  nextLevel: "aal1" | "aal2" | null;
  hasTotpFactor: boolean;
}

export function evaluatePlatformMfaEnforcement(input: {
  mfa: PlatformMfaStatus;
  enforceStrict?: boolean;
  demoOverride?: boolean;
}): { allowed: boolean; reason?: string } {
  if (input.demoOverride) {
    return { allowed: true };
  }
  if (input.mfa.hasTotpFactor && input.mfa.currentLevel !== "aal2") {
    return {
      allowed: false,
      reason:
        "Verifikasi MFA (AAL2) diperlukan untuk menjalankan aksi administratif platform.",
    };
  }
  if (input.enforceStrict && input.mfa.currentLevel !== "aal2") {
    return {
      allowed: false,
      reason:
        "Kebijakan keamanan platform mewajibkan MFA aktif (AAL2) untuk tindakan ini.",
    };
  }
  return { allowed: true };
}

/**
 * Memastikan user memiliki peran staff platform aktif & permission granular spesifik.
 * Secara default juga menegakkan guard MFA AAL2 bila TOTP telah terverifikasi atau mode strict aktif.
 */
export async function requirePlatformPermission(
  permission: PlatformPermission,
  options?: { enforceMfa?: boolean }
): Promise<CurrentUserSession> {
  const session = await requireUser();
  assertCanMutate(session);

  if (!session.profile || !hasPlatformPermission(session.profile.platformRole, permission)) {
    throw new Error(
      `Akses ditolak: Anda tidak memiliki izin platform (${permission}) untuk tindakan ini.`
    );
  }

  if (options?.enforceMfa !== false) {
    const mfa = await getPlatformMfaStatus();
    const mfaCheck = evaluatePlatformMfaEnforcement({
      mfa,
      enforceStrict: process.env.ENFORCE_PLATFORM_MFA === "true",
      demoOverride: LIMITS.ENABLE_DEMO_OVERRIDE,
    });
    if (!mfaCheck.allowed) {
      throw new Error(mfaCheck.reason || "Verifikasi MFA (AAL2) diperlukan.");
    }
  }

  return session;
}

/**
 * Memastikan user adalah staff platform (`CONTENT_EDITOR`, `MODERATOR`, `PLATFORM_ADMIN`, `SUPERADMIN`).
 */
export async function requireAnyPlatformStaff(): Promise<CurrentUserSession> {
  const session = await requireUser();
  assertCanMutate(session);

  if (!session.profile || !isPlatformStaffRole(session.profile.platformRole)) {
    throw new Error("Akses ditolak: Area ini khusus pengelola platform Orbit.");
  }

  return session;
}

/**
 * Membaca status MFA TOTP dari sesi Supabase Auth aktif untuk pengawasan keamanan Superadmin.
 */
export async function getPlatformMfaStatus(): Promise<PlatformMfaStatus> {
  try {
    const supabase = await createClient();
    const [{ data: aalData }, { data: factorsData }] = await Promise.all([
      supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
      supabase.auth.mfa.listFactors(),
    ]);

    const verifiedTotp = (factorsData?.totp ?? []).some((f) => f.status === "verified");
    return {
      currentLevel: (aalData?.currentLevel as "aal1" | "aal2" | null) ?? null,
      nextLevel: (aalData?.nextLevel as "aal1" | "aal2" | null) ?? null,
      hasTotpFactor: verifiedTotp,
    };
  } catch {
    return {
      currentLevel: null,
      nextLevel: null,
      hasTotpFactor: false,
    };
  }
}

/**
 * Mencatat setiap tindakan administratif sensitif pada tabel immutable `platform_audit_logs`.
 */
export async function recordPlatformAudit(input: {
  actorId: string;
  action: string;
  targetType: string;
  targetId?: string | null;
  reason?: string | null;
  beforeSnapshot?: unknown;
  afterSnapshot?: unknown;
}): Promise<void> {
  await prisma.platformAuditLog.create({
    data: {
      actorId: input.actorId,
      action: input.action,
      targetType: input.targetType,
      targetId: input.targetId ?? null,
      reason: input.reason?.trim() || null,
      beforeSnapshot:
        input.beforeSnapshot !== undefined
          ? (input.beforeSnapshot as Prisma.InputJsonValue)
          : Prisma.JsonNull,
      afterSnapshot:
        input.afterSnapshot !== undefined
          ? (input.afterSnapshot as Prisma.InputJsonValue)
          : Prisma.JsonNull,
    },
  });
}
