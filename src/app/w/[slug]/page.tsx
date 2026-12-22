import { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActivityScope, TaskStatus, TaskTargetType, WorkspaceRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  getCurrentSession,
  getPublicWorkspacePreview,
  requireWorkspaceContext,
} from "@/lib/auth/session";
import { visibleCoursesWhere } from "@/lib/courses/course-filter";
import { diffWibCalendarDays, offsetDateKey, wibDayKey } from "@/lib/datetime";
import { AdminPjDashboard } from "@/components/dashboard/AdminPjDashboard";
import { MemberDashboard } from "@/components/dashboard/MemberDashboard";
import { ActiveTaskProgressData } from "@/components/dashboard/TaskProgressStackedBar";
import { WeeklyActivityPoint } from "@/components/dashboard/TasksWeeklyAreaChart";
import { PublicWorkspacePreview } from "@/components/workspace/PublicWorkspacePreview";
import { WorkspaceGoalCheckInCard } from "@/components/workspace/WorkspaceGoalCheckInCard";
import { getWorkspaceWeeklyCheckInsAction } from "@/actions/workspace-checkins";
import { workspaceHasModule } from "@/lib/workspace-modules";

export const dynamic = "force-dynamic";

function getEightDaysAgoDate(): Date {
  return new Date(Date.now() - 8 * 24 * 60 * 60 * 1000);
}

interface WorkspaceHomePageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params,
}: WorkspaceHomePageProps): Promise<Metadata> {
  const { slug } = await params;
  const session = await getCurrentSession();
  const isMember = Boolean(
    session.user && session.workspaces.some((ws) => ws.slug === slug)
  );
  if (isMember) {
    const matched = session.workspaces.find((ws) => ws.slug === slug);
    return { title: matched?.name || "Ruang Belajar" };
  }
  const preview = await getPublicWorkspacePreview(slug);
  if (!preview) {
    return { title: "Ruang Tidak Ditemukan" };
  }
  return {
    title: preview.name,
    description: preview.description || `Etalase publik ruang belajar ${preview.name} di Orbit.`,
  };
}

export default async function WorkspaceHomePage({ params }: WorkspaceHomePageProps) {
  const { slug } = await params;
  const session = await getCurrentSession();
  const isMember = Boolean(
    session.user && session.workspaces.some((ws) => ws.slug === slug)
  );

  if (!isMember) {
    const preview = await getPublicWorkspacePreview(slug);
    if (!preview) {
      notFound();
    }
    return <PublicWorkspacePreview preview={preview} isLoggedIn={Boolean(session.user)} />;
  }

  const ctx = await requireWorkspaceContext(slug);
  const wsId = ctx.workspace.id;
  const userId = ctx.user.id;

  const showGoalCheckIns = workspaceHasModule(
    ctx.workspace.type,
    "goalCheckIns",
    ctx.workspace.enabledModules
  );
  const isManager =
    ctx.role === WorkspaceRole.OWNER ||
    ctx.role === WorkspaceRole.ADMIN ||
    ctx.role === WorkspaceRole.PJ;

  if (isManager) {
    const [
      totalMembers,
      totalTasks,
      totalMaterials,
      totalAnnouncements,
      tasksRaw,
      recentActivities,
      recentTasks,
      recentDoneProgresses,
    ] = await Promise.all([
      prisma.workspaceMember.count({
        where: { workspaceId: wsId, profile: { isActive: true, deletedAt: null } },
      }),
      prisma.task.count({
        where: { workspaceId: wsId, deletedAt: null },
      }),
      prisma.material.count({
        where: {
          workspaceId: wsId,
          deletedAt: null,
          course: { workspaceId: wsId, deletedAt: null, archivedAt: null },
        },
      }),
      prisma.announcement.count({
        where: { workspaceId: wsId, deletedAt: null },
      }),
      prisma.task.findMany({
        where: { workspaceId: wsId, deletedAt: null },
        select: {
          id: true,
          title: true,
          targetType: true,
          deadline: true,
          course: { select: { id: true, name: true } },
          assignments: { select: { profileId: true } },
          progresses: { select: { profileId: true, status: true } },
        },
        orderBy: [{ deadline: "asc" }, { createdAt: "desc" }],
      }),
      prisma.activityLog.findMany({
        where: { workspaceId: wsId, scope: ActivityScope.WORKSPACE },
        orderBy: { createdAt: "desc" },
        take: 8,
        select: {
          id: true,
          action: true,
          createdAt: true,
          metadata: true,
          actor: { select: { name: true } },
        },
      }),
      prisma.task.findMany({
        where: {
          workspaceId: wsId,
          deletedAt: null,
          createdAt: { gte: getEightDaysAgoDate() },
        },
        select: { createdAt: true },
      }),
      prisma.taskProgress.findMany({
        where: {
          status: TaskStatus.DONE,
          updatedAt: { gte: getEightDaysAgoDate() },
          task: { workspaceId: wsId, deletedAt: null },
        },
        select: { updatedAt: true },
      }),
    ]);

    const myTaskStats = { todo: 0, inProgress: 0, review: 0, done: 0 };
    const activeTaskProgressData: ActiveTaskProgressData[] = [];

    for (const task of tasksRaw) {
      const isTargetedToMe =
        task.targetType === TaskTargetType.ALL ||
        task.assignments.some((a) => a.profileId === userId);
      const myProg = task.progresses.find((p) => p.profileId === userId);
      if (isTargetedToMe) {
        const st = myProg?.status ?? TaskStatus.TODO;
        if (st === TaskStatus.DONE) myTaskStats.done += 1;
        else if (st === TaskStatus.REVIEW) myTaskStats.review += 1;
        else if (st === TaskStatus.IN_PROGRESS) myTaskStats.inProgress += 1;
        else myTaskStats.todo += 1;
      }

      if (activeTaskProgressData.length < 6) {
        const expectedTotal =
          task.targetType === TaskTargetType.ALL
            ? Math.max(1, totalMembers)
            : Math.max(1, task.assignments.length);
        const doneCount = task.progresses.filter((p) => p.status === TaskStatus.DONE).length;
        const inProgCount = task.progresses.filter(
          (p) => p.status === TaskStatus.IN_PROGRESS
        ).length;
        const reviewCount = task.progresses.filter((p) => p.status === TaskStatus.REVIEW).length;
        const todoCount = Math.max(0, expectedTotal - doneCount - inProgCount - reviewCount);
        const shortName =
          task.title.length > 22 ? `${task.title.slice(0, 20)}...` : task.title;
        activeTaskProgressData.push({
          taskId: task.id,
          courseId: task.course?.id ?? null,
          courseName: task.course?.name ?? "Umum",
          title: shortName,
          done: doneCount,
          inProgress: inProgCount,
          review: reviewCount,
          notStarted: todoCount,
          totalRecipients: expectedTotal,
        });
      }
    }

    const dayBuckets = new Map<string, { label: string; created: number; completed: number }>();
    const dayLabels = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];
    const todayKey = wibDayKey(new Date());
    for (let i = 6; i >= 0; i--) {
      const key = offsetDateKey(todayKey, -i);
      const d = new Date(`${key}T12:00:00Z`);
      dayBuckets.set(key, {
        label: dayLabels[d.getUTCDay()] || key.slice(5),
        created: 0,
        completed: 0,
      });
    }
    for (const t of recentTasks) {
      const key = wibDayKey(t.createdAt);
      const bucket = dayBuckets.get(key);
      if (bucket) bucket.created += 1;
    }
    for (const p of recentDoneProgresses) {
      const key = wibDayKey(p.updatedAt);
      const bucket = dayBuckets.get(key);
      if (bucket) bucket.completed += 1;
    }
    const weeklyActivityData: WeeklyActivityPoint[] = Array.from(dayBuckets.values()).map(
      (val) => ({
        week: val.label,
        created: val.created,
        completed: val.completed,
      })
    );

    const weeklyCheckIns = showGoalCheckIns
      ? await getWorkspaceWeeklyCheckInsAction(wsId)
      : null;

    return (
      <div className="space-y-6">
        <AdminPjDashboard
          context={ctx}
          stats={{
            totalMembers,
            totalTasks,
            totalMaterials,
            totalAnnouncements,
          }}
          myTaskStats={myTaskStats}
          activeTaskProgressData={activeTaskProgressData}
          weeklyActivityData={weeklyActivityData}
          recentActivities={recentActivities}
        />
        {weeklyCheckIns && (
          <WorkspaceGoalCheckInCard
            workspaceId={wsId}
            weekStartKey={weeklyCheckIns.weekStartKey}
            initialItems={weeklyCheckIns.items}
          />
        )}
      </div>
    );
  }

  const [tasks, materials, announcements] = await Promise.all([
    prisma.task.findMany({
      where: {
        workspaceId: wsId,
        deletedAt: null,
        OR: [{ courseId: null }, { course: visibleCoursesWhere(session, { workspaceId: wsId }) }],
      },
      select: {
        id: true,
        title: true,
        status: true,
        priority: true,
        deadline: true,
        targetType: true,
        submissionUrl: true,
        course: { select: { name: true } },
        assignments: { select: { profileId: true } },
        progresses: {
          where: { profileId: userId },
          select: { profileId: true, status: true, progress: true },
        },
      },
      orderBy: [{ deadline: "asc" }, { createdAt: "desc" }],
      take: 30,
    }),
    prisma.material.findMany({
      where: {
        workspaceId: wsId,
        deletedAt: null,
        course: visibleCoursesWhere(session, { workspaceId: wsId }),
      },
      select: {
        id: true,
        title: true,
        materialType: true,
        course: { select: { name: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 8,
    }),
    prisma.announcement.findMany({
      where: { workspaceId: wsId, deletedAt: null },
      select: { id: true, title: true, content: true, publishedAt: true },
      orderBy: [{ isPinned: "desc" }, { publishedAt: "desc" }],
      take: 5,
    }),
  ]);

  const now = new Date();
  let week1 = 0;
  let week2 = 0;
  let week3 = 0;
  let week4 = 0;
  for (const t of tasks) {
    if (!t.deadline) continue;
    const isMyDone = t.progresses[0]?.status === TaskStatus.DONE;
    if (isMyDone) continue;
    const diffDays = diffWibCalendarDays(now, t.deadline);
    if (diffDays < 0) continue;
    if (diffDays <= 6) week1 += 1;
    else if (diffDays <= 13) week2 += 1;
    else if (diffDays <= 20) week3 += 1;
    else if (diffDays <= 27) week4 += 1;
  }

  const weeklyCheckIns = showGoalCheckIns
    ? await getWorkspaceWeeklyCheckInsAction(wsId)
    : null;

  return (
    <div className="space-y-6">
      <MemberDashboard
        context={ctx}
        tasks={tasks}
        materials={materials}
        announcements={announcements}
        deadlineWeeksData={[
          { week: "M1", label: "0–6 Hari", count: week1 },
          { week: "M2", label: "7–13 Hari", count: week2 },
          { week: "M3", label: "14–20 Hari", count: week3 },
          { week: "M4", label: "21–27 Hari", count: week4 },
        ]}
      />
      {weeklyCheckIns && (
        <WorkspaceGoalCheckInCard
          workspaceId={wsId}
          weekStartKey={weeklyCheckIns.weekStartKey}
          initialItems={weeklyCheckIns.items}
        />
      )}
    </div>
  );
}
