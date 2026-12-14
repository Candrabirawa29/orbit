import { describe, test } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { isDocumentAccessibleForAi } from "../src/lib/knowledge/knowledge-queries";
import { buildAiSystemInstruction } from "../src/lib/analytics/ai-persona";
import {
  sanitizeGoalCheckInRow,
  workspaceGoalCheckInSchema,
} from "../src/lib/social/goal-checkin-logic";
import { DEFAULT_FEATURE_FLAGS } from "../src/lib/platform/defaults";
import { buildLightweightKnowledgeMap } from "../src/lib/experiments/knowledge-graph-logic";
import { buildAdaptiveStudyPlanSuggestions } from "../src/lib/experiments/adaptive-planner-logic";
import {
  evaluateStudyReadinessCheckIn,
  READINESS_NON_MEDICAL_NOTICE,
} from "../src/lib/experiments/readiness-checkin-logic";

const ROOT = process.cwd();

describe("Fase 2: Guardrailed Socratic AI, Tenant-Scoped RAG, Social Check-In & Gated Experiments", () => {
  test("1. isDocumentAccessibleForAi menegakkan isolasi tenant & aiConsent ketat", () => {
    const privateDoc = {
      ownerId: "user-a",
      visibility: "PRIVATE",
      workspaceId: null,
      archivedAt: null,
      deletedAt: null,
    };

    // Tanpa aiConsent -> selalu ditolak meski pemilik
    assert.equal(
      isDocumentAccessibleForAi(privateDoc, {
        userId: "user-a",
        activeWorkspaceIds: [],
        aiConsent: false,
      }),
      false
    );

    // Pemilik sah + aiConsent -> diizinkan
    assert.equal(
      isDocumentAccessibleForAi(privateDoc, {
        userId: "user-a",
        activeWorkspaceIds: [],
        aiConsent: true,
      }),
      true
    );

    // Pengguna lain mencoba baca dokumen PRIVATE -> ditolak
    assert.equal(
      isDocumentAccessibleForAi(privateDoc, {
        userId: "user-b",
        activeWorkspaceIds: ["ws-1"],
        aiConsent: true,
      }),
      false
    );

    // Dokumen WORKSPACE hanya boleh dibaca anggota aktif ruang tersebut
    const wsDoc = {
      ownerId: "user-a",
      visibility: "WORKSPACE",
      workspaceId: "ws-1",
      archivedAt: null,
      deletedAt: null,
    };
    assert.equal(
      isDocumentAccessibleForAi(wsDoc, {
        userId: "user-b",
        activeWorkspaceIds: ["ws-1"],
        aiConsent: true,
      }),
      true
    );
    assert.equal(
      isDocumentAccessibleForAi(wsDoc, {
        userId: "user-b",
        activeWorkspaceIds: ["ws-2"],
        aiConsent: true,
      }),
      false
    );

    // Dokumen terhapus/diarsipkan selalu ditolak
    assert.equal(
      isDocumentAccessibleForAi({ ...privateDoc, deletedAt: new Date() }, {
        userId: "user-a",
        activeWorkspaceIds: [],
        aiConsent: true,
      }),
      false
    );
  });

  test("2. buildAiSystemInstruction mengaktifkan Mode Socratic tanpa melanggar guardrail non-medis", () => {
    const socraticPrompt = buildAiSystemInstruction(undefined, {
      isCasualGreeting: false,
      socraticMode: true,
    });
    assert.match(socraticPrompt, /MODE SOCRATIC LEARNING/);
    assert.match(socraticPrompt, /Active Recall/);
    assert.match(socraticPrompt, /diagnosis medis/i);

    const greetingPrompt = buildAiSystemInstruction(undefined, {
      isCasualGreeting: true,
      socraticMode: true,
    });
    assert.doesNotMatch(greetingPrompt, /MODE SOCRATIC LEARNING/);
  });

  test("3. Opt-in Weekly Goal Check-In tervalidasi dan tidak membocorkan menit fokus atau FocusSession.note", () => {
    const valid = workspaceGoalCheckInSchema.safeParse({
      workspaceId: "11111111-1111-4111-8111-111111111111",
      weekStartKey: "2026-12-14",
      goalText: "Menyelesaikan 20 kartu FSRS Algoritma minggu ini",
      status: "IN_PROGRESS",
    });
    assert.equal(valid.success, true);

    const tooShort = workspaceGoalCheckInSchema.safeParse({
      workspaceId: "11111111-1111-4111-8111-111111111111",
      weekStartKey: "2026-12-14",
      goalText: "abc",
      status: "PLANNED",
    });
    assert.equal(tooShort.success, false);

    const safe = sanitizeGoalCheckInRow(
      {
        id: "chk-1",
        workspaceId: "ws-1",
        profileId: "user-a",
        weekStartKey: "2026-12-14",
        goalText: "  Selesaikan latihan soal  ",
        status: "COMPLETED",
        updatedAt: new Date("2026-12-14T10:00:00Z"),
        profile: { name: "Damar" },
      },
      "user-a"
    );
    assert.equal(safe.isMine, true);
    assert.equal(safe.memberName, "Damar");
    assert.equal(safe.goalText, "Selesaikan latihan soal");
    assert.equal("totalStudyMinutes" in safe, false);
    assert.equal("note" in safe, false);
  });

  test("4. Tiga modul eksperimen terdaftar di DEFAULT_FEATURE_FLAGS dengan defaultEnabled=false", () => {
    const keys = ["exp_knowledge_links", "exp_adaptive_planner", "exp_readiness_checkin"];
    for (const key of keys) {
      const spec = DEFAULT_FEATURE_FLAGS.find((f) => f.key === key);
      assert.ok(spec, `Flag ${key} wajib terdaftar`);
      assert.equal(spec.defaultEnabled, false, `Flag eksperimen ${key} wajib default OFF`);
    }
  });

  test("5. Engine eksperimen Knowledge Map, Adaptive Planner, dan Readiness Check-In deterministik & non-medis", () => {
    const map = buildLightweightKnowledgeMap({
      documents: [
        { id: "d1", title: "Algoritma" },
        { id: "d2", title: "Graf" },
        { id: "d3", title: "Catatan Orphan" },
      ],
      docLinks: [
        { sourceDocId: "d1", targetDocId: "d2" },
        { sourceDocId: "d1", targetDocId: "d1" }, // self-loop diabaikan
      ],
      termLinks: [{ documentId: "d1", termId: "t1" }],
    });
    assert.equal(map.totalDocLinks, 1);
    assert.equal(map.totalTermLinks, 1);
    assert.equal(map.topHubNodes[0].id, "d1");
    assert.equal(map.orphanDocuments.length, 1);
    assert.equal(map.orphanDocuments[0].id, "d3");

    const now = new Date("2026-12-14T08:00:00Z");
    const plan = buildAdaptiveStudyPlanSuggestions({
      tasks: [
        {
          id: "t-low",
          title: "Tugas Santai",
          priority: "LOW",
          deadlineIso: "2026-12-25T10:00:00Z",
        },
        {
          id: "t-urgent",
          title: "UTS Besok",
          priority: "URGENT",
          deadlineIso: "2026-12-15T10:00:00Z",
        },
      ],
      historicalDailyAvgMinutes: 60,
      now,
    });
    assert.equal(plan.suggestions[0].taskId, "t-urgent");
    assert.equal(plan.suggestions[0].urgencyTag, "MENDESAK");
    assert.equal(plan.isWorkloadOverloaded, true);
    assert.ok(plan.overloadAdvice);

    const lowReady = evaluateStudyReadinessCheckIn(1);
    const highReady = evaluateStudyReadinessCheckIn(5);
    assert.equal(lowReady.recommendedMode, "BREATHING_FIRST");
    assert.equal(highReady.recommendedMode, "FLOWTIME");
    assert.equal(lowReady.nonMedicalNotice, READINESS_NON_MEDICAL_NOTICE);
  });

  test("6. Audit SQL migrasi Fase 2: wajib ENABLE ROW LEVEL SECURITY tanpa policy permisif", () => {
    const sql = fs.readFileSync(
      path.join(ROOT, "prisma/migrations/20261214100000_fase2_social_checkins/migration.sql"),
      "utf8"
    );
    assert.match(sql, /ALTER TABLE "workspace_goal_checkins" ENABLE ROW LEVEL SECURITY;/);
    assert.doesNotMatch(sql, /USING\s*\(\s*true\s*\)/i);
  });
});
