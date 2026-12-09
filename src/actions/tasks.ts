"use server";

import { revalidatePath } from "next/cache";
import {
  ActivityAction,
  ActivityScope,
  TaskPriority,
  TaskStatus,
  TaskTargetType,
  WorkspaceRole,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  assertCanMutateWorkspace,
  requireWorkspaceContext,
} from "@/lib/auth/session";
import { canCreateTask, canDeleteTask, canEditTask } from "@/lib/auth/rbac";
import { logActivity } from "@/lib/activity";
import { parseWibLocal } from "@/lib/datetime";
import {
  createTaskSchema,
  updateProgressSchema,
  updateTaskSchema,
} from "@/lib/validations";

function revalidateTaskPaths(slug: string) {
  revalidatePath(`/w/${slug}`, "layout");
  revalidatePath(`/w/${slug}/tasks`);
  revalidatePath(`/w/${slug}/materials`);
  revalidatePath("/app");
}

async function validateCourseAndAssignees(
  workspaceId: string,
  courseId?: string | null,
  targetType?: TaskTargetType,
  assignees?: string[]
) {
  if (courseId) {
    const course = await prisma.course.findFirst({
      where: {
        id: courseId,
        workspaceId,
        deletedAt: null,
      },
      select: { id: true },
    });
    if (!course) {
      throw new Error("Mata kuliah tidak ditemukan di ruang belajar ini.");
    }
  }

  const uniqueAssignees = Array.from(new Set((assignees ?? []).filter(Boolean)));
  if (targetType === TaskTargetType.SPECIFIC && uniqueAssignees.length > 0) {
    const members = await prisma.workspaceMember.findMany({
      where: {
        workspaceId,
        profileId: { in: uniqueAssignees },
      },
      select: { profileId: true },
    });
    if (members.length !== uniqueAssignees.length) {
      throw new Error(
        "Penugasan gagal: Terdapat pengguna yang bukan anggota ruang belajar ini."
      );
    }
  }

  return uniqueAssignees;
}

export async function createTaskAction(
  workspaceId: string,
  data: {
    title: string;
    description?: string;
    courseId?: string | null;
    priority: TaskPriority;
    deadline?: string | null;
    targetType: TaskTargetType;
    assignees?: string[];
    attachmentUrl?: string;
    submissionUrl?: string;
  }
) {
  const ctx = await requireWorkspaceContext(workspaceId);
  assertCanMutateWorkspace(ctx);

  if (!canCreateTask(ctx)) {
    throw new Error(
      "Akses ditolak: Anda tidak memiliki izin untuk membuat tugas di ruang ini."
    );
  }

  const parsed = createTaskSchema.parse(data);
  const uniqueAssignees = await validateCourseAndAssignees(
    ctx.workspace.id,
    parsed.courseId,
    parsed.targetType,
    parsed.assignees
  );

  const task = await prisma.task.create({
    data: {
      workspaceId: ctx.workspace.id,
      courseId: parsed.courseId || null,
      title: parsed.title,
      description: parsed.description || null,
      priority: parsed.priority,
      status: TaskStatus.TODO,
      deadline: parseWibLocal(parsed.deadline),
      targetType: parsed.targetType,
      createdById: ctx.user.id,
      attachmentUrl: parsed.attachmentUrl || null,
      submissionUrl: parsed.submissionUrl || null,
      assignments:
        parsed.targetType === TaskTargetType.SPECIFIC &&
        uniqueAssignees.length > 0
          ? {
              create: uniqueAssignees.map((profileId) => ({
                profileId,
              })),
            }
          : undefined,
    },
  });

  await logActivity({
    workspaceId: ctx.workspace.id,
    scope: ActivityScope.WORKSPACE,
    actorId: ctx.user.id,
    action: ActivityAction.TASK_CREATED,
    entityType: "Task",
    entityId: task.id,
    metadata: {
      title: task.title,
      targetType: task.targetType,
      priority: task.priority,
      courseId: task.courseId,
      assignedCount:
        parsed.targetType === TaskTargetType.SPECIFIC
          ? uniqueAssignees.length
          : "ALL",
    },
  });

  revalidateTaskPaths(ctx.workspace.slug);
  return { success: true, taskId: task.id };
}

export async function updateTaskAction(
  workspaceId: string,
  taskId: string,
  data: {
    title: string;
    description?: string;
    courseId?: string | null;
    priority: TaskPriority;
    deadline?: string | null;
    targetType: TaskTargetType;
    assignees?: string[];
    attachmentUrl?: string;
    submissionUrl?: string;
  }
) {
  const ctx = await requireWorkspaceContext(workspaceId);
  assertCanMutateWorkspace(ctx);

  const existingTask = await prisma.task.findFirst({
    where: {
      id: taskId,
      workspaceId: ctx.workspace.id,
      deletedAt: null,
    },
    include: { assignments: true },
  });
  if (!existingTask) {
    throw new Error("Tugas tidak ditemukan di ruang belajar ini.");
  }

  if (!canEditTask(existingTask, ctx)) {
    throw new Error(
      "Akses ditolak: Anda tidak memiliki izin untuk mengedit tugas ini."
    );
  }

  const parsed = updateTaskSchema.parse(data);
  const uniqueAssignees = await validateCourseAndAssignees(
    ctx.workspace.id,
    parsed.courseId,
    parsed.targetType,
    parsed.assignees
  );

  const updated = await prisma.$transaction(async (tx) => {
    await tx.taskAssignment.deleteMany({
      where: { taskId: existingTask.id },
    });

    if (
      parsed.targetType === TaskTargetType.SPECIFIC &&
      uniqueAssignees.length > 0
    ) {
      await tx.taskAssignment.createMany({
        data: uniqueAssignees.map((profileId) => ({
          taskId: existingTask.id,
          profileId,
        })),
      });
    }

    return tx.task.update({
      where: { id: existingTask.id },
      data: {
        title: parsed.title,
        description: parsed.description || null,
        courseId: parsed.courseId || null,
        priority: parsed.priority,
        deadline: parseWibLocal(parsed.deadline),
        targetType: parsed.targetType,
        attachmentUrl: parsed.attachmentUrl || null,
        submissionUrl: parsed.submissionUrl || null,
      },
    });
  });

  await logActivity({
    workspaceId: ctx.workspace.id,
    scope: ActivityScope.WORKSPACE,
    actorId: ctx.user.id,
    action: ActivityAction.TASK_UPDATED,
    entityType: "Task",
    entityId: updated.id,
    metadata: {
      title: updated.title,
      targetType: updated.targetType,
      priority: updated.priority,
      courseId: updated.courseId,
    },
  });

  revalidateTaskPaths(ctx.workspace.slug);
  return { success: true };
}

export async function deleteTaskAction(workspaceId: string, taskId: string) {
  const ctx = await requireWorkspaceContext(workspaceId);
  assertCanMutateWorkspace(ctx);

  const existingTask = await prisma.task.findFirst({
    where: {
      id: taskId,
      workspaceId: ctx.workspace.id,
      deletedAt: null,
    },
  });
  if (!existingTask) {
    throw new Error("Tugas tidak ditemukan di ruang belajar ini.");
  }

  if (!canDeleteTask(existingTask, ctx)) {
    throw new Error(
      "Akses ditolak: Anda tidak memiliki izin untuk menghapus tugas ini."
    );
  }

  await prisma.task.update({
    where: { id: existingTask.id },
    data: {
      deletedAt: new Date(),
      deletedById: ctx.user.id,
    },
  });

  await logActivity({
    workspaceId: ctx.workspace.id,
    scope: ActivityScope.WORKSPACE,
    actorId: ctx.user.id,
    action: ActivityAction.TASK_DELETED,
    entityType: "Task",
    entityId: existingTask.id,
    metadata: {
      title: existingTask.title,
      courseId: existingTask.courseId,
    },
  });

  revalidateTaskPaths(ctx.workspace.slug);
  return { success: true };
}

export async function updateTaskProgressAction(
  workspaceId: string,
  taskId: string,
  data: {
    status: TaskStatus;
    progress?: number;
    notes?: string;
  }
) {
  const ctx = await requireWorkspaceContext(workspaceId);
  assertCanMutateWorkspace(ctx);

  let defaultProgress = data.progress;
  if (defaultProgress === undefined) {
    if (data.status === TaskStatus.DONE) defaultProgress = 100;
    else if (data.status === TaskStatus.IN_PROGRESS) defaultProgress = 50;
    else defaultProgress = 0;
  }

  const parsed = updateProgressSchema.parse({
    status: data.status,
    progress: defaultProgress,
    notes: data.notes,
  });

  const task = await prisma.task.findFirst({
    where: {
      id: taskId,
      workspaceId: ctx.workspace.id,
      deletedAt: null,
    },
    include: {
      assignments: {
        where: { profileId: ctx.user.id },
      },
    },
  });

  if (!task) {
    throw new Error("Tugas tidak ditemukan di ruang belajar ini.");
  }

  const isPrivileged =
    ctx.role === WorkspaceRole.OWNER ||
    ctx.role === WorkspaceRole.ADMIN ||
    ctx.role === WorkspaceRole.PJ ||
    task.createdById === ctx.user.id;

  if (
    task.targetType === TaskTargetType.SPECIFIC &&
    task.assignments.length === 0 &&
    !isPrivileged
  ) {
    throw new Error("Tugas ini tidak ditugaskan kepada Anda.");
  }

  await prisma.taskProgress.upsert({
    where: {
      taskId_profileId: {
        taskId: task.id,
        profileId: ctx.user.id,
      },
    },
    update: {
      status: parsed.status,
      progress: parsed.progress,
      notes: parsed.notes || null,
    },
    create: {
      taskId: task.id,
      profileId: ctx.user.id,
      status: parsed.status,
      progress: parsed.progress,
      notes: parsed.notes || null,
    },
  });

  revalidateTaskPaths(ctx.workspace.slug);
  return { success: true };
}
