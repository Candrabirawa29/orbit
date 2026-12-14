export type BreathingPatternKey =
  | "CYCLIC_SIGHING"
  | "SLOW_6BPM"
  | "BOX_4444"
  | "RESET_4242"
  | "RELAX_478"
  | "CUSTOM";
export type BreathPhase = "INHALE" | "HOLD_IN" | "EXHALE" | "HOLD_OUT";
export type BreathingSource = "STANDALONE" | "POMODORO_BREAK" | "PRE_FOCUS" | "AI_COACH";
export type BreathingMoodKey = "TEGANG" | "LELAH" | "BIASA" | "TENANG" | "FOKUS";

export const BREATHING_SAFETY_NOTICE =
  "Alat regulasi napas non-medis untuk relaksasi belajar. Hindari menahan napas terlalu lama bila Anda memiliki riwayat asma, gangguan panik, pusing, atau kondisi kardiovaskular — gunakan pola tanpa tahan napas (Cyclic Sighing / Slow 6 BPM) dan hentikan segera bila merasa tidak nyaman.";

export interface BreathingPatternConfig {
  key: BreathingPatternKey;
  label: string;
  shortLabel: string;
  badge: string;
  description: string;
  inhaleSec: number;
  holdInSec: number;
  exhaleSec: number;
  holdOutSec: number;
}

export const BREATHING_PRESETS: BreathingPatternConfig[] = [
  {
    key: "CYCLIC_SIGHING",
    label: "Cyclic Sighing (Tarik Ganda + Hembus Panjang)",
    shortLabel: "Cyclic Sigh (Aman)",
    badge: "Tanpa Tahan · Rekomendasi",
    description:
      "Tarik napas ganda lewat hidung lalu hembuskan panjang perlahan lewat mulut (tanpa menahan napas) untuk menurunkan ketegangan secara cepat.",
    inhaleSec: 4,
    holdInSec: 0,
    exhaleSec: 8,
    holdOutSec: 0,
  },
  {
    key: "SLOW_6BPM",
    label: "Pernapasan Lambat 6 BPM (4-0-6-0)",
    shortLabel: "Slow 6 BPM",
    badge: "Tanpa Tahan · HRV",
    description:
      "Ritme 6 napas per menit (tarik 4 detik, hembus 6 detik) tanpa menahan napas, nyaman untuk regulasi tenang sebelum belajar.",
    inhaleSec: 4,
    holdInSec: 0,
    exhaleSec: 6,
    holdOutSec: 0,
  },
  {
    key: "BOX_4444",
    label: "Box Breathing Klasik (4-4-4-4)",
    shortLabel: "Klasik 4-4-4-4",
    badge: "Fokus & Stabil",
    description: "Pola seimbang untuk menenangkan sistem saraf sebelum belajar atau saat pikiran penat.",
    inhaleSec: 4,
    holdInSec: 4,
    exhaleSec: 4,
    holdOutSec: 4,
  },
  {
    key: "RESET_4242",
    label: "Reset Cepat Pemula (4-2-4-2)",
    shortLabel: "Reset 4-2-4-2",
    badge: "Ringan",
    description: "Durasi tahan napas lebih singkat, nyaman untuk pemanasan cepat 1 menit.",
    inhaleSec: 4,
    holdInSec: 2,
    exhaleSec: 4,
    holdOutSec: 2,
  },
  {
    key: "RELAX_478",
    label: "Relaksasi Anti-Cemas (4-7-8)",
    shortLabel: "Relaks 4-7-8",
    badge: "Anti-Cemas",
    description: "Embusan napas panjang untuk meredakan cemas atau ketegangan setelah begadang tugas.",
    inhaleSec: 4,
    holdInSec: 7,
    exhaleSec: 8,
    holdOutSec: 0,
  },
  {
    key: "CUSTOM",
    label: "Pola Kustom",
    shortLabel: "Kustom",
    badge: "Bebas Atur",
    description: "Sesuaikan sendiri durasi tarik, tahan, dan hembuskan napas sesuai kenyamanan paru-paru.",
    inhaleSec: 5,
    holdInSec: 5,
    exhaleSec: 5,
    holdOutSec: 5,
  },
];

export const BREATHING_PRESET_MAP: Record<BreathingPatternKey, BreathingPatternConfig> = {
  CYCLIC_SIGHING: BREATHING_PRESETS[0],
  SLOW_6BPM: BREATHING_PRESETS[1],
  BOX_4444: BREATHING_PRESETS[2],
  RESET_4242: BREATHING_PRESETS[3],
  RELAX_478: BREATHING_PRESETS[4],
  CUSTOM: BREATHING_PRESETS[5],
};

export const BREATHING_TARGET_MINUTES_OPTIONS = [
  { minutes: 1, label: "1 Menit" },
  { minutes: 2, label: "2 Menit" },
  { minutes: 3, label: "3 Menit" },
  { minutes: 5, label: "5 Menit" },
  { minutes: 0, label: "Bebas" },
] as const;

export const BREATHING_MOODS: { key: BreathingMoodKey; label: string; score: number }[] = [
  { key: "TEGANG", label: "Tegang / Cemas", score: 1 },
  { key: "LELAH", label: "Lelah / Penat", score: 2 },
  { key: "BIASA", label: "Biasa Saja", score: 3 },
  { key: "TENANG", label: "Lebih Tenang", score: 4 },
  { key: "FOKUS", label: "Segar & Fokus", score: 5 },
];

export const BREATHING_MOOD_LABEL_MAP: Record<string, string> = Object.fromEntries(
  BREATHING_MOODS.map((m) => [m.key, m.label])
);

export function clampPhaseSec(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, Math.round(value)));
}

export function normalizeBreathingTiming(input: {
  inhaleSec: number;
  holdInSec: number;
  exhaleSec: number;
  holdOutSec: number;
}): {
  inhaleSec: number;
  holdInSec: number;
  exhaleSec: number;
  holdOutSec: number;
} {
  return {
    inhaleSec: clampPhaseSec(input.inhaleSec, 2, 12),
    holdInSec: clampPhaseSec(input.holdInSec, 0, 12),
    exhaleSec: clampPhaseSec(input.exhaleSec, 2, 15),
    holdOutSec: clampPhaseSec(input.holdOutSec, 0, 12),
  };
}

export function getCycleDurationSec(timing: {
  inhaleSec: number;
  holdInSec: number;
  exhaleSec: number;
  holdOutSec: number;
}): number {
  return Math.max(
    4,
    timing.inhaleSec + timing.holdInSec + timing.exhaleSec + timing.holdOutSec
  );
}

export interface BreathingActiveSegment {
  phase: BreathPhase;
  label: string;
  cueText: string;
  durationSec: number;
  perimeterStart: number; // 0..1 around the 4 sides of square
  perimeterEnd: number; // 0..1 around the 4 sides of square
}

/**
 * Membangun segmen fase aktif dalam 1 siklus beserta rentang lintasan keliling persegi (0..1)
 * agar bola indikator berjalan mulus searah jarum jam tanpa melompat walau ada fase bernilai 0 detik.
 */
export function buildBreathingCycleSegments(timing: {
  inhaleSec: number;
  holdInSec: number;
  exhaleSec: number;
  holdOutSec: number;
}): BreathingActiveSegment[] {
  const safe = normalizeBreathingTiming(timing);
  const hasHoldIn = safe.holdInSec > 0;
  const hasHoldOut = safe.holdOutSec > 0;

  const segments: BreathingActiveSegment[] = [];

  segments.push({
    phase: "INHALE",
    label: "Tarik Napas",
    cueText: "Tarik napas pelan dan dalam lewat hidung...",
    durationSec: safe.inhaleSec,
    perimeterStart: 0,
    perimeterEnd: hasHoldIn ? 0.25 : 0.5,
  });

  if (hasHoldIn) {
    segments.push({
      phase: "HOLD_IN",
      label: "Tahan",
      cueText: "Tahan napas dengan bahu tetap rileks...",
      durationSec: safe.holdInSec,
      perimeterStart: 0.25,
      perimeterEnd: 0.5,
    });
  }

  segments.push({
    phase: "EXHALE",
    label: "Hembuskan",
    cueText: "Lepaskan perlahan lewat mulut atau hidung...",
    durationSec: safe.exhaleSec,
    perimeterStart: 0.5,
    perimeterEnd: hasHoldOut ? 0.75 : 1,
  });

  if (hasHoldOut) {
    segments.push({
      phase: "HOLD_OUT",
      label: "Tahan Kosong",
      cueText: "Istirahatkan napas sejenak sebelum siklus baru...",
      durationSec: safe.holdOutSec,
      perimeterStart: 0.75,
      perimeterEnd: 1,
    });
  }

  return segments;
}

/**
 * Mengonversi posisi keliling t (0..1) menjadi koordinat persegi viewBox 0..100
 * searah jarum jam mulai dari sudut kiri-atas (0, 0).
 */
export function interpolateBoxPerimeterPoint(t: number): { x: number; y: number } {
  const wrapped = ((t % 1) + 1) % 1;
  if (wrapped < 0.25) {
    return { x: (wrapped / 0.25) * 100, y: 0 };
  }
  if (wrapped < 0.5) {
    return { x: 100, y: ((wrapped - 0.25) / 0.25) * 100 };
  }
  if (wrapped < 0.75) {
    return { x: 100 - ((wrapped - 0.5) / 0.25) * 100, y: 100 };
  }
  return { x: 0, y: 100 - ((wrapped - 0.75) / 0.25) * 100 };
}

function easeInOutSine(x: number): number {
  const clamped = Math.max(0, Math.min(1, x));
  return -(Math.cos(Math.PI * clamped) - 1) / 2;
}

export interface BreathingFrame {
  phase: BreathPhase;
  phaseLabel: string;
  phaseCueText: string;
  phaseDurationSec: number;
  phaseRemainingSec: number;
  phaseProgress: number; // 0..1
  perimeterProgress: number; // 0..1 around full box
  dotPosition: { x: number; y: number };
  boxScale: number; // 0.74..1.04 smooth lung expansion
  completedCycles: number;
  currentCycleNumber: number;
  elapsedSec: number;
  remainingTotalSec: number | null;
  isTargetCompleted: boolean;
}

export function computeBreathingFrame(params: {
  timing: {
    inhaleSec: number;
    holdInSec: number;
    exhaleSec: number;
    holdOutSec: number;
  };
  elapsedMs: number;
  targetTotalSec: number; // 0 = bebas/unlimited
}): BreathingFrame {
  const segments = buildBreathingCycleSegments(params.timing);
  const cycleSec = segments.reduce((acc, s) => acc + s.durationSec, 0);
  const safeElapsedMs = Math.max(0, params.elapsedMs);
  const elapsedSecRaw = safeElapsedMs / 1000;

  const isTargetCompleted =
    params.targetTotalSec > 0 && elapsedSecRaw >= params.targetTotalSec;

  const effectiveElapsedSec = isTargetCompleted
    ? params.targetTotalSec
    : elapsedSecRaw;

  const completedCycles = Math.floor(effectiveElapsedSec / cycleSec);
  const currentCycleNumber = isTargetCompleted
    ? Math.max(1, completedCycles)
    : completedCycles + 1;

  const secInsideCycle =
    isTargetCompleted && effectiveElapsedSec > 0 && effectiveElapsedSec % cycleSec === 0
      ? cycleSec - 0.0001
      : effectiveElapsedSec % cycleSec;

  let cursor = 0;
  let activeSegment = segments[0];
  let elapsedInPhase = 0;

  for (const seg of segments) {
    if (secInsideCycle < cursor + seg.durationSec || seg === segments[segments.length - 1]) {
      activeSegment = seg;
      elapsedInPhase = Math.max(0, Math.min(seg.durationSec, secInsideCycle - cursor));
      break;
    }
    cursor += seg.durationSec;
  }

  const phaseProgress =
    activeSegment.durationSec > 0
      ? Math.max(0, Math.min(1, elapsedInPhase / activeSegment.durationSec))
      : 1;
  const phaseRemainingSec = Math.max(
    1,
    Math.ceil(activeSegment.durationSec - elapsedInPhase)
  );

  const perimeterProgress =
    activeSegment.perimeterStart +
    (activeSegment.perimeterEnd - activeSegment.perimeterStart) * phaseProgress;

  const dotPosition = interpolateBoxPerimeterPoint(perimeterProgress);

  let boxScale = 0.88;
  const eased = easeInOutSine(phaseProgress);
  if (activeSegment.phase === "INHALE") {
    boxScale = 0.76 + 0.28 * eased;
  } else if (activeSegment.phase === "HOLD_IN") {
    boxScale = 1.04;
  } else if (activeSegment.phase === "EXHALE") {
    boxScale = 1.04 - 0.28 * eased;
  } else {
    boxScale = 0.76;
  }

  const remainingTotalSec =
    params.targetTotalSec > 0
      ? Math.max(0, Math.ceil(params.targetTotalSec - effectiveElapsedSec))
      : null;

  return {
    phase: activeSegment.phase,
    phaseLabel: activeSegment.label,
    phaseCueText: activeSegment.cueText,
    phaseDurationSec: activeSegment.durationSec,
    phaseRemainingSec,
    phaseProgress,
    perimeterProgress,
    dotPosition,
    boxScale,
    completedCycles,
    currentCycleNumber,
    elapsedSec: Math.floor(effectiveElapsedSec),
    remainingTotalSec,
    isTargetCompleted,
  };
}

export function getPatternSummaryLabel(patternKey: string, timing?: {
  inhaleSec: number;
  holdInSec: number;
  exhaleSec: number;
  holdOutSec: number;
}): string {
  const preset = BREATHING_PRESET_MAP[patternKey as BreathingPatternKey];
  if (preset && patternKey !== "CUSTOM") {
    return preset.shortLabel;
  }
  if (timing) {
    return `Kustom ${timing.inhaleSec}-${timing.holdInSec}-${timing.exhaleSec}-${timing.holdOutSec}`;
  }
  return "Box Breathing";
}

export function isMoodImproved(before?: string | null, after?: string | null): boolean {
  if (!before || !after) return false;
  const beforeScore = BREATHING_MOODS.find((m) => m.key === before)?.score;
  const afterScore = BREATHING_MOODS.find((m) => m.key === after)?.score;
  if (beforeScore === undefined || afterScore === undefined) return false;
  return afterScore > beforeScore;
}

export interface BreathingSessionRecordDto {
  id: string;
  patternKey: string;
  inhaleSec: number;
  holdInSec: number;
  exhaleSec: number;
  holdOutSec: number;
  cycles: number;
  durationSec: number;
  moodBefore: string | null;
  moodAfter: string | null;
  source: string;
  completedAt: string;
}

export interface BreathingSummaryDto {
  totalSessions: number;
  totalMinutes: number;
  totalSec: number;
  totalCycles: number;
  moodImprovedCount: number;
  favoritePatternKey: string | null;
  lastMoodAfter: string | null;
}

export function summarizeBreathingSessions(
  items: Pick<
    BreathingSessionRecordDto,
    "patternKey" | "cycles" | "durationSec" | "moodBefore" | "moodAfter"
  >[]
): BreathingSummaryDto {
  if (items.length === 0) {
    return {
      totalSessions: 0,
      totalMinutes: 0,
      totalSec: 0,
      totalCycles: 0,
      moodImprovedCount: 0,
      favoritePatternKey: null,
      lastMoodAfter: null,
    };
  }

  let totalSec = 0;
  let totalCycles = 0;
  let moodImprovedCount = 0;
  const patternCounts = new Map<string, number>();

  for (const item of items) {
    totalSec += Math.max(0, item.durationSec || 0);
    totalCycles += Math.max(0, item.cycles || 0);
    if (isMoodImproved(item.moodBefore, item.moodAfter)) {
      moodImprovedCount += 1;
    }
    patternCounts.set(item.patternKey, (patternCounts.get(item.patternKey) ?? 0) + 1);
  }

  let favoritePatternKey: string | null = null;
  let bestCount = -1;
  for (const [key, count] of patternCounts.entries()) {
    if (count > bestCount) {
      bestCount = count;
      favoritePatternKey = key;
    }
  }

  const latestWithMood = items.find((i) => Boolean(i.moodAfter));

  return {
    totalSessions: items.length,
    totalMinutes: Math.round(totalSec / 60),
    totalSec,
    totalCycles,
    moodImprovedCount,
    favoritePatternKey,
    lastMoodAfter: latestWithMood?.moodAfter ?? null,
  };
}
