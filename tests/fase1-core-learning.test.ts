import { describe, test } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import {
  computeFsrsRetrievability,
  computeKnowledgeMasterySummary,
  normalizeFsrsCard,
  previewFsrsIntervals,
  scheduleFsrsReview,
} from "../src/lib/glossary/fsrs";
import { CreateGlossaryTermSchema } from "../src/lib/glossary/glossary-logic";
import {
  extractInstantRecallItemsFromDoc,
  parseAiExtractedRecallCards,
} from "../src/lib/knowledge/note-recall";
import {
  computeFlowtimeBreakRecommendation,
  deriveStatus,
  getFocusClock,
  parsePersistedBreakState,
} from "../src/lib/focus/session-logic";
import { evaluatePersonalStorageQuota } from "../src/lib/storage/personal-material-logic";
import {
  calculateGraceRoutineConsistency,
  simulateRoutinePlan,
} from "../src/lib/routines/routine-logic";
import { LIMITS } from "../src/lib/limits";

const ROOT = process.cwd();

describe("Fase 1: FSRS, Flowtime/Break Persistence, Solo Material 25 MB, Routine Guard & RLS", () => {
  test("1. FSRS-4.5 scheduling menghasilkan interval monotonik (Again < Hard <= Good < Easy) dan menurunkan stabilitas saat lapse", () => {
    const now = new Date("2026-12-14T08:00:00Z");
    const newCard = {};

    const again = scheduleFsrsReview(newCard, 1, now);
    const hard = scheduleFsrsReview(newCard, 2, now);
    const good = scheduleFsrsReview(newCard, 3, now);
    const easy = scheduleFsrsReview(newCard, 4, now);

    assert.equal(again.fsrsState, "LEARNING");
    assert.equal(again.fsrsReps, 1);
    assert.equal(good.fsrsState, "REVIEW");
    assert.ok(again.nextReviewAt.getTime() < hard.nextReviewAt.getTime());
    assert.ok(hard.nextReviewAt.getTime() <= good.nextReviewAt.getTime());
    assert.ok(good.nextReviewAt.getTime() < easy.nextReviewAt.getTime());

    // Review berikutnya setelah 5 hari dengan rating Good meningkatkan stabilitas
    const day5 = new Date(now.getTime() + 5 * 86_400_000);
    const nextGood = scheduleFsrsReview(good, 3, day5);
    assert.ok(nextGood.fsrsStability > good.fsrsStability);
    assert.equal(nextGood.fsrsReps, 2);

    // Lupa (Again) saat REVIEW memicu RELEARNING, menaikkan lapses, dan memangkas stabilitas
    const forgotten = scheduleFsrsReview(nextGood, 1, new Date(day5.getTime() + 10 * 86_400_000));
    assert.equal(forgotten.fsrsState, "RELEARNING");
    assert.equal(forgotten.fsrsLapses, 1);
    assert.ok(forgotten.fsrsStability <= nextGood.fsrsStability);

    const previews = previewFsrsIntervals(nextGood, day5);
    assert.ok(previews[1].length > 0 && previews[4].length > 0);
  });

  test("2. Migrasi Leitner lama & Knowledge Mastery Tracking berbasis retrievability nyata", () => {
    const now = new Date("2026-12-14T08:00:00Z");
    const migrated = normalizeFsrsCard({ box: 3 });
    assert.equal(migrated.state, "REVIEW");
    assert.ok(migrated.stability >= 6);

    const rNow = computeFsrsRetrievability(15, 0);
    const rLater = computeFsrsRetrievability(15, 15);
    assert.equal(rNow, 1);
    assert.ok(rLater > 0.85 && rLater < 0.95);

    const summary = computeKnowledgeMasterySummary(
      [
        {
          fsrsState: "REVIEW",
          fsrsStability: 24,
          fsrsDifficulty: 4,
          fsrsReps: 4,
          fsrsLastReviewAt: new Date(now.getTime() - 2 * 86_400_000),
          nextReviewAt: new Date(now.getTime() + 20 * 86_400_000),
        },
        {
          fsrsState: "NEW",
          fsrsStability: 0,
          fsrsReps: 0,
          nextReviewAt: null,
        },
      ],
      now
    );
    assert.equal(summary.totalCards, 2);
    assert.equal(summary.reviewedCards, 1);
    assert.equal(summary.dueCount, 1);
    assert.equal(summary.masteredCount, 1);
    assert.equal(summary.masteryPercent, 50);
    assert.ok(summary.avgRetrievabilityPercent >= 90);
  });

  test("3. Flowtime mode bekerja bebas batas di getFocusClock & memberi saran jeda proporsional WB-07", () => {
    const startMs = Date.parse("2026-12-14T08:00:00Z");
    const clock = getFocusClock(
      {
        mode: "FLOWTIME",
        status: "RUNNING",
        accumulatedSec: 1800,
        plannedSec: 1500,
        lastResumedAt: startMs,
      },
      startMs + 600_000
    );
    assert.equal(clock.focusSec, 2400); // Tidak dibatasi plannedSec 1500
    assert.equal(clock.remainingSec, 0);
    assert.equal(clock.phase, "RUNNING");
    assert.equal(deriveStatus(2400, 1500, "FLOWTIME"), "COMPLETED");

    assert.equal(computeFlowtimeBreakRecommendation(15 * 60).recommendedBreakMin, 5);
    assert.equal(computeFlowtimeBreakRecommendation(35 * 60).recommendedBreakMin, 8);
    assert.equal(computeFlowtimeBreakRecommendation(65 * 60).recommendedBreakMin, 12);
    const longRec = computeFlowtimeBreakRecommendation(95 * 60);
    assert.equal(longRec.recommendedBreakMin, 18);
    assert.equal(longRec.breakType, "LONG_BREAK");
  });

  test("4. parsePersistedBreakState memulihkan break valid dan menolak payload rusak / kedaluwarsa", () => {
    const nowMs = Date.parse("2026-12-14T08:00:00Z");
    const validRaw = JSON.stringify({
      type: "SHORT_BREAK",
      plannedSec: 300,
      accumulatedSec: 60,
      lastResumedAt: nowMs - 30_000,
      status: "RUNNING",
    });
    const parsed = parsePersistedBreakState(validRaw, nowMs);
    assert.ok(parsed);
    assert.equal(parsed.type, "SHORT_BREAK");
    assert.equal(parsed.plannedSec, 300);

    // Payload rusak atau status COMPLETED tidak dipulihkan
    assert.equal(parsePersistedBreakState("{invalid-json", nowMs), null);
    assert.equal(
      parsePersistedBreakState(JSON.stringify({ type: "NONE", status: "COMPLETED" }), nowMs),
      null
    );

    // Break yang sudah lewat > 2 jam dianggap kedaluwarsa
    const staleRaw = JSON.stringify({
      type: "SHORT_BREAK",
      plannedSec: 300,
      accumulatedSec: 0,
      lastResumedAt: nowMs - 3 * 3600_000,
      status: "RUNNING",
    });
    assert.equal(parsePersistedBreakState(staleRaw, nowMs), null);
  });

  test("5. Kuota solo Material (workspaceId = null) menegakkan batas 25 MB/user & 10 MB/berkas", () => {
    assert.equal(LIMITS.PERSONAL_STORAGE_MAX_BYTES, 25 * 1024 * 1024);

    const ok = evaluatePersonalStorageQuota({
      currentUsedBytes: 10 * 1024 * 1024,
      incomingBytes: 5 * 1024 * 1024,
    });
    assert.equal(ok.allowed, true);
    assert.equal(ok.remainingBytes, 10 * 1024 * 1024);

    const overFile = evaluatePersonalStorageQuota({
      currentUsedBytes: 0,
      incomingBytes: 11 * 1024 * 1024,
    });
    assert.equal(overFile.allowed, false);

    const overTotal = evaluatePersonalStorageQuota({
      currentUsedBytes: 22 * 1024 * 1024,
      incomingBytes: 4 * 1024 * 1024,
    });
    assert.equal(overTotal.allowed, false);

    const demoBypass = evaluatePersonalStorageQuota({
      currentUsedBytes: 24 * 1024 * 1024,
      incomingBytes: 4 * 1024 * 1024,
      bypassQuota: true,
    });
    assert.equal(demoBypass.allowed, true);
  });

  test("6. Routine habit overload guard (> 5 kebiasaan) & grace-day consistency bekerja", () => {
    const sixHabits = Array.from({ length: 6 }, (_, i) => ({
      timeBlock: "MORNING" as const,
      startMinute: 420 + i * 20,
      durationMin: 15,
      title: `Habit ${i + 1}`,
      area: "DISCIPLINE" as const,
      linkedModule: "NONE" as const,
      isEssential: i < 2,
    }));
    const sim = simulateRoutinePlan(sixHabits, []);
    assert.ok(sim.habitOverloadWarning);
    assert.equal(sim.overloadWarning, null);

    const grace = calculateGraceRoutineConsistency({
      completedDaysInWeek: 4,
      targetDaysPerWeek: 5,
      allowedGraceDays: 1,
    });
    assert.equal(grace.graceDaysUsed, 1);
    assert.equal(grace.effectiveConsistencyPercent, 100);
    assert.equal(grace.isGoalMet, true);
  });

  test("7. Audit SQL migrasi Fase 1: wajib ENABLE ROW LEVEL SECURITY tanpa USING (true)", () => {
    const migrationSql = fs.readFileSync(
      path.join(ROOT, "prisma/migrations/20261214000000_fase1_core_learning/migration.sql"),
      "utf8"
    );
    assert.match(migrationSql, /ALTER TABLE "weekly_learning_reviews" ENABLE ROW LEVEL SECURITY;/);
    assert.doesNotMatch(migrationSql, /USING\s*\(\s*true\s*\)/i);
    assert.match(migrationSql, /ALTER TABLE "materials" ALTER COLUMN "workspaceId" DROP NOT NULL;/);
  });

  test("8. CreateGlossaryTermSchema menerima documentId UUID opsional untuk penautan kartu recall langsung dari catatan", () => {
    const validWithDoc = CreateGlossaryTermSchema.safeParse({
      term: "Retrieval Practice",
      shortDefinition: "Melatih ingatan secara aktif tanpa melihat catatan.",
      body: "Proses menarik kembali informasi dari memori jangka panjang untuk memperkuat jejak retensi.",
      documentId: "550e8400-e29b-41d4-a716-446655440000",
    });
    assert.equal(validWithDoc.success, true);

    const validWithoutDoc = CreateGlossaryTermSchema.safeParse({
      term: "Spacing Effect",
      shortDefinition: "Jeda antar sesi belajar meningkatkan retensi jangka panjang.",
      body: "Menyebar latihan dalam beberapa sesi jauh lebih efektif daripada sistem kebut semalam.",
    });
    assert.equal(validWithoutDoc.success, true);

    const invalidDocId = CreateGlossaryTermSchema.safeParse({
      term: "Bad Link",
      body: "Isi valid tetapi documentId bukan UUID.",
      documentId: "not-a-uuid",
    });
    assert.equal(invalidDocId.success, false);
  });

  test("9. extractInstantRecallItemsFromDoc mengekstrak soal dari Heading, pola Definisi, dan fallback Paragraf", () => {
    const headingDoc = {
      type: "doc",
      content: [
        { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Hedges' g vs Cohen's d" }] },
        {
          type: "paragraph",
          content: [
            {
              type: "text",
              text: "Hedges' g memberi koreksi bias sampel kecil dibandingkan Cohen's d.",
            },
          ],
        },
        { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Metakognisi" }] },
        {
          type: "paragraph",
          content: [{ type: "text", text: "Kesadaran dan regulasi atas proses belajar diri sendiri." }],
        },
      ],
    };
    const hItems = extractInstantRecallItemsFromDoc(headingDoc, "Istilah Ilmiah");
    assert.equal(hItems.length, 2);
    assert.equal(hItems[0].cueType, "heading");
    assert.equal(hItems[0].prompt, "Hedges' g vs Cohen's d");

    const defDoc = {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            {
              type: "text",
              text: "Desirable Difficulty: Kesulitan terukur yang meningkatkan retensi jangka panjang.",
            },
          ],
        },
      ],
    };
    const dItems = extractInstantRecallItemsFromDoc(defDoc, "Ringkasan");
    assert.equal(dItems.length, 1);
    assert.equal(dItems[0].cueType, "definition");
    assert.equal(dItems[0].prompt, "Desirable Difficulty");

    const plainDoc = {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            {
              type: "text",
              text: "Proses konsolidasi memori terjadi paling kuat saat tidur dalam setelah sesi belajar aktif.",
            },
          ],
        },
      ],
    };
    const pItems = extractInstantRecallItemsFromDoc(plainDoc, "Memori");
    assert.equal(pItems.length, 1);
    assert.equal(pItems[0].cueType, "paragraph");
  });

  test("10. parseAiExtractedRecallCards memparsing JSON ber-fence Markdown dan menghapus duplikat", () => {
    const raw = [
      "Berikut kartu recall:",
      "```json",
      JSON.stringify([
        {
          term: "Spacing Effect",
          shortDefinition: "Menyebar latihan meningkatkan retensi.",
          body: "Latihan terdistribusi mengungguli belajar maraton dalam retensi jangka panjang.",
          tags: ["memori", "belajar"],
        },
        {
          term: "spacing effect",
          shortDefinition: "Duplikat harus diabaikan",
          body: "Duplikat",
          tags: [],
        },
        {
          term: "Retrieval Practice",
          body: "Menarik informasi dari ingatan memperkuat jalur memori lebih baik daripada membaca ulang.",
          tags: ["FSRS"],
        },
      ]),
      "```",
    ].join("\n");

    const parsed = parseAiExtractedRecallCards(raw, 5);
    assert.equal(parsed.length, 2);
    assert.equal(parsed[0].term, "Spacing Effect");
    assert.equal(parsed[1].term, "Retrieval Practice");
    assert.ok(parsed[1].shortDefinition.length > 0);
    assert.deepEqual(parsed[1].tags, ["fsrs"]);
  });
});
