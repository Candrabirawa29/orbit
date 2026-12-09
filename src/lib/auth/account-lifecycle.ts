import { LIMITS } from "../limits";

export type AccountDeletionMode = "KEEP_SHARED_MANTAN" | "SOFT_DELETE_30_DAYS";

export const ACCOUNT_DELETION_CONFIRM_PHRASE = "HAPUS AKUN";

export interface OwnedWorkspaceSummary {
  workspaceId: string;
  name: string;
  slug: string;
  activeOwnerCount: number;
}

export function findSoleOwnerWorkspaces(
  ownedWorkspaces: OwnedWorkspaceSummary[]
): OwnedWorkspaceSummary[] {
  return ownedWorkspaces.filter((ws) => ws.activeOwnerCount <= 1);
}

export function evaluateExportCooldown(params: {
  lastExportedAt: Date | null;
  cooldownHours?: number;
  bypassLimits?: boolean;
  now?: Date;
}):
  | { allowed: true }
  | { allowed: false; retryAfterMinutes: number; nextAllowedAt: Date; message: string } {
  if (params.bypassLimits || !params.lastExportedAt) {
    return { allowed: true };
  }

  const now = params.now ?? new Date();
  const cooldownHours = params.cooldownHours ?? LIMITS.DATA_EXPORT_COOLDOWN_HOURS;
  const cooldownMs = cooldownHours * 60 * 60 * 1000;
  const elapsedMs = now.getTime() - params.lastExportedAt.getTime();

  if (elapsedMs >= cooldownMs) {
    return { allowed: true };
  }

  const remainingMs = cooldownMs - elapsedMs;
  const retryAfterMinutes = Math.max(1, Math.ceil(remainingMs / (60 * 1000)));
  const remainingHours = Math.ceil(remainingMs / (60 * 60 * 1000));
  const nextAllowedAt = new Date(params.lastExportedAt.getTime() + cooldownMs);

  return {
    allowed: false,
    retryAfterMinutes,
    nextAllowedAt,
    message: `Ekspor JSON dibatasi 1x setiap ${cooldownHours} jam. Coba lagi dalam sekitar ${remainingHours} jam.`,
  };
}

export function computeSoftDeletePurgeDate(
  now: Date = new Date(),
  graceDays: number = LIMITS.ACCOUNT_SOFT_DELETE_GRACE_DAYS
): Date {
  return new Date(now.getTime() + graceDays * 24 * 60 * 60 * 1000);
}

export function buildExportFileName(now: Date = new Date()): string {
  const datePart = now.toISOString().slice(0, 10);
  return `orbit-data-export-${datePart}.json`;
}
