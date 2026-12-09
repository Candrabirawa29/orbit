import { prisma } from "@/lib/prisma";
import {
  CourseKind,
  CourseScope,
  ModerationStatus,
  TemplateScope,
} from "@prisma/client";
import { wibDayKey, offsetDateKey } from "@/lib/datetime";
import { getDailyStudyAggregation, getBreathingAnalyticsSummary } from "@/lib/analytics/study-queries";
import { STARTER_ROUTINE_TEMPLATES } from "./starter-templates";
import {
  CourseScheduleWindow,
  RoutineArea,
  RoutineCategory,
  RoutineDifficulty,
  RoutineItemInput,
  RoutineLinkedModule,
  RoutineTimeBlock,
  calculateTemplateEffectivenessRate,
  filterVisibleRoutineItems,
} from "./routine-logic";

export interface RoutineTemplateItemDto extends RoutineItemInput {
  id: string;
  timeBlock: RoutineTimeBlock;
  area: RoutineArea;
  linkedModule: RoutineLinkedModule;
  order: number;
}

export interface RoutineTemplateDto {
  id: string;
  slug: string | null;
  authorId: string | null;
  authorName: string;
  workspaceId: string | null;
  forkedFromId: string | null;
  forkedFromTitle: string | null;
  forkedFromAuthorName: string | null;
  title: string;
  subtitle: string | null;
  description: string;
  category: RoutineCategory;
  difficulty: RoutineDifficulty;
  durationDays: number;
  version: number;
  scope: TemplateScope;
  publishStatus: ModerationStatus;
  isPublished: boolean;
  tags: string[];
  adoptersCount: number;
  forksCount: number;
  effectivenessPercent: number | null;
  items: RoutineTemplateItemDto[];
  createdAt: string;
  updatedAt: string;
}

export interface UserRoutineItemDto {
  id: string;
  routineId: string;
  sourceItemKey: string | null;
  timeBlock: RoutineTimeBlock;
  startMinute: number;
  durationMin: number;
  title: string;
  description: string | null;
  area: RoutineArea;
  linkedModule: RoutineLinkedModule;
  isEssential: boolean;
  isEnabled: boolean;
  order: number;
  completedToday: boolean;
  verifiedSourceToday: string | null;
}

export interface UserRoutineDto {
  id: string;
  userId: string;
  sourceTemplateId: string | null;
  sourceTemplateTitle: string | null;
  title: string;
  description: string | null;
  isActive: boolean;
  recoveryMode: boolean;
  targetDaysPerWeek: number;
  adoptedVersion: number;
  items: UserRoutineItemDto[];
  last7DaysCompletionPercent: number;
}

export interface UserRoutineSummaryTabItem {
  id: string;
  title: string;
  isActive: boolean;
  recoveryMode: boolean;
  sourceTemplateId: string | null;
  itemCount: number;
}

export interface RoutineWorkspaceData {
  todayKey: string;
  activeRoutine: UserRoutineDto | null;
  allUserRoutines: UserRoutineSummaryTabItem[];
  templates: RoutineTemplateDto[];
  courseSchedules: CourseScheduleWindow[];
  verifiedToday: {
    focusMinutesToday: number;
    breathingSessionsToday: number;
  };
}

export async function ensureStarterRoutineTemplates(): Promise<void> {
  const slugs = STARTER_ROUTINE_TEMPLATES.map((s) => s.slug);
  const existing = await prisma.routineTemplate.findMany({
    where: { slug: { in: slugs } },
    select: { slug: true },
  });

  if (existing.length >= STARTER_ROUTINE_TEMPLATES.length) {
    return;
  }

  const existingSet = new Set(existing.map((e) => e.slug).filter(Boolean));
  const missing = STARTER_ROUTINE_TEMPLATES.filter((s) => !existingSet.has(s.slug));
  if (missing.length === 0) return;

  for (const spec of missing) {
    try {
      await prisma.routineTemplate.create({
        data: {
          slug: spec.slug,
          authorId: null,
          workspaceId: null,
          title: spec.title,
          subtitle: spec.subtitle,
          description: spec.description,
          category: spec.category,
          difficulty: spec.difficulty,
          durationDays: spec.durationDays,
          version: 1,
          scope: TemplateScope.SYSTEM,
          publishStatus: ModerationStatus.APPROVED,
          tags: spec.tags,
          items: {
            create: spec.items.map((item, idx) => ({
              timeBlock: item.timeBlock,
              startMinute: item.startMinute,
              durationMin: item.durationMin,
              title: item.title,
              description: item.description ?? null,
              area: item.area,
              linkedModule: item.linkedModule,
              isEssential: item.isEssential,
              order: item.order ?? idx + 1,
            })),
          },
        },
      });
    } catch (err: unknown) {
      const e = err as { code?: string };
      // P2002 = dibuat bersamaan oleh request paralel
      if (e?.code !== "P2002") {
        throw err;
      }
    }
  }
}

export async function getUserCourseScheduleWindows(
  userId: string,
  allowedWorkspaceIds?: string[]
): Promise<CourseScheduleWindow[]> {
  let wsIds = allowedWorkspaceIds;
  if (!wsIds) {
    const memberships = await prisma.workspaceMember.findMany({
      where: {
        profileId: userId,
        workspace: { deletedAt: null },
      },
      select: { workspaceId: true },
    });
    wsIds = memberships.map((m) => m.workspaceId);
  }

  // User dengan 0 ruang belajar tidak memiliki jadwal bentrok kelas
  if (wsIds.length === 0) {
    return [];
  }

  const rows = await prisma.courseSchedule.findMany({
    where: {
      course: {
        kind: CourseKind.REGULAR,
        scope: CourseScope.WORKSPACE,
        archivedAt: null,
        deletedAt: null,
        workspaceId: { in: wsIds },
      },
    },
    include: {
      course: { select: { name: true } },
    },
  });

  return rows.map((r) => ({
    courseName: r.course.name,
    dayOfWeek: r.dayOfWeek,
    startMinute: r.startMinute,
    endMinute: r.endMinute,
  }));
}

export async function getRoutineWorkspaceData(userId: string): Promise<RoutineWorkspaceData> {
  await ensureStarterRoutineTemplates();

  const todayKey = wibDayKey(new Date());
  const fourteenDaysAgoKey = offsetDateKey(todayKey, -13);
  const sevenDaysAgoKey = offsetDateKey(todayKey, -6);

  const memberships = await prisma.workspaceMember.findMany({
    where: {
      profileId: userId,
      workspace: { deletedAt: null },
    },
    select: { workspaceId: true },
  });
  const userWorkspaceIds = memberships.map((m) => m.workspaceId);

  const [
    templatesRaw,
    userRoutinesRaw,
    recentLogsRaw,
    courseSchedules,
    dailyStudyToday,
    breathingToday,
    adopterLogsRaw,
  ] = await Promise.all([
    prisma.routineTemplate.findMany({
      where: {
        deletedAt: null,
        OR: [
          { scope: TemplateScope.SYSTEM },
          { authorId: userId },
          ...(userWorkspaceIds.length > 0
            ? [
                {
                  scope: TemplateScope.WORKSPACE,
                  workspaceId: { in: userWorkspaceIds },
                },
              ]
            : []),
          {
            scope: TemplateScope.PUBLIC,
            publishStatus: ModerationStatus.APPROVED,
          },
        ],
      },
      include: {
        author: { select: { name: true } },
        forkedFrom: {
          select: {
            id: true,
            title: true,
            scope: true,
            author: { select: { name: true } },
          },
        },
        items: { orderBy: [{ startMinute: "asc" }, { order: "asc" }] },
        _count: { select: { adoptedRoutines: true, forks: true } },
      },
      orderBy: [{ createdAt: "asc" }],
    }),
    prisma.userRoutine.findMany({
      where: { userId },
      include: {
        sourceTemplate: { select: { title: true } },
        items: { orderBy: [{ startMinute: "asc" }, { order: "asc" }] },
      },
      orderBy: [{ isActive: "desc" }, { updatedAt: "desc" }],
    }),
    prisma.routineDailyLog.findMany({
      where: {
        userId,
        dayKey: { gte: sevenDaysAgoKey, lte: todayKey },
      },
      select: {
        routineItemId: true,
        dayKey: true,
        verifiedSource: true,
      },
    }),
    getUserCourseScheduleWindows(userId, userWorkspaceIds),
    getDailyStudyAggregation(userId, todayKey, todayKey),
    getBreathingAnalyticsSummary(userId, todayKey, todayKey),
    prisma.routineDailyLog.findMany({
      where: {
        dayKey: { gte: fourteenDaysAgoKey, lte: todayKey },
        routineItem: {
          routine: {
            sourceTemplateId: { not: null },
            isActive: true,
          },
        },
      },
      select: {
        routineItem: {
          select: {
            routine: {
              select: { sourceTemplateId: true },
            },
          },
        },
      },
    }),
  ]);

  // Hitung item aktif per sourceTemplateId untuk metrik efektivitas nyata
  const activeAdoptersItemsByTemplate = new Map<string, number>();
  const allAdoptedItems = await prisma.userRoutine.findMany({
    where: {
      sourceTemplateId: { not: null },
      isActive: true,
    },
    select: {
      sourceTemplateId: true,
      _count: { select: { items: { where: { isEnabled: true } } } },
    },
  });
  for (const ur of allAdoptedItems) {
    if (!ur.sourceTemplateId) continue;
    activeAdoptersItemsByTemplate.set(
      ur.sourceTemplateId,
      (activeAdoptersItemsByTemplate.get(ur.sourceTemplateId) ?? 0) + ur._count.items
    );
  }

  const completedLogsByTemplate = new Map<string, number>();
  for (const log of adopterLogsRaw) {
    const tid = log.routineItem.routine.sourceTemplateId;
    if (!tid) continue;
    completedLogsByTemplate.set(tid, (completedLogsByTemplate.get(tid) ?? 0) + 1);
  }

  const templates: RoutineTemplateDto[] = templatesRaw.map((t) => {
    const totalActiveItems = activeAdoptersItemsByTemplate.get(t.id) ?? 0;
    const totalLogs = completedLogsByTemplate.get(t.id) ?? 0;
    const effectivenessPercent = calculateTemplateEffectivenessRate({
      totalActiveAdopterItems: totalActiveItems,
      totalCompletedLogsLast14Days: totalLogs,
      windowDays: 14,
    });

    const authorName =
      t.scope === TemplateScope.SYSTEM && !t.author
        ? "Orbit"
        : t.author
          ? t.author.name?.trim() || "Anggota"
          : "Mantan anggota";
    const forkedAuthorName = t.forkedFrom
      ? t.forkedFrom.scope === TemplateScope.SYSTEM && !t.forkedFrom.author
        ? "Orbit"
        : t.forkedFrom.author
          ? t.forkedFrom.author.name?.trim() || "Anggota"
          : "Mantan anggota"
      : null;

    return {
      id: t.id,
      slug: t.slug,
      authorId: t.authorId,
      authorName,
      workspaceId: t.workspaceId,
      forkedFromId: t.forkedFromId,
      forkedFromTitle: t.forkedFrom?.title ?? null,
      forkedFromAuthorName: forkedAuthorName,
      title: t.title,
      subtitle: t.subtitle,
      description: t.description,
      category: t.category as RoutineCategory,
      difficulty: t.difficulty as RoutineDifficulty,
      durationDays: t.durationDays,
      version: t.version,
      scope: t.scope,
      publishStatus: t.publishStatus,
      isPublished: t.scope !== TemplateScope.PRIVATE,
      tags: t.tags,
      adoptersCount: t._count.adoptedRoutines,
      forksCount: t._count.forks,
      effectivenessPercent,
      items: t.items.map((item) => ({
        id: item.id,
        timeBlock: item.timeBlock as RoutineTimeBlock,
        startMinute: item.startMinute,
        durationMin: item.durationMin,
        title: item.title,
        description: item.description,
        area: item.area as RoutineArea,
        linkedModule: item.linkedModule as RoutineLinkedModule,
        isEssential: item.isEssential,
        order: item.order,
      })),
      createdAt: t.createdAt.toISOString(),
      updatedAt: t.updatedAt.toISOString(),
    };
  });

  const activeRaw = userRoutinesRaw.find((r) => r.isActive) ?? userRoutinesRaw[0] ?? null;

  const todayLogMap = new Map<string, string | null>();
  for (const l of recentLogsRaw) {
    if (l.dayKey === todayKey) {
      todayLogMap.set(l.routineItemId, l.verifiedSource);
    }
  }

  let activeRoutine: UserRoutineDto | null = null;
  if (activeRaw) {
    const visibleItems = filterVisibleRoutineItems(activeRaw.items, activeRaw.recoveryMode);
    const visibleIds = new Set(visibleItems.map((i) => i.id));
    const logsForActiveLast7 = recentLogsRaw.filter((l) => visibleIds.has(l.routineItemId));
    const possibleLogs = Math.max(1, visibleItems.length * 7);
    const last7DaysCompletionPercent =
      visibleItems.length > 0
        ? Math.min(100, Math.round((logsForActiveLast7.length / possibleLogs) * 100))
        : 0;

    activeRoutine = {
      id: activeRaw.id,
      userId: activeRaw.userId,
      sourceTemplateId: activeRaw.sourceTemplateId,
      sourceTemplateTitle: activeRaw.sourceTemplate?.title ?? null,
      title: activeRaw.title,
      description: activeRaw.description,
      isActive: activeRaw.isActive,
      recoveryMode: activeRaw.recoveryMode,
      targetDaysPerWeek: activeRaw.targetDaysPerWeek,
      adoptedVersion: activeRaw.adoptedVersion,
      last7DaysCompletionPercent,
      items: activeRaw.items.map((item) => ({
        id: item.id,
        routineId: item.routineId,
        sourceItemKey: item.sourceItemKey,
        timeBlock: item.timeBlock as RoutineTimeBlock,
        startMinute: item.startMinute,
        durationMin: item.durationMin,
        title: item.title,
        description: item.description,
        area: item.area as RoutineArea,
        linkedModule: item.linkedModule as RoutineLinkedModule,
        isEssential: item.isEssential,
        isEnabled: item.isEnabled,
        order: item.order,
        completedToday: todayLogMap.has(item.id),
        verifiedSourceToday: todayLogMap.get(item.id) ?? null,
      })),
    };
  }

  const allUserRoutines: UserRoutineSummaryTabItem[] = userRoutinesRaw.map((r) => ({
    id: r.id,
    title: r.title,
    isActive: r.isActive,
    recoveryMode: r.recoveryMode,
    sourceTemplateId: r.sourceTemplateId,
    itemCount: r.items.length,
  }));

  const focusMinutesToday = dailyStudyToday.reduce((sum, r) => sum + (Number(r.total_minutes) || 0), 0);

  return {
    todayKey,
    activeRoutine,
    allUserRoutines,
    templates,
    courseSchedules,
    verifiedToday: {
      focusMinutesToday,
      breathingSessionsToday: breathingToday.totalSessions,
    },
  };
}

/**
 * Ringkasan eksekusi rutinitas 7 hari terakhir untuk konteks AI Study Analyst.
 */
export async function getRoutineAiSummary(userId: string) {
  try {
    const todayKey = wibDayKey(new Date());
    const sevenDaysAgoKey = offsetDateKey(todayKey, -6);

    const active = await prisma.userRoutine.findFirst({
      where: { userId, isActive: true },
      include: {
        items: { orderBy: [{ startMinute: "asc" }, { order: "asc" }] },
      },
    });

    if (!active) return null;

    const visibleItems = filterVisibleRoutineItems(active.items, active.recoveryMode);
    const logs = await prisma.routineDailyLog.findMany({
      where: {
        userId,
        routineItemId: { in: visibleItems.map((i) => i.id) },
        dayKey: { gte: sevenDaysAgoKey, lte: todayKey },
      },
      select: { routineItemId: true, dayKey: true },
    });

    const todayDone = logs.filter((l) => l.dayKey === todayKey).length;
    const itemLogCounts = new Map<string, number>();
    for (const l of logs) {
      itemLogCounts.set(l.routineItemId, (itemLogCounts.get(l.routineItemId) ?? 0) + 1);
    }

    const mostMissedItems = visibleItems
      .map((item) => ({
        title: item.title,
        area: item.area,
        timeBlock: item.timeBlock,
        completedDaysLast7: itemLogCounts.get(item.id) ?? 0,
      }))
      .sort((a, b) => a.completedDaysLast7 - b.completedDaysLast7)
      .slice(0, 3);

    return {
      activeRoutineTitle: active.title,
      recoveryMode: active.recoveryMode,
      todayCompletedCount: todayDone,
      todayTotalCount: visibleItems.length,
      last7DaysCompletionPercent:
        visibleItems.length > 0
          ? Math.min(100, Math.round((logs.length / (visibleItems.length * 7)) * 100))
          : 0,
      lowestConsistencyItems: mostMissedItems,
    };
  } catch (err: unknown) {
    const e = err as { code?: string };
    if (e?.code === "P2021" || e?.code === "P2022") {
      return null;
    }
    throw err;
  }
}
