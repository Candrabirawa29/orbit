import crypto from "crypto";
import { wibDayKey } from "../datetime";
import { LIMITS } from "../limits";

/**
 * Constant-time verification of `Authorization: Bearer <CRON_SECRET>`.
 */
export function verifyCronSecret(
  authHeader: string | null | undefined,
  configuredSecret: string | undefined
): boolean {
  const cleanSecret = configuredSecret?.trim();
  if (!cleanSecret || !authHeader) return false;

  const prefix = "Bearer ";
  if (!authHeader.startsWith(prefix)) return false;

  const providedToken = authHeader.slice(prefix.length).trim();
  if (!providedToken) return false;

  const expectedDigest = crypto.createHash("sha256").update(cleanSecret).digest();
  const providedDigest = crypto.createHash("sha256").update(providedToken).digest();
  return crypto.timingSafeEqual(expectedDigest, providedDigest);
}

export interface CleanupCutoffs {
  now: Date;
  softDeleteGraceCutoff: Date;
  staleInviteCutoff: Date;
  loginLogCutoff: Date;
  systemLogCutoff: Date;
  workspaceLogCutoff: Date;
  aiUsageCutoffKey: string;
}

export function computeCleanupCutoffs(now: Date = new Date()): CleanupCutoffs {
  const dayMs = 24 * 60 * 60 * 1000;
  return {
    now,
    softDeleteGraceCutoff: new Date(
      now.getTime() - LIMITS.ACCOUNT_SOFT_DELETE_GRACE_DAYS * dayMs
    ),
    staleInviteCutoff: new Date(now.getTime() - 30 * dayMs),
    loginLogCutoff: new Date(now.getTime() - 30 * dayMs),
    systemLogCutoff: new Date(now.getTime() - 90 * dayMs),
    workspaceLogCutoff: new Date(now.getTime() - 180 * dayMs),
    aiUsageCutoffKey: wibDayKey(new Date(now.getTime() - 90 * dayMs)),
  };
}
