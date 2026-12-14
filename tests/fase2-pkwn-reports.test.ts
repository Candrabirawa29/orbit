import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createContentReportSchema } from "../src/lib/validations";
import { LIMITS } from "../src/lib/limits";

const ROOT = process.cwd();

function readSrc(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

describe("Orbit Fase 2.3: Kewarganegaraan Digital PKWN (/privacy, /terms, /research, ContentReport)", () => {
  test("1. Halaman /privacy, /terms, dan slot /research hadir & jujur terhadap arsitektur Orbit", () => {
    const privacySrc = readSrc("src/app/privacy/page.tsx");
    assert.match(privacySrc, /StudyShareMode/);
    assert.match(privacySrc, /isPublic = false/);
    assert.match(privacySrc, /Mantan anggota/);
    assert.match(privacySrc, /UU No\. 27 Tahun 2022/);

    const termsSrc = readSrc("src/app/terms/page.tsx");
    assert.match(termsSrc, /Integritas Akademik/);
    assert.match(termsSrc, /https:\/\//);

    const researchSrc = readSrc("src/app/research/page.tsx");
    assert.match(researchSrc, /Audit Literatur/);
    assert.match(researchSrc, /Cyclic Sighing/);
  });

  test("2. createContentReportSchema memvalidasi targetType & panjang alasan/detail dengan ketat", () => {
    assert.equal(LIMITS.CONTENT_REPORT_RATE_PER_HOUR, 10);

    assert.equal(
      createContentReportSchema.safeParse({
        workspaceId: "ws-1",
        targetType: "MATERIAL",
        targetId: "mat-1",
        reason: "Tautan Berbahaya / Phishing",
        details: "Mengarah ke situs mencurigakan",
      }).success,
      true
    );

    assert.equal(
      createContentReportSchema.safeParse({
        targetType: "ANNOUNCEMENT",
        targetId: "ann-1",
        reason: "ab", // terlalu pendek (< 3)
      }).success,
      false
    );

    assert.equal(
      createContentReportSchema.safeParse({
        targetType: "UNKNOWN_TYPE",
        targetId: "x",
        reason: "Pelanggaran",
      }).success,
      false
    );
  });

  test("3. Action reports.ts menegakkan rate limit & validasi akses target sebelum mencatat ContentReport", () => {
    const reportsAction = readSrc("src/actions/reports.ts");
    assert.match(reportsAction, /LIMITS\.CONTENT_REPORT_RATE_PER_HOUR/);
    assert.match(reportsAction, /ActivityAction\.CONTENT_REPORTED/);
    assert.match(reportsAction, /requireWorkspaceContext\(workspaceId,\s*\[\s*WorkspaceRole\.OWNER,\s*WorkspaceRole\.ADMIN/);
    assert.match(reportsAction, /workspaceId:\s*ctx\.workspace\.id/);

    const auditPage = readSrc("src/app/w/[slug]/manage/audit/page.tsx");
    assert.match(auditPage, /WorkspaceReportsPanel/);
    assert.match(auditPage, /prisma\.contentReport\.findMany/);
  });
});
