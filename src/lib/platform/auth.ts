import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { assertCanMutate, CurrentUserSession, requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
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

/**
 * Memastikan user memiliki peran staff platform aktif & permission granular spesifik.
 */
export async function requirePlatformPermission(
  permission: PlatformPermission
): Promise<CurrentUserSession> {
  const session = await requireUser();
  assertCanMutate(session);

  if (!session.profile || !hasPlatformPermission(session.profile.platformRole, permission)) {
    throw new Error(
      `Akses ditolak: Anda tidak memiliki izin platform (${permission}) untuk tindakan ini.`
    );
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
