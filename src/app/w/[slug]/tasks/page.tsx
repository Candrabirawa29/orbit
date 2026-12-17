import { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { getValidatedWorkspacePageContext } from "@/lib/auth/workspace-page";
import { visibleCoursesWhere } from "@/lib/courses/course-filter";
import { canCreateTask } from "@/lib/auth/rbac";
import { TaskKanban } from "@/components/tasks/TaskKanban";
import { TaskList } from "@/components/tasks/TaskList";
import { TaskCalendar } from "@/components/tasks/TaskCalendar";
import { TaskFormDialog } from "@/components/tasks/TaskFormDialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { CalendarDays, CheckSquare, Kanban, List } from "lucide-react";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Tugas Ruang Belajar",
};

interface WorkspaceTasksPageProps {
  params: Promise<{ slug: string }>;
}

export default async function WorkspaceTasksPage({ params }: WorkspaceTasksPageProps) {
  const { slug } = await params;
  const ctx = await getValidatedWorkspacePageContext(slug);
  const wsId = ctx.workspace.id;

  const [tasksRaw, courses, memberRows] = await Promise.all([
    prisma.task.findMany({
      where: {
        workspaceId: wsId,
        deletedAt: null,
        OR: [{ courseId: null }, { course: visibleCoursesWhere(ctx, { workspaceId: wsId }) }],
      },
      include: {
        course: { select: { id: true, name: true, code: true } },
        createdBy: { select: { id: true, name: true } },
        assignments: {
          include: {
            profile: { select: { id: true, name: true } },
          },
        },
        progresses: {
          select: { profileId: true, status: true, progress: true, notes: true, updatedAt: true },
        },
      },
      orderBy: [{ deadline: "asc" }, { createdAt: "desc" }],
    }),
    prisma.course.findMany({
      where: visibleCoursesWhere(ctx, { workspaceId: wsId, includeArchived: false }),
      select: { id: true, name: true, code: true },
      orderBy: { name: "asc" },
    }),
    prisma.workspaceMember.findMany({
      where: { workspaceId: wsId, profile: { isActive: true, deletedAt: null } },
      select: {
        profile: { select: { id: true, name: true } },
      },
      orderBy: { joinedAt: "asc" },
    }),
  ]);

  const members = memberRows.map((m) => ({
    id: m.profile.id,
    name: m.profile.name,
  }));

  const tasks = tasksRaw.map((t) => ({
    ...t,
    workspaceId: t.workspaceId,
    createdBy: t.createdBy ?? { id: "", name: "Mantan anggota" },
  }));

  const canCreate = canCreateTask(ctx);

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-border/80 pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
              <CheckSquare className="h-5 w-5 text-primary" />
              Tugas Ruang: {ctx.workspace.name}
            </h1>
            <Badge variant="outline" className="text-[10px] font-mono tabular-nums">
              {tasks.length} Tugas
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground mt-0.5">
            Pantau tenggat, kelola target, dan perbarui progres pribadi Anda di ruang ini.
          </p>
        </div>
        {canCreate && (
          <TaskFormDialog workspaceId={wsId} courses={courses} members={members} />
        )}
      </div>

      <Tabs defaultValue="kanban" className="space-y-4">
        <TabsList className="h-9">
          <TabsTrigger value="kanban" className="text-xs gap-1.5">
            <Kanban className="h-3.5 w-3.5" />
            Papan Kanban
          </TabsTrigger>
          <TabsTrigger value="list" className="text-xs gap-1.5">
            <List className="h-3.5 w-3.5" />
            Daftar Tugas
          </TabsTrigger>
          <TabsTrigger value="calendar" className="text-xs gap-1.5">
            <CalendarDays className="h-3.5 w-3.5" />
            Kalender Tenggat
          </TabsTrigger>
        </TabsList>

        <TabsContent value="kanban">
          <TaskKanban context={ctx} tasks={tasks} courses={courses} members={members} />
        </TabsContent>

        <TabsContent value="list">
          <TaskList context={ctx} tasks={tasks} courses={courses} members={members} />
        </TabsContent>

        <TabsContent value="calendar">
          <TaskCalendar context={ctx} tasks={tasks} courses={courses} members={members} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
