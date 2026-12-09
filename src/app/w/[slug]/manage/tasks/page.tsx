import { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { WorkspaceRole } from "@prisma/client";
import { getValidatedWorkspacePageContext } from "@/lib/auth/workspace-page";
import { visibleCoursesWhere } from "@/lib/courses/course-filter";
import { TaskList } from "@/components/tasks/TaskList";
import { TaskFormDialog } from "@/components/tasks/TaskFormDialog";
import { CheckSquare } from "lucide-react";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Kelola Tugas Ruang",
};

interface ManageTasksPageProps {
  params: Promise<{ slug: string }>;
}

export default async function WorkspaceManageTasksPage({
  params,
}: ManageTasksPageProps) {
  const { slug } = await params;
  const ctx = await getValidatedWorkspacePageContext(slug, [
    WorkspaceRole.OWNER,
    WorkspaceRole.ADMIN,
    WorkspaceRole.PJ,
  ]);
  const wsId = ctx.workspace.id;

  const [tasksRaw, courses, memberRows] = await Promise.all([
    prisma.task.findMany({
      where: {
        workspaceId: wsId,
        deletedAt: null,
        ...(ctx.role === WorkspaceRole.PJ && ctx.assignedCourseIds.length > 0
          ? {
              OR: [
                { courseId: null },
                { courseId: { in: ctx.assignedCourseIds } },
              ],
            }
          : {}),
      },
      include: {
        course: { select: { id: true, name: true, code: true } },
        createdBy: { select: { id: true, name: true } },
        assignments: { include: { profile: { select: { id: true, name: true } } } },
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
      select: { profile: { select: { id: true, name: true } } },
      orderBy: { joinedAt: "asc" },
    }),
  ]);

  const tasks = tasksRaw.map((t) => ({
    ...t,
    createdBy: t.createdBy ?? { id: "", name: "Mantan anggota" },
  }));
  const members = memberRows.map((m) => ({ id: m.profile.id, name: m.profile.name }));

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight flex items-center gap-2">
            <CheckSquare className="h-5 w-5 text-primary" />
            Kelola Tugas — {ctx.workspace.name}
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Buat, perbarui, dan pantau progres tugas anggota ruang ini.
          </p>
        </div>
        <TaskFormDialog workspaceId={wsId} courses={courses} members={members} />
      </div>

      <TaskList context={ctx} tasks={tasks} courses={courses} members={members} />
    </div>
  );
}
