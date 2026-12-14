"use server";

import { revalidatePath } from "next/cache";
import {
  ActivityAction,
  ActivityScope,
  TaskPriority,
  TaskStatus,
  TaskTargetType,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { assertCanMutate, requireUser } from "@/lib/auth/session";
import { visibleCoursesWhere } from "@/lib/courses/course-filter";
import { logActivity } from "@/lib/activity";
import { parseWibLocal } from "@/lib/datetime";
import { isPlatformFeatureEnabled } from "@/lib/platform/config-loader";
import {
  isPersonalTaskOwnedByUser,
  personalTaskInputSchema,
  personalTaskStatusSchema,
} from "@/lib/tasks/personal-task-logic";

function revalidatePersonalTaskPaths() {
  revalidatePath("/app");
  revalidatePath("/app/tasks");
  revalidatePath("/app/focus");
}

async function resolveAccessiblePersonalCourseId(
  session: Awaited<ReturnType<typeof requireUser>>,
  rawCourseId?: string | null
): Promise<string | null> {
  const trimmed = rawCourseId?.trim();
  if (!trimmed || trimmed === "none") return null;

  const course = await prisma.course.findFirst({
    where: {
      id: trimmed,
      ...visibleCoursesWhere(session, { includeArchived: false }),
    },
    select: { id: true },
  });

  if (!course) {
    throw new Error("Topik atau mata kuliah tidak ditemukan atau Anda tidak memiliki akses.");
  }

  return course.id;
}

export async function createPersonalTaskAction(data: {
  title: string;
  description?: string | null;
  courseId?: string | null;
  priority: TaskPriority;
  deadline?: string | null;
  attachmentUrl?: string | null;
}) {
  const session = await requireUser();
  assertCanMutate(session);
  const personalTasksEnabled = await isPlatformFeatureEnabled("personal_tasks");
  if (!personalTasksEnabled) {
    throw new Error("Fitur tugas pribadi sedang dinonaktifkan oleh pengelola platform.");
  }
  const userId = session.user!.id;

  const parsed = personalTaskInputSchema.parse({
    ...data,
    attachmentUrl: data.attachmentUrl ?? "",
  });

  const resolvedCourseId = await resolveAccessiblePersonalCourseId(session, parsed.courseId);

  const task = await prisma.task.create({
    data: {
      workspaceId: null,
      courseId: resolvedCourseId,
      title: parsed.title,
      description: parsed.description || null,
      priority: parsed.priority,
      status: parsed.status ?? TaskStatus.TODO,
      deadline: parseWibLocal(parsed.deadline),
      targetType: TaskTargetType.ALL,
      createdById: userId,
      attachmentUrl: parsed.attachmentUrl || null,
    },
  });

  await logActivity({
    workspaceId: null,
    scope: ActivityScope.USER,
    actorId: userId,
    action: ActivityAction.TASK_CREATED,
    entityType: "Task",
    entityId: task.id,
    metadata: {
      scope: "PERSONAL",
      title: task.title,
      priority: task.priority,
      courseId: task.courseId,
    },
  });

  revalidatePersonalTaskPaths();
  return { success: true, taskId: task.id };
}

export async function updatePersonalTaskAction(
  taskId: string,
  data: {
    title: string;
    description?: string | null;
    courseId?: string | null;
    priority: TaskPriority;
    status?: TaskStatus;
    deadline?: string | null;
    attachmentUrl?: string | null;
  }
) {
  const session = await requireUser();
  assertCanMutate(session);
  const personalTasksEnabled = await isPlatformFeatureEnabled("personal_tasks");
  if (!personalTasksEnabled) {
    throw new Error("Fitur tugas pribadi sedang dinonaktifkan oleh pengelola platform.");
  }
  const userId = session.user!.id;

  const existing = await prisma.task.findFirst({
    where: {
      id: taskId,
      workspaceId: null,
      createdById: userId,
      deletedAt: null,
    },
    select: {
      id: true,
      workspaceId: true,
      createdById: true,
      deletedAt: true,
      status: true,
    },
  });

  if (!isPersonalTaskOwnedByUser(existing, userId)) {
    throw new Error("Tugas pribadi tidak ditemukan atau bukan milik Anda.");
  }

  const parsed = personalTaskInputSchema.parse({
    ...data,
    attachmentUrl: data.attachmentUrl ?? "",
  });

  const resolvedCourseId = await resolveAccessiblePersonalCourseId(session, parsed.courseId);

  const updated = await prisma.task.update({
    where: { id: existing!.id },
    data: {
      title: parsed.title,
      description: parsed.description || null,
      courseId: resolvedCourseId,
      priority: parsed.priority,
      status: parsed.status ?? existing!.status,
      deadline: parseWibLocal(parsed.deadline),
      attachmentUrl: parsed.attachmentUrl || null,
    },
  });

  await logActivity({
    workspaceId: null,
    scope: ActivityScope.USER,
    actorId: userId,
    action: ActivityAction.TASK_UPDATED,
    entityType: "Task",
    entityId: updated.id,
    metadata: {
      scope: "PERSONAL",
      title: updated.title,
      priority: updated.priority,
      status: updated.status,
    },
  });

  revalidatePersonalTaskPaths();
  return { success: true };
}

export async function setPersonalTaskStatusAction(taskId: string, status: TaskStatus) {
  const session = await requireUser();
  assertCanMutate(session);
  const personalTasksEnabled = await isPlatformFeatureEnabled("personal_tasks");
  if (!personalTasksEnabled) {
    throw new Error("Fitur tugas pribadi sedang dinonaktifkan oleh pengelola platform.");
  }
  const userId = session.user!.id;

  const parsed = personalTaskStatusSchema.parse({ status });

  const existing = await prisma.task.findFirst({
    where: {
      id: taskId,
      workspaceId: null,
      createdById: userId,
      deletedAt: null,
    },
    select: {
      id: true,
      workspaceId: true,
      createdById: true,
      deletedAt: true,
    },
  });

  if (!isPersonalTaskOwnedByUser(existing, userId)) {
    throw new Error("Tugas pribadi tidak ditemukan atau bukan milik Anda.");
  }

  await prisma.task.update({
    where: { id: existing!.id },
    data: { status: parsed.status },
  });

  revalidatePersonalTaskPaths();
  return { success: true };
}

export async function deletePersonalTaskAction(taskId: string) {
  const session = await requireUser();
  assertCanMutate(session);
  const personalTasksEnabled = await isPlatformFeatureEnabled("personal_tasks");
  if (!personalTasksEnabled) {
    throw new Error("Fitur tugas pribadi sedang dinonaktifkan oleh pengelola platform.");
  }
  const userId = session.user!.id;

  const existing = await prisma.task.findFirst({
    where: {
      id: taskId,
      workspaceId: null,
      createdById: userId,
      deletedAt: null,
    },
    select: {
      id: true,
      title: true,
      workspaceId: true,
      createdById: true,
      deletedAt: true,
    },
  });

  if (!isPersonalTaskOwnedByUser(existing, userId)) {
    throw new Error("Tugas pribadi tidak ditemukan atau bukan milik Anda.");
  }

  await prisma.task.update({
    where: { id: existing!.id },
    data: {
      deletedAt: new Date(),
      deletedById: userId,
    },
  });

  await logActivity({
    workspaceId: null,
    scope: ActivityScope.USER,
    actorId: userId,
    action: ActivityAction.TASK_DELETED,
    entityType: "Task",
    entityId: existing!.id,
    metadata: {
      scope: "PERSONAL",
      title: existing!.title,
    },
  });

  revalidatePersonalTaskPaths();
  return { success: true };
}
