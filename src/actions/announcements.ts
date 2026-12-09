"use server";

import { revalidatePath } from "next/cache";
import {
  ActivityAction,
  ActivityScope,
  AnnouncementVisibility,
  WorkspaceRole,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  assertCanMutateWorkspace,
  requireWorkspaceContext,
} from "@/lib/auth/session";
import { canCreateAnnouncement, canManageAnnouncement } from "@/lib/auth/rbac";
import { createAnnouncementSchema } from "@/lib/validations";
import { logActivity } from "@/lib/activity";

function revalidateAnnouncementPaths(slug: string) {
  revalidatePath(`/w/${slug}`, "layout");
  revalidatePath(`/w/${slug}/announcements`);
  revalidatePath(`/w/${slug}/manage/announcements`);
  revalidatePath(`/p/${slug}`);
}

export async function createAnnouncementAction(
  workspaceId: string,
  data: {
    title: string;
    content: string;
    isPinned?: boolean;
    visibility?: AnnouncementVisibility;
  }
) {
  const ctx = await requireWorkspaceContext(workspaceId, [
    WorkspaceRole.OWNER,
    WorkspaceRole.ADMIN,
    WorkspaceRole.PJ,
  ]);
  assertCanMutateWorkspace(ctx);

  if (!canCreateAnnouncement(ctx)) {
    throw new Error("Akses ditolak: Hanya Pemilik, Admin, atau PJ yang dapat membuat pengumuman.");
  }

  const parsed = createAnnouncementSchema.parse(data);

  const announcement = await prisma.announcement.create({
    data: {
      workspaceId: ctx.workspace.id,
      title: parsed.title,
      content: parsed.content,
      isPinned: parsed.isPinned ?? false,
      visibility: parsed.visibility,
      createdById: ctx.user.id,
    },
  });

  await logActivity({
    workspaceId: ctx.workspace.id,
    scope: ActivityScope.WORKSPACE,
    actorId: ctx.user.id,
    action: ActivityAction.WORKSPACE_UPDATED,
    entityType: "Announcement",
    entityId: announcement.id,
    metadata: {
      event: "ANNOUNCEMENT_CREATED",
      title: announcement.title,
      isPinned: announcement.isPinned,
      visibility: announcement.visibility,
    },
  });

  revalidateAnnouncementPaths(ctx.workspace.slug);
  return { success: true, announcementId: announcement.id };
}

export async function deleteAnnouncementAction(
  workspaceId: string,
  announcementId: string
) {
  const ctx = await requireWorkspaceContext(workspaceId);
  assertCanMutateWorkspace(ctx);

  const announcement = await prisma.announcement.findFirst({
    where: {
      id: announcementId,
      workspaceId: ctx.workspace.id,
      deletedAt: null,
    },
  });

  if (!announcement) {
    throw new Error("Pengumuman tidak ditemukan di ruang ini.");
  }

  if (!canManageAnnouncement(announcement, ctx)) {
    throw new Error("Akses ditolak: Anda tidak memiliki izin untuk menghapus pengumuman ini.");
  }

  await prisma.announcement.update({
    where: { id: announcement.id },
    data: {
      deletedAt: new Date(),
      deletedById: ctx.user.id,
    },
  });

  await logActivity({
    workspaceId: ctx.workspace.id,
    scope: ActivityScope.WORKSPACE,
    actorId: ctx.user.id,
    action: ActivityAction.WORKSPACE_UPDATED,
    entityType: "Announcement",
    entityId: announcement.id,
    metadata: {
      event: "ANNOUNCEMENT_DELETED",
      title: announcement.title,
    },
  });

  revalidateAnnouncementPaths(ctx.workspace.slug);
  return { success: true };
}
