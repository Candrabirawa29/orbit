import { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { WorkspaceRole } from "@prisma/client";
import { getValidatedWorkspacePageContext } from "@/lib/auth/workspace-page";
import { visibleCoursesWhere } from "@/lib/courses/course-filter";
import { getWorkspaceTypeLabels } from "@/lib/workspace-labels";
import { MaterialList } from "@/components/materials/MaterialList";
import { UploadMaterialDialog } from "@/components/materials/UploadMaterialDialog";
import { CourseDialog } from "@/components/courses/CourseDialog";
import { BookOpen } from "lucide-react";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Kelola Materi Ruang",
};

interface ManageMaterialsPageProps {
  params: Promise<{ slug: string }>;
}

export default async function WorkspaceManageMaterialsPage({
  params,
}: ManageMaterialsPageProps) {
  const { slug } = await params;
  const ctx = await getValidatedWorkspacePageContext(slug, [
    WorkspaceRole.OWNER,
    WorkspaceRole.ADMIN,
    WorkspaceRole.PJ,
  ]);
  const wsId = ctx.workspace.id;
  const labels = getWorkspaceTypeLabels(ctx.workspace.type);

  const [materialsRaw, courses] = await Promise.all([
    prisma.material.findMany({
      where: {
        workspaceId: wsId,
        deletedAt: null,
        course: visibleCoursesWhere(ctx, { workspaceId: wsId }),
      },
      include: {
        course: {
          select: { id: true, name: true, code: true, lecturer: true, kind: true, ownerId: true, workspaceId: true },
        },
        topic: { select: { id: true, title: true } },
        uploadedBy: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.course.findMany({
      where: visibleCoursesWhere(ctx, { workspaceId: wsId, includeArchived: false }),
      select: {
        id: true,
        name: true,
        topics: {
          select: { id: true, title: true },
          orderBy: { order: "asc" },
        },
      },
      orderBy: { name: "asc" },
    }),
  ]);

  const materials = materialsRaw.map((m) => ({
    ...m,
    uploadedBy: m.uploadedBy ?? { id: "", name: "Mantan anggota" },
    downloadUrl:
      m.provider === "DB_BACKUP"
        ? `/api/materials/${m.id}/backup`
        : m.fileUrl ?? m.externalUrl ?? undefined,
  }));

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight flex items-center gap-2">
            <BookOpen className="h-5 w-5 text-primary" />
            Kelola {labels.courseLabelPlural} — {ctx.workspace.name}
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Unggah materi (Cloudinary terverifikasi) atau tautan belajar aman https://.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <CourseDialog workspaceId={wsId} courseLabel={labels.courseLabel} />
          {courses.length > 0 && (
            <UploadMaterialDialog workspaceId={wsId} courses={courses} />
          )}
        </div>
      </div>

      <MaterialList context={ctx} materials={materials} courses={courses} />
    </div>
  );
}
