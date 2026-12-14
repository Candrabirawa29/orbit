/**
 * Eksperimen TP-09/TP-10/AI-07 (Feature-Flag Gated: `exp_adaptive_planner`):
 * Rekomendasi jadwal belajar adaptif berbasis tenggat tugas + kapasitas fokus historis.
 * Bersifat READ-ONLY / saran murni: tidak pernah menimpa jadwal pengguna tanpa konfirmasi.
 */

export interface PlannerTaskInput {
  id: string;
  title: string;
  priority: "LOW" | "MEDIUM" | "HIGH" | "URGENT";
  deadlineIso: string | null;
  estimatedMinutes?: number;
}

export interface AdaptivePlanSuggestion {
  taskId: string;
  taskTitle: string;
  priority: PlannerTaskInput["priority"];
  daysRemaining: number | null;
  suggestedBlocks: number; // blok 25 menit
  suggestedMinutes: number;
  urgencyTag: "MENDESAK" | "TERJADWAL" | "FLEKSIBEL";
}

export interface AdaptiveStudyPlanResult {
  dailyCapacityMinutes: number;
  recommendedTodayMinutes: number;
  isWorkloadOverloaded: boolean;
  overloadAdvice: string | null;
  suggestions: AdaptivePlanSuggestion[];
}

const PRIORITY_WEIGHT: Record<PlannerTaskInput["priority"], number> = {
  URGENT: 4,
  HIGH: 3,
  MEDIUM: 2,
  LOW: 1,
};

const DEFAULT_ESTIMATE_BY_PRIORITY: Record<PlannerTaskInput["priority"], number> = {
  URGENT: 75,
  HIGH: 50,
  MEDIUM: 50,
  LOW: 25,
};

export function buildAdaptiveStudyPlanSuggestions(params: {
  tasks: PlannerTaskInput[];
  historicalDailyAvgMinutes: number;
  now?: Date;
}): AdaptiveStudyPlanResult {
  const nowMs = (params.now ?? new Date()).getTime();
  // Batasi kapasitas realistis 30..240 menit/hari agar rekomendasi tidak memicu burnout
  const dailyCapacityMinutes = Math.max(
    30,
    Math.min(240, Math.round(params.historicalDailyAvgMinutes || 60))
  );

  const scored = params.tasks.map((task) => {
    const deadlineMs = task.deadlineIso ? Date.parse(task.deadlineIso) : Number.NaN;
    const daysRemaining = Number.isFinite(deadlineMs)
      ? Math.ceil((deadlineMs - nowMs) / 86_400_000)
      : null;

    const est = task.estimatedMinutes ?? DEFAULT_ESTIMATE_BY_PRIORITY[task.priority];
    const urgencyScore =
      daysRemaining === null
        ? PRIORITY_WEIGHT[task.priority] * 10
        : daysRemaining <= 1
        ? 100 + PRIORITY_WEIGHT[task.priority] * 10
        : daysRemaining <= 3
        ? 70 + PRIORITY_WEIGHT[task.priority] * 10
        : Math.max(10, 50 - daysRemaining) + PRIORITY_WEIGHT[task.priority] * 5;

    const urgencyTag: AdaptivePlanSuggestion["urgencyTag"] =
      daysRemaining !== null && daysRemaining <= 2
        ? "MENDESAK"
        : daysRemaining !== null && daysRemaining <= 7
        ? "TERJADWAL"
        : "FLEKSIBEL";

    return { task, daysRemaining, est, urgencyScore, urgencyTag };
  });

  scored.sort((a, b) => b.urgencyScore - a.urgencyScore);

  const topItems = scored.slice(0, 5);
  let remainingBudget = dailyCapacityMinutes;
  let totalSuggestedToday = 0;

  const suggestions: AdaptivePlanSuggestion[] = topItems.map((item) => {
    const dailyShare =
      item.daysRemaining !== null && item.daysRemaining > 1
        ? Math.ceil(item.est / Math.min(item.daysRemaining, 4))
        : item.est;
    const allocated = Math.max(25, Math.min(dailyShare, Math.max(25, remainingBudget)));
    const blocks = Math.max(1, Math.round(allocated / 25));
    const suggestedMinutes = blocks * 25;
    remainingBudget = Math.max(0, remainingBudget - suggestedMinutes);
    totalSuggestedToday += suggestedMinutes;

    return {
      taskId: item.task.id,
      taskTitle: item.task.title,
      priority: item.task.priority,
      daysRemaining: item.daysRemaining,
      suggestedBlocks: blocks,
      suggestedMinutes,
      urgencyTag: item.urgencyTag,
    };
  });

  const isWorkloadOverloaded = totalSuggestedToday > dailyCapacityMinutes;
  const overloadAdvice = isWorkloadOverloaded
    ? `Estimasi beban (${totalSuggestedToday} mnt) melampaui rata-rata kapasitas harian Anda (${dailyCapacityMinutes} mnt). Prioritaskan 1–2 tugas MENDESAK terlebih dahulu.`
    : null;

  return {
    dailyCapacityMinutes,
    recommendedTodayMinutes: totalSuggestedToday,
    isWorkloadOverloaded,
    overloadAdvice,
    suggestions,
  };
}
