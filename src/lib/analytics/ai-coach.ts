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
import { AiChatMessageDto, AiChatThreadDto, AiQuotaStatusDto, AiThreadSourceType } from "@/types/analytics";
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
const MAX_PERSISTED_THREADS = 50;

export function deriveThreadTitle(params: {
  customTitle?: string | null;
  sourceLabel?: string | null;
  firstPrompt?: string | null;
}): string {
  const clean = (val?: string | null) =>
    (val || "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 60);

  const custom = clean(params.customTitle);
  if (custom) return custom;

  const source = clean(params.sourceLabel);
  if (source) return source;

  const prompt = clean(params.firstPrompt);
  if (prompt) {
    return prompt.length >= 60 ? `${prompt.slice(0, 57).trimEnd()}...` : prompt;
  }

  return "Obrolan Baru";
}

function normalizeThreadSourceType(raw: string | null | undefined): AiThreadSourceType {
  if (raw === "MATERIAL" || raw === "COURSE" || raw === "DOCUMENT") return raw;
  return "GENERAL";
}

const threadInclude = {
  course: { select: { id: true, name: true, code: true, termLabel: true } },
  material: {
    select: {
      id: true,
      title: true,
      materialType: true,
      course: { select: { name: true } },
      topic: { select: { title: true } },
    },
  },
  document: {
    select: {
      id: true,
      title: true,
      type: true,
      course: { select: { name: true } },
    },
  },
  _count: { select: { messages: true } },
} as const;

type ThreadRowWithInclude = {
  id: string;
  title: string;
  sourceType: string;
  courseId: string | null;
  materialId: string | null;
  documentId: string | null;
  createdAt: Date;
  updatedAt: Date;
  course: { id: string; name: string; code: string | null; termLabel: string | null } | null;
  material: {
    id: string;
    title: string;
    materialType: string;
    course: { name: string } | null;
    topic: { title: string } | null;
  } | null;
  document: {
    id: string;
    title: string;
    type: string;
    course: { name: string } | null;
  } | null;
  _count: { messages: number };
};

export function serializeAiChatThread(row: ThreadRowWithInclude): AiChatThreadDto {
  const sourceType = normalizeThreadSourceType(row.sourceType);
  let sourceLabel: string | null = null;
  let sourceSubLabel: string | null = null;

  if (sourceType === "MATERIAL") {
    sourceLabel = row.material?.title ?? "Materi dihapus";
    sourceSubLabel = [
      row.material?.course?.name || "Materi",
      row.material?.topic?.title || null,
    ]
      .filter(Boolean)
      .join(" · ");
  } else if (sourceType === "COURSE") {
    sourceLabel = row.course?.name ?? "Mata kuliah dihapus";
    sourceSubLabel = [row.course?.code || "Mata Kuliah", row.course?.termLabel || null]
      .filter(Boolean)
      .join(" · ");
  } else if (sourceType === "DOCUMENT") {
    sourceLabel = row.document?.title ?? "Catatan dihapus";
    sourceSubLabel = row.document?.course?.name
      ? `Catatan · ${row.document.course.name}`
      : "Catatan Pribadi";
  }

  return {
    id: row.id,
    title: row.title,
    sourceType,
    courseId: row.courseId,
    materialId: row.materialId,
    documentId: row.documentId,
    sourceLabel,
    sourceSubLabel,
    messageCount: row._count.messages,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listAiChatThreads(userId: string): Promise<AiChatThreadDto[]> {
  try {
    const rows = await prisma.aiChatThread.findMany({
      where: { userId },
      orderBy: { updatedAt: "desc" },
      take: MAX_PERSISTED_THREADS,
      include: threadInclude,
    });
    return rows.map((r) =>
      serializeAiChatThread({
        ...r,
        material: r.material
          ? { ...r.material, materialType: String(r.material.materialType) }
          : null,
        document: r.document ? { ...r.document, type: String(r.document.type) } : null,
      })
    );
  } catch (err: unknown) {
    const e = err as { code?: string };
    if (e?.code === "P2021" || e?.code === "P2022") {
      return [];
    }
    throw err;
  }
}

export async function getAiChatThreadById(userId: string, threadId: string) {
  return prisma.aiChatThread.findFirst({
    where: { id: threadId, userId },
    include: threadInclude,
  });
}

export async function createAiChatThread(params: {
  userId: string;
  title: string;
  sourceType: AiThreadSourceType;
  courseId?: string | null;
  materialId?: string | null;
  documentId?: string | null;
}): Promise<AiChatThreadDto> {
  const row = await prisma.aiChatThread.create({
    data: {
      userId: params.userId,
      title: params.title.trim().slice(0, 80) || "Obrolan Baru",
      sourceType: params.sourceType,
      courseId: params.sourceType === "COURSE" ? params.courseId ?? null : null,
      materialId: params.sourceType === "MATERIAL" ? params.materialId ?? null : null,
      documentId: params.sourceType === "DOCUMENT" ? params.documentId ?? null : null,
    },
    include: threadInclude,
  });

  return serializeAiChatThread({
    ...row,
    material: row.material
      ? { ...row.material, materialType: String(row.material.materialType) }
      : null,
    document: row.document ? { ...row.document, type: String(row.document.type) } : null,
  });
}

export async function updateAiChatThread(
  userId: string,
  threadId: string,
  data: {
    title?: string;
    sourceType?: AiThreadSourceType;
    courseId?: string | null;
    materialId?: string | null;
    documentId?: string | null;
  }
): Promise<AiChatThreadDto | null> {
  const existing = await prisma.aiChatThread.findFirst({
    where: { id: threadId, userId },
    select: { id: true },
  });
  if (!existing) return null;

  const updatePayload: {
    title?: string;
    sourceType?: string;
    courseId?: string | null;
    materialId?: string | null;
    documentId?: string | null;
  } = {};

  if (typeof data.title === "string") {
    const cleanTitle = data.title.trim().slice(0, 80);
    if (cleanTitle) updatePayload.title = cleanTitle;
  }
  if (data.sourceType) {
    updatePayload.sourceType = data.sourceType;
    updatePayload.courseId = data.sourceType === "COURSE" ? data.courseId ?? null : null;
    updatePayload.materialId = data.sourceType === "MATERIAL" ? data.materialId ?? null : null;
    updatePayload.documentId = data.sourceType === "DOCUMENT" ? data.documentId ?? null : null;
  }

  const row = await prisma.aiChatThread.update({
    where: { id: threadId },
    data: updatePayload,
    include: threadInclude,
  });

  return serializeAiChatThread({
    ...row,
    material: row.material
      ? { ...row.material, materialType: String(row.material.materialType) }
      : null,
    document: row.document ? { ...row.document, type: String(row.document.type) } : null,
  });
}

export async function deleteAiChatThread(userId: string, threadId: string): Promise<boolean> {
  const existing = await prisma.aiChatThread.findFirst({
    where: { id: threadId, userId },
    select: { id: true },
  });
  if (!existing) return false;

  await prisma.aiChatThread.delete({ where: { id: threadId } });
  return true;
}

/**
 * Mengambil riwayat chat AI tersimpan di database untuk satu user & thread tertentu.
 * Jika threadId tidak dikirim, menjaga kompatibilitas dengan pemanggil lama.
 */
export async function getAiChatHistory(
  userId: string,
  mode: AiPersonaModeType = "COACH",
  threadId?: string | null
): Promise<AiChatMessageDto[]> {
  void mode;
  try {
    const rows = await prisma.aiChatMessage.findMany({
      where: {
        userId,
        mode: AiPersonaMode.COACH,
        ...(threadId ? { threadId } : {}),
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: MAX_PERSISTED_CHAT_MESSAGES,
    });

    return rows.reverse().map((r) => ({
      id: r.id,
      threadId: r.threadId,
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
 * Mendukung optional `id` (UUID) dan `threadId` agar sinkron langsung antara state UI dan database.
 */
export async function saveAiChatMessage(params: {
  id?: string;
  userId: string;
  threadId?: string | null;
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
        threadId: params.threadId ?? null,
        role: params.role,
        content: clean,
        mode: AiPersonaMode.COACH,
      },
    });
    if (params.threadId) {
      await prisma.aiChatThread.updateMany({
        where: { id: params.threadId, userId: params.userId },
        data: { updatedAt: new Date() },
      });
    }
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
  threadId?: string | null;
  targetMessageId: string;
  action: "edit" | "retry";
  editedContent?: string;
}): Promise<ChatTruncationPlan> {
  void params.mode;
  const rows = await prisma.aiChatMessage.findMany({
    where: {
      userId: params.userId,
      mode: AiPersonaMode.COACH,
      ...(params.threadId ? { threadId: params.threadId } : {}),
    },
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
  threadId?: string | null;
  targetMessageId: string;
  action: "edit" | "retry";
  editedContent?: string;
}): Promise<ChatTruncationPlan> {
  void params.mode;
  return prisma.$transaction(async (tx) => {
    const rows = await tx.aiChatMessage.findMany({
      where: {
        userId: params.userId,
        mode: AiPersonaMode.COACH,
        ...(params.threadId ? { threadId: params.threadId } : {}),
      },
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

    if (params.threadId) {
      await tx.aiChatThread.updateMany({
        where: { id: params.threadId, userId: params.userId },
        data: { updatedAt: new Date() },
      });
    }

    return plan;
  });
}

/**
 * Menghapus riwayat chat AI milik user untuk thread tertentu atau seluruh pesan legacy.
 */
export async function clearAiChatHistory(
  userId: string,
  mode: AiPersonaModeType = "COACH",
  threadId?: string | null
): Promise<void> {
  void mode;
  try {
    if (threadId) {
      await deleteAiChatThread(userId, threadId);
      return;
    }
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
