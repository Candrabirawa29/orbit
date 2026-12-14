export type RoutineCategory =
  | "SELF_DEVELOPMENT"
  | "ACADEMIC"
  | "FITNESS"
  | "MINDSET"
  | "CAREER";

export type RoutineDifficulty = "BEGINNER" | "INTERMEDIATE" | "INTENSE";
export type RoutineTimeBlock = "MORNING" | "LEARNING" | "AFTERNOON" | "EVENING";
export type RoutineArea = "PHYSICAL" | "INTELLECTUAL" | "MENTAL" | "DISCIPLINE";
export type RoutineLinkedModule = "NONE" | "FOCUS" | "BREATHING" | "KOSAKATA" | "TASK";

export const ROUTINE_CATEGORIES: { value: RoutineCategory; label: string }[] = [
  { value: "SELF_DEVELOPMENT", label: "Self Development" },
  { value: "ACADEMIC", label: "Academic" },
  { value: "FITNESS", label: "Fitness & Fisik" },
  { value: "MINDSET", label: "Mindset & Mental" },
  { value: "CAREER", label: "Career & Skill" },
];

export const ROUTINE_DIFFICULTIES: { value: RoutineDifficulty; label: string }[] = [
  { value: "BEGINNER", label: "Pemula (Ringan)" },
  { value: "INTERMEDIATE", label: "Menengah" },
  { value: "INTENSE", label: "Intensif" },
];

export const ROUTINE_TIME_BLOCKS: {
  value: RoutineTimeBlock;
  label: string;
  rangeHint: string;
}[] = [
  { value: "MORNING", label: "Pagi (Morning)", rangeHint: "04.30 – 07.59" },
  { value: "LEARNING", label: "Belajar (Learning)", rangeHint: "08.00 – 12.59" },
  { value: "AFTERNOON", label: "Sore (Afternoon)", rangeHint: "13.00 – 17.59" },
  { value: "EVENING", label: "Malam (Evening)", rangeHint: "18.00 – 23.00" },
];

export const ROUTINE_AREAS: { value: RoutineArea; label: string; shortLabel: string }[] = [
  { value: "PHYSICAL", label: "Pengembangan Fisik", shortLabel: "Fisik" },
  { value: "INTELLECTUAL", label: "Intelektual & Belajar", shortLabel: "Intelektual" },
  { value: "MENTAL", label: "Mental & Ketenangan", shortLabel: "Mental" },
  { value: "DISCIPLINE", label: "Disiplin & Produktivitas", shortLabel: "Disiplin" },
];

export const ROUTINE_LINKED_MODULES: {
  value: RoutineLinkedModule;
  label: string;
  href: string | null;
}[] = [
  { value: "NONE", label: "Checklist Mandiri", href: null },
  { value: "FOCUS", label: "Ruang Fokus (Pomodoro)", href: "/app/focus" },
  { value: "BREATHING", label: "Box Breathing", href: "/app/breathing" },
  { value: "KOSAKATA", label: "Kamus & Flashcard", href: "/app/glossary" },
  { value: "TASK", label: "Tugas Pribadi", href: "/app/tasks" },
];

export const DAY_OF_WEEK_SHORT: Record<number, string> = {
  1: "Sen",
  2: "Sel",
  3: "Rab",
  4: "Kam",
  5: "Jum",
  6: "Sab",
  7: "Min",
};

export interface RoutineItemInput {
  id?: string;
  sourceItemKey?: string | null;
  timeBlock: RoutineTimeBlock;
  startMinute: number;
  durationMin: number;
  title: string;
  description?: string | null;
  area: RoutineArea;
  linkedModule: RoutineLinkedModule;
  isEssential: boolean;
  isEnabled?: boolean;
  order?: number;
}

export interface CourseScheduleWindow {
  courseName: string;
  dayOfWeek: number; // 1..7
  startMinute: number;
  endMinute: number;
}

export interface RoutineScheduleConflict {
  itemTitle: string;
  itemIndex: number;
  itemWindow: string;
  courseName: string;
  dayLabels: string[];
  courseWindow: string;
  suggestedStartMinute: number;
}

export interface RoutineSimulationResult {
  totalItems: number;
  essentialItemsCount: number;
  totalMinutes: number;
  totalHoursLabel: string;
  areaBreakdown: {
    area: RoutineArea;
    label: string;
    minutes: number;
    count: number;
    percent: number;
  }[];
  blockBreakdown: {
    timeBlock: RoutineTimeBlock;
    label: string;
    minutes: number;
    count: number;
  }[];
  courseConflicts: RoutineScheduleConflict[];
  internalOverlapCount: number;
  overloadWarning: string | null;
  habitOverloadWarning: string | null;
}

export interface GraceConsistencyResult {
  completedDays: number;
  targetDays: number;
  graceDaysUsed: number;
  effectiveConsistencyPercent: number;
  isGoalMet: boolean;
}

/**
 * Menghitung konsistensi mingguan dengan toleransi grace-day agar 1 hari terlewat tidak memicu efek "what-the-hell".
 */
export function calculateGraceRoutineConsistency(params: {
  completedDaysInWeek: number;
  targetDaysPerWeek?: number;
  allowedGraceDays?: number;
}): GraceConsistencyResult {
  const targetDays = Math.max(1, Math.min(7, params.targetDaysPerWeek ?? 5));
  const allowedGrace = Math.max(0, Math.min(2, params.allowedGraceDays ?? 1));
  const completedDays = Math.max(0, Math.min(7, params.completedDaysInWeek));
  const shortfall = Math.max(0, targetDays - completedDays);
  const graceDaysUsed = Math.min(shortfall, allowedGrace);
  const effectiveDays = Math.min(targetDays, completedDays + graceDaysUsed);
  const effectiveConsistencyPercent = Math.round((effectiveDays / targetDays) * 100);

  return {
    completedDays,
    targetDays,
    graceDaysUsed,
    effectiveConsistencyPercent,
    isGoalMet: effectiveDays >= targetDays,
  };
}

export function formatMinuteToHHMM(minute: number): string {
  const clamped = Math.max(0, Math.min(1439, Math.round(minute)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function formatMinutesCompact(totalMin: number): string {
  const safe = Math.max(0, Math.round(totalMin));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (h > 0 && m > 0) return `${h}j ${m}m`;
  if (h > 0) return `${h} jam`;
  return `${m} mnt`;
}

export function inferTimeBlockFromMinute(startMinute: number): RoutineTimeBlock {
  const m = Math.max(0, Math.min(1439, startMinute));
  if (m < 480) return "MORNING";
  if (m < 780) return "LEARNING";
  if (m < 1080) return "AFTERNOON";
  return "EVENING";
}

function windowsOverlap(startA: number, endA: number, startB: number, endB: number): boolean {
  return startA < endB && endA > startB;
}

/**
 * Mensimulasikan beban waktu, keseimbangan 4 area pengembangan, potensi burnout,
 * serta deteksi bentrok jadwal melawan CourseSchedule kuliah sebelum mengadopsi template.
 */
export function simulateRoutinePlan(
  items: RoutineItemInput[],
  courseSchedules: CourseScheduleWindow[] = []
): RoutineSimulationResult {
  const activeItems = items.filter((i) => i.isEnabled !== false);
  const totalMinutes = activeItems.reduce((sum, i) => sum + Math.max(5, i.durationMin || 0), 0);
  const essentialItemsCount = activeItems.filter((i) => i.isEssential).length;

  const areaMinutes = new Map<RoutineArea, { minutes: number; count: number }>();
  for (const a of ROUTINE_AREAS) {
    areaMinutes.set(a.value, { minutes: 0, count: 0 });
  }
  for (const item of activeItems) {
    const rec = areaMinutes.get(item.area) ?? { minutes: 0, count: 0 };
    rec.minutes += Math.max(5, item.durationMin || 0);
    rec.count += 1;
    areaMinutes.set(item.area, rec);
  }

  const areaBreakdown = ROUTINE_AREAS.map((a) => {
    const rec = areaMinutes.get(a.value)!;
    return {
      area: a.value,
      label: a.shortLabel,
      minutes: rec.minutes,
      count: rec.count,
      percent: totalMinutes > 0 ? Math.round((rec.minutes / totalMinutes) * 100) : 0,
    };
  });

  const blockBreakdown = ROUTINE_TIME_BLOCKS.map((b) => {
    const matching = activeItems.filter((i) => i.timeBlock === b.value);
    const minutes = matching.reduce((sum, i) => sum + Math.max(5, i.durationMin || 0), 0);
    return {
      timeBlock: b.value,
      label: b.label,
      minutes,
      count: matching.length,
    };
  });

  // Cek bentrok melawan jadwal kuliah resmi (CourseSchedule)
  const courseConflicts: RoutineScheduleConflict[] = [];
  activeItems.forEach((item, index) => {
    const itemStart = Math.max(0, Math.min(1430, item.startMinute));
    const itemEnd = Math.min(1439, itemStart + Math.max(5, item.durationMin));

    const matchingByCourse = new Map<
      string,
      { days: Set<number>; start: number; end: number }
    >();

    for (const sched of courseSchedules) {
      if (windowsOverlap(itemStart, itemEnd, sched.startMinute, sched.endMinute)) {
        const key = `${sched.courseName}__${sched.startMinute}__${sched.endMinute}`;
        const existing = matchingByCourse.get(key) ?? {
          days: new Set<number>(),
          start: sched.startMinute,
          end: sched.endMinute,
        };
        existing.days.add(sched.dayOfWeek);
        matchingByCourse.set(key, existing);
      }
    }

    for (const [key, info] of matchingByCourse.entries()) {
      const courseName = key.split("__")[0];
      const sortedDays = Array.from(info.days).sort((a, b) => a - b);
      const suggestedStartMinute = Math.min(1380, info.end + 15);
      courseConflicts.push({
        itemTitle: item.title,
        itemIndex: index,
        itemWindow: `${formatMinuteToHHMM(itemStart)}–${formatMinuteToHHMM(itemEnd)}`,
        courseName,
        dayLabels: sortedDays.map((d) => DAY_OF_WEEK_SHORT[d] ?? `H${d}`),
        courseWindow: `${formatMinuteToHHMM(info.start)}–${formatMinuteToHHMM(info.end)}`,
        suggestedStartMinute,
      });
    }
  });

  // Cek tumpang tindih jam antar item di dalam rutinitas itu sendiri
  const sortedByStart = [...activeItems].sort((a, b) => a.startMinute - b.startMinute);
  let internalOverlapCount = 0;
  for (let i = 1; i < sortedByStart.length; i++) {
    const prev = sortedByStart[i - 1];
    const curr = sortedByStart[i];
    if (curr.startMinute < prev.startMinute + Math.max(5, prev.durationMin)) {
      internalOverlapCount += 1;
    }
  }

  const overloadWarning =
    totalMinutes >= 480
      ? `Total durasi rutinitas ${formatMinutesCompact(totalMinutes)}/hari tergolong sangat padat. Aktifkan Recovery Mode di hari kuliah berat agar tetap realistis.`
      : null;

  const habitOverloadWarning =
    activeItems.length > 5
      ? `Anda mengaktifkan ${activeItems.length} kebiasaan sekaligus. Disarankan memulai dari 2–3 kebiasaan inti terlebih dahulu lalu tambah bertahap.`
      : null;

  return {
    totalItems: activeItems.length,
    essentialItemsCount,
    totalMinutes,
    totalHoursLabel: formatMinutesCompact(totalMinutes),
    areaBreakdown,
    blockBreakdown,
    courseConflicts,
    internalOverlapCount,
    overloadWarning,
    habitOverloadWarning,
  };
}

/**
 * Menggeser otomatis jam mulai item yang bentrok dengan jadwal kuliah ke slot setelah kelas selesai.
 */
export function resolveCourseScheduleConflicts(
  items: RoutineItemInput[],
  courseSchedules: CourseScheduleWindow[]
): { items: RoutineItemInput[]; shiftedCount: number } {
  let shiftedCount = 0;
  const resolved = items.map((item) => {
    let nextStart = item.startMinute;
    const duration = Math.max(5, item.durationMin || 30);

    // Maksimal 3 kali geser beruntun bila ada kelas berturut-turut
    for (let attempt = 0; attempt < 3; attempt++) {
      const nextEnd = nextStart + duration;
      const hit = courseSchedules.find((s) =>
        windowsOverlap(nextStart, nextEnd, s.startMinute, s.endMinute)
      );
      if (!hit) break;
      nextStart = Math.min(1380, hit.endMinute + 15);
    }

    if (nextStart !== item.startMinute) {
      shiftedCount += 1;
      return {
        ...item,
        startMinute: nextStart,
        timeBlock: inferTimeBlockFromMinute(nextStart),
      };
    }
    return item;
  });

  return { items: resolved, shiftedCount };
}

/**
 * Menggabungkan (Routine Fusion) item baru ke rutinitas user yang sudah ada sambil menghindari duplikasi.
 */
export function fuseRoutineItems(
  existingItems: RoutineItemInput[],
  incomingItems: RoutineItemInput[]
): {
  itemsToAdd: RoutineItemInput[];
  skippedDuplicates: number;
} {
  const existingKeys = new Set(
    existingItems.flatMap((i) => {
      const keys = [i.title.trim().toLowerCase()];
      if (i.sourceItemKey) keys.push(i.sourceItemKey);
      return keys;
    })
  );

  const itemsToAdd: RoutineItemInput[] = [];
  let skippedDuplicates = 0;

  for (const incoming of incomingItems) {
    const titleKey = incoming.title.trim().toLowerCase();
    const srcKey = incoming.sourceItemKey || undefined;
    if (existingKeys.has(titleKey) || (srcKey && existingKeys.has(srcKey))) {
      skippedDuplicates += 1;
      continue;
    }
    existingKeys.add(titleKey);
    if (srcKey) existingKeys.add(srcKey);
    itemsToAdd.push(incoming);
  }

  return { itemsToAdd, skippedDuplicates };
}

export function filterVisibleRoutineItems<
  T extends { isEnabled: boolean; isEssential: boolean }
>(items: T[], recoveryMode: boolean): T[] {
  return items.filter((item) => {
    if (!item.isEnabled) return false;
    if (recoveryMode && !item.isEssential) return false;
    return true;
  });
}

export function calculateTemplateEffectivenessRate(params: {
  totalActiveAdopterItems: number;
  totalCompletedLogsLast14Days: number;
  windowDays?: number;
}): number | null {
  const days = params.windowDays ?? 14;
  if (params.totalActiveAdopterItems <= 0 || days <= 0) return null;
  const expectedLogs = params.totalActiveAdopterItems * days;
  if (expectedLogs <= 0) return null;
  const pct = Math.round((params.totalCompletedLogsLast14Days / expectedLogs) * 100);
  return Math.max(0, Math.min(100, pct));
}
