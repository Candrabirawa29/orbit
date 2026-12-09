import { z } from "zod";
import { Prisma, TaskPriority, TaskStatus, TaskTargetType } from "@prisma/client";
import { strictHttpsUrlSchema } from "../validations";

export const personalTaskInputSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, "Judul tugas minimal 2 karakter")
    .max(200, "Judul tugas maksimal 200 karakter"),
  description: z.string().trim().max(4000, "Deskripsi maksimal 4000 karakter").optional().nullable(),
  courseId: z.string().trim().optional().nullable(),
  priority: z.nativeEnum(TaskPriority).default(TaskPriority.MEDIUM),
  status: z.nativeEnum(TaskStatus).optional(),
  deadline: z.string().trim().optional().nullable(),
  attachmentUrl: strictHttpsUrlSchema,
});

export const personalTaskStatusSchema = z.object({
  status: z.nativeEnum(TaskStatus),
});

export interface PersonalTaskOwnershipRecord {
  workspaceId: string | null;
  createdById: string | null;
  deletedAt: Date | null;
}

/**
 * Hanya tugas mandiri (`workspaceId === null`) yang dibuat oleh user aktif dan belum terhapus
 * yang dapat dimutasi lewat aksi tugas pribadi.
 */
export function isPersonalTaskOwnedByUser(
  task: PersonalTaskOwnershipRecord | null | undefined,
  userId: string
): boolean {
  if (!task || !userId) return false;
  return task.workspaceId === null && task.createdById === userId && task.deletedAt === null;
}

/**
 * Menyusun klausa `where` Prisma untuk mengambil tugas yang relevan bagi user:
 * menggabungkan tugas pribadi (`workspaceId: null`) dan tugas ruang kolaborasi aktif.
 */
export function buildVisibleTasksForUserWhere(
  userId: string,
  userWorkspaceIds: readonly string[],
  options?: {
    onlyPending?: boolean;
    upcomingAfter?: Date;
  }
): Prisma.TaskWhereInput {
  const scopeBranches: Prisma.TaskWhereInput[] = [
    {
      workspaceId: null,
      createdById: userId,
      ...(options?.onlyPending ? { status: { not: TaskStatus.DONE } } : {}),
    },
  ];

  if (userWorkspaceIds.length > 0) {
    scopeBranches.push({
      workspaceId: { in: [...userWorkspaceIds] },
      OR: [
        { targetType: TaskTargetType.ALL },
        { assignments: { some: { profileId: userId } } },
      ],
      ...(options?.onlyPending
        ? {
            progresses: {
              none: {
                profileId: userId,
                status: TaskStatus.DONE,
              },
            },
          }
        : {}),
    });
  }

  return {
    deletedAt: null,
    ...(options?.upcomingAfter ? { deadline: { gte: options.upcomingAfter } } : {}),
    AND: [
      { OR: scopeBranches },
      {
        OR: [{ courseId: null }, { course: { archivedAt: null, deletedAt: null } }],
      },
    ],
  };
}
