import { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { getCurrentSession } from "@/lib/auth/session";
import { getValidatedWorkspacePageContext } from "@/lib/auth/workspace-page";
import { visibleCoursesWhere } from "@/lib/courses/course-filter";
import { canCreateCourse, canUploadMaterial } from "@/lib/auth/rbac";
import { getWorkspaceTypeLabels } from "@/lib/workspace-labels";
import { workspaceHasModule } from "@/lib/workspace-modules";
import { CourseCardGrid } from "@/components/courses/CourseCardGrid";
import { WeeklySchedule } from "@/components/courses/WeeklySchedule";
import { WorkspaceMaterialsScopeBar } from "@/components/courses/WorkspaceMaterialsScopeBar";
import { CourseDialog } from "@/components/courses/CourseDialog";
import { UploadMaterialDialog } from "@/components/materials/UploadMaterialDialog";
import { WorkspaceScheduleSyncToggle } from "@/components/workspace/WorkspaceScheduleSyncToggle";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Jadwal, Mata Kuliah & Materi",
};

interface WorkspaceMaterialsPageProps {
  params: Promise<{ slug: string }>;
}

export default async function WorkspaceMaterialsPage({
  params,
}: WorkspaceMaterialsPageProps) {
  const { slug } = await params;
  const [ctx, session] = await Promise.all([
    getValidatedWorkspacePageContext(slug),
    getCurrentSession(),
  ]);
  const wsId = ctx.workspace.id;
  const labels = getWorkspaceTypeLabels(ctx.workspace.type);
  const hasSchedule = workspaceHasModule(
    ctx.workspace.type,
    "schedule",
    ctx.workspace.enabledModules
  );
  const isWorkspaceArchived = Boolean(ctx.workspace.archivedAt);

  const [coursesRaw, archivedCoursesRaw, memberRows, schedules] = await Promise.all([
    prisma.course.findMany({
      where: visibleCoursesWhere(ctx, { workspaceId: wsId, includeArchived: false }),
      include: {
        owner: { select: { id: true, name: true } },
        pjs: { include: { user: { select: { id: true, name: true } } } },
        topics: { select: { id: true, title: true }, orderBy: { order: "asc" } },
        _count: {
          select: {
            materials: { where: { deletedAt: null } },
            tasks: { where: { deletedAt: null } },
            topics: true,
          },
        },
      },
      orderBy: [{ kind: "asc" }, { name: "asc" }],
    }),
    prisma.course.findMany({
      where: visibleCoursesWhere(ctx, { workspaceId: wsId, onlyArchived: true }),
      include: {
        owner: { select: { id: true, name: true } },
        pjs: { include: { user: { select: { id: true, name: true } } } },
        _count: {
          select: {
            materials: { where: { deletedAt: null } },
            tasks: { where: { deletedAt: null } },
            topics: true,
          },
        },
      },
      orderBy: [{ archivedAt: "desc" }, { name: "asc" }],
    }),
    prisma.workspaceMember.findMany({
      where: { workspaceId: wsId, profile: { isActive: true, deletedAt: null } },
      select: { profile: { select: { id: true, name: true } } },
      orderBy: { joinedAt: "asc" },
    }),
    hasSchedule
      ? prisma.courseSchedule.findMany({
          where: {
            course: {
              workspaceId: wsId,
              kind: "REGULAR",
              archivedAt: null,
              deletedAt: null,
            },
          },
          include: {
            course: { select: { id: true, name: true, code: true, lecturer: true } },
          },
          orderBy: [{ dayOfWeek: "asc" }, { startMinute: "asc" }],
        })
      : Promise.resolve([]),
  ]);

  const members = memberRows.map((m) => ({ id: m.profile.id, name: m.profile.name }));
  const uploadableCourses = coursesRaw
    .filter((c) => canUploadMaterial(ctx, c))
    .map((c) => ({ id: c.id, name: c.name, topics: c.topics }));
  const regularCoursesForSchedule = coursesRaw
    .filter((c) => c.kind === "REGULAR")
    .map((c) => ({ id: c.id, name: c.name, code: c.code }));

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-border/70 pb-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            {labels.courseLabelPlural} — {ctx.workspace.name}
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            {isWorkspaceArchived
              ? "Arsip baca-saja: buka kembali seluruh mata kuliah dan materi dari ruang ini kapan saja."
              : hasSchedule
                ? "Kelola jadwal mingguan, mata kuliah, materi, dan arsip semester dalam satu halaman."
                : "Kelola topik belajar, materi, dan arsip ruang ini di satu tempat."}
          </p>
        </div>
        <div className="flex flex-wrap shrink-0 items-center gap-2">
          {hasSchedule && !isWorkspaceArchived && (
            <WorkspaceScheduleSyncToggle
              workspaceId={wsId}
              initialEnabled={ctx.membership.includeInSchedule !== false}
            />
          )}
          {!isWorkspaceArchived && canCreateCourse(ctx) && (
            <CourseDialog workspaceId={wsId} courseLabel={labels.courseLabel} />
          )}
          {!isWorkspaceArchived && uploadableCourses.length > 0 && (
            <UploadMaterialDialog workspaceId={wsId} courses={uploadableCourses} />
          )}
        </div>
      </div>

      <WorkspaceMaterialsScopeBar
        workspaces={session.workspaces}
        currentWorkspaceId={wsId}
      />

      {hasSchedule && (
        <WeeklySchedule
          context={ctx}
          schedules={schedules}
          courses={regularCoursesForSchedule}
        />
      )}

      <CourseCardGrid
        context={ctx}
        courses={coursesRaw}
        archivedCourses={archivedCoursesRaw}
        members={members}
      />
    </div>
  );
}
