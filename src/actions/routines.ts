"use server";

import { prisma } from "@/lib/prisma";
import {
  assertCanMutate,
  assertCanMutateWorkspace,
  requireUser,
  requireWorkspaceContext,
} from "@/lib/auth/session";
import { canManageWorkspaceSettings } from "@/lib/auth/rbac";
import { ModerationStatus, TemplateScope } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { wibDayKey } from "@/lib/datetime";
import {
  RoutineArea,
  RoutineItemInput,
  RoutineLinkedModule,
  RoutineTimeBlock,
  fuseRoutineItems,
  inferTimeBlockFromMinute,
  resolveCourseScheduleConflicts,
} from "@/lib/routines/routine-logic";
import { getUserCourseScheduleWindows } from "@/lib/routines/routine-queries";
import { getDailyStudyAggregation, getBreathingAnalyticsSummary } from "@/lib/analytics/study-queries";

const RoutineItemSchema = z.object({
  id: z.string().uuid().optional(),
  timeBlock: z.enum(["MORNING", "LEARNING", "AFTERNOON", "EVENING"]).optional(),
  startMinute: z.number().int().min(0).max(1439),
  durationMin: z.number().int().min(5).max(300),
  title: z.string().trim().min(2).max(100),
  description: z.string().trim().max(300).nullable().optional(),
  area: z.enum(["PHYSICAL", "INTELLECTUAL", "MENTAL", "DISCIPLINE"]),
  linkedModule: z.enum(["NONE", "FOCUS", "BREATHING", "KOSAKATA", "TASK"]).default("NONE"),
  isEssential: z.boolean().default(true),
  isEnabled: z.boolean().optional(),
});

const SaveTemplateSchema = z.object({
  templateId: z.string().uuid().optional(),
  title: z.string().trim().min(3).max(80),
  subtitle: z.string().trim().max(140).nullable().optional(),
  description: z.string().trim().min(10).max(1200),
  category: z.enum(["SELF_DEVELOPMENT", "ACADEMIC", "FITNESS", "MINDSET", "CAREER"]),
  difficulty: z.enum(["BEGINNER", "INTERMEDIATE", "INTENSE"]),
  durationDays: z.number().int().min(7).max(90).default(30),
  scope: z.enum(["PRIVATE", "WORKSPACE"]).default("PRIVATE"),
  workspaceId: z.string().uuid().nullable().optional(),
  tags: z.array(z.string().trim().min(1).max(24)).max(6).default([]),
  items: z.array(RoutineItemSchema).min(1).max(24),
});

function canAccessRoutineTemplate(
  template: {
    authorId: string | null;
    workspaceId: string | null;
    scope: TemplateScope;
    publishStatus: ModerationStatus;
    deletedAt: Date | null;
  },
  userId: string,
  memberWorkspaceIds: string[]
): boolean {
  if (template.deletedAt) return false;
  if (template.scope === TemplateScope.SYSTEM) return true;
  if (template.authorId === userId) return true;
  if (
    template.scope === TemplateScope.WORKSPACE &&
    template.workspaceId &&
    memberWorkspaceIds.includes(template.workspaceId)
  ) {
    return true;
  }
  return (
    template.scope === TemplateScope.PUBLIC &&
    template.publishStatus === ModerationStatus.APPROVED
  );
}

const AdoptTemplateSchema = z.object({
  templateId: z.string().uuid(),
  strategy: z.enum(["CREATE_ACTIVE", "FUSION_MERGE"]).default("CREATE_ACTIVE"),
  autoShiftConflicts: z.boolean().default(false),
});

function revalidateRoutinePaths() {
  revalidatePath("/app", "layout");
  revalidatePath("/app/routines");
  revalidatePath("/app/analytics");
  revalidatePath("/home/routines");
  revalidatePath("/home/study-analytics");
}

export async function toggleRoutineDailyCheckAction(rawInput: {
  routineItemId: string;
  dayKey?: string;
}): Promise<{
  success: boolean;
  completed?: boolean;
  verifiedSource?: string | null;
  error?: string;
}> {
  const session = await requireUser();
  try {
    assertCanMutate(session);
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Mode pratinjau tidak dapat mengubah checklist.",
    };
  }

  const idParse = z.string().uuid().safeParse(rawInput.routineItemId);
  if (!idParse.success) {
    return { success: false, error: "ID aktivitas tidak valid." };
  }

  const userId = session.user!.id;
  const targetDay = rawInput.dayKey && /^\d{4}-\d{2}-\d{2}$/.test(rawInput.dayKey)
    ? rawInput.dayKey
    : wibDayKey(new Date());

  const item = await prisma.userRoutineItem.findUnique({
    where: { id: idParse.data },
    include: {
      routine: { select: { userId: true } },
    },
  });

  if (!item || item.routine.userId !== userId) {
    return { success: false, error: "Item rutinitas tidak ditemukan." };
  }

  const existing = await prisma.routineDailyLog.findUnique({
    where: {
      routineItemId_dayKey: {
        routineItemId: item.id,
        dayKey: targetDay,
      },
    },
  });

  if (existing) {
    await prisma.routineDailyLog.delete({ where: { id: existing.id } });
    revalidateRoutinePaths();
    return { success: true, completed: false, verifiedSource: null };
  }

  let verifiedSource = "MANUAL";
  if (item.linkedModule === "FOCUS") {
    const focusToday = await getDailyStudyAggregation(userId, targetDay, targetDay);
    const focusMin = focusToday.reduce((sum, r) => sum + (Number(r.total_minutes) || 0), 0);
    if (focusMin >= 5) verifiedSource = "FOCUS_SESSION";
  } else if (item.linkedModule === "BREATHING") {
    const breathToday = await getBreathingAnalyticsSummary(userId, targetDay, targetDay);
    if (breathToday.totalSessions >= 1) verifiedSource = "BREATHING_SESSION";
  }

  await prisma.routineDailyLog.create({
    data: {
      userId,
      routineItemId: item.id,
      dayKey: targetDay,
      verifiedSource,
    },
  });

  revalidateRoutinePaths();
  return { success: true, completed: true, verifiedSource };
}

export async function adoptRoutineTemplateAction(
  rawInput: z.infer<typeof AdoptTemplateSchema>
): Promise<{
  success: boolean;
  routineId?: string;
  shiftedCount?: number;
  addedCount?: number;
  skippedDuplicates?: number;
  error?: string;
}> {
  const session = await requireUser();
  try {
    assertCanMutate(session);
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Aksi ditolak.",
    };
  }

  const parsed = AdoptTemplateSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { success: false, error: "Parameter adopsi template tidak valid." };
  }

  const { templateId, strategy, autoShiftConflicts } = parsed.data;
  const userId = session.user!.id;

  const template = await prisma.routineTemplate.findUnique({
    where: { id: templateId },
    include: {
      items: { orderBy: [{ startMinute: "asc" }, { order: "asc" }] },
    },
  });

  const userWorkspaceIds = session.workspaces.map((w) => w.id);
  if (!template || !canAccessRoutineTemplate(template, userId, userWorkspaceIds)) {
    return { success: false, error: "Template tidak ditemukan atau bersifat privat." };
  }

  let itemsToUse: RoutineItemInput[] = template.items.map((item, idx) => ({
    sourceItemKey: `${template.id}:${item.id}`,
    timeBlock: item.timeBlock as RoutineTimeBlock,
    startMinute: item.startMinute,
    durationMin: item.durationMin,
    title: item.title,
    description: item.description,
    area: item.area as RoutineArea,
    linkedModule: item.linkedModule as RoutineLinkedModule,
    isEssential: item.isEssential,
    order: idx + 1,
  }));

  let shiftedCount = 0;
  if (autoShiftConflicts) {
    const schedules = await getUserCourseScheduleWindows(userId, userWorkspaceIds);
    const shifted = resolveCourseScheduleConflicts(itemsToUse, schedules);
    itemsToUse = shifted.items;
    shiftedCount = shifted.shiftedCount;
  }

  if (strategy === "FUSION_MERGE") {
    const activeRoutine = await prisma.userRoutine.findFirst({
      where: { userId, isActive: true },
      include: { items: true },
    });

    if (activeRoutine) {
      const existingInputs: RoutineItemInput[] = activeRoutine.items.map((i) => ({
        sourceItemKey: i.sourceItemKey,
        timeBlock: i.timeBlock as RoutineTimeBlock,
        startMinute: i.startMinute,
        durationMin: i.durationMin,
        title: i.title,
        description: i.description,
        area: i.area as RoutineArea,
        linkedModule: i.linkedModule as RoutineLinkedModule,
        isEssential: i.isEssential,
        order: i.order,
      }));

      const fused = fuseRoutineItems(existingInputs, itemsToUse);
      if (fused.itemsToAdd.length > 0) {
        const startOrder = activeRoutine.items.length + 1;
        await prisma.userRoutineItem.createMany({
          data: fused.itemsToAdd.map((item, idx) => ({
            routineId: activeRoutine.id,
            sourceItemKey: item.sourceItemKey ?? null,
            timeBlock: item.timeBlock,
            startMinute: item.startMinute,
            durationMin: item.durationMin,
            title: item.title,
            description: item.description ?? null,
            area: item.area,
            linkedModule: item.linkedModule,
            isEssential: item.isEssential,
            isEnabled: true,
            order: startOrder + idx,
          })),
        });
      }

      revalidateRoutinePaths();
      return {
        success: true,
        routineId: activeRoutine.id,
        shiftedCount,
        addedCount: fused.itemsToAdd.length,
        skippedDuplicates: fused.skippedDuplicates,
      };
    }
  }

  const createdRoutine = await prisma.$transaction(async (tx) => {
    await tx.userRoutine.updateMany({
      where: { userId, isActive: true },
      data: { isActive: false },
    });

    return tx.userRoutine.create({
      data: {
        userId,
        sourceTemplateId: template.id,
        title: template.title,
        description: template.subtitle ?? template.description.slice(0, 180),
        isActive: true,
        recoveryMode: false,
        adoptedVersion: template.version,
        items: {
          create: itemsToUse.map((item, idx) => ({
            sourceItemKey: item.sourceItemKey ?? null,
            timeBlock: item.timeBlock,
            startMinute: item.startMinute,
            durationMin: item.durationMin,
            title: item.title,
            description: item.description ?? null,
            area: item.area,
            linkedModule: item.linkedModule,
            isEssential: item.isEssential,
            isEnabled: true,
            order: idx + 1,
          })),
        },
      },
      select: { id: true },
    });
  });

  revalidateRoutinePaths();
  return {
    success: true,
    routineId: createdRoutine.id,
    shiftedCount,
    addedCount: itemsToUse.length,
    skippedDuplicates: 0,
  };
}

export async function forkRoutineTemplateAction(templateId: string): Promise<{
  success: boolean;
  forkedTemplateId?: string;
  error?: string;
}> {
  const session = await requireUser();
  try {
    assertCanMutate(session);
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Aksi ditolak.",
    };
  }

  const idParse = z.string().uuid().safeParse(templateId);
  if (!idParse.success) {
    return { success: false, error: "ID template tidak valid." };
  }

  const userId = session.user!.id;
  const source = await prisma.routineTemplate.findUnique({
    where: { id: idParse.data },
    include: { items: { orderBy: [{ startMinute: "asc" }, { order: "asc" }] } },
  });

  const userWorkspaceIds = session.workspaces.map((w) => w.id);
  if (!source || !canAccessRoutineTemplate(source, userId, userWorkspaceIds)) {
    return { success: false, error: "Template sumber tidak ditemukan." };
  }

  const forked = await prisma.routineTemplate.create({
    data: {
      authorId: userId,
      workspaceId: null,
      forkedFromId: source.id,
      title: `${source.title} (Fork)`,
      subtitle: source.subtitle,
      description: source.description,
      category: source.category,
      difficulty: source.difficulty,
      durationDays: source.durationDays,
      version: 1,
      scope: TemplateScope.PRIVATE,
      publishStatus: ModerationStatus.NONE,
      tags: source.tags,
      items: {
        create: source.items.map((item, idx) => ({
          timeBlock: item.timeBlock,
          startMinute: item.startMinute,
          durationMin: item.durationMin,
          title: item.title,
          description: item.description,
          area: item.area,
          linkedModule: item.linkedModule,
          isEssential: item.isEssential,
          order: idx + 1,
        })),
      },
    },
    select: { id: true },
  });

  revalidateRoutinePaths();
  return { success: true, forkedTemplateId: forked.id };
}

export async function saveRoutineTemplateAction(
  rawInput: z.infer<typeof SaveTemplateSchema>
): Promise<{
  success: boolean;
  templateId?: string;
  error?: string;
}> {
  const session = await requireUser();
  try {
    assertCanMutate(session);
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Aksi ditolak.",
    };
  }

  const parsed = SaveTemplateSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Data template tidak valid.",
    };
  }

  const data = parsed.data;
  const userId = session.user!.id;

  let targetWorkspaceId: string | null = null;
  if (data.scope === "WORKSPACE") {
    if (!data.workspaceId) {
      return {
        success: false,
        error: "Pilih ruang belajar tujuan jika ingin membagikan template ke ruang.",
      };
    }
    const ctx = await requireWorkspaceContext(data.workspaceId);
    assertCanMutateWorkspace(ctx);
    targetWorkspaceId = ctx.workspace.id;
  }

  const normalizedItems = data.items.map((item, idx) => ({
    timeBlock: item.timeBlock ?? inferTimeBlockFromMinute(item.startMinute),
    startMinute: item.startMinute,
    durationMin: item.durationMin,
    title: item.title,
    description: item.description ?? null,
    area: item.area,
    linkedModule: item.linkedModule,
    isEssential: item.isEssential,
    order: idx + 1,
  }));

  if (data.templateId) {
    const existing = await prisma.routineTemplate.findUnique({
      where: { id: data.templateId },
      select: {
        id: true,
        authorId: true,
        workspaceId: true,
        scope: true,
        slug: true,
        version: true,
        deletedAt: true,
      },
    });

    if (!existing || existing.deletedAt) {
      return { success: false, error: "Template tidak ditemukan." };
    }
    if (existing.scope === TemplateScope.SYSTEM || existing.slug?.startsWith("starter-")) {
      return { success: false, error: "Starter template sistem tidak dapat diubah langsung; silakan fork." };
    }

    let authorized = existing.authorId === userId;
    if (!authorized && existing.scope === TemplateScope.WORKSPACE && existing.workspaceId) {
      try {
        const wsCtx = await requireWorkspaceContext(existing.workspaceId);
        authorized = canManageWorkspaceSettings(wsCtx);
      } catch {
        authorized = false;
      }
    }

    if (!authorized) {
      return {
        success: false,
        error: "Hanya pembuat template ini yang boleh mengedit atau merilis versi baru.",
      };
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.routineTemplateItem.deleteMany({ where: { templateId: existing.id } });
      return tx.routineTemplate.update({
        where: { id: existing.id },
        data: {
          title: data.title,
          subtitle: data.subtitle ?? null,
          description: data.description,
          category: data.category,
          difficulty: data.difficulty,
          durationDays: data.durationDays,
          scope: data.scope as TemplateScope,
          workspaceId: targetWorkspaceId,
          publishStatus: ModerationStatus.NONE,
          tags: data.tags,
          version: existing.version + 1,
          items: {
            create: normalizedItems,
          },
        },
        select: { id: true },
      });
    });

    revalidateRoutinePaths();
    return { success: true, templateId: updated.id };
  }

  const created = await prisma.routineTemplate.create({
    data: {
      authorId: userId,
      workspaceId: targetWorkspaceId,
      title: data.title,
      subtitle: data.subtitle ?? null,
      description: data.description,
      category: data.category,
      difficulty: data.difficulty,
      durationDays: data.durationDays,
      version: 1,
      scope: data.scope as TemplateScope,
      publishStatus: ModerationStatus.NONE,
      tags: data.tags,
      items: {
        create: normalizedItems,
      },
    },
    select: { id: true },
  });

  revalidateRoutinePaths();
  return { success: true, templateId: created.id };
}

export async function deleteRoutineTemplateAction(templateId: string): Promise<{
  success: boolean;
  error?: string;
}> {
  const session = await requireUser();
  try {
    assertCanMutate(session);
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : "Aksi ditolak." };
  }

  const idParse = z.string().uuid().safeParse(templateId);
  if (!idParse.success) return { success: false, error: "ID tidak valid." };

  const existing = await prisma.routineTemplate.findUnique({
    where: { id: idParse.data },
    select: {
      id: true,
      authorId: true,
      workspaceId: true,
      scope: true,
      slug: true,
      deletedAt: true,
    },
  });
  if (!existing || existing.deletedAt) return { success: false, error: "Template tidak ditemukan." };
  if (existing.scope === TemplateScope.SYSTEM || existing.slug?.startsWith("starter-")) {
    return { success: false, error: "Starter template bawaan tidak dapat dihapus." };
  }

  let authorized = existing.authorId === session.user!.id;
  if (!authorized && existing.scope === TemplateScope.WORKSPACE && existing.workspaceId) {
    try {
      const wsCtx = await requireWorkspaceContext(existing.workspaceId);
      authorized = canManageWorkspaceSettings(wsCtx);
    } catch {
      authorized = false;
    }
  }

  if (!authorized) {
    return { success: false, error: "Anda tidak memiliki izin menghapus template ini." };
  }

  await prisma.routineTemplate.update({
    where: { id: existing.id },
    data: { deletedAt: new Date(), deletedById: session.user!.id },
  });
  revalidateRoutinePaths();
  return { success: true };
}

export async function toggleUserRecoveryModeAction(params: {
  routineId: string;
  recoveryMode: boolean;
}): Promise<{ success: boolean; error?: string }> {
  const session = await requireUser();
  try {
    assertCanMutate(session);
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : "Aksi ditolak." };
  }

  const routine = await prisma.userRoutine.findUnique({
    where: { id: params.routineId },
    select: { userId: true },
  });
  if (!routine || routine.userId !== session.user!.id) {
    return { success: false, error: "Rutinitas tidak ditemukan." };
  }

  await prisma.userRoutine.update({
    where: { id: params.routineId },
    data: { recoveryMode: params.recoveryMode },
  });

  revalidateRoutinePaths();
  return { success: true };
}

export async function switchActiveUserRoutineAction(routineId: string): Promise<{
  success: boolean;
  error?: string;
}> {
  const session = await requireUser();
  try {
    assertCanMutate(session);
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : "Aksi ditolak." };
  }

  const userId = session.user!.id;
  const target = await prisma.userRoutine.findUnique({
    where: { id: routineId },
    select: { userId: true },
  });
  if (!target || target.userId !== userId) {
    return { success: false, error: "Rutinitas tidak ditemukan." };
  }

  await prisma.$transaction([
    prisma.userRoutine.updateMany({ where: { userId }, data: { isActive: false } }),
    prisma.userRoutine.update({ where: { id: routineId }, data: { isActive: true } }),
  ]);

  revalidateRoutinePaths();
  return { success: true };
}

export async function upsertUserRoutineItemAction(rawInput: {
  routineId: string;
  item: z.infer<typeof RoutineItemSchema>;
}): Promise<{ success: boolean; error?: string }> {
  const session = await requireUser();
  try {
    assertCanMutate(session);
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : "Aksi ditolak." };
  }

  const parsedItem = RoutineItemSchema.safeParse(rawInput.item);
  if (!parsedItem.success) {
    return {
      success: false,
      error: parsedItem.error.issues[0]?.message || "Data item rutinitas tidak valid.",
    };
  }

  const userId = session.user!.id;
  const routine = await prisma.userRoutine.findUnique({
    where: { id: rawInput.routineId },
    include: { _count: { select: { items: true } } },
  });
  if (!routine || routine.userId !== userId) {
    return { success: false, error: "Rutinitas tidak ditemukan." };
  }

  const itemData = parsedItem.data;
  const resolvedBlock = itemData.timeBlock ?? inferTimeBlockFromMinute(itemData.startMinute);

  if (itemData.id) {
    const existingItem = await prisma.userRoutineItem.findUnique({
      where: { id: itemData.id },
      select: { routineId: true },
    });
    if (!existingItem || existingItem.routineId !== routine.id) {
      return { success: false, error: "Item tidak ditemukan di rutinitas ini." };
    }

    await prisma.userRoutineItem.update({
      where: { id: itemData.id },
      data: {
        timeBlock: resolvedBlock,
        startMinute: itemData.startMinute,
        durationMin: itemData.durationMin,
        title: itemData.title,
        description: itemData.description ?? null,
        area: itemData.area,
        linkedModule: itemData.linkedModule,
        isEssential: itemData.isEssential,
        ...(itemData.isEnabled !== undefined ? { isEnabled: itemData.isEnabled } : {}),
      },
    });
  } else {
    await prisma.userRoutineItem.create({
      data: {
        routineId: routine.id,
        timeBlock: resolvedBlock,
        startMinute: itemData.startMinute,
        durationMin: itemData.durationMin,
        title: itemData.title,
        description: itemData.description ?? null,
        area: itemData.area,
        linkedModule: itemData.linkedModule,
        isEssential: itemData.isEssential,
        isEnabled: true,
        order: routine._count.items + 1,
      },
    });
  }

  revalidateRoutinePaths();
  return { success: true };
}

export async function deleteUserRoutineItemAction(itemId: string): Promise<{
  success: boolean;
  error?: string;
}> {
  const session = await requireUser();
  try {
    assertCanMutate(session);
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : "Aksi ditolak." };
  }

  const item = await prisma.userRoutineItem.findUnique({
    where: { id: itemId },
    include: { routine: { select: { userId: true } } },
  });
  if (!item || item.routine.userId !== session.user!.id) {
    return { success: false, error: "Item tidak ditemukan." };
  }

  await prisma.userRoutineItem.delete({ where: { id: itemId } });
  revalidateRoutinePaths();
  return { success: true };
}
