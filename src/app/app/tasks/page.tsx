import { Metadata } from "next";
import { TaskStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth/session";
import { visibleCoursesWhere } from "@/lib/courses/course-filter";
import { splitActiveAndArchivedWorkspaces } from "@/lib/workspace-modules";
import { CalendarExportMenu } from "@/components/tasks/CalendarExportMenu";
import { PersonalTaskFormDialog } from "@/components/tasks/PersonalTaskFormDialog";
import {
  CrossWorkspaceTaskRow,
  PersonalTaskRow,
  PersonalTasksBoard,
} from "@/components/tasks/PersonalTasksBoard";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Tugas Saya — Pribadi & Lintas Ruang",
  description:
    "Kelola tugas belajar pribadi secara mandiri sekaligus pantau tugas aktif dari seluruh ruang kolaborasi Anda di Orbit.",
};

export default async function PersonalAndCrossWorkspaceTasksPage() {
  const session = await requireUser();
  const userId = session.user!.id;
  const userWorkspaceIds = splitActiveAndArchivedWorkspaces(session.workspaces).active.map(
    (w) => w.id
  );

  const [personalTasksRaw, workspaceTasksRaw, courses] = await Promise.all([
    prisma.task.findMany({
      where: {
        workspaceId: null,
        createdById: userId,
        deletedAt: null,
      },
      select: {
        id: true,
        title: true,
        description: true,
        courseId: true,
        priority: true,
        status: true,
        deadline: true,
        attachmentUrl: true,
        createdAt: true,
        course: { select: { id: true, name: true, code: true } },
      },
      orderBy: [{ deadline: "asc" }, { createdAt: "desc" }],
      take: 150,
    }),
    userWorkspaceIds.length > 0
      ? prisma.task.findMany({
          where: {
            workspaceId: { in: userWorkspaceIds },
            deletedAt: null,
            OR: [{ targetType: "ALL" }, { assignments: { some: { profileId: userId } } }],
          },
          select: {
            id: true,
            title: true,
            priority: true,
            deadline: true,
            workspace: { select: { id: true, name: true, slug: true } },
            course: { select: { name: true, code: true } },
            progresses: {
              where: { profileId: userId },
              select: { status: true, progress: true },
            },
          },
          orderBy: [{ deadline: "asc" }, { createdAt: "desc" }],
          take: 100,
        })
      : Promise.resolve([]),
    prisma.course.findMany({
      where: visibleCoursesWhere(session, { includeArchived: false }),
      select: { id: true, name: true, code: true, kind: true },
      orderBy: { name: "asc" },
    }),
  ]);

  const personalTasks: PersonalTaskRow[] = personalTasksRaw.map((t) => ({
    id: t.id,
    title: t.title,
    description: t.description,
    courseId: t.courseId,
    priority: t.priority,
    status: t.status,
    deadline: t.deadline ? t.deadline.toISOString() : null,
    attachmentUrl: t.attachmentUrl,
    createdAt: t.createdAt.toISOString(),
    course: t.course,
  }));

  const workspaceTasks: CrossWorkspaceTaskRow[] = workspaceTasksRaw.flatMap((t) => {
    if (!t.workspace) return [];
    return [
      {
        id: t.id,
        title: t.title,
        priority: t.priority,
        deadline: t.deadline ? t.deadline.toISOString() : null,
        workspace: t.workspace,
        course: t.course,
        myStatus: t.progresses[0]?.status ?? TaskStatus.TODO,
        myProgress: t.progresses[0]?.progress ?? 0,
      },
    ];
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Tugas Saya
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Buat &amp; kelola tugas belajar pribadi secara mandiri, sekaligus pantau tugas dari{" "}
            {session.workspaces.length} ruang kolaborasi.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <CalendarExportMenu />
          <PersonalTaskFormDialog courses={courses} />
        </div>
      </div>

      <PersonalTasksBoard
        personalTasks={personalTasks}
        workspaceTasks={workspaceTasks}
        courses={courses}
        joinedWorkspaceCount={session.workspaces.length}
        nowIso={new Date().toISOString()}
      />
    </div>
  );
}
