import { Metadata } from "next";
import { MaterialProvider } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth/session";
import { visibleCoursesWhere } from "@/lib/courses/course-filter";
import {
  buildMaterialsSwitcherWorkspaces,
  type HubCourseItem,
  type HubPersonalMaterialItem,
  type HubScheduleItem,
  type MaterialsHubScope,
} from "@/lib/courses/materials-hub-logic";
import { LIMITS } from "@/lib/limits";
import { PersonalMaterialsHubClient } from "@/components/courses/PersonalMaterialsHubClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Jadwal & Materi — Pribadi & Lintas Ruang",
  description:
    "Pantau jadwal mingguan, mata kuliah dari seluruh ruang belajar Anda, serta materi pribadi di satu tempat.",
};

interface PersonalMaterialsPageProps {
  searchParams?: Promise<{ scope?: string }>;
}

export default async function PersonalMaterialsPage({
  searchParams,
}: PersonalMaterialsPageProps) {
  const session = await requireUser();
  const userId = session.user!.id;
  const resolvedSearchParams = searchParams ? await searchParams : {};

  const { active: activeWorkspaces, archived: archivedWorkspaces } =
    buildMaterialsSwitcherWorkspaces(session.workspaces);
  const scheduledWorkspaceIds = activeWorkspaces
    .filter((ws) => ws.hasSchedule)
    .map((ws) => ws.id);

  const [coursesRaw, schedulesRaw, personalMaterialsRaw, storageAgg] =
    await Promise.all([
      prisma.course.findMany({
        where: visibleCoursesWhere(session, { includeArchived: true }),
        include: {
          workspace: {
            select: { id: true, name: true, slug: true, archivedAt: true },
          },
          _count: {
            select: {
              materials: { where: { deletedAt: null } },
              tasks: { where: { deletedAt: null } },
            },
          },
        },
        orderBy: [{ kind: "asc" }, { name: "asc" }],
      }),
      scheduledWorkspaceIds.length > 0
        ? prisma.courseSchedule.findMany({
            where: {
              course: {
                workspaceId: { in: scheduledWorkspaceIds },
                kind: "REGULAR",
                archivedAt: null,
                deletedAt: null,
              },
            },
            include: {
              course: {
                select: {
                  id: true,
                  name: true,
                  code: true,
                  lecturer: true,
                  workspace: { select: { id: true, name: true, slug: true } },
                },
              },
            },
            orderBy: [{ dayOfWeek: "asc" }, { startMinute: "asc" }],
          })
        : Promise.resolve([]),
      prisma.material.findMany({
        where: {
          uploadedById: userId,
          workspaceId: null,
          deletedAt: null,
        },
        include: {
          course: {
            select: { id: true, name: true, code: true, workspaceId: true },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 200,
      }),
      prisma.material.aggregate({
        where: {
          uploadedById: userId,
          workspaceId: null,
          deletedAt: null,
          provider: MaterialProvider.CLOUDINARY,
        },
        _sum: { fileSize: true },
      }),
    ]);

  const courses: HubCourseItem[] = coursesRaw.map((c) => ({
    id: c.id,
    name: c.name,
    code: c.code,
    description: c.description,
    lecturer: c.lecturer,
    termLabel: c.termLabel,
    kind: c.kind,
    scope: c.scope,
    archivedAt: c.archivedAt ? c.archivedAt.toISOString() : null,
    workspaceId: c.workspaceId,
    workspaceSlug: c.workspace?.slug ?? null,
    workspaceName: c.workspace?.name ?? null,
    workspaceArchived: Boolean(c.workspace?.archivedAt),
    materialCount: c._count.materials,
    taskCount: c._count.tasks,
  }));

  const schedules: HubScheduleItem[] = schedulesRaw
    .filter((s) => Boolean(s.course.workspace))
    .map((s) => ({
      id: s.id,
      courseId: s.courseId,
      dayOfWeek: s.dayOfWeek,
      startMinute: s.startMinute,
      endMinute: s.endMinute,
      room: s.room,
      workspaceId: s.course.workspace!.id,
      workspaceSlug: s.course.workspace!.slug,
      workspaceName: s.course.workspace!.name,
      course: {
        id: s.course.id,
        name: s.course.name,
        code: s.course.code,
        lecturer: s.course.lecturer,
      },
    }));

  const personalMaterials: HubPersonalMaterialItem[] = personalMaterialsRaw.map((m) => ({
    id: m.id,
    title: m.title,
    description: m.description,
    materialType: m.materialType,
    provider: m.provider,
    fileUrl: m.fileUrl,
    fileName: m.fileName,
    fileSize: m.fileSize,
    externalUrl: m.externalUrl,
    createdAt: m.createdAt.toISOString(),
    courseId: m.course?.id ?? null,
    courseName: m.course?.name ?? null,
    courseCode: m.course?.code ?? null,
    courseWorkspaceId: m.course?.workspaceId ?? null,
  }));

  const uploadCourseOptions = courses
    .filter((c) => !c.archivedAt && !c.workspaceArchived)
    .map((c) => ({
      id: c.id,
      name: c.name,
      code: c.code,
      kind: c.kind,
    }));

  const requestedScope = resolvedSearchParams.scope?.trim();
  const validInitialScope: MaterialsHubScope =
    requestedScope &&
    (requestedScope === "personal" ||
      requestedScope === "archived" ||
      activeWorkspaces.some((ws) => ws.id === requestedScope))
      ? requestedScope
      : "all";

  return (
    <PersonalMaterialsHubClient
      initialScope={validInitialScope}
      activeWorkspaces={activeWorkspaces}
      archivedWorkspaces={archivedWorkspaces}
      courses={courses}
      schedules={schedules}
      personalMaterials={personalMaterials}
      uploadCourseOptions={uploadCourseOptions}
      usedBytes={storageAgg._sum.fileSize ?? 0}
      limitBytes={LIMITS.PERSONAL_STORAGE_MAX_BYTES}
    />
  );
}
