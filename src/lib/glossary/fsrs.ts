/**
 * Free Spaced Repetition Scheduler (FSRS-4.5) pure scheduling & mastery engine.
 * Mendukung migrasi halus dari kotak Leitner lama (box 1..5) tanpa kehilangan riwayat.
 */

export type FsrsState = "NEW" | "LEARNING" | "REVIEW" | "RELEARNING";
export type FsrsRating = 1 | 2 | 3 | 4; // 1=Again, 2=Hard, 3=Good, 4=Easy

export const FSRS_RATING_LABELS: Record<
  FsrsRating,
  { key: "AGAIN" | "HARD" | "GOOD" | "EASY"; label: string; hint: string }
> = {
  1: { key: "AGAIN", label: "Ulangi", hint: "Lupa / perlu diulang segera" },
  2: { key: "HARD", label: "Sulit", hint: "Ingat tapi butuh usaha keras" },
  3: { key: "GOOD", label: "Baik", hint: "Ingat dengan tepat" },
  4: { key: "EASY", label: "Mudah", hint: "Sangat lancar & cepat" },
};

// Standard FSRS-4.5 default weights (w0..w18)
const W = [
  0.4072, 1.1829, 3.1262, 15.4722, // w0-w3: initial stability for Again/Hard/Good/Easy
  7.2102, 0.5316, 1.0651, 0.0234, // w4-w7: initial & mean-reversion difficulty
  1.616, 0.1544, 1.0824, // w8-w10: recall stability growth
  1.9813, 0.0953, 0.2975, 2.2042, // w11-w14: forget stability
  0.2407, 2.9466, // w15: hard penalty, w16: easy bonus
  0.5034, 0.6567, // w17-w18: short-term stability
] as const;

const FSRS_DECAY = -0.5;
const FSRS_FACTOR = 19 / 81;
const REQUEST_RETENTION = 0.9;
const MAX_INTERVAL_DAYS = 3650;

export interface FsrsCardStateInput {
  fsrsStability?: number | null;
  fsrsDifficulty?: number | null;
  fsrsElapsedDays?: number | null;
  fsrsScheduledDays?: number | null;
  fsrsReps?: number | null;
  fsrsLapses?: number | null;
  fsrsState?: FsrsState | null;
  fsrsLastReviewAt?: Date | string | null;
  nextReviewAt?: Date | string | null;
  box?: number | null;
}

export interface FsrsScheduledResult {
  fsrsStability: number;
  fsrsDifficulty: number;
  fsrsElapsedDays: number;
  fsrsScheduledDays: number;
  fsrsReps: number;
  fsrsLapses: number;
  fsrsState: FsrsState;
  fsrsLastReviewAt: Date;
  nextReviewAt: Date;
  derivedLeitnerBox: number;
  retrievabilityBefore: number;
}

export interface KnowledgeMasterySummary {
  totalCards: number;
  reviewedCards: number;
  dueCount: number;
  masteredCount: number;
  avgRetrievabilityPercent: number;
  masteryPercent: number;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function toDateOrNull(val: Date | string | null | undefined): Date | null {
  if (!val) return null;
  const d = val instanceof Date ? val : new Date(val);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * Menghitung probabilitas ingatan aktif (Retrievability 0..1) berdasarkan stabilitas S (hari)
 * dan hari yang telah berlalu t.
 */
export function computeFsrsRetrievability(stabilityDays: number, elapsedDays: number): number {
  if (!Number.isFinite(stabilityDays) || stabilityDays <= 0) return 0;
  const safeElapsed = Math.max(0, elapsedDays);
  const r = Math.pow(1 + (FSRS_FACTOR * safeElapsed) / stabilityDays, FSRS_DECAY);
  return clamp(r, 0, 1);
}

/**
 * Mengonversi stabilitas FSRS (hari) ke kotak Leitner 1..5 untuk kompatibilitas mundur.
 */
export function deriveLeitnerBoxFromStability(stabilityDays: number, state: FsrsState): number {
  if (state === "NEW" || state === "RELEARNING" || stabilityDays < 1) return 1;
  if (stabilityDays < 4) return 2;
  if (stabilityDays < 12) return 3;
  if (stabilityDays < 30) return 4;
  return 5;
}

function initialStability(rating: FsrsRating): number {
  return Math.max(0.1, W[rating - 1]);
}

function initialDifficulty(rating: FsrsRating): number {
  const d = W[4] - Math.exp(W[5] * (rating - 1)) + 1;
  return clamp(d, 1, 10);
}

function nextDifficulty(currentD: number, rating: FsrsRating): number {
  const d0Easy = initialDifficulty(4);
  const delta = -W[6] * (rating - 3);
  const damped = currentD + delta * ((10 - currentD) / 9);
  const meanReverted = W[7] * d0Easy + (1 - W[7]) * damped;
  return clamp(meanReverted, 1, 10);
}

function nextRecallStability(
  d: number,
  s: number,
  r: number,
  rating: 2 | 3 | 4
): number {
  const hardPenalty = rating === 2 ? W[15] : 1;
  const easyBonus = rating === 4 ? W[16] : 1;
  const growth =
    Math.exp(W[8]) *
    (11 - d) *
    Math.pow(Math.max(0.1, s), -W[9]) *
    (Math.exp((1 - r) * W[10]) - 1) *
    hardPenalty *
    easyBonus;
  return Math.max(0.1, s * (1 + growth));
}

function nextForgetStability(d: number, s: number, r: number): number {
  const nextS =
    W[11] *
    Math.pow(d, -W[12]) *
    (Math.pow(Math.max(0.1, s) + 1, W[13]) - 1) *
    Math.exp((1 - r) * W[14]);
  return Math.max(0.1, Math.min(s, nextS));
}

function intervalDaysFromStability(stabilityDays: number, retention = REQUEST_RETENTION): number {
  const raw =
    (stabilityDays / FSRS_FACTOR) * (Math.pow(retention, 1 / FSRS_DECAY) - 1);
  return clamp(Math.round(raw), 1, MAX_INTERVAL_DAYS);
}

/**
 * Menginisialisasi snapshot kartu FSRS (memigrasi halus kartu Leitner lama jika belum pernah dinilai FSRS).
 */
export function normalizeFsrsCard(card: FsrsCardStateInput): {
  stability: number;
  difficulty: number;
  reps: number;
  lapses: number;
  state: FsrsState;
  lastReviewAt: Date | null;
} {
  const reps = Math.max(0, Math.round(card.fsrsReps ?? 0));
  const stability = Math.max(0, Number(card.fsrsStability ?? 0));
  const difficulty = Number(card.fsrsDifficulty ?? 0);
  const state = card.fsrsState ?? "NEW";
  const lastReviewAt = toDateOrNull(card.fsrsLastReviewAt);

  if (reps === 0 && stability === 0) {
    // Legacy Leitner migration fallback: box > 1 maps to modest initial stability
    const legacyBox = clamp(Math.round(card.box ?? 1), 1, 5);
    if (legacyBox > 1) {
      const legacyStabilities = [0, 0.5, 2, 6, 14, 30];
      return {
        stability: legacyStabilities[legacyBox],
        difficulty: 5.5,
        reps: legacyBox - 1,
        lapses: 0,
        state: "REVIEW",
        lastReviewAt,
      };
    }
    return {
      stability: 0,
      difficulty: 0,
      reps: 0,
      lapses: 0,
      state: "NEW",
      lastReviewAt: null,
    };
  }

  return {
    stability: Math.max(0.1, stability),
    difficulty: clamp(difficulty || 5, 1, 10),
    reps,
    lapses: Math.max(0, Math.round(card.fsrsLapses ?? 0)),
    state,
    lastReviewAt,
  };
}

/**
 * Menjadwalkan review FSRS berikutnya untuk 1 kartu berdasarkan rating Active Recall (1..4).
 */
export function scheduleFsrsReview(
  card: FsrsCardStateInput,
  rating: FsrsRating,
  now: Date = new Date()
): FsrsScheduledResult {
  const norm = normalizeFsrsCard(card);
  const nowMs = now.getTime();
  const elapsedDays = norm.lastReviewAt
    ? Math.max(0, Math.floor((nowMs - norm.lastReviewAt.getTime()) / 86_400_000))
    : 0;

  let nextS: number;
  let nextD: number;
  let nextState: FsrsState;
  let nextLapses = norm.lapses;
  let scheduledDays: number;
  let nextReviewAt: Date;
  let retrievabilityBefore = 0;

  if (norm.state === "NEW" || norm.reps === 0) {
    nextS = initialStability(rating);
    nextD = initialDifficulty(rating);
    if (rating === 1) {
      nextState = "LEARNING";
      scheduledDays = 0;
      nextReviewAt = new Date(nowMs + 10 * 60_000); // 10 minutes intraday re-check
    } else if (rating === 2) {
      nextState = "LEARNING";
      scheduledDays = 1;
      nextReviewAt = new Date(nowMs + 12 * 60 * 60_000); // 12 hours
    } else {
      nextState = "REVIEW";
      scheduledDays = intervalDaysFromStability(nextS);
      nextReviewAt = new Date(nowMs + scheduledDays * 86_400_000);
    }
  } else {
    retrievabilityBefore = computeFsrsRetrievability(norm.stability, elapsedDays);
    nextD = nextDifficulty(norm.difficulty, rating);

    if (rating === 1) {
      nextLapses += 1;
      nextS = nextForgetStability(nextD, norm.stability, retrievabilityBefore);
      nextState = "RELEARNING";
      scheduledDays = 0;
      nextReviewAt = new Date(nowMs + 10 * 60_000); // 10 minutes
    } else {
      nextS = nextRecallStability(nextD, norm.stability, retrievabilityBefore, rating);
      nextState = "REVIEW";
      scheduledDays = intervalDaysFromStability(nextS);
      // Guarantee monotonic spacing: Hard <= Good <= Easy
      if (rating === 2) {
        scheduledDays = Math.max(1, Math.min(scheduledDays, Math.max(1, Math.round(norm.stability * 1.2))));
      } else if (rating === 4) {
        const goodS = nextRecallStability(nextD, norm.stability, retrievabilityBefore, 3);
        const goodDays = intervalDaysFromStability(goodS);
        scheduledDays = Math.max(goodDays + 1, scheduledDays);
      }
      nextReviewAt = new Date(nowMs + scheduledDays * 86_400_000);
    }
  }

  return {
    fsrsStability: Number(nextS.toFixed(4)),
    fsrsDifficulty: Number(nextD.toFixed(4)),
    fsrsElapsedDays: elapsedDays,
    fsrsScheduledDays: scheduledDays,
    fsrsReps: norm.reps + 1,
    fsrsLapses: nextLapses,
    fsrsState: nextState,
    fsrsLastReviewAt: now,
    nextReviewAt,
    derivedLeitnerBox: deriveLeitnerBoxFromStability(nextS, nextState),
    retrievabilityBefore: Number(retrievabilityBefore.toFixed(4)),
  };
}

export function formatFsrsIntervalLabel(nextReviewAt: Date, now: Date = new Date()): string {
  const diffMin = Math.max(1, Math.round((nextReviewAt.getTime() - now.getTime()) / 60_000));
  if (diffMin < 60) return `${diffMin} mnt`;
  const diffHours = Math.round(diffMin / 60);
  if (diffHours < 24) return `${diffHours} jam`;
  const diffDays = Math.max(1, Math.round(diffMin / 1440));
  if (diffDays < 30) return `${diffDays} hari`;
  const diffMonths = Math.round(diffDays / 30);
  if (diffMonths < 12) return `${diffMonths} bln`;
  return `${(diffDays / 365).toFixed(1)} thn`;
}

export function previewFsrsIntervals(
  card: FsrsCardStateInput,
  now: Date = new Date()
): Record<FsrsRating, string> {
  return {
    1: formatFsrsIntervalLabel(scheduleFsrsReview(card, 1, now).nextReviewAt, now),
    2: formatFsrsIntervalLabel(scheduleFsrsReview(card, 2, now).nextReviewAt, now),
    3: formatFsrsIntervalLabel(scheduleFsrsReview(card, 3, now).nextReviewAt, now),
    4: formatFsrsIntervalLabel(scheduleFsrsReview(card, 4, now).nextReviewAt, now),
  };
}

/**
 * Menghitung ringkasan Knowledge Mastery Tracking (LM-12) dari stabilitas & retrievability FSRS nyata.
 */
export function computeKnowledgeMasterySummary(
  cards: FsrsCardStateInput[],
  now: Date = new Date()
): KnowledgeMasterySummary {
  const totalCards = cards.length;
  if (totalCards === 0) {
    return {
      totalCards: 0,
      reviewedCards: 0,
      dueCount: 0,
      masteredCount: 0,
      avgRetrievabilityPercent: 0,
      masteryPercent: 0,
    };
  }

  const nowMs = now.getTime();
  let reviewedCards = 0;
  let dueCount = 0;
  let masteredCount = 0;
  let retrievabilitySum = 0;

  for (const card of cards) {
    const norm = normalizeFsrsCard(card);
    const dueDate = toDateOrNull(card.nextReviewAt);
    const isDue = norm.state === "NEW" || !dueDate || dueDate.getTime() <= nowMs;
    if (isDue) {
      dueCount += 1;
    }

    if (norm.reps > 0 && norm.stability > 0) {
      reviewedCards += 1;
      const elapsedDays = norm.lastReviewAt
        ? Math.max(0, (nowMs - norm.lastReviewAt.getTime()) / 86_400_000)
        : 0;
      const r = computeFsrsRetrievability(norm.stability, elapsedDays);
      retrievabilitySum += r;
      if (norm.stability >= 14 && r >= 0.85 && norm.state === "REVIEW") {
        masteredCount += 1;
      }
    }
  }

  const avgRetrievabilityPercent =
    reviewedCards > 0 ? Math.round((retrievabilitySum / reviewedCards) * 100) : 0;
  const masteryPercent = Math.round((masteredCount / totalCards) * 100);

  return {
    totalCards,
    reviewedCards,
    dueCount,
    masteredCount,
    avgRetrievabilityPercent,
    masteryPercent,
  };
}
