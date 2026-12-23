"use server";

import { revalidatePath } from "next/cache";
import { Prisma, TaskStatus } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { assertCanMutate, requireUser } from "@/lib/auth/session";
import { computeKnowledgeMasterySummary } from "@/lib/glossary/fsrs";
import { isPlatformFeatureEnabled } from "@/lib/platform/config-loader";
import { buildLightweightKnowledgeMap } from "@/lib/experiments/knowledge-graph-logic";
import { buildAdaptiveStudyPlanSuggestions } from "@/lib/experiments/adaptive-planner-logic";
import {
  wibDayKey,
  offsetDateKey,
  getWibDayOfWeek,
  formatWib,
  diffWibCalendarDays,
} from "@/lib/datetime";
import {
  getDailyStudyAggregation,
  getAnnualHeatmapData,
  getHourDayMatrix,
  getCourseBreakdown,
  getTaskBreakdownIfSufficient,
  getSessionCompletionRatio,
  getWeeklyTrendRecords,
  getFirstSessionDate,
  getBreathingAnalyticsSummary,
} from "@/lib/analytics/study-queries";
import {
  calculateTolerantStreak,
  calculateWeeklyConsistencyScore,
  calculateStudyTrend,
  calculateMedianWeeklyMinutes,
} from "@/lib/analytics/study-metrics";
import { getOrCreateStudyPreference } from "@/actions/focus";
import { getAiQuotaStatus, getAiChatHistory, listAiChatThreads } from "@/lib/analytics/ai-coach";
import { listAccessibleAiSources } from "@/lib/analytics/ai-sources";
import { hasUnlimitedAiQuota } from "@/lib/analytics/ai-persona";
import { getRoutineAiSummary } from "@/lib/routines/routine-queries";
import {
  StudyAnalyticsDashboardData,
  TrendChartPoint,
  WeeklyLearningReviewDto,
} from "@/types/analytics";

export interface AiCoachDraftSource {
  sourceType: "GENERAL" | "MATERIAL" | "COURSE" | "DOCUMENT";
  materialId?: string | null;
  courseId?: string | null;
  documentId?: string | null;
  label?: string | null;
  subLabel?: string | null;
  hasCachedText?: boolean;
}

export async function getAiCoachWorkspaceData(params?: {
  threadId?: string;
  materialId?: string;
  courseId?: string;
  documentId?: string;
}) {
  const session = await requireUser();
  const userId = session.user!.id;
  const activeWorkspaceIds = session.workspaces.map((w) => w.id);

  const [preferences, aiQuota, threads, sources] = await Promise.all([
    getOrCreateStudyPreference(userId),
    getAiQuotaStatus(userId, hasUnlimitedAiQuota(session)),
    listAiChatThreads(userId),
    listAccessibleAiSources(userId, activeWorkspaceIds),
  ]);

  let initialDraftSource: AiCoachDraftSource | null = null;
  if (params?.materialId) {
    const matched = sources.materials.find((m) => m.id === params.materialId);
    if (matched) {
      initialDraftSource = {
        sourceType: "MATERIAL",
        materialId: matched.id,
        label: matched.title,
        subLabel: [matched.courseName || matched.workspaceName, matched.topicTitle]
          .filter(Boolean)
          .join(" · "),
        hasCachedText: matched.hasCachedText,
      };
    }
  } else if (params?.courseId) {
    const matched = sources.courses.find((c) => c.id === params.courseId);
    if (matched) {
      initialDraftSource = {
        sourceType: "COURSE",
        courseId: matched.id,
        label: matched.name,
        subLabel: [matched.workspaceName, matched.termLabel].filter(Boolean).join(" · "),
      };
    }
  } else if (params?.documentId) {
    const matched = sources.documents.find((d) => d.id === params.documentId);
    if (matched) {
      initialDraftSource = {
        sourceType: "DOCUMENT",
        documentId: matched.id,
        label: matched.title,
        subLabel: matched.courseName ? `Catatan · ${matched.courseName}` : `Catatan (${matched.type})`,
      };
    }
  }

  let activeThreadId: string | null = null;
  if (!initialDraftSource) {
    if (params?.threadId && threads.some((t) => t.id === params.threadId)) {
      activeThreadId = params.threadId;
    } else if (threads.length > 0) {
      activeThreadId = threads[0].id;
    }
  }

  const coachChatHistory = activeThreadId
    ? await getAiChatHistory(userId, "COACH", activeThreadId)
    : [];

  return {
    userName: session.profile?.name ?? null,
    preferences,
    aiQuota,
    threads,
    activeThreadId,
    initialDraftSource,
    sources,
    aiChatHistory: {
      coach: coachChatHistory,
    },
  };
}

export async function getStudyAnalyticsDashboard(
  filter: "7d" | "30d" | "year" = "7d"
): Promise<StudyAnalyticsDashboardData> {
  const session = await requireUser();
  const userId = session.user!.id;

  const preferences = await getOrCreateStudyPreference(userId);
  const todayKey = wibDayKey(new Date());

  // 1. Hitung rentang tanggal untuk filter aktif
  let currentStartKey: string;
  const currentEndKey: string = todayKey;
  let prevStartKey: string;
  let prevEndKey: string;

  if (filter === "7d") {
    currentStartKey = offsetDateKey(todayKey, -6);
    prevEndKey = offsetDateKey(todayKey, -7);
    prevStartKey = offsetDateKey(todayKey, -13);
  } else if (filter === "30d") {
    currentStartKey = offsetDateKey(todayKey, -29);
    prevEndKey = offsetDateKey(todayKey, -30);
    prevStartKey = offsetDateKey(todayKey, -59);
  } else {
    // Tahun ini (dari 1 Jan tahun berjalan s/d hari ini)
    const currentYear = todayKey.slice(0, 4);
    currentStartKey = `${currentYear}-01-01`;
    const prevYear = String(parseInt(currentYear, 10) - 1);
    prevStartKey = `${prevYear}-01-01`;
    prevEndKey = `${prevYear}-${todayKey.slice(5)}`;
  }

  // Minggu ini (dimulai hari Senin)
  const todayDow = getWibDayOfWeek(todayKey); // 1 = Senin, ..., 7 = Minggu
  const thisWeekMondayKey = offsetDateKey(todayKey, -(todayDow - 1));
  const lastWeekMondayKey = offsetDateKey(thisWeekMondayKey, -7);
  const lastWeekSundayKey = offsetDateKey(thisWeekMondayKey, -1);

  // 2. Query data untuk periode aktif, periode sebelumnya, dan riwayat sesi
  const [
    currentDailyRows,
    prevDailyRows,
    hourDayMatrix,
    courses,
    taskData,
    completion,
    weeklyRecords,
    firstSessionDate,
    thisWeekCompletion,
    lastWeekCompletion,
    aiQuota,
    coachChatHistory,
    breathingSummary,
    routineSummary,
    glossaryCardsRaw,
    personalTasksStatusRaw,
    workspaceTaskProgressRaw,
    existingWeeklyReview,
  ] = await Promise.all([
    getDailyStudyAggregation(userId, currentStartKey, currentEndKey),
    getDailyStudyAggregation(userId, prevStartKey, prevEndKey),
    getHourDayMatrix(userId, currentStartKey, currentEndKey),
    getCourseBreakdown(userId, currentStartKey, currentEndKey),
    getTaskBreakdownIfSufficient(userId, currentStartKey, currentEndKey),
    getSessionCompletionRatio(userId, currentStartKey, currentEndKey),
    getWeeklyTrendRecords(userId),
    getFirstSessionDate(userId),
    getSessionCompletionRatio(userId, thisWeekMondayKey, todayKey),
    getSessionCompletionRatio(userId, lastWeekMondayKey, lastWeekSundayKey),
    getAiQuotaStatus(userId, hasUnlimitedAiQuota(session)),
    getAiChatHistory(userId, "COACH"),
    getBreathingAnalyticsSummary(userId, currentStartKey, currentEndKey),
    getRoutineAiSummary(userId),
    prisma.glossaryTerm.findMany({
      where: { userId, archivedAt: null },
      select: {
        box: true,
        nextReviewAt: true,
        fsrsStability: true,
        fsrsDifficulty: true,
        fsrsElapsedDays: true,
        fsrsScheduledDays: true,
        fsrsReps: true,
        fsrsLapses: true,
        fsrsState: true,
        fsrsLastReviewAt: true,
      },
    }),
    prisma.task.findMany({
      where: { workspaceId: null, createdById: userId, deletedAt: null },
      select: { status: true },
    }),
    prisma.taskProgress.findMany({
      where: { profileId: userId, task: { deletedAt: null } },
      select: { status: true },
    }),
    prisma.weeklyLearningReview.findUnique({
      where: {
        userId_weekStartKey: {
          userId,
          weekStartKey: thisWeekMondayKey,
        },
      },
    }),
  ]);

  const activeRecallMastery = computeKnowledgeMasterySummary(glossaryCardsRaw, new Date());
  const allTrackedStatuses = [
    ...personalTasksStatusRaw.map((t) => t.status),
    ...workspaceTaskProgressRaw.map((t) => t.status),
  ];
  const totalTrackedTasksCount = allTrackedStatuses.length;
  const completedTasksCount = allTrackedStatuses.filter((s) => s === TaskStatus.DONE).length;
  const taskCompletionRatePercent =
    totalTrackedTasksCount > 0
      ? Math.round((completedTasksCount / totalTrackedTasksCount) * 100)
      : null;

  // 3. Query data Heatmap (53 minggu ke belakang dari hari ini untuk streak & GitHub heatmap)
  const heatmapStartKey = offsetDateKey(todayKey, -370);
  const annualMap = await getAnnualHeatmapData(userId, heatmapStartKey, todayKey);

  // Ubah Map menjadi Record serializable
  const heatmapDataMap: Record<string, { minutes: number; sessionCount: number }> = {};
  for (const [k, v] of annualMap.entries()) {
    heatmapDataMap[k] = v;
  }

  // 4. Hitung Streak Toleran
  const streakMinutesMap = new Map<string, number>();
  for (const [k, v] of annualMap.entries()) {
    streakMinutesMap.set(k, v.minutes);
  }
  const streak = calculateTolerantStreak(
    streakMinutesMap,
    preferences.minActiveDayMin,
    todayKey
  );

  // 5. Hitung Metrik Hari Ini, Minggu Ini, Bulan Ini (WIB)
  const todayMinutes = annualMap.get(todayKey)?.minutes || 0;

  let thisWeekMinutes = 0;
  let activeDaysInWeek = 0;
  for (let i = 0; i < 7; i++) {
    const k = offsetDateKey(thisWeekMondayKey, i);
    const m = annualMap.get(k)?.minutes || 0;
    thisWeekMinutes += m;
    if (m >= preferences.minActiveDayMin) {
      activeDaysInWeek++;
    }
  }

  // Bulan ini (dimulai tanggal 01)
  const monthStartKey = `${todayKey.slice(0, 7)}-01`;
  let thisMonthMinutes = 0;
  let curCursor = monthStartKey;
  while (curCursor <= todayKey) {
    thisMonthMinutes += annualMap.get(curCursor)?.minutes || 0;
    curCursor = offsetDateKey(curCursor, 1);
  }

  // 6. Perbandingan Periode Sekarang vs Sebelumnya
  const currentMinutesTotal = currentDailyRows.reduce(
    (acc, r) => acc + (Number(r.total_minutes) || 0),
    0
  );
  const prevMinutesTotal = prevDailyRows.reduce(
    (acc, r) => acc + (Number(r.total_minutes) || 0),
    0
  );

  let percentChange: number | null = null;
  if (prevMinutesTotal > 0) {
    percentChange = Math.round(
      ((currentMinutesTotal - prevMinutesTotal) / prevMinutesTotal) * 100
    );
  }

  // 7. Hitung Hari Sejak Sesi Pertama & Skor Minggu Lalu
  const daysSinceFirstSession = firstSessionDate
    ? diffWibCalendarDays(todayKey, wibDayKey(firstSessionDate)) + 1
    : 0;

  let lastWeekMinutes = 0;
  let activeDaysInLastWeek = 0;
  for (let i = 0; i < 7; i++) {
    const k = offsetDateKey(lastWeekMondayKey, i);
    const m = annualMap.get(k)?.minutes || 0;
    lastWeekMinutes += m;
    if (m >= preferences.minActiveDayMin) {
      activeDaysInLastWeek++;
    }
  }

  let lastWeekScore: number | null = null;
  if (firstSessionDate && wibDayKey(firstSessionDate) <= lastWeekSundayKey) {
    const lastWeekConsistency = calculateWeeklyConsistencyScore({
      weeklyActualMinutes: lastWeekMinutes,
      weeklyTargetMinutes: preferences.weeklyTargetMin,
      activeDaysInWeek: activeDaysInLastWeek,
      startedSessionsCount: lastWeekCompletion.startedCount,
      completedSessionsCount: lastWeekCompletion.completedCount,
      hasFullWeekData: true,
      daysSinceFirstSession: 7,
      daysElapsedInWeek: 7,
      activeDaysTarget: preferences.activeDaysTarget ?? 5,
    });
    lastWeekScore = lastWeekConsistency.score;
  }

  // Indeks Konsistensi Mingguan (0 - 100)
  const consistency = calculateWeeklyConsistencyScore({
    weeklyActualMinutes: thisWeekMinutes,
    weeklyTargetMinutes: preferences.weeklyTargetMin,
    activeDaysInWeek,
    startedSessionsCount: thisWeekCompletion.startedCount,
    completedSessionsCount: thisWeekCompletion.completedCount,
    daysSinceFirstSession,
    daysElapsedInWeek: todayDow,
    activeDaysTarget: preferences.activeDaysTarget ?? 5,
    lastWeekScore,
  });

  // 8. Tren Belajar 4 Minggu dengan Batang Mingguan
  let week1Minutes = 0;
  for (let i = 0; i < 7; i++) {
    const k = offsetDateKey(lastWeekMondayKey, i);
    week1Minutes += annualMap.get(k)?.minutes || 0;
  }
  let week2Minutes = 0;
  const week2Monday = offsetDateKey(thisWeekMondayKey, -14);
  for (let i = 0; i < 7; i++) {
    const k = offsetDateKey(week2Monday, i);
    week2Minutes += annualMap.get(k)?.minutes || 0;
  }
  let week3Minutes = 0;
  const week3Monday = offsetDateKey(thisWeekMondayKey, -21);
  for (let i = 0; i < 7; i++) {
    const k = offsetDateKey(week3Monday, i);
    week3Minutes += annualMap.get(k)?.minutes || 0;
  }

  const weeklyBars = [
    { weekLabel: "M-3", minutes: week3Minutes },
    { weekLabel: "M-2", minutes: week2Minutes },
    { weekLabel: "M-1", minutes: week1Minutes },
    { weekLabel: "Minggu ini", minutes: thisWeekMinutes },
  ];

  const trend = calculateStudyTrend(
    thisWeekMinutes,
    [week1Minutes, week2Minutes, week3Minutes],
    weeklyRecords.availableWeeksCount,
    weeklyBars
  );

  // 9. Saran Target Mingguan dari Median Riwayat User Sendiri (>= 3 minggu)
  const weeklyMinutesHistory = weeklyRecords.weeklyRows.map((r) => r.totalMinutes);
  const suggestedWeeklyTargetMin = calculateMedianWeeklyMinutes(weeklyMinutesHistory);

  // 9. Format Data Chart Tren Harian (isi hari kosong dengan 0)
  const currentDailyMap = new Map<string, { minutes: number; count: number }>();
  for (const r of currentDailyRows) {
    currentDailyMap.set(r.day_key, {
      minutes: Number(r.total_minutes) || 0,
      count: Number(r.session_count) || 0,
    });
  }

  const prevDailyMap = new Map<string, { minutes: number; count: number }>();
  for (const r of prevDailyRows) {
    prevDailyMap.set(r.day_key, {
      minutes: Number(r.total_minutes) || 0,
      count: Number(r.session_count) || 0,
    });
  }

  const trendChartData: TrendChartPoint[] = [];
  let dayCursor = currentStartKey;
  let prevCursor = prevStartKey;
  while (dayCursor <= currentEndKey) {
    const rec = currentDailyMap.get(dayCursor);
    const prevRec = prevDailyMap.get(prevCursor);

    trendChartData.push({
      date: dayCursor,
      label: formatWib(dayCursor, "date-short"),
      minutes: rec ? rec.minutes : 0,
      sessionCount: rec ? rec.count : 0,
      previousDate: prevCursor,
      previousMinutes: prevRec ? prevRec.minutes : 0,
      previousSessionCount: prevRec ? prevRec.count : 0,
    });

    dayCursor = offsetDateKey(dayCursor, 1);
    prevCursor = offsetDateKey(prevCursor, 1);
  }

  const [knowledgeLinksEnabled, adaptivePlannerEnabled, readinessCheckInEnabled] =
    await Promise.all([
      isPlatformFeatureEnabled("exp_knowledge_links"),
      isPlatformFeatureEnabled("exp_adaptive_planner"),
      isPlatformFeatureEnabled("exp_readiness_checkin"),
    ]);

  let knowledgeMap = null;
  if (knowledgeLinksEnabled) {
    const [docs, docLinks, termLinks] = await Promise.all([
      prisma.studyDocument.findMany({
        where: { ownerId: userId, archivedAt: null, deletedAt: null },
        select: { id: true, title: true },
        take: 100,
      }),
      prisma.documentLink.findMany({
        where: { sourceDoc: { ownerId: userId, deletedAt: null } },
        select: { sourceDocId: true, targetDocId: true },
        take: 300,
      }),
      prisma.documentTermLink.findMany({
        where: { document: { ownerId: userId, deletedAt: null } },
        select: { documentId: true, termId: true },
        take: 300,
      }),
    ]);
    knowledgeMap = buildLightweightKnowledgeMap({
      documents: docs,
      docLinks,
      termLinks,
    });
  }

  let adaptivePlan = null;
  if (adaptivePlannerEnabled) {
    const userWsIds = session.workspaces.map((w) => w.id);
    const activeTasks = await prisma.task.findMany({
      where: {
        deletedAt: null,
        status: { not: TaskStatus.DONE },
        OR: [
          { workspaceId: null, createdById: userId },
          ...(userWsIds.length > 0 ? [{ workspaceId: { in: userWsIds } }] : []),
        ],
      },
      select: { id: true, title: true, priority: true, deadline: true },
      orderBy: [{ deadline: "asc" }, { createdAt: "desc" }],
      take: 25,
    });
    const avgDailyMinutes = Math.round(thisWeekMinutes / Math.max(1, todayDow));
    adaptivePlan = buildAdaptiveStudyPlanSuggestions({
      tasks: activeTasks.map((t) => ({
        id: t.id,
        title: t.title,
        priority: t.priority,
        deadlineIso: t.deadline ? t.deadline.toISOString() : null,
      })),
      historicalDailyAvgMinutes: avgDailyMinutes,
    });
  }

  return {
    filter,
    kpi: {
      todayMinutes,
      thisWeekMinutes,
      thisMonthMinutes,
      weeklyTargetMin: preferences.weeklyTargetMin,
      streak,
      consistency,
      trend,
      completion,
      periodComparison: {
        currentMinutes: currentMinutesTotal,
        previousMinutes: prevMinutesTotal,
        percentChange,
      },
      suggestedWeeklyTargetMin,
    },
    trendChartData,
    heatmapDataMap,
    hourDayMatrix,
    courses,
    taskData,
    preferences,
    suggestedWeeklyTargetMin,
    aiQuota,
    aiChatHistory: {
      coach: coachChatHistory,
    },
    breathingSummary,
    routineSummary,
    outcomeMetrics: {
      activeRecallMastery,
      completedTasksCount,
      totalTrackedTasksCount,
      taskCompletionRatePercent,
    },
    currentWeekStartKey: thisWeekMondayKey,
    currentWeeklyReview: existingWeeklyReview
      ? {
          id: existingWeeklyReview.id,
          weekStartKey: existingWeeklyReview.weekStartKey,
          winsText: existingWeeklyReview.winsText,
          blockersText: existingWeeklyReview.blockersText,
          nextWeekFocus: existingWeeklyReview.nextWeekFocus,
          confidenceScore: existingWeeklyReview.confidenceScore,
          updatedAt: existingWeeklyReview.updatedAt.toISOString(),
        }
      : null,
    experiments: {
      knowledgeLinksEnabled,
      adaptivePlannerEnabled,
      readinessCheckInEnabled,
      knowledgeMap,
      adaptivePlan,
    },
  };
}

const weeklyReviewSchema = z.object({
  weekStartKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Format minggu tidak valid"),
  winsText: z.string().trim().min(5, "Tuliskan minimal 5 karakter capaian minggu ini").max(2000),
  blockersText: z.string().trim().max(2000).optional().nullable(),
  nextWeekFocus: z.string().trim().max(1000).optional().nullable(),
  confidenceScore: z.number().int().min(1).max(5).optional().nullable(),
  snapshot: z.record(z.string(), z.unknown()).optional(),
});

/**
 * Menyimpan Weekly Learning Review & Refleksi terpadu (AN-08 / TP-12 / FP-11) milik user.
 */
export async function saveWeeklyLearningReviewAction(rawInput: {
  weekStartKey: string;
  winsText: string;
  blockersText?: string | null;
  nextWeekFocus?: string | null;
  confidenceScore?: number | null;
  snapshot?: Record<string, unknown>;
}): Promise<{ success: boolean; review?: WeeklyLearningReviewDto; error?: string }> {
  const session = await requireUser();
  assertCanMutate(session);
  const userId = session.user!.id;

  const parsed = weeklyReviewSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Input refleksi mingguan tidak valid.",
    };
  }

  const data = parsed.data;
  const saved = await prisma.weeklyLearningReview.upsert({
    where: {
      userId_weekStartKey: {
        userId,
        weekStartKey: data.weekStartKey,
      },
    },
    create: {
      userId,
      weekStartKey: data.weekStartKey,
      winsText: data.winsText,
      blockersText: data.blockersText || null,
      nextWeekFocus: data.nextWeekFocus || null,
      confidenceScore: data.confidenceScore ?? null,
      snapshotJson: data.snapshot ? (data.snapshot as Prisma.InputJsonValue) : Prisma.JsonNull,
    },
    update: {
      winsText: data.winsText,
      blockersText: data.blockersText || null,
      nextWeekFocus: data.nextWeekFocus || null,
      confidenceScore: data.confidenceScore ?? null,
      snapshotJson: data.snapshot ? (data.snapshot as Prisma.InputJsonValue) : Prisma.JsonNull,
    },
  });

  revalidatePath("/app/analytics");
  return {
    success: true,
    review: {
      id: saved.id,
      weekStartKey: saved.weekStartKey,
      winsText: saved.winsText,
      blockersText: saved.blockersText,
      nextWeekFocus: saved.nextWeekFocus,
      confidenceScore: saved.confidenceScore,
      updatedAt: saved.updatedAt.toISOString(),
    },
  };
}
