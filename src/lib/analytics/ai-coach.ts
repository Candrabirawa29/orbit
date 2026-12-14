import { prisma } from "@/lib/prisma";
import { wibDayKey, offsetDateKey, formatWib } from "@/lib/datetime";
import {
  getDailyStudyAggregation,
  getCourseBreakdown,
  getSessionCompletionRatio,
  getWeeklyTrendRecords,
  getBreathingAnalyticsSummary,
} from "@/lib/analytics/study-queries";
import {
  calculateTolerantStreak,
  calculateWeeklyConsistencyScore,
  calculateStudyTrend,
} from "@/lib/analytics/study-metrics";
import { AiPersonaModeType } from "@/lib/analytics/ai-persona";
import { getRoutineAiSummary } from "@/lib/routines/routine-queries";
import { AiChatMessageDto, AiQuotaStatusDto } from "@/types/analytics";
import { AiPersonaMode } from "@prisma/client";
import { LIMITS } from "@/lib/limits";
import { z } from "zod";

export const DAILY_AI_MESSAGE_LIMIT = LIMITS.AI_DAILY_LIMIT;
export const PER_MINUTE_AI_MESSAGE_LIMIT = LIMITS.AI_PER_MINUTE_LIMIT;

export function evaluateAiPerMinuteRateLimit(params: {
  recentCountInLastMinute: number;
  limitPerMinute?: number;
  isUnlimited?: boolean;
}): { allowed: boolean; limit: number; count: number } {
  const limit = params.limitPerMinute ?? PER_MINUTE_AI_MESSAGE_LIMIT;
  if (params.isUnlimited) {
    return { allowed: true, limit, count: params.recentCountInLastMinute };
  }
  return {
    allowed: params.recentCountInLastMinute < limit,
    limit,
    count: params.recentCountInLastMinute,
  };
}

export async function checkAiPerMinuteRateLimit(
  userId: string,
  options?: { isUnlimited?: boolean; limitPerMinute?: number }
) {
  const isUnlimited = Boolean(options?.isUnlimited);
  const limitPerMinute = options?.limitPerMinute ?? PER_MINUTE_AI_MESSAGE_LIMIT;
  if (isUnlimited) {
    return evaluateAiPerMinuteRateLimit({
      recentCountInLastMinute: 0,
      limitPerMinute,
      isUnlimited: true,
    });
  }

  const oneMinuteAgo = new Date(Date.now() - 60_000);
  const recentCount = await prisma.aiChatMessage.count({
    where: {
      userId,
      role: "user",
      createdAt: { gte: oneMinuteAgo },
    },
  });

  return evaluateAiPerMinuteRateLimit({
    recentCountInLastMinute: recentCount,
    limitPerMinute,
    isUnlimited: false,
  });
}

/**
 * Memeriksa dan memperbarui kuota harian pesan AI untuk user.
 * Admin (isUnlimited = true) tidak dibatasi kuota harian, namun tetap dicatat pemakaiannya untuk statistik platform.
 */
export async function checkAndConsumeAiQuota(
  userId: string,
  options?: { isUnlimited?: boolean; dailyLimit?: number }
): Promise<{
  allowed: boolean;
  remaining: number | null;
  limit: number | null;
  used: number;
  isUnlimited: boolean;
}> {
  const isUnlimited = Boolean(options?.isUnlimited);
  const effectiveDailyLimit = options?.dailyLimit ?? DAILY_AI_MESSAGE_LIMIT;
  const todayKey = wibDayKey(new Date());

  const usage = await prisma.aiUsage.findUnique({
    where: {
      userId_date: {
        userId,
        date: todayKey,
      },
    },
  });

  const used = usage?.count || 0;
  if (!isUnlimited && used >= effectiveDailyLimit) {
    return {
      allowed: false,
      remaining: 0,
      limit: effectiveDailyLimit,
      used,
      isUnlimited: false,
    };
  }

  // Increment penggunaan harian
  const updated = await prisma.aiUsage.upsert({
    where: {
      userId_date: {
        userId,
        date: todayKey,
      },
    },
    create: {
      userId,
      date: todayKey,
      count: 1,
    },
    update: {
      count: {
        increment: 1,
      },
    },
  });

  if (isUnlimited) {
    return {
      allowed: true,
      remaining: null,
      limit: null,
      used: updated.count,
      isUnlimited: true,
    };
  }

  return {
    allowed: true,
    remaining: Math.max(0, effectiveDailyLimit - updated.count),
    limit: effectiveDailyLimit,
    used: updated.count,
    isUnlimited: false,
  };
}

/**
 * Mengambil kuota hari ini tanpa menambah hitungan.
 */
export async function getAiQuotaStatus(
  userId: string,
  isUnlimited: boolean = false
): Promise<AiQuotaStatusDto> {
  const todayKey = wibDayKey(new Date());
  const usage = await prisma.aiUsage.findUnique({
    where: {
      userId_date: {
        userId,
        date: todayKey,
      },
    },
  });

  const used = usage?.count || 0;
  if (isUnlimited) {
    return {
      remaining: null,
      used,
      limit: null,
      isUnlimited: true,
    };
  }

  return {
    remaining: Math.max(0, DAILY_AI_MESSAGE_LIMIT - used),
    used,
    limit: DAILY_AI_MESSAGE_LIMIT,
    isUnlimited: false,
  };
}

const MAX_PERSISTED_CHAT_MESSAGES = 60;

/**
 * Mengambil riwayat chat AI tersimpan di database untuk satu user & mode tertentu.
 */
export async function getAiChatHistory(
  userId: string,
  mode: AiPersonaModeType = "COACH"
): Promise<AiChatMessageDto[]> {
  void mode;
  try {
    const rows = await prisma.aiChatMessage.findMany({
      where: {
        userId,
        mode: AiPersonaMode.COACH,
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: MAX_PERSISTED_CHAT_MESSAGES,
    });

    return rows.reverse().map((r) => ({
      id: r.id,
      role: r.role === "assistant" ? "assistant" : "user",
      content: r.content,
      mode: "COACH",
      createdAt: r.createdAt.toISOString(),
    }));
  } catch (err: unknown) {
    const e = err as { code?: string };
    if (e?.code === "P2021" || e?.code === "P2022") {
      return [];
    }
    throw err;
  }
}

/**
 * Menyimpan pesan chat AI (user / assistant) ke database.
 * Mendukung optional `id` (UUID) agar sinkron langsung antara state UI dan database.
 */
export async function saveAiChatMessage(params: {
  id?: string;
  userId: string;
  role: "user" | "assistant";
  content: string;
  mode: AiPersonaModeType;
}): Promise<void> {
  const clean = params.content.trim();
  if (!clean) return;
  try {
    await prisma.aiChatMessage.create({
      data: {
        ...(params.id ? { id: params.id } : {}),
        userId: params.userId,
        role: params.role,
        content: clean,
        mode: AiPersonaMode.COACH,
      },
    });
  } catch (err: unknown) {
    const e = err as { code?: string };
    if (e?.code !== "P2021" && e?.code !== "P2022") {
      console.error("[saveAiChatMessage]", err);
    }
  }
}

export interface ChatTimelineNode {
  id: string;
  role: "user" | "assistant";
  content: string;
}

export type ChatTruncationPlan =
  | {
      ok: true;
      targetIndex: number;
      deleteIds: string[];
      contextMessages: ChatTimelineNode[];
      prompt: string;
    }
  | {
      ok: false;
      reason: "NOT_FOUND" | "INVALID_ROLE" | "MISSING_PRECEDING_USER";
    };

/**
 * Fungsi murni untuk menghitung pemangkasan timeline chat pada aksi Edit atau Retry (ala ChatGPT).
 */
export function planChatTruncation(
  orderedMessages: ChatTimelineNode[],
  targetMessageId: string,
  action: "edit" | "retry",
  editedContent?: string
): ChatTruncationPlan {
  const idx = orderedMessages.findIndex((m) => m.id === targetMessageId);
  if (idx === -1) {
    return { ok: false, reason: "NOT_FOUND" };
  }

  const target = orderedMessages[idx];
  if (action === "edit") {
    if (target.role !== "user") {
      return { ok: false, reason: "INVALID_ROLE" };
    }
    const nextPrompt = (editedContent ?? target.content).trim();
    const prefix = orderedMessages.slice(0, idx);
    return {
      ok: true,
      targetIndex: idx,
      deleteIds: orderedMessages.slice(idx + 1).map((m) => m.id),
      contextMessages: [...prefix, { ...target, content: nextPrompt }],
      prompt: nextPrompt,
    };
  }

  // action === "retry"
  if (target.role !== "assistant") {
    return { ok: false, reason: "INVALID_ROLE" };
  }
  const precedingUser = orderedMessages[idx - 1];
  if (!precedingUser || precedingUser.role !== "user") {
    return { ok: false, reason: "MISSING_PRECEDING_USER" };
  }
  return {
    ok: true,
    targetIndex: idx,
    deleteIds: orderedMessages.slice(idx).map((m) => m.id),
    contextMessages: orderedMessages.slice(0, idx),
    prompt: precedingUser.content,
  };
}

/**
 * Validasi awal sebelum konsumsi kuota agar pesan tidak ditemukan tidak memakan kuota harian.
 */
export async function previewChatActionTarget(params: {
  userId: string;
  mode: AiPersonaModeType;
  targetMessageId: string;
  action: "edit" | "retry";
  editedContent?: string;
}): Promise<ChatTruncationPlan> {
  void params.mode;
  const rows = await prisma.aiChatMessage.findMany({
    where: { userId: params.userId, mode: AiPersonaMode.COACH },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { id: true, role: true, content: true },
  });

  const nodes: ChatTimelineNode[] = rows.map((r) => ({
    id: r.id,
    role: r.role === "assistant" ? "assistant" : "user",
    content: r.content,
  }));

  return planChatTruncation(nodes, params.targetMessageId, params.action, params.editedContent);
}

/**
 * Menerapkan pemangkasan & pembaruan pesan secara atomik di database untuk aksi Edit / Retry.
 */
export async function applyChatEditOrRetryInDb(params: {
  userId: string;
  mode: AiPersonaModeType;
  targetMessageId: string;
  action: "edit" | "retry";
  editedContent?: string;
}): Promise<ChatTruncationPlan> {
  void params.mode;
  return prisma.$transaction(async (tx) => {
    const rows = await tx.aiChatMessage.findMany({
      where: { userId: params.userId, mode: AiPersonaMode.COACH },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: { id: true, role: true, content: true },
    });

    const nodes: ChatTimelineNode[] = rows.map((r) => ({
      id: r.id,
      role: r.role === "assistant" ? "assistant" : "user",
      content: r.content,
    }));

    const plan = planChatTruncation(nodes, params.targetMessageId, params.action, params.editedContent);
    if (!plan.ok) return plan;

    if (plan.deleteIds.length > 0) {
      await tx.aiChatMessage.deleteMany({
        where: {
          userId: params.userId,
          id: { in: plan.deleteIds },
        },
      });
    }

    if (params.action === "edit") {
      await tx.aiChatMessage.update({
        where: { id: params.targetMessageId },
        data: { content: plan.prompt },
      });
    }

    return plan;
  });
}

/**
 * Menghapus riwayat chat AI milik user untuk mode tertentu.
 */
export async function clearAiChatHistory(
  userId: string,
  mode: AiPersonaModeType = "COACH"
): Promise<void> {
  void mode;
  try {
    await prisma.aiChatMessage.deleteMany({
      where: {
        userId,
        mode: AiPersonaMode.COACH,
      },
    });
  } catch (err: unknown) {
    const e = err as { code?: string };
    if (e?.code !== "P2021" && e?.code !== "P2022") {
      throw err;
    }
  }
}

/**
 * Membangun ringkasan konteks belajar 8 minggu milik user (pribadi).
 * Tanpa nama, tanpa email, dan tanpa catatan sesi (kecuali diminta eksplisit).
 */
export async function buildUserStudyContext(
  userId: string,
  includeNotes: boolean = false
) {
  const todayKey = wibDayKey(new Date());
  const eightWeeksAgoKey = offsetDateKey(todayKey, -56);

  // Ambil preferensi
  const preference = await prisma.studyPreference.findUnique({
    where: { userId },
  });

  const weeklyTargetMin = preference?.weeklyTargetMin || 600;
  const minActiveDayMin = preference?.minActiveDayMin || 25;

  // 1. Agregasi harian 8 minggu
  const dailyRows = await getDailyStudyAggregation(userId, eightWeeksAgoKey, todayKey);

  // 2. Breakdown mata kuliah 8 minggu
  const courses = await getCourseBreakdown(userId, eightWeeksAgoKey, todayKey);

  // 3. Rasio sesi
  const completion = await getSessionCompletionRatio(userId, eightWeeksAgoKey, todayKey);

  // 4. Rekor mingguan & tren
  const weeklyRecords = await getWeeklyTrendRecords(userId);
  const trend = calculateStudyTrend(
    weeklyRecords.thisWeekMinutes,
    weeklyRecords.pastWeeksMinutes,
    weeklyRecords.availableWeeksCount
  );

  // 5. Streak
  const dailyMap = new Map<string, number>();
  for (const r of dailyRows) {
    dailyMap.set(r.day_key, r.total_minutes);
  }
  const streak = calculateTolerantStreak(dailyMap, minActiveDayMin, todayKey);

  // 6. Konsistensi minggu ini
  const activeDaysThisWeek = dailyRows
    .filter((r) => r.day_key >= offsetDateKey(todayKey, -6) && r.total_minutes >= minActiveDayMin)
    .length;

  const consistency = calculateWeeklyConsistencyScore({
    weeklyActualMinutes: weeklyRecords.thisWeekMinutes,
    weeklyTargetMinutes: weeklyTargetMin,
    activeDaysInWeek: activeDaysThisWeek,
    startedSessionsCount: completion.startedCount,
    completedSessionsCount: completion.completedCount,
    hasFullWeekData: weeklyRecords.availableWeeksCount >= 1,
  });

  // 7. Catatan singkat (hanya jika includeNotes = true)
  let sessionNotes: { date: string; note: string }[] | undefined = undefined;
  if (includeNotes) {
    const sessionsWithNotes = await prisma.focusSession.findMany({
      where: {
        userId,
        note: { not: null },
      },
      orderBy: { startedAt: "desc" },
      take: 10,
      select: {
        startedAt: true,
        note: true,
      },
    });

    sessionNotes = sessionsWithNotes.map((s) => ({
      date: formatWib(s.startedAt, "date-short"),
      note: (s.note || "").slice(0, 150),
    }));
  }

  // 7b. Ringkasan sesi relaksasi Box Breathing 14 hari terakhir & Life Systems
  const fourteenDaysAgoKey = offsetDateKey(todayKey, -13);
  const [breathingSummary, routineSummary] = await Promise.all([
    getBreathingAnalyticsSummary(userId, fourteenDaysAgoKey, todayKey),
    getRoutineAiSummary(userId),
  ]);

  return {
    zone: "Asia/Jakarta (WIB)",
    today: todayKey,
    preference: {
      weeklyTargetMin,
      minActiveDayMin,
    },
    metrics: {
      currentStreakDays: streak.currentStreakDays,
      longestStreakDays: streak.longestStreakDays,
      consistencyScore: consistency.score,
      consistencyExplanation: consistency.explanation,
      trendDirection: trend.direction,
      trendLabel: trend.label,
      completionRatePercent: completion.completionRatio,
      totalSessionsStarted: completion.startedCount,
      totalSessionsCompleted: completion.completedCount,
    },
    subjectDistribution: courses.map((c) => ({
      name: c.course_name,
      totalMinutes: c.total_minutes,
      sessionCount: c.session_count,
    })),
    recentDailyMinutes: dailyRows.slice(-14).map((d) => ({
      date: d.day_key,
      minutes: d.total_minutes,
    })),
    recoveryBreathing: {
      sessionsLast14Days: breathingSummary.totalSessions,
      minutesLast14Days: breathingSummary.totalMinutes,
      moodImprovedSessions: breathingSummary.moodImprovedCount,
      lastMoodAfter: breathingSummary.lastMoodAfter,
    },
    lifeSystemRoutine: routineSummary,
    notes: sessionNotes,
  };
}

// ==========================================
// TOOL EXECUTORS (READ-ONLY, VALIDATED)
// ==========================================

export const CompareStudyPeriodsSchema = z.object({
  startDate1: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate1: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startDate2: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate2: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export const SubjectBreakdownSchema = z.object({
  daysCount: z.number().int().min(7).max(90).default(30),
});

export const UpcomingTasksSchema = z.object({
  limit: z.number().int().min(1).max(10).default(5),
});

export const StudyPlanSchema = z.object({
  availableHoursPerDay: z.number().min(0.5).max(12).default(2),
  focusSubjectIds: z.array(z.string()).optional(),
});

export async function executeGetStudySummary(userId: string) {
  const context = await buildUserStudyContext(userId, false);
  return {
    weeklyTargetMin: context.preference.weeklyTargetMin,
    currentStreak: context.metrics.currentStreakDays,
    longestStreak: context.metrics.longestStreakDays,
    consistencyScore: context.metrics.consistencyScore,
    consistencyDetail: context.metrics.consistencyExplanation,
    trend: context.metrics.trendLabel,
    completionRate: `${context.metrics.completionRatePercent}%`,
    sessionsStarted: context.metrics.totalSessionsStarted,
    sessionsCompleted: context.metrics.totalSessionsCompleted,
  };
}

export async function executeCompareStudyPeriods(
  userId: string,
  args: z.infer<typeof CompareStudyPeriodsSchema>
) {
  const [period1, period2] = await Promise.all([
    getDailyStudyAggregation(userId, args.startDate1, args.endDate1),
    getDailyStudyAggregation(userId, args.startDate2, args.endDate2),
  ]);

  const totalMin1 = period1.reduce((acc, r) => acc + r.total_minutes, 0);
  const totalMin2 = period2.reduce((acc, r) => acc + r.total_minutes, 0);
  const count1 = period1.reduce((acc, r) => acc + r.session_count, 0);
  const count2 = period2.reduce((acc, r) => acc + r.session_count, 0);

  return {
    period1: {
      range: `${args.startDate1} s/d ${args.endDate1}`,
      totalMinutes: totalMin1,
      totalHours: Math.round((totalMin1 / 60) * 10) / 10,
      sessionCount: count1,
    },
    period2: {
      range: `${args.startDate2} s/d ${args.endDate2}`,
      totalMinutes: totalMin2,
      totalHours: Math.round((totalMin2 / 60) * 10) / 10,
      sessionCount: count2,
    },
    differenceMinutes: totalMin1 - totalMin2,
    percentChange: totalMin2 > 0 ? Math.round(((totalMin1 - totalMin2) / totalMin2) * 100) : null,
  };
}

export async function executeGetSubjectStudyBreakdown(
  userId: string,
  args: z.infer<typeof SubjectBreakdownSchema>
) {
  const todayKey = wibDayKey(new Date());
  const startKey = offsetDateKey(todayKey, -args.daysCount);

  const courses = await getCourseBreakdown(userId, startKey, todayKey);
  const totalAllMin = courses.reduce((acc, c) => acc + c.total_minutes, 0);

  return {
    daysAnalyzed: args.daysCount,
    totalMinutes: totalAllMin,
    totalHours: Math.round((totalAllMin / 60) * 10) / 10,
    breakdown: courses.map((c) => ({
      courseName: c.course_name,
      courseCode: c.course_code,
      totalMinutes: c.total_minutes,
      sessionCount: c.session_count,
      percentage: totalAllMin > 0 ? Math.round((c.total_minutes / totalAllMin) * 100) : 0,
    })),
  };
}

/**
 * Mengambil daftar tugas mendatang.
 * PENTING: Judul tugas dibatasi 80 karakter dan diisolasi sebagai data tidak tepercaya.
 */
export async function executeGetUpcomingTasks(
  userId: string,
  args: z.infer<typeof UpcomingTasksSchema>
) {
  const memberships = await prisma.workspaceMember.findMany({
    where: {
      profileId: userId,
      workspace: { deletedAt: null },
    },
    select: { workspaceId: true },
  });
  const wsIds = memberships.map((m) => m.workspaceId);
  const now = new Date();

  const scopeBranches = [
    {
      workspaceId: null,
      createdById: userId,
      status: { not: "DONE" as const },
    },
    ...(wsIds.length > 0
      ? [
          {
            workspaceId: { in: wsIds },
            status: { not: "DONE" as const },
            OR: [
              { targetType: "ALL" as const },
              { assignments: { some: { profileId: userId } } },
            ],
            progresses: {
              none: {
                profileId: userId,
                status: "DONE" as const,
              },
            },
          },
        ]
      : []),
  ];

  const tasks = await prisma.task.findMany({
    where: {
      deletedAt: null,
      deadline: { gte: now },
      AND: [
        { OR: scopeBranches },
        {
          OR: [
            { courseId: null },
            { course: { archivedAt: null, deletedAt: null } },
          ],
        },
      ],
    },
    orderBy: { deadline: "asc" },
    take: args.limit,
    include: {
      course: {
        select: { name: true, code: true },
      },
      progresses: {
        where: { profileId: userId },
        select: { status: true },
      },
    },
  });

  return {
    tasksCount: tasks.length,
    tasks: tasks.map((t) => ({
      id: t.id,
      title: t.title.slice(0, 80), // Dibatasi panjangnya
      course: t.course?.name || (t.workspaceId ? "Umum" : "Pribadi"),
      deadline: t.deadline ? formatWib(t.deadline, "datetime-short") : "-",
      myProgress:
        t.workspaceId === null ? t.status : t.progresses[0]?.status || "Belum Dimulai",
    })),
  };
}

export async function executeGenerateStudyPlan(
  userId: string,
  args: z.infer<typeof StudyPlanSchema>
) {
  const upcoming = await executeGetUpcomingTasks(userId, { limit: 5 });
  const subjects = await executeGetSubjectStudyBreakdown(userId, { daysCount: 14 });

  return {
    availableHoursPerDay: args.availableHoursPerDay,
    upcomingDeadlines: upcoming.tasks,
    recentSubjectFocus: subjects.breakdown.slice(0, 4),
    advice: "Gunakan data ini untuk menyusun saran alokasi sesi Pomodoro 25 menit yang seimbang sesuai tenggat waktu terdekat.",
  };
}
