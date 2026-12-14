function parsePositiveInt(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function parseEmailList(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
}

export const LIMITS = {
  // Multi-workspace limits
  MAX_OWNED_WORKSPACES: parsePositiveInt(process.env.MAX_OWNED_WORKSPACES, 5),
  MAX_MEMBERS_PER_WORKSPACE: parsePositiveInt(process.env.MAX_MEMBERS_PER_WORKSPACE, 50),
  WORKSPACE_CREATE_RATE_PER_HOUR: parsePositiveInt(process.env.WORKSPACE_CREATE_RATE_PER_HOUR, 5),

  // AI Study Coach limits
  AI_DAILY_LIMIT: parsePositiveInt(process.env.AI_DAILY_LIMIT, 15),
  AI_PER_MINUTE_LIMIT: parsePositiveInt(process.env.AI_PER_MINUTE_LIMIT, 5),
  ENABLE_DEMO_OVERRIDE: process.env.ENABLE_DEMO_OVERRIDE === "true",
  DEMO_OVERRIDE_EMAILS: parseEmailList(process.env.DEMO_OVERRIDE_EMAILS),

  // Primary Storage (Cloudinary) limits
  MATERIAL_MAX_BYTES: 10 * 1024 * 1024, // 10 MB
  WORKSPACE_STORAGE_MAX_BYTES: 100 * 1024 * 1024, // 100 MB
  PERSONAL_STORAGE_MAX_BYTES: 25 * 1024 * 1024, // 25 MB (Solo Material workspaceId = null)
  IMAGE_MAX_BYTES: 4 * 1024 * 1024, // 4 MB

  // Emergency DB Backup (FileBackupBlob) limits — hard cap <= 1 MB
  DB_BACKUP_MAX_FILE_BYTES: 1_048_576, // 1 MB
  DB_BACKUP_MAX_WORKSPACE_BYTES: 5 * 1024 * 1024, // 5 MB
  DB_BACKUP_MAX_GLOBAL_BYTES: 50 * 1024 * 1024, // 50 MB

  // Focus & Audit rate limits
  FOCUS_HEARTBEAT_INTERVAL_MS: 150_000, // 2.5 minutes
  CLIENT_ERROR_RATE_PER_MINUTE: 10,
  COHORT_K_ANONYMITY_MIN: 15,

  // Account lifecycle & PKWN safety limits (Fase 2)
  DATA_EXPORT_COOLDOWN_HOURS: parsePositiveInt(process.env.DATA_EXPORT_COOLDOWN_HOURS, 24),
  ACCOUNT_SOFT_DELETE_GRACE_DAYS: 30,
  CONTENT_REPORT_RATE_PER_HOUR: 10,
} as const;

export function isDemoOverrideEmail(email: string | null | undefined): boolean {
  if (!LIMITS.ENABLE_DEMO_OVERRIDE || !email) return false;
  return LIMITS.DEMO_OVERRIDE_EMAILS.includes(email.trim().toLowerCase());
}
