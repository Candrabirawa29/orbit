import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  computeBackupExpiryDate,
  evaluateBackupBlobQuota,
  isAllowedBackupExtension,
  verifyCloudinaryFolderPrefix,
} from "../src/lib/storage/backup-limits";
import { evaluateAiPerMinuteRateLimit } from "../src/lib/analytics/ai-coach";
import {
  computeCleanupCutoffs,
  verifyCronSecret,
} from "../src/lib/cron/cleanup-logic";
import { HEARTBEAT_INTERVAL_MS } from "../src/types/focus";
import { LIMITS } from "../src/lib/limits";

const ROOT = process.cwd();

function readSrc(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

describe("Orbit Fase 3: Storage Guard, Backup <= 1 MB, Kuota AI, Heartbeat 150s & Cron Cleanup", () => {
  test("1. Cloudinary Guard & Folder Prefix di actions/materials & upload-image", () => {
    assert.equal(verifyCloudinaryFolderPrefix("orbit/materials/ws1/c1/doc.pdf", "orbit/materials/ws1/"), true);
    assert.equal(verifyCloudinaryFolderPrefix("orbit/materials/ws2/c1/doc.pdf", "orbit/materials/ws1/"), false);
    assert.equal(verifyCloudinaryFolderPrefix("../etc/passwd", "orbit/materials/ws1/"), false);

    const materialsAction = readSrc("src/actions/materials.ts");
    assert.match(materialsAction, /verifyCloudinaryResource/);
    assert.match(materialsAction, /deleteCloudinaryAsset/);
    assert.match(materialsAction, /verifyCloudinaryFolderPrefix/);

    const uploadImgRoute = readSrc("src/app/api/knowledge/upload-image/route.ts");
    assert.match(uploadImgRoute, /verifyCloudinaryResource/);
    assert.match(uploadImgRoute, /deleteCloudinaryAsset/);
  });

  test("2. Cadangan DB FileBackupBlob menegakkan batas <= 1 MB/file (tanpa bypass), 5 MB/ruang, & 50 MB global", () => {
    assert.equal(LIMITS.DB_BACKUP_MAX_FILE_BYTES, 1_048_576);
    assert.equal(LIMITS.DB_BACKUP_MAX_WORKSPACE_BYTES, 5 * 1024 * 1024);
    assert.equal(LIMITS.DB_BACKUP_MAX_GLOBAL_BYTES, 50 * 1024 * 1024);

    assert.equal(
      evaluateBackupBlobQuota({
        byteSize: 1_048_576,
        workspaceUsedBytes: 0,
        globalUsedBytes: 0,
      }).ok,
      true
    );

    // File > 1 MB wajib ditolak bahkan jika bypassLimits = true
    const overFile = evaluateBackupBlobQuota({
      byteSize: 1_048_577,
      workspaceUsedBytes: 0,
      globalUsedBytes: 0,
      bypassLimits: true,
    });
    assert.equal(overFile.ok, false);
    if (!overFile.ok) assert.equal(overFile.code, "FILE_TOO_LARGE");

    const overWorkspace = evaluateBackupBlobQuota({
      byteSize: 500_000,
      workspaceUsedBytes: 5 * 1024 * 1024 - 100_000,
      globalUsedBytes: 5 * 1024 * 1024,
    });
    assert.equal(overWorkspace.ok, false);
    if (!overWorkspace.ok) assert.equal(overWorkspace.code, "WORKSPACE_QUOTA");

    const overGlobal = evaluateBackupBlobQuota({
      byteSize: 500_000,
      workspaceUsedBytes: 0,
      globalUsedBytes: 50 * 1024 * 1024 - 100_000,
    });
    assert.equal(overGlobal.ok, false);
    if (!overGlobal.ok) assert.equal(overGlobal.code, "GLOBAL_QUOTA");

    assert.equal(isAllowedBackupExtension("modul-pkwn.pdf"), true);
    assert.equal(isAllowedBackupExtension("malware.exe"), false);
    assert.equal(isAllowedBackupExtension("script.svg"), false);

    const now = new Date("2026-12-01T00:00:00Z");
    assert.ok(computeBackupExpiryDate(now, 90).getTime() > now.getTime());
  });

  test("3. Kuota AI Coach (15/hari, 5/menit) & pemotongan kuota pada pembaruan memori AI", () => {
    assert.equal(LIMITS.AI_DAILY_LIMIT, 15);
    assert.equal(LIMITS.AI_PER_MINUTE_LIMIT, 5);

    assert.equal(evaluateAiPerMinuteRateLimit({ recentCountInLastMinute: 4 }).allowed, true);
    assert.equal(evaluateAiPerMinuteRateLimit({ recentCountInLastMinute: 5 }).allowed, false);
    assert.equal(
      evaluateAiPerMinuteRateLimit({ recentCountInLastMinute: 20, isUnlimited: true }).allowed,
      true
    );

    const coachRoute = readSrc("src/app/api/study-coach/route.ts");
    assert.match(coachRoute, /checkAiPerMinuteRateLimit/);
    assert.match(coachRoute, /checkAndConsumeAiQuota/);

    const memoryRoute = readSrc("src/app/api/study-coach/memory/route.ts");
    assert.match(memoryRoute, /checkAiPerMinuteRateLimit/);
    assert.match(memoryRoute, /checkAndConsumeAiQuota/);
  });

  test("4. Interval Heartbeat Focus Timer adalah 150 detik (150_000 ms)", () => {
    assert.equal(HEARTBEAT_INTERVAL_MS, 150_000);
    assert.equal(LIMITS.FOCUS_HEARTBEAT_INTERVAL_MS, 150_000);
  });

  test("5. Verifikasi timing-safe CRON_SECRET, cutoff retensi, & konfigurasi vercel.json", () => {
    assert.equal(verifyCronSecret("Bearer super-secret-cron-token", "super-secret-cron-token"), true);
    assert.equal(verifyCronSecret("Bearer wrong-token", "super-secret-cron-token"), false);
    assert.equal(verifyCronSecret("super-secret-cron-token", "super-secret-cron-token"), false);
    assert.equal(verifyCronSecret(null, "super-secret-cron-token"), false);
    assert.equal(verifyCronSecret("Bearer anything", ""), false);

    const now = new Date("2026-12-31T00:00:00Z");
    const cutoffs = computeCleanupCutoffs(now);
    assert.equal(cutoffs.softDeleteGraceCutoff.toISOString(), "2026-12-01T00:00:00.000Z");
    assert.match(cutoffs.aiUsageCutoffKey, /^\d{4}-\d{2}-\d{2}$/);

    const cronRoute = readSrc("src/app/api/cron/cleanup/route.ts");
    assert.match(cronRoute, /verifyCronSecret/);
    assert.match(cronRoute, /prisma\.fileBackupBlob\.deleteMany/);
    assert.match(cronRoute, /prisma\.workspaceInvite\.deleteMany/);
    assert.match(cronRoute, /deleteCloudinaryAsset/);

    const vercelJson = JSON.parse(readSrc("vercel.json")) as {
      crons?: Array<{ path?: string; schedule?: string }>;
    };
    assert.equal(vercelJson.crons?.[0]?.path, "/api/cron/cleanup");
  });
});
