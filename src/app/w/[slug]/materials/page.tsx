import Link from "next/link";
import { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { getValidatedWorkspacePageContext } from "@/lib/auth/workspace-page";
import { visibleCoursesWhere } from "@/lib/courses/course-filter";
import { canCreateCourse, canUploadMaterial } from "@/lib/auth/rbac";
import { getWorkspaceTypeLabels } from "@/lib/workspace-labels";
import { workspaceHasModule } from "@/lib/workspace-modules";
import { CourseCardGrid } from "@/components/courses/CourseCardGrid";
import { CourseDialog } from "@/components/courses/CourseDialog";
import { UploadMaterialDialog } from "@/components/materials/UploadMaterialDialog";
import { buttonVariants } from "@/components/ui/button";
import { Calendar } from "lucide-react";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Materi & Arsip Ruang",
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
  const hasSchedule = workspaceHasModule(
    ctx.workspace.type,
    "schedule",
    ctx.workspace.enabledModules
  );
  const isWorkspaceArchived = Boolean(ctx.workspace.archivedAt);

  const [coursesRaw, archivedCoursesRaw, memberRows] = await Promise.all([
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
  ]);

  const members = memberRows.map((m) => ({ id: m.profile.id, name: m.profile.name }));
  const uploadableCourses = coursesRaw
    .filter((c) => canUploadMaterial(ctx, c))
    .map((c) => ({ id: c.id, name: c.name, topics: c.topics }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-border/70 pb-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            {labels.courseLabelPlural} — {ctx.workspace.name}
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            {isWorkspaceArchived
              ? "Arsip baca-saja: buka kembali seluruh mata kuliah dan materi dari ruang ini kapan saja."
              : "Kelola materi belajar, topik, dan arsip mata kuliah ruang ini di satu tempat."}
          </p>
        </div>
        <div className="flex flex-wrap shrink-0 items-center gap-2">
          {hasSchedule && (
            <Link
              href={`/w/${ctx.workspace.slug}/schedule`}
              className={buttonVariants({
                variant: "outline",
                size: "sm",
                className: "h-9 text-xs gap-1.5",
              })}
            >
              <Calendar className="h-3.5 w-3.5" />
              Lihat Jadwal
            </Link>
          )}
          {!isWorkspaceArchived && canCreateCourse(ctx) && (
            <CourseDialog workspaceId={wsId} courseLabel={labels.courseLabel} />
          )}
          {!isWorkspaceArchived && uploadableCourses.length > 0 && (
            <UploadMaterialDialog workspaceId={wsId} courses={uploadableCourses} />
          )}
        </div>
      </div>

      <CourseCardGrid
        context={ctx}
        courses={coursesRaw}
        archivedCourses={archivedCoursesRaw}
        members={members}
      />
    </div>
  );
}
