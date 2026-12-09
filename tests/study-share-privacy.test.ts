import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { aggregateSharedWorkspaceStudyRows } from "../src/lib/analytics/admin-study-queries";
import { visibleCoursesWhere } from "../src/lib/courses/course-filter";
import {
  canViewSharedDocument,
  UpdateDocumentSharingSchema,
} from "../src/lib/knowledge/knowledge-logic";
import { DAILY_AI_MESSAGE_LIMIT } from "../src/lib/analytics/ai-coach";
import { LIMITS } from "../src/lib/limits";

const ROOT = process.cwd();

describe("Fase 1.4: Workspace Isolation, 2-Level StudyShareMode & Audit Guardrails", () => {
  test("1. aggregateSharedWorkspaceStudyRows memisahkan anggota HIDDEN & SHARED serta mengisolasi workspaceId", () => {
    const result = aggregateSharedWorkspaceStudyRows({
      workspaceId: "ws-alpha",
      members: [
        {
          profileId: "u-shared",
          name: "Damar",
          avatarUrl: null,
          role: "MEMBER",
          studyShareMode: "SHARED",
        },
        {
          profileId: "u-hidden",
          name: "Rafi",
          avatarUrl: null,
          role: "MEMBER",
          studyShareMode: "HIDDEN",
        },
      ],
      sessions: [
        // Harus dihitung (ws-alpha + COMPLETED + u-shared)
        {
          userId: "u-shared",
          workspaceId: "ws-alpha",
          status: "COMPLETED",
          accumulatedSec: 1500, // 25 menit
          note: "Catatan rahasia user tidak boleh muncul",
        },
        // Harus dihitung menitnya saja (ws-alpha + STOPPED_EARLY > 0 + u-shared)
        {
          userId: "u-shared",
          workspaceId: "ws-alpha",
          status: "STOPPED_EARLY",
          accumulatedSec: 600, // +10 menit
          note: "Catatan rahasia #2",
        },
        // Ditolak: ruang belajar lain (ws-beta)
        {
          userId: "u-shared",
          workspaceId: "ws-beta",
          status: "COMPLETED",
          accumulatedSec: 3600,
          note: "Ruang lain",
        },
        // Ditolak: sesi personal (workspaceId: null)
        {
          userId: "u-shared",
          workspaceId: null,
          status: "COMPLETED",
          accumulatedSec: 3600,
          note: "Personal mode",
        },
        // Ditolak: u-hidden berada pada mode HIDDEN meskipun di ws-alpha
        {
          userId: "u-hidden",
          workspaceId: "ws-alpha",
          status: "COMPLETED",
          accumulatedSec: 5400,
          note: "Sesi HIDDEN",
        },
        // Ditolak: CANCELLED
        {
          userId: "u-shared",
          workspaceId: "ws-alpha",
          status: "CANCELLED",
          accumulatedSec: 900,
        },
      ],
    });

    assert.equal(result.sharedCount, 1);
    assert.equal(result.hiddenCount, 1);
    assert.equal(result.totalStudyMinutes, 35); // (1500 + 600) / 60
    assert.equal(result.totalCompletedSessions, 1);

    const sharedRow = result.rows.find((r) => r.profileId === "u-shared");
    assert.ok(sharedRow);
    assert.equal(sharedRow.totalStudyMinutes, 35);
    assert.equal(sharedRow.completedSessionsCount, 1);
    assert.equal("note" in sharedRow, false);
    assert.equal("email" in sharedRow, false);
    assert.equal("lastActiveAt" in sharedRow, false);

    const hiddenRow = result.rows.find((r) => r.profileId === "u-hidden");
    assert.ok(hiddenRow);
    assert.equal(hiddenRow.studyShareMode, "HIDDEN");
    assert.equal(hiddenRow.totalStudyMinutes, null);
    assert.equal(hiddenRow.completedSessionsCount, null);
  });

  test("2. visibleCoursesWhere mendukung mode personal 0-ruang & memfilter deletedAt", () => {
    const personalWhere = visibleCoursesWhere("user-solo", {
      personalOnly: true,
    });
    const serializedPersonal = JSON.stringify(personalWhere);
    assert.match(serializedPersonal, /"deletedAt":null/);
    assert.match(serializedPersonal, /"kind":"EXTRA"/);
    assert.match(serializedPersonal, /"scope":"PRIVATE"/);
    assert.match(serializedPersonal, /"ownerId":"user-solo"/);

    const wsWhere = visibleCoursesWhere(
      { user: { id: "user-1" }, workspaces: [{ id: "ws-1" }, { id: "ws-2" }] },
      { workspaceId: "ws-1" }
    );
    const serializedWs = JSON.stringify(wsWhere);
    assert.match(serializedWs, /"workspaceId":"ws-1"/);
    assert.doesNotMatch(serializedWs, /ws-2/);
  });

  test("3. Knowledge Space menegakkan isolasi lintas ruang dan memblokir self-publish PUBLIC di V1", () => {
    const docWsA = {
      ownerId: "owner-a",
      workspaceId: "ws-a",
      visibility: "WORKSPACE" as const,
      publishStatus: "NONE" as const,
      archivedAt: null,
      deletedAt: null,
    };

    assert.equal(
      canViewSharedDocument(docWsA, { userId: "member-a", memberWorkspaceIds: ["ws-a"] }),
      true
    );
    assert.equal(
      canViewSharedDocument(docWsA, { userId: "member-b", memberWorkspaceIds: ["ws-b"] }),
      false
    );
    assert.equal(
      canViewSharedDocument({ ...docWsA, deletedAt: new Date() }, { userId: "owner-a" }),
      false
    );

    const validUuid = "9107c8f3-f382-4a4a-ad09-ce13226951aa";
    assert.equal(
      UpdateDocumentSharingSchema.safeParse({
        id: validUuid,
        visibility: "WORKSPACE",
        workspaceId: validUuid,
      }).success,
      true
    );
    assert.equal(
      UpdateDocumentSharingSchema.safeParse({
        id: validUuid,
        visibility: "PUBLIC",
      }).success,
      false
    );
  });

  test("4. Kuota AI Coach mengikuti limits.ts (15/hari)", () => {
    assert.equal(DAILY_AI_MESSAGE_LIMIT, LIMITS.AI_DAILY_LIMIT);
    assert.equal(DAILY_AI_MESSAGE_LIMIT, 15);
  });

  test("5. Server Actions tidak memiliki sisa single-tenant 1-B / requireAdmin / classMembership / getAdminUserDetailAnalytics", () => {
    const serverActionFiles = [
      "src/actions/workspaces.ts",
      "src/actions/members.ts",
      "src/actions/courses.ts",
      "src/actions/materials.ts",
      "src/actions/tasks.ts",
      "src/actions/announcements.ts",
      "src/actions/focus.ts",
      "src/actions/glossary.ts",
      "src/actions/routines.ts",
      "src/actions/knowledge.ts",
      "src/actions/admin-study-analytics.ts",
    ];

    for (const relPath of serverActionFiles) {
      const code = fs.readFileSync(path.join(ROOT, relPath), "utf8");
      assert.equal(
        /prisma\.class\b|classMembership|"1-B"|requireAdmin\b|requirePJOrAdmin\b|getAdminUserDetailAnalytics/i.test(
          code
        ),
        false,
        `Ditemukan sisa single-tenant/privasi di ${relPath}`
      );
    }
  });
});
