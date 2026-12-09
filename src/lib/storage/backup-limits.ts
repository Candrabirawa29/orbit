import { LIMITS } from "../limits";

export const ALLOWED_BACKUP_EXTENSIONS = new Set([
  "pdf",
  "doc",
  "docx",
  "ppt",
  "pptx",
  "txt",
  "png",
  "jpg",
  "jpeg",
  "webp",
  "gif",
]);

export function verifyCloudinaryFolderPrefix(publicId: string, expectedPrefix: string): boolean {
  const cleanId = publicId.trim().replace(/^\/+/, "");
  const cleanPrefix = expectedPrefix.trim().replace(/^\/+/, "");
  if (!cleanId || !cleanPrefix) return false;
  return cleanId.startsWith(cleanPrefix);
}

export function extractSafeFileExtension(fileName: string): string {
  const clean = fileName.trim().toLowerCase();
  const lastDot = clean.lastIndexOf(".");
  if (lastDot < 0 || lastDot === clean.length - 1) return "";
  return clean.slice(lastDot + 1);
}

export function isAllowedBackupExtension(fileName: string): boolean {
  return ALLOWED_BACKUP_EXTENSIONS.has(extractSafeFileExtension(fileName));
}

export interface BackupQuotaCheckInput {
  byteSize: number;
  workspaceUsedBytes: number;
  globalUsedBytes: number;
  bypassLimits?: boolean;
}

export type BackupQuotaCheckResult =
  | { ok: true }
  | { ok: false; code: "INVALID_SIZE" | "FILE_TOO_LARGE" | "WORKSPACE_QUOTA" | "GLOBAL_QUOTA"; message: string };

export function evaluateBackupBlobQuota(input: BackupQuotaCheckInput): BackupQuotaCheckResult {
  if (!Number.isFinite(input.byteSize) || input.byteSize <= 0) {
    return {
      ok: false,
      code: "INVALID_SIZE",
      message: "Berkas cadangan kosong atau tidak valid.",
    };
  }

  // Hard cap <= 1 MB (1_048_576 bytes) per GEMINI.md cannot be bypassed
  if (input.byteSize > LIMITS.DB_BACKUP_MAX_FILE_BYTES) {
    return {
      ok: false,
      code: "FILE_TOO_LARGE",
      message: "Cadangan darurat database dibatasi ketat maksimal 1 MB (1.048.576 byte) per berkas.",
    };
  }

  if (!input.bypassLimits) {
    if (input.workspaceUsedBytes + input.byteSize > LIMITS.DB_BACKUP_MAX_WORKSPACE_BYTES) {
      return {
        ok: false,
        code: "WORKSPACE_QUOTA",
        message: "Kuota cadangan database ruang (maks. 5 MB) telah penuh.",
      };
    }

    if (input.globalUsedBytes + input.byteSize > LIMITS.DB_BACKUP_MAX_GLOBAL_BYTES) {
      return {
        ok: false,
        code: "GLOBAL_QUOTA",
        message: "Kapasitas cadangan darurat database global (maks. 50 MB) sedang penuh.",
      };
    }
  }

  return { ok: true };
}

export function computeBackupExpiryDate(now: Date = new Date(), retentionDays = 90): Date {
  return new Date(now.getTime() + retentionDays * 24 * 60 * 60 * 1000);
}
