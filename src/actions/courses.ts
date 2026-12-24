"use server";

import { revalidatePath } from "next/cache";
import {
  ActivityAction,
  ActivityScope,
  CourseKind,
  CourseScope,
  WorkspaceRole,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  WorkspaceContext,
  assertCanMutate,
  assertCanMutateWorkspace,
  requireUser,
  requireWorkspaceContext,
} from "@/lib/auth/session";
import {
  canArchiveCourse,
  canCreateCourse,
  canDeleteCourse,
  canManageCourse,
  canManagePersonalCourse,
  canManageTopic,
  canManageWorkspaceSettings,
} from "@/lib/auth/rbac";
import { logActivity } from "@/lib/activity";
import {
  courseScheduleSchema,
  createCourseSchema,
  topicSchema,
} from "@/lib/validations";

function revalidateCoursePaths(courseId: string, slug?: string | null) {
  revalidatePath("/app", "layout");
  revalidatePath("/app/materials");
  revalidatePath("/app/focus");
  revalidatePath("/app/analytics");
  if (slug) {
    revalidatePath(`/w/${slug}`, "layout");
    revalidatePath(`/w/${slug}/materials`);
    revalidatePath(`/w/${slug}/materials/${courseId}`);
    revalidatePath(`/w/${slug}/tasks`);
  }
}

async function resolveCourseMutationAccess(
  courseId: string,
  workspaceId?: string | null
) {
  const course = await prisma.course.findFirst({
    where: { id: courseId, deletedAt: null },
    include: {
      workspace: {
        select: { id: true, slug: true, deletedAt: true },
      },
    },
  });

  if (!course) {
    throw new Error("Mata kuliah / topik tidak ditemukan.");
  }

  if (
    course.kind === CourseKind.EXTRA &&
    (course.scope === CourseScope.PRIVATE || !course.workspaceId)
  ) {
    const session = await requireUser();
    assertCanMutate(session);
    if (
      workspaceId &&
      course.workspaceId &&
      course.workspaceId !== workspaceId
    ) {
      throw new Error("Topik tidak berada di ruang yang diminta.");
    }
    return {
      mode: "PERSONAL" as const,
      session,
      ctx: null as WorkspaceContext | null,
      course,
    };
  }

  const targetWsId = workspaceId?.trim() || course.workspaceId;
  if (!targetWsId || course.workspaceId !== targetWsId) {
    throw new Error("Mata kuliah tidak berada di ruang belajar ini.");
  }

  const ctx = await requireWorkspaceContext(targetWsId);
  assertCanMutateWorkspace(ctx);
  return {
    mode: "WORKSPACE" as const,
    session: null,
    ctx,
    course,
  };
}

export async function createExtraCourseAction(data: {
  workspaceId?: string | null;
  name: string;
  description?: string | null;
  scope?: CourseScope;
}) {
  const name = data.name?.trim();
  if (!name || name.length < 2) {
    throw new Error("Nama topik belajar mandiri minimal 2 karakter.");
  }

  if (!data.workspaceId) {
    const session = await requireUser();
    if (!session.user) {
      throw new Error("Anda harus login.");
    }
    assertCanMutate(session);

    const course = await prisma.course.create({
      data: {
        workspaceId: null,
        name,
        description: data.description?.trim() || null,
        kind: CourseKind.EXTRA,
        scope: CourseScope.PRIVATE,
        ownerId: session.user.id,
      },
      select: {
        id: true,
        workspaceId: true,
        name: true,
        code: true,
        kind: true,
        scope: true,
      },
    });

    revalidateCoursePaths(course.id, null);
    return { success: true, course };
  }

  const ctx = await requireWorkspaceContext(data.workspaceId);
  assertCanMutateWorkspace(ctx);

  const targetScope =
    data.scope === CourseScope.WORKSPACE
      ? CourseScope.WORKSPACE
      : CourseScope.PRIVATE;

  const course = await prisma.course.create({
    data: {
      workspaceId: ctx.workspace.id,
      name,
      description: data.description?.trim() || null,
      kind: CourseKind.EXTRA,
      scope: targetScope,
      ownerId: ctx.user.id,
    },
    select: {
      id: true,
      workspaceId: true,
      name: true,
      code: true,
      kind: true,
      scope: true,
    },
  });

  revalidateCoursePaths(course.id, ctx.workspace.slug);
  return { success: true, course };
}

export async function archiveCourseAction(
  courseId: string,
  workspaceId?: string | null
) {
  const access = await resolveCourseMutationAccess(courseId, workspaceId);

  if (access.mode === "PERSONAL") {
    if (!canManagePersonalCourse(access.session.user?.id, access.course)) {
      throw new Error(
        "Akses ditolak: Anda tidak memiliki izin untuk mengarsipkan topik pribadi ini."
      );
    }
  } else if (!access.ctx || !canArchiveCourse(access.ctx, access.course)) {
    throw new Error(
      "Akses ditolak: Anda tidak memiliki izin untuk mengarsipkan mata kuliah/topik ini."
    );
  }

  await prisma.course.update({
    where: { id: access.course.id },
    data: { archivedAt: new Date() },
  });

  revalidateCoursePaths(access.course.id, access.ctx?.workspace.slug ?? access.course.workspace?.slug);
  return { success: true };
}

export async function unarchiveCourseAction(
  courseId: string,
  workspaceId?: string | null
) {
  const access = await resolveCourseMutationAccess(courseId, workspaceId);

  if (access.mode === "PERSONAL") {
    if (!canManagePersonalCourse(access.session.user?.id, access.course)) {
      throw new Error(
        "Akses ditolak: Anda tidak memiliki izin untuk memulihkan topik pribadi ini."
      );
    }
  } else if (!access.ctx || !canArchiveCourse(access.ctx, access.course)) {
    throw new Error(
      "Akses ditolak: Anda tidak memiliki izin untuk memulihkan mata kuliah/topik ini."
    );
  }

  await prisma.course.update({
    where: { id: access.course.id },
    data: { archivedAt: null },
  });

  revalidateCoursePaths(access.course.id, access.ctx?.workspace.slug ?? access.course.workspace?.slug);
  return { success: true };
}

export async function updateCourseScopeAction(
  workspaceId: string,
  courseId: string,
  scope: CourseScope
) {
  const ctx = await requireWorkspaceContext(workspaceId);
  assertCanMutateWorkspace(ctx);

  const course = await prisma.course.findFirst({
    where: {
      id: courseId,
      workspaceId: ctx.workspace.id,
      deletedAt: null,
    },
  });
  if (!course) {
    throw new Error("Mata kuliah / topik tidak ditemukan di ruang ini.");
  }

  if (course.kind !== CourseKind.EXTRA) {
    throw new Error(
      "Pengaturan cakupan ruang/pribadi hanya berlaku untuk topik belajar mandiri (EXTRA)."
    );
  }

  if (course.ownerId !== ctx.user.id && !canManageWorkspaceSettings(ctx)) {
    throw new Error(
      "Akses ditolak: Hanya pemilik topik atau Admin/Pemilik ruang yang dapat mengubah cakupan."
    );
  }

  if (scope !== CourseScope.PRIVATE && scope !== CourseScope.WORKSPACE) {
    throw new Error("Cakupan tidak valid. Pilih PRIVATE atau WORKSPACE.");
  }

  await prisma.course.update({
    where: { id: course.id },
    data: { scope },
  });

  revalidateCoursePaths(course.id, ctx.workspace.slug);
  return { success: true, scope };
}

export async function createCourseAction(
  workspaceId: string,
  data: {
    name: string;
    code?: string | null;
    description?: string | null;
    lecturer?: string | null;
    termLabel?: string | null;
  }
) {
  const ctx = await requireWorkspaceContext(workspaceId, [
    WorkspaceRole.OWNER,
    WorkspaceRole.ADMIN,
    WorkspaceRole.PJ,
  ]);
  assertCanMutateWorkspace(ctx);

  if (!canCreateCourse(ctx)) {
    throw new Error(
      "Akses ditolak: Hanya Pemilik, Admin, atau PJ yang dapat membuat mata kuliah baru."
    );
  }

  const parsed = createCourseSchema.parse(data);

  const course = await prisma.course.create({
    data: {
      workspaceId: ctx.workspace.id,
      name: parsed.name,
      code: parsed.code || null,
      description: parsed.description || null,
      lecturer: parsed.lecturer || null,
      termLabel: parsed.termLabel || null,
      kind: CourseKind.REGULAR,
      scope: CourseScope.WORKSPACE,
      ownerId: null,
      ...(ctx.role === WorkspaceRole.PJ
        ? {
            pjs: {
              create: {
                userId: ctx.user.id,
              },
            },
          }
        : {}),
    },
  });

  await logActivity({
    workspaceId: ctx.workspace.id,
    scope: ActivityScope.WORKSPACE,
    actorId: ctx.user.id,
    action: ActivityAction.WORKSPACE_UPDATED,
    entityType: "Course",
    entityId: course.id,
    metadata: {
      event: "COURSE_CREATED",
      name: course.name,
      code: course.code,
    },
  });

  revalidateCoursePaths(course.id, ctx.workspace.slug);
  return { success: true, courseId: course.id };
}

export async function updateCourseAction(
  workspaceId: string | null,
  courseId: string,
  data: {
    name: string;
    code?: string | null;
    description?: string | null;
    lecturer?: string | null;
    termLabel?: string | null;
  }
) {
  const access = await resolveCourseMutationAccess(courseId, workspaceId);

  if (access.mode === "PERSONAL") {
    if (!canManagePersonalCourse(access.session.user?.id, access.course)) {
      throw new Error(
        "Akses ditolak: Anda tidak memiliki izin untuk mengedit topik ini."
      );
    }
  } else if (!access.ctx || !canManageCourse(access.ctx, access.course)) {
    throw new Error(
      "Akses ditolak: Anda tidak memiliki izin untuk mengedit mata kuliah ini."
    );
  }

  const parsed = createCourseSchema.parse(data);

  await prisma.course.update({
    where: { id: access.course.id },
    data: {
      name: parsed.name,
      code: parsed.code || null,
      description: parsed.description || null,
      lecturer: parsed.lecturer || null,
      ...(data.termLabel !== undefined ? { termLabel: parsed.termLabel || null } : {}),
    },
  });

  revalidateCoursePaths(access.course.id, access.ctx?.workspace.slug);
  return { success: true };
}

export async function deleteCourseAction(
  workspaceId: string | null,
  courseId: string
) {
  const access = await resolveCourseMutationAccess(courseId, workspaceId);

  if (access.course.kind === CourseKind.EXTRA) {
    return archiveCourseAction(courseId, workspaceId);
  }

  if (access.mode !== "WORKSPACE" || !access.ctx) {
    throw new Error("Mata kuliah resmi harus dikelola dalam ruang belajar.");
  }

  if (!canDeleteCourse(access.ctx, access.course)) {
    throw new Error(
      "Akses ditolak: Hanya Pemilik atau Admin ruang yang dapat menghapus mata kuliah."
    );
  }

  await prisma.course.update({
    where: { id: access.course.id },
    data: { deletedAt: new Date() },
  });

  await logActivity({
    workspaceId: access.ctx.workspace.id,
    scope: ActivityScope.WORKSPACE,
    actorId: access.ctx.user.id,
    action: ActivityAction.WORKSPACE_UPDATED,
    entityType: "Course",
    entityId: access.course.id,
    metadata: {
      event: "COURSE_DELETED",
      name: access.course.name,
    },
  });

  revalidateCoursePaths(access.course.id, access.ctx.workspace.slug);
  return { success: true };
}

// ================= SCHEDULE CRUD =================

export async function addCourseScheduleAction(
  workspaceId: string,
  data: {
    courseId: string;
    dayOfWeek: number;
    startMinute: number;
    endMinute: number;
    room?: string | null;
  }
) {
  const ctx = await requireWorkspaceContext(workspaceId);
  assertCanMutateWorkspace(ctx);

  const course = await prisma.course.findFirst({
    where: {
      id: data.courseId,
      workspaceId: ctx.workspace.id,
      deletedAt: null,
    },
  });
  if (!course || course.kind !== CourseKind.REGULAR) {
    throw new Error(
      "Jadwal mingguan hanya berlaku untuk mata kuliah resmi (REGULAR) di ruang ini."
    );
  }

  if (!canManageCourse(ctx, course)) {
    throw new Error(
      "Akses ditolak: Anda tidak memiliki izin untuk mengelola jadwal mata kuliah ini."
    );
  }

  const parsed = courseScheduleSchema.parse({
    dayOfWeek: data.dayOfWeek,
    startMinute: data.startMinute,
    endMinute: data.endMinute,
    room: data.room,
  });

  if (parsed.startMinute >= parsed.endMinute) {
    throw new Error("Waktu mulai harus lebih awal dari waktu selesai.");
  }

  const schedule = await prisma.courseSchedule.create({
    data: {
      courseId: course.id,
      dayOfWeek: parsed.dayOfWeek,
      startMinute: parsed.startMinute,
      endMinute: parsed.endMinute,
      room: parsed.room || null,
    },
  });

  revalidateCoursePaths(course.id, ctx.workspace.slug);
  return { success: true, scheduleId: schedule.id };
}

export async function updateCourseScheduleAction(
  workspaceId: string,
  scheduleId: string,
  data: {
    dayOfWeek: number;
    startMinute: number;
    endMinute: number;
    room?: string | null;
  }
) {
  const ctx = await requireWorkspaceContext(workspaceId);
  assertCanMutateWorkspace(ctx);

  const schedule = await prisma.courseSchedule.findFirst({
    where: {
      id: scheduleId,
      course: {
        workspaceId: ctx.workspace.id,
        deletedAt: null,
      },
    },
    include: { course: true },
  });
  if (!schedule) {
    throw new Error("Jadwal tidak ditemukan di ruang ini.");
  }

  if (schedule.course.kind !== CourseKind.REGULAR) {
    throw new Error(
      "Jadwal mingguan hanya berlaku untuk mata kuliah resmi (REGULAR)."
    );
  }

  if (!canManageCourse(ctx, schedule.course)) {
    throw new Error("Akses ditolak.");
  }

  const parsed = courseScheduleSchema.parse(data);
  if (parsed.startMinute >= parsed.endMinute) {
    throw new Error("Waktu mulai harus lebih awal dari waktu selesai.");
  }

  await prisma.courseSchedule.update({
    where: { id: schedule.id },
    data: {
      dayOfWeek: parsed.dayOfWeek,
      startMinute: parsed.startMinute,
      endMinute: parsed.endMinute,
      room: parsed.room || null,
    },
  });

  revalidateCoursePaths(schedule.courseId, ctx.workspace.slug);
  return { success: true };
}

export async function deleteCourseScheduleAction(
  workspaceId: string,
  scheduleId: string
) {
  const ctx = await requireWorkspaceContext(workspaceId);
  assertCanMutateWorkspace(ctx);

  const schedule = await prisma.courseSchedule.findFirst({
    where: {
      id: scheduleId,
      course: {
        workspaceId: ctx.workspace.id,
        deletedAt: null,
      },
    },
    include: { course: true },
  });
  if (!schedule) {
    throw new Error("Jadwal tidak ditemukan di ruang ini.");
  }

  if (schedule.course.kind !== CourseKind.REGULAR) {
    throw new Error(
      "Jadwal mingguan hanya berlaku untuk mata kuliah resmi (REGULAR)."
    );
  }

  if (!canManageCourse(ctx, schedule.course)) {
    throw new Error("Akses ditolak.");
  }

  await prisma.courseSchedule.delete({
    where: { id: schedule.id },
  });

  revalidateCoursePaths(schedule.courseId, ctx.workspace.slug);
  return { success: true };
}

// ================= TOPIC / SUB-TOPIC CRUD =================

export async function createTopicAction(
  workspaceId: string | null,
  data: {
    courseId: string;
    title: string;
    description?: string | null;
    order?: number;
  }
) {
  const access = await resolveCourseMutationAccess(data.courseId, workspaceId);

  if (access.mode === "PERSONAL") {
    if (!canManagePersonalCourse(access.session.user?.id, access.course)) {
      throw new Error(
        "Akses ditolak: Anda tidak memiliki izin mengelola sub-topik."
      );
    }
  } else if (!access.ctx || !canManageTopic(access.ctx, access.course)) {
    throw new Error(
      "Akses ditolak: Anda tidak memiliki izin mengelola sub-topik."
    );
  }

  const parsed = topicSchema.parse(data);

  let topicOrder = parsed.order;
  if (topicOrder === undefined || topicOrder === 0) {
    const highestTopic = await prisma.topic.findFirst({
      where: { courseId: access.course.id },
      orderBy: { order: "desc" },
    });
    topicOrder = (highestTopic?.order ?? -1) + 1;
  }

  const topic = await prisma.topic.create({
    data: {
      courseId: access.course.id,
      title: parsed.title,
      description: parsed.description || null,
      order: topicOrder,
    },
  });

  revalidateCoursePaths(access.course.id, access.ctx?.workspace.slug);
  return { success: true, topicId: topic.id };
}

export async function updateTopicAction(
  workspaceId: string | null,
  topicId: string,
  data: {
    title: string;
    description?: string | null;
    order?: number;
  }
) {
  const topic = await prisma.topic.findUnique({
    where: { id: topicId },
    include: { course: true },
  });
  if (!topic || topic.course.deletedAt) {
    throw new Error("Sub-topik tidak ditemukan.");
  }

  const access = await resolveCourseMutationAccess(topic.courseId, workspaceId);
  if (access.mode === "PERSONAL") {
    if (!canManagePersonalCourse(access.session.user?.id, access.course)) {
      throw new Error(
        "Akses ditolak: Anda tidak memiliki izin mengedit sub-topik."
      );
    }
  } else if (!access.ctx || !canManageTopic(access.ctx, access.course)) {
    throw new Error(
      "Akses ditolak: Anda tidak memiliki izin mengedit sub-topik."
    );
  }

  const parsed = topicSchema.parse({
    title: data.title,
    description: data.description,
    order: data.order ?? topic.order,
  });

  await prisma.topic.update({
    where: { id: topic.id },
    data: {
      title: parsed.title,
      description: parsed.description || null,
      order: parsed.order,
    },
  });

  revalidateCoursePaths(topic.courseId, access.ctx?.workspace.slug);
  return { success: true };
}

export async function deleteTopicAction(
  workspaceId: string | null,
  topicId: string
) {
  const topic = await prisma.topic.findUnique({
    where: { id: topicId },
    include: { course: true },
  });
  if (!topic || topic.course.deletedAt) {
    throw new Error("Sub-topik tidak ditemukan.");
  }

  const access = await resolveCourseMutationAccess(topic.courseId, workspaceId);
  if (access.mode === "PERSONAL") {
    if (!canManagePersonalCourse(access.session.user?.id, access.course)) {
      throw new Error(
        "Akses ditolak: Anda tidak memiliki izin menghapus sub-topik."
      );
    }
  } else if (!access.ctx || !canManageTopic(access.ctx, access.course)) {
    throw new Error(
      "Akses ditolak: Anda tidak memiliki izin menghapus sub-topik."
    );
  }

  await prisma.$transaction([
    prisma.material.updateMany({
      where: { topicId: topic.id, courseId: topic.courseId },
      data: { topicId: null },
    }),
    prisma.topic.delete({
      where: { id: topic.id },
    }),
  ]);

  revalidateCoursePaths(topic.courseId, access.ctx?.workspace.slug);
  return { success: true };
}

export async function reorderTopicsAction(
  workspaceId: string | null,
  courseId: string,
  orderedTopicIds: string[]
) {
  const access = await resolveCourseMutationAccess(courseId, workspaceId);
  if (access.mode === "PERSONAL") {
    if (!canManagePersonalCourse(access.session.user?.id, access.course)) {
      throw new Error(
        "Akses ditolak: Anda tidak memiliki izin mengatur urutan sub-topik."
      );
    }
  } else if (!access.ctx || !canManageTopic(access.ctx, access.course)) {
    throw new Error(
      "Akses ditolak: Anda tidak memiliki izin mengatur urutan sub-topik."
    );
  }

  await prisma.$transaction(
    orderedTopicIds.map((id, index) =>
      prisma.topic.updateMany({
        where: { id, courseId: access.course.id },
        data: { order: index },
      })
    )
  );

  revalidateCoursePaths(access.course.id, access.ctx?.workspace.slug);
  return { success: true };
}

// ================= COURSE PJ ASSIGNMENT =================

export async function assignCoursePJAction(
  workspaceId: string,
  courseId: string,
  userIds: string[]
) {
  const ctx = await requireWorkspaceContext(workspaceId, [
    WorkspaceRole.OWNER,
    WorkspaceRole.ADMIN,
  ]);
  assertCanMutateWorkspace(ctx);

  if (!canManageWorkspaceSettings(ctx)) {
    throw new Error(
      "Akses ditolak: Hanya Pemilik atau Admin ruang yang dapat menetapkan PJ Mata Kuliah."
    );
  }

  const course = await prisma.course.findFirst({
    where: {
      id: courseId,
      workspaceId: ctx.workspace.id,
      deletedAt: null,
    },
  });
  if (!course || course.kind !== CourseKind.REGULAR) {
    throw new Error(
      "Penugasan PJ hanya berlaku untuk mata kuliah resmi (REGULAR) di ruang ini."
    );
  }

  const uniqueUserIds = Array.from(new Set(userIds.filter(Boolean)));
  if (uniqueUserIds.length > 0) {
    const members = await prisma.workspaceMember.findMany({
      where: {
        workspaceId: ctx.workspace.id,
        profileId: { in: uniqueUserIds },
      },
      select: { profileId: true },
    });
    if (members.length !== uniqueUserIds.length) {
      throw new Error(
        "Penugasan gagal: Terdapat pengguna yang bukan anggota ruang belajar ini."
      );
    }
  }

  await prisma.$transaction(async (tx) => {
    await tx.coursePJ.deleteMany({
      where: { courseId: course.id },
    });

    if (uniqueUserIds.length > 0) {
      await tx.coursePJ.createMany({
        data: uniqueUserIds.map((userId) => ({
          courseId: course.id,
          userId,
        })),
      });

      await tx.workspaceMember.updateMany({
        where: {
          workspaceId: ctx.workspace.id,
          profileId: { in: uniqueUserIds },
          role: WorkspaceRole.MEMBER,
        },
        data: {
          role: WorkspaceRole.PJ,
        },
      });
    }
  });

  await logActivity({
    workspaceId: ctx.workspace.id,
    scope: ActivityScope.WORKSPACE,
    actorId: ctx.user.id,
    action: ActivityAction.ROLE_CHANGED,
    entityType: "CoursePJ",
    entityId: course.id,
    metadata: {
      courseId: course.id,
      assignedUserIds: uniqueUserIds,
    },
  });

  revalidateCoursePaths(course.id, ctx.workspace.slug);
  revalidatePath(`/w/${ctx.workspace.slug}/members`);
  return { success: true };
}
