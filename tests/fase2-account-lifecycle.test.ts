import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  ACCOUNT_DELETION_CONFIRM_PHRASE,
  buildExportFileName,
  computeSoftDeletePurgeDate,
  evaluateExportCooldown,
  findSoleOwnerWorkspaces,
} from "../src/lib/auth/account-lifecycle";
import { LIMITS } from "../src/lib/limits";

const ROOT = process.cwd();

function readSrc(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

describe("Orbit Fase 2.2: Ekspor JSON & Hapus Akun 2 Mode", () => {
  test("1. findSoleOwnerWorkspaces memblokir penghapusan akun yang masih menjadi Pemilik tunggal ruang", () => {
    const blocked = findSoleOwnerWorkspaces([
      { workspaceId: "w1", name: "Riset Skripsi", slug: "riset-skripsi", activeOwnerCount: 1 },
      { workspaceId: "w2", name: "Kelompok Belajar", slug: "kel-belajar", activeOwnerCount: 2 },
    ]);
    assert.equal(blocked.length, 1);
    assert.equal(blocked[0].workspaceId, "w1");
  });

  test("2. evaluateExportCooldown menegakkan batas 1x/24 jam kecuali bypass demo override", () => {
    const now = new Date("2026-12-10T12:00:00Z");
    assert.equal(
      evaluateExportCooldown({ lastExportedAt: null, now }).allowed,
      true
    );

    const withinCooldown = evaluateExportCooldown({
      lastExportedAt: new Date("2026-12-10T06:00:00Z"),
      now,
    });
    assert.equal(withinCooldown.allowed, false);

    const expiredCooldown = evaluateExportCooldown({
      lastExportedAt: new Date("2026-12-09T11:59:00Z"),
      now,
    });
    assert.equal(expiredCooldown.allowed, true);

    const bypassed = evaluateExportCooldown({
      lastExportedAt: new Date("2026-12-10T11:59:00Z"),
      bypassLimits: true,
      now,
    });
    assert.equal(bypassed.allowed, true);
  });

  test("3. Soft-delete menghitung tenggang 30 hari & nama file ekspor berformat ISO", () => {
    assert.equal(LIMITS.DATA_EXPORT_COOLDOWN_HOURS, 24);
    assert.equal(LIMITS.ACCOUNT_SOFT_DELETE_GRACE_DAYS, 30);
    assert.equal(ACCOUNT_DELETION_CONFIRM_PHRASE, "HAPUS AKUN");

    const now = new Date("2026-12-01T00:00:00Z");
    const purgeDate = computeSoftDeletePurgeDate(now);
    assert.equal(purgeDate.toISOString(), "2026-12-31T00:00:00.000Z");
    assert.equal(buildExportFileName(now), "orbit-data-export-2026-12-01.json");
  });

  test("4. Endpoint export & server action deleteAccount mematuhi proteksi privasi + SetNull", () => {
    const exportSrc = readSrc("src/app/api/account/export/route.ts");
    assert.match(exportSrc, /evaluateExportCooldown/);
    assert.match(exportSrc, /ActivityAction\.DATA_EXPORTED/);
    assert.match(exportSrc, /X-Content-Type-Options/);

    const deleteSrc = readSrc("src/actions/account.ts");
    assert.match(deleteSrc, /findSoleOwnerWorkspaces/);
    assert.match(deleteSrc, /KEEP_SHARED_MANTAN/);
    assert.match(deleteSrc, /SOFT_DELETE_30_DAYS/);
    assert.match(deleteSrc, /ActivityAction\.ACCOUNT_DELETED/);
  });
});
