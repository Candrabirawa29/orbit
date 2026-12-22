import { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getValidatedWorkspacePageContext } from "@/lib/auth/workspace-page";
import { visibleCoursesWhere } from "@/lib/courses/course-filter";
import { getWorkspaceTypeLabels } from "@/lib/workspace-labels";
import { CourseDetailTabs } from "@/components/courses/CourseDetailTabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Detail Topik & Materi",
};

interface CourseDetailPageProps {
  params: Promise<{ slug: string; courseId: string }>;
}

export default async function WorkspaceCourseDetailPage({
  params,
}: CourseDetailPageProps) {
  const { slug, courseId } = await params;
  const ctx = await getValidatedWorkspacePageContext(slug);
  const wsId = ctx.workspace.id;
  const labels = getWorkspaceTypeLabels(ctx.workspace.type);

  const course = await prisma.course.findFirst({
    where: {
      id: courseId,
      ...visibleCoursesWhere(ctx, { workspaceId: wsId, includeArchived: true }),
    },
    include: {
      owner: { select: { id: true, name: true } },
      pjs: { include: { user: { select: { id: true, name: true } } } },
    },
  });

  if (!course) {
    notFound();
  }

  const [topics, materialsRaw, tasksRaw, memberRows] = await Promise.all([
    prisma.topic.findMany({
      where: { courseId: course.id },
      orderBy: [{ order: "asc" }, { createdAt: "asc" }],
    }),
    prisma.material.findMany({
      where: { workspaceId: wsId, courseId: course.id, deletedAt: null },
      include: {
        uploadedBy: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.task.findMany({
      where: { workspaceId: wsId, courseId: course.id, deletedAt: null },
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
    prisma.workspaceMember.findMany({
      where: { workspaceId: wsId, profile: { isActive: true, deletedAt: null } },
      select: { profile: { select: { id: true, name: true } } },
      orderBy: { joinedAt: "asc" },
    }),
  ]);

  const materials = materialsRaw.map((m) => ({
    ...m,
    uploadedBy: m.uploadedBy ?? { id: "", name: "Mantan anggota" },
  }));
  const tasks = tasksRaw.map((t) => ({
    ...t,
    createdBy: t.createdBy ?? { id: "", name: "Mantan anggota" },
  }));
  const members = memberRows.map((m) => ({ id: m.profile.id, name: m.profile.name }));

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div className="flex flex-col gap-3 border-b pb-4">
        <div>
          <Link href={`/w/${ctx.workspace.slug}/materials`}>
            <Button variant="ghost" size="sm" className="h-7 px-2 text-xs gap-1 -ml-2">
              <ArrowLeft className="h-3.5 w-3.5" />
              Kembali ke {labels.courseLabelPlural}
            </Button>
          </Link>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-xl font-bold tracking-tight">{course.name}</h1>
          {course.code && (
            <Badge variant="outline" className="text-[10px] font-mono">
              {course.code}
            </Badge>
          )}
          {course.termLabel && (
            <Badge variant="secondary" className="text-[10px]">
              {course.termLabel}
            </Badge>
          )}
          <Badge variant="secondary" className="text-[10px]">
            {course.kind === "EXTRA" ? "Topik Tambahan" : labels.courseLabel}
          </Badge>
          {(course.archivedAt || ctx.workspace.archivedAt) && (
            <Badge
              variant="outline"
              className="text-[10px] border-amber-300 text-amber-700 dark:border-amber-800 dark:text-amber-300"
            >
              Arsip · Baca-Saja
            </Badge>
          )}
        </div>
        {course.description && (
          <p className="text-xs text-muted-foreground">{course.description}</p>
        )}
      </div>

      <CourseDetailTabs
        context={ctx}
        course={course}
        topics={topics}
        materials={materials}
        tasks={tasks}
        members={members}
      />
    </div>
  );
}
