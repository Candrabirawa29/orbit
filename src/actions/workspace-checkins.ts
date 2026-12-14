"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import {
  assertCanMutateWorkspace,
  requireWorkspaceContext,
} from "@/lib/auth/session";
import { getWibDayOfWeek, offsetDateKey, wibDayKey } from "@/lib/datetime";
import {
  GoalCheckInStatusValue,
  SafeWorkspaceGoalCheckInDto,
  sanitizeGoalCheckInRow,
  workspaceGoalCheckInSchema,
} from "@/lib/social/goal-checkin-logic";

export async function getCurrentWeekStartKeyWib(): Promise<string> {
  const todayKey = wibDayKey(new Date());
  const dow = getWibDayOfWeek(todayKey);
  return offsetDateKey(todayKey, -(dow - 1));
}

/**
 * Mengambil feed check-in target mingguan opt-in di ruang belajar (tanpa leaderboard menit / catatan fokus privat).
 */
export async function getWorkspaceWeeklyCheckInsAction(
  workspaceId: string,
  weekStartKey?: string
): Promise<{
  weekStartKey: string;
  items: SafeWorkspaceGoalCheckInDto[];
}> {
  const ctx = await requireWorkspaceContext(workspaceId);
  const resolvedWeek = weekStartKey || (await getCurrentWeekStartKeyWib());

  const rows = await prisma.workspaceGoalCheckIn.findMany({
    where: {
      workspaceId: ctx.workspace.id,
      weekStartKey: resolvedWeek,
      profile: { isActive: true, deletedAt: null },
    },
    include: {
      profile: { select: { name: true } },
    },
    orderBy: { updatedAt: "desc" },
    take: 40,
  });

  return {
    weekStartKey: resolvedWeek,
    items: rows.map((r) => sanitizeGoalCheckInRow(r, ctx.user.id)),
  };
}

/**
 * Menyimpan atau memperbarui target mingguan opt-in milik anggota aktif ruang belajar.
 */
export async function upsertWorkspaceWeeklyCheckInAction(input: {
  workspaceId: string;
  weekStartKey?: string;
  goalText: string;
  status?: GoalCheckInStatusValue;
}): Promise<{ success: boolean; item?: SafeWorkspaceGoalCheckInDto; error?: string }> {
  const ctx = await requireWorkspaceContext(input.workspaceId);
  assertCanMutateWorkspace(ctx);

  const weekStartKey = input.weekStartKey || (await getCurrentWeekStartKeyWib());
  const parsed = workspaceGoalCheckInSchema.safeParse({
    workspaceId: ctx.workspace.id,
    weekStartKey,
    goalText: input.goalText,
    status: input.status ?? "PLANNED",
  });
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Input check-in mingguan tidak valid.",
    };
  }

  const saved = await prisma.workspaceGoalCheckIn.upsert({
    where: {
      workspaceId_profileId_weekStartKey: {
        workspaceId: ctx.workspace.id,
        profileId: ctx.user.id,
        weekStartKey: parsed.data.weekStartKey,
      },
    },
    create: {
      workspaceId: ctx.workspace.id,
      profileId: ctx.user.id,
      weekStartKey: parsed.data.weekStartKey,
      goalText: parsed.data.goalText,
      status: parsed.data.status,
    },
    update: {
      goalText: parsed.data.goalText,
      status: parsed.data.status,
    },
    include: {
      profile: { select: { name: true } },
    },
  });

  revalidatePath(`/w/${ctx.workspace.slug}`);
  return {
    success: true,
    item: sanitizeGoalCheckInRow(saved, ctx.user.id),
  };
}

/**
 * Menghapus check-in target mingguan milik user sendiri (kontrol penuh opt-out kapan saja).
 */
export async function deleteWorkspaceWeeklyCheckInAction(
  workspaceId: string,
  weekStartKey?: string
): Promise<{ success: boolean }> {
  const ctx = await requireWorkspaceContext(workspaceId);
  assertCanMutateWorkspace(ctx);
  const resolvedWeek = weekStartKey || (await getCurrentWeekStartKeyWib());

  await prisma.workspaceGoalCheckIn.deleteMany({
    where: {
      workspaceId: ctx.workspace.id,
      profileId: ctx.user.id,
      weekStartKey: resolvedWeek,
    },
  });

  revalidatePath(`/w/${ctx.workspace.slug}`);
  return { success: true };
}
