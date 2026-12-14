"use server";

import { prisma } from "@/lib/prisma";
import { requireUser, assertCanMutate } from "@/lib/auth/session";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  BreathingSessionRecordDto,
  BreathingSummaryDto,
  summarizeBreathingSessions,
} from "@/lib/focus/breathing-logic";
import { wibDayKey, offsetDateKey } from "@/lib/datetime";
import { getBreathingAnalyticsSummary } from "@/lib/analytics/study-queries";

const RecordBreathingSchema = z.object({
  patternKey: z.enum([
    "CYCLIC_SIGHING",
    "SLOW_6BPM",
    "BOX_4444",
    "RESET_4242",
    "RELAX_478",
    "CUSTOM",
  ]),
  inhaleSec: z.number().int().min(2).max(12),
  holdInSec: z.number().int().min(0).max(12),
  exhaleSec: z.number().int().min(2).max(15),
  holdOutSec: z.number().int().min(0).max(12),
  cycles: z.number().int().min(1).max(200),
  durationSec: z.number().int().min(10).max(7200),
  moodBefore: z.enum(["TEGANG", "LELAH", "BIASA", "TENANG", "FOKUS"]).nullable().optional(),
  moodAfter: z.enum(["TEGANG", "LELAH", "BIASA", "TENANG", "FOKUS"]).nullable().optional(),
  source: z.enum(["STANDALONE", "POMODORO_BREAK", "PRE_FOCUS", "AI_COACH"]).default("STANDALONE"),
});

export type RecordBreathingInput = z.infer<typeof RecordBreathingSchema>;

export async function recordBreathingSessionAction(rawInput: RecordBreathingInput): Promise<{
  success: boolean;
  session?: BreathingSessionRecordDto;
  error?: string;
}> {
  const userSession = await requireUser();
  try {
    assertCanMutate(userSession);
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Mode pratinjau tidak dapat menyimpan sesi.",
    };
  }

  const parsed = RecordBreathingSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      error: "Data sesi pernapasan tidak valid (minimal durasi 10 detik & 1 siklus).",
    };
  }

  const data = parsed.data;
  const userId = userSession.user!.id;

  const created = await prisma.breathingSession.create({
    data: {
      userId,
      patternKey: data.patternKey,
      inhaleSec: data.inhaleSec,
      holdInSec: data.holdInSec,
      exhaleSec: data.exhaleSec,
      holdOutSec: data.holdOutSec,
      cycles: data.cycles,
      durationSec: data.durationSec,
      moodBefore: data.moodBefore ?? null,
      moodAfter: data.moodAfter ?? null,
      source: data.source,
    },
  });

  revalidatePath("/home/breathing");
  revalidatePath("/home/focus");
  revalidatePath("/home/study-analytics");

  return {
    success: true,
    session: {
      id: created.id,
      patternKey: created.patternKey,
      inhaleSec: created.inhaleSec,
      holdInSec: created.holdInSec,
      exhaleSec: created.exhaleSec,
      holdOutSec: created.holdOutSec,
      cycles: created.cycles,
      durationSec: created.durationSec,
      moodBefore: created.moodBefore,
      moodAfter: created.moodAfter,
      source: created.source,
      completedAt: created.completedAt.toISOString(),
    },
  };
}

export async function getBreathingOverviewAction(limit: number = 12): Promise<{
  recentSessions: BreathingSessionRecordDto[];
  last7DaysSummary: BreathingSummaryDto;
  todayMinutes: number;
}> {
  const userSession = await requireUser();
  const userId = userSession.user!.id;
  const safeLimit = Math.max(1, Math.min(30, limit));

  const todayKey = wibDayKey(new Date());
  const sevenDaysAgoKey = offsetDateKey(todayKey, -6);

  try {
    const [rows, last7DaysSummary, todaySummary] = await Promise.all([
      prisma.breathingSession.findMany({
        where: { userId },
        orderBy: { completedAt: "desc" },
        take: safeLimit,
      }),
      getBreathingAnalyticsSummary(userId, sevenDaysAgoKey, todayKey),
      getBreathingAnalyticsSummary(userId, todayKey, todayKey),
    ]);

    const recentSessions: BreathingSessionRecordDto[] = rows.map((r) => ({
      id: r.id,
      patternKey: r.patternKey,
      inhaleSec: r.inhaleSec,
      holdInSec: r.holdInSec,
      exhaleSec: r.exhaleSec,
      holdOutSec: r.holdOutSec,
      cycles: r.cycles,
      durationSec: r.durationSec,
      moodBefore: r.moodBefore,
      moodAfter: r.moodAfter,
      source: r.source,
      completedAt: r.completedAt.toISOString(),
    }));

    return {
      recentSessions,
      last7DaysSummary,
      todayMinutes: todaySummary.totalMinutes,
    };
  } catch (err: unknown) {
    const e = err as { code?: string };
    if (e?.code === "P2021" || e?.code === "P2022") {
      return {
        recentSessions: [],
        last7DaysSummary: summarizeBreathingSessions([]),
        todayMinutes: 0,
      };
    }
    throw err;
  }
}

export async function deleteBreathingSessionAction(sessionId: string): Promise<{
  success: boolean;
  error?: string;
}> {
  const userSession = await requireUser();
  try {
    assertCanMutate(userSession);
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Aksi ditolak.",
    };
  }

  const idParse = z.string().uuid().safeParse(sessionId);
  if (!idParse.success) {
    return { success: false, error: "ID sesi tidak valid." };
  }

  await prisma.breathingSession.deleteMany({
    where: {
      id: idParse.data,
      userId: userSession.user!.id,
    },
  });

  revalidatePath("/home/breathing");
  revalidatePath("/home/study-analytics");

  return { success: true };
}
