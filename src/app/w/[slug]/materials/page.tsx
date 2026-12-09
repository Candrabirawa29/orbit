import { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { getValidatedWorkspacePageContext } from "@/lib/auth/workspace-page";
import { visibleCoursesWhere } from "@/lib/courses/course-filter";
import { canCreateCourse } from "@/lib/auth/rbac";
import { getWorkspaceTypeLabels } from "@/lib/workspace-labels";
import { CourseCardGrid } from "@/components/courses/CourseCardGrid";
import { WeeklySchedule } from "@/components/courses/WeeklySchedule";
import { CourseDialog } from "@/components/courses/CourseDialog";
import { BookOpen } from "lucide-react";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Materi & Jadwal Ruang",
};

interface WorkspaceMaterialsPageProps {
  params: Promise<{ slug: string }>;
}

export default async function WorkspaceMaterialsPage({
  params,
}: WorkspaceMaterialsPageProps) {
  const { slug } = await params;
  const ctx = await getValidatedWorkspacePageContext(slug);
  const wsId = ctx.workspace.id;
  const labels = getWorkspaceTypeLabels(ctx.workspace.type);

  const [coursesRaw, archivedCoursesRaw, schedules, memberRows] = await Promise.all([
    prisma.course.findMany({
      where: visibleCoursesWhere(ctx, { workspaceId: wsId, includeArchived: false }),
      include: {
        owner: { select: { id: true, name: true } },
        pjs: { include: { user: { select: { id: true, name: true } } } },
        _count: { select: { materials: { where: { deletedAt: null } }, tasks: { where: { deletedAt: null } } } },
      },
      orderBy: [{ kind: "asc" }, { name: "asc" }],
    }),
    prisma.course.findMany({
      where: visibleCoursesWhere(ctx, { workspaceId: wsId, onlyArchived: true }),
      include: {
        owner: { select: { id: true, name: true } },
        pjs: { include: { user: { select: { id: true, name: true } } } },
        _count: { select: { materials: { where: { deletedAt: null } }, tasks: { where: { deletedAt: null } } } },
      },
      orderBy: { name: "asc" },
    }),
    prisma.courseSchedule.findMany({
      where: {
        course: { workspaceId: wsId, kind: "REGULAR", archivedAt: null, deletedAt: null },
      },
      include: {
        course: { select: { id: true, name: true, code: true, lecturer: true } },
      },
      orderBy: [{ dayOfWeek: "asc" }, { startMinute: "asc" }],
    }),
    prisma.workspaceMember.findMany({
      where: { workspaceId: wsId, profile: { isActive: true, deletedAt: null } },
      select: { profile: { select: { id: true, name: true } } },
      orderBy: { joinedAt: "asc" },
    }),
  ]);

  const allCourses = [...coursesRaw, ...archivedCoursesRaw];
  const regularCoursesForSchedule = coursesRaw
    .filter((c) => c.kind === "REGULAR")
    .map((c) => ({ id: c.id, name: c.name, code: c.code }));
  const members = memberRows.map((m) => ({ id: m.profile.id, name: m.profile.name }));

  return (
    <div className="space-y-8 max-w-6xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight flex items-center gap-2">
            <BookOpen className="h-5 w-5 text-primary" />
            {labels.courseLabelPlural} — {ctx.workspace.name}
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Kelola materi belajar, topik mingguan, dan jadwal rutin ruang ini.
          </p>
        </div>
        {canCreateCourse(ctx) && <CourseDialog workspaceId={wsId} courseLabel={labels.courseLabel} />}
      </div>

      <WeeklySchedule
        context={ctx}
        schedules={schedules}
        courses={regularCoursesForSchedule}
      />

      <CourseCardGrid
        context={ctx}
        courses={allCourses}
        members={members}
      />
    </div>
  );
}
