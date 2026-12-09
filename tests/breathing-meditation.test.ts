import { test, describe } from "node:test";
import assert from "node:assert";
import * as fs from "node:fs";
import * as path from "node:path";
import {
  BREATHING_PRESET_MAP,
  buildBreathingCycleSegments,
  computeBreathingFrame,
  interpolateBoxPerimeterPoint,
  isMoodImproved,
  normalizeBreathingTiming,
  summarizeBreathingSessions,
} from "../src/lib/focus/breathing-logic";
import {
  AMBIENT_SOUND_PRESETS,
  AMBIENT_SOUND_PRESET_MAP,
  isValidAmbientSoundKind,
} from "../src/lib/focus/ambient-presets";
import { buildAiSystemInstruction } from "../src/lib/analytics/ai-persona";

describe("Box Breathing Meditation Engine & Ecosystem Integration", () => {
  test("1. Klasik 4-4-4-4 menelusuri 4 sisi kotak searah jarum jam dengan transisi fase akurat", () => {
    const timing = BREATHING_PRESET_MAP.BOX_4444;

    const f0 = computeBreathingFrame({ timing, elapsedMs: 0, targetTotalSec: 120 });
    assert.strictEqual(f0.phase, "INHALE");
    assert.strictEqual(f0.phaseRemainingSec, 4);
    assert.deepStrictEqual(f0.dotPosition, { x: 0, y: 0 });
    assert.strictEqual(f0.completedCycles, 0);

    const fInhaleMid = computeBreathingFrame({ timing, elapsedMs: 2000, targetTotalSec: 120 });
    assert.strictEqual(fInhaleMid.phase, "INHALE");
    assert.strictEqual(fInhaleMid.dotPosition.x, 50);
    assert.strictEqual(fInhaleMid.dotPosition.y, 0);

    const fHoldInMid = computeBreathingFrame({ timing, elapsedMs: 6000, targetTotalSec: 120 });
    assert.strictEqual(fHoldInMid.phase, "HOLD_IN");
    assert.strictEqual(fHoldInMid.dotPosition.x, 100);
    assert.strictEqual(fHoldInMid.dotPosition.y, 50);

    const fExhaleMid = computeBreathingFrame({ timing, elapsedMs: 10000, targetTotalSec: 120 });
    assert.strictEqual(fExhaleMid.phase, "EXHALE");
    assert.strictEqual(fExhaleMid.dotPosition.x, 50);
    assert.strictEqual(fExhaleMid.dotPosition.y, 100);

    const fHoldOutMid = computeBreathingFrame({ timing, elapsedMs: 14000, targetTotalSec: 120 });
    assert.strictEqual(fHoldOutMid.phase, "HOLD_OUT");
    assert.strictEqual(fHoldOutMid.dotPosition.x, 0);
    assert.strictEqual(fHoldOutMid.dotPosition.y, 50);

    const fWrap = computeBreathingFrame({ timing, elapsedMs: 16000, targetTotalSec: 120 });
    assert.strictEqual(fWrap.completedCycles, 1);
    assert.strictEqual(fWrap.currentCycleNumber, 2);
    assert.strictEqual(fWrap.phase, "INHALE");
    assert.deepStrictEqual(fWrap.dotPosition, { x: 0, y: 0 });
  });

  test("2. Pola 4-7-8 melewati fase HOLD_OUT = 0 detik tanpa melompat di keliling kotak", () => {
    const timing = BREATHING_PRESET_MAP.RELAX_478;
    const segments = buildBreathingCycleSegments(timing);
    assert.strictEqual(segments.length, 3);
    assert.strictEqual(segments[2].phase, "EXHALE");
    assert.strictEqual(segments[2].perimeterStart, 0.5);
    assert.strictEqual(segments[2].perimeterEnd, 1);

    // Detik ke-15 berada di pertengahan fase EXHALE (mulai t=11s selama 8s -> 50% fase = perimeter 0.75 = (0,100))
    const midExhale = computeBreathingFrame({ timing, elapsedMs: 15000, targetTotalSec: 190 });
    assert.strictEqual(midExhale.phase, "EXHALE");
    assert.strictEqual(Math.round(midExhale.dotPosition.x), 0);
    assert.strictEqual(Math.round(midExhale.dotPosition.y), 100);

    // Akhir siklus ke-1 pada 19 detik tepat kembali mulus ke sudut awal (0, 0)
    const endCycle = computeBreathingFrame({ timing, elapsedMs: 19000, targetTotalSec: 190 });
    assert.strictEqual(endCycle.completedCycles, 1);
    assert.deepStrictEqual(endCycle.dotPosition, { x: 0, y: 0 });
  });

  test("3. Target selesai, mode Bebas (0), dan batas clamp timing kustom bekerja aman", () => {
    const clamped = normalizeBreathingTiming({
      inhaleSec: -5,
      holdInSec: 99,
      exhaleSec: 1.2,
      holdOutSec: Number.NaN,
    });
    assert.deepStrictEqual(clamped, {
      inhaleSec: 2,
      holdInSec: 12,
      exhaleSec: 2,
      holdOutSec: 0,
    });

    const freeMode = computeBreathingFrame({
      timing: BREATHING_PRESET_MAP.BOX_4444,
      elapsedMs: 65000,
      targetTotalSec: 0,
    });
    assert.strictEqual(freeMode.remainingTotalSec, null);
    assert.strictEqual(freeMode.isTargetCompleted, false);

    const finished = computeBreathingFrame({
      timing: BREATHING_PRESET_MAP.BOX_4444,
      elapsedMs: 65000,
      targetTotalSec: 60,
    });
    assert.strictEqual(finished.isTargetCompleted, true);
    assert.strictEqual(finished.remainingTotalSec, 0);

    // Boundary keliling 0..1 tepat
    assert.deepStrictEqual(interpolateBoxPerimeterPoint(0.25), { x: 100, y: 0 });
    assert.deepStrictEqual(interpolateBoxPerimeterPoint(0.75), { x: 0, y: 100 });
  });

  test("4. summarizeBreathingSessions & isMoodImproved menghitung ringkasan analitik dengan akurat", () => {
    assert.strictEqual(isMoodImproved("TEGANG", "TENANG"), true);
    assert.strictEqual(isMoodImproved("TENANG", "LELAH"), false);
    assert.strictEqual(isMoodImproved(null, "TENANG"), false);

    const summary = summarizeBreathingSessions([
      {
        patternKey: "BOX_4444",
        cycles: 4,
        durationSec: 64,
        moodBefore: "TEGANG",
        moodAfter: "TENANG",
      },
      {
        patternKey: "BOX_4444",
        cycles: 8,
        durationSec: 128,
        moodBefore: "LELAH",
        moodAfter: "FOKUS",
      },
      {
        patternKey: "RELAX_478",
        cycles: 3,
        durationSec: 57,
        moodBefore: "BIASA",
        moodAfter: "BIASA",
      },
    ]);

    assert.strictEqual(summary.totalSessions, 3);
    assert.strictEqual(summary.totalSec, 249);
    assert.strictEqual(summary.totalMinutes, 4);
    assert.strictEqual(summary.totalCycles, 15);
    assert.strictEqual(summary.moodImprovedCount, 2);
    assert.strictEqual(summary.favoritePatternKey, "BOX_4444");
    assert.strictEqual(summary.lastMoodAfter, "TENANG");

    const emptySummary = summarizeBreathingSessions([]);
    assert.strictEqual(emptySummary.totalSessions, 0);
    assert.strictEqual(emptySummary.favoritePatternKey, null);
  });

  test("5. Instruksi AI mengenal jalur /app/breathing & seluruh modul ekosistem terhubung", () => {
    const coachPrompt = buildAiSystemInstruction();
    assert.ok(coachPrompt.includes("/app/breathing"));

    const expectedPaths = [
      "src/app/app/breathing/page.tsx",
      "src/components/breathing/BreathingPageClient.tsx",
      "src/components/focus/BoxBreathingStudio.tsx",
      "src/actions/breathing.ts",
      "prisma/migrations/20261208000000_init_orbit/migration.sql",
    ];
    for (const rel of expectedPaths) {
      assert.ok(fs.existsSync(path.join(process.cwd(), rel)), `${rel} harus ada`);
    }

    const sidebarSource = fs.readFileSync(
      path.join(process.cwd(), "src/components/layout/Sidebar.tsx"),
      "utf8"
    );
    const focusDisplaySource = fs.readFileSync(
      path.join(process.cwd(), "src/components/focus/FocusTimerDisplay.tsx"),
      "utf8"
    );
    const analyticsClientSource = fs.readFileSync(
      path.join(process.cwd(), "src/components/analytics/StudyAnalyticsClient.tsx"),
      "utf8"
    );

    assert.ok(sidebarSource.includes("/app/breathing"));
    assert.ok(focusDisplaySource.includes("POMODORO_BREAK"));
    assert.ok(analyticsClientSource.includes("breathingSummary"));
  });

  test("6. AMBIENT_SOUND_PRESETS menyediakan seluruh 7 suasana suara & visual Zen Mode lengkap", () => {
    const keys = AMBIENT_SOUND_PRESETS.map((p) => p.key);
    assert.deepStrictEqual(keys, [
      "NONE",
      "RAIN",
      "STORM",
      "DRONE",
      "NATURE",
      "WATERFALL",
      "OCEAN",
    ]);

    for (const preset of AMBIENT_SOUND_PRESETS) {
      assert.strictEqual(isValidAmbientSoundKind(preset.key), true);
      assert.ok(preset.zenGradientClass.length > 0);
      assert.strictEqual(AMBIENT_SOUND_PRESET_MAP[preset.key].key, preset.key);
    }

    assert.strictEqual(isValidAmbientSoundKind("INVALID"), false);
  });

  test("7. Pengaturan suara terpadu, background fullscreen Zen Mode, dan audio independen Pomodoro terhubung rapi", () => {
    const studioSource = fs.readFileSync(
      path.join(process.cwd(), "src/components/focus/BoxBreathingStudio.tsx"),
      "utf8"
    );
    const contextSource = fs.readFileSync(
      path.join(process.cwd(), "src/components/focus/FocusTimerContext.tsx"),
      "utf8"
    );
    const focusDisplaySource = fs.readFileSync(
      path.join(process.cwd(), "src/components/focus/FocusTimerDisplay.tsx"),
      "utf8"
    );
    const miniWidgetSource = fs.readFileSync(
      path.join(process.cwd(), "src/components/focus/MiniFocusFloatingWidget.tsx"),
      "utf8"
    );
    const zenBackdropSource = fs.readFileSync(
      path.join(process.cwd(), "src/components/focus/AmbientZenBackdrop.tsx"),
      "utf8"
    );

    assert.ok(studioSource.includes("AmbientSoundPopover"));
    assert.ok(studioSource.includes("AmbientZenBackdrop"));
    assert.ok(zenBackdropSource.includes("opacity-50"));
    assert.ok(zenBackdropSource.includes('ambientKind === "OCEAN"'));
    assert.ok(contextSource.includes("ambientSound"));
    assert.ok(contextSource.includes("setAmbientSound"));
    assert.ok(focusDisplaySource.includes("AmbientSoundPopover"));
    assert.ok(miniWidgetSource.includes("AmbientSoundPopover"));
  });
});
