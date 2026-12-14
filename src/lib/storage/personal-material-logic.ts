import { LIMITS } from "@/lib/limits";

export interface PersonalStorageQuotaResult {
  allowed: boolean;
  reason?: string;
  usedBytes: number;
  limitBytes: number;
  remainingBytes: number;
}

/**
 * Evaluasi murni kuota penyimpanan materi pribadi solo (`workspaceId = null`):
 * - Maksimal `LIMITS.MATERIAL_MAX_BYTES` (10 MB) per berkas Cloudinary.
 * - Maksimal `LIMITS.PERSONAL_STORAGE_MAX_BYTES` (25 MB) total per user.
 */
export function evaluatePersonalStorageQuota(params: {
  currentUsedBytes: number;
  incomingBytes: number;
  bypassQuota?: boolean;
  maxFileBytes?: number;
  maxTotalBytes?: number;
}): PersonalStorageQuotaResult {
  const maxFile = params.maxFileBytes ?? LIMITS.MATERIAL_MAX_BYTES;
  const maxTotal = params.maxTotalBytes ?? LIMITS.PERSONAL_STORAGE_MAX_BYTES;
  const safeCurrent = Math.max(0, Math.round(params.currentUsedBytes));
  const safeIncoming = Math.max(0, Math.round(params.incomingBytes));

  if (safeIncoming > maxFile) {
    return {
      allowed: false,
      reason: `Ukuran berkas melebihi batas maksimal ${Math.round(maxFile / (1024 * 1024))} MB.`,
      usedBytes: safeCurrent,
      limitBytes: maxTotal,
      remainingBytes: Math.max(0, maxTotal - safeCurrent),
    };
  }

  if (!params.bypassQuota && safeCurrent + safeIncoming > maxTotal) {
    return {
      allowed: false,
      reason: `Kuota penyimpanan materi pribadi (${Math.round(maxTotal / (1024 * 1024))} MB) terlampaui.`,
      usedBytes: safeCurrent,
      limitBytes: maxTotal,
      remainingBytes: Math.max(0, maxTotal - safeCurrent),
    };
  }

  return {
    allowed: true,
    usedBytes: safeCurrent + safeIncoming,
    limitBytes: maxTotal,
    remainingBytes: Math.max(0, maxTotal - (safeCurrent + safeIncoming)),
  };
}
