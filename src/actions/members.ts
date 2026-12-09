"use server";

import { revalidatePath } from "next/cache";
import {
  ActivityAction,
  ActivityScope,
  WorkspaceRole,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  assertCanMutate,
  assertCanMutateWorkspace,
  requireUser,
  requireWorkspaceContext,
} from "@/lib/auth/session";
import {
  canChangeMemberRole,
  canManageMembers,
  canRemoveWorkspaceMember,
} from "@/lib/auth/rbac";
import { logActivity } from "@/lib/activity";
import { strictHttpsUrlSchema, updateMemberRoleSchema } from "@/lib/validations";

function revalidateWorkspaceMemberPaths(slug: string) {
  revalidatePath(`/w/${slug}`, "layout");
  revalidatePath(`/w/${slug}/members`);
  revalidatePath("/app", "layout");
}

export async function updateMemberRoleAction(
  workspaceId: string,
  targetProfileId: string,
  newRole: WorkspaceRole
) {
  const ctx = await requireWorkspaceContext(workspaceId, [
    WorkspaceRole.OWNER,
    WorkspaceRole.ADMIN,
  ]);
  assertCanMutateWorkspace(ctx);

  if (!canManageMembers(ctx)) {
    throw new Error("Akses ditolak: Hanya Pemilik atau Admin yang dapat mengubah peran anggota.");
  }

  const parsed = updateMemberRoleSchema.parse({ role: newRole });

  const targetMembership = await prisma.workspaceMember.findUnique({
    where: {
      workspaceId_profileId: {
        workspaceId: ctx.workspace.id,
        profileId: targetProfileId,
      },
    },
    select: {
      id: true,
      role: true,
      profile: {
        select: { id: true, name: true },
      },
    },
  });

  if (!targetMembership) {
    throw new Error("Keanggotaan tidak ditemukan di ruang ini.");
  }

  if (!canChangeMemberRole(ctx, targetProfileId, targetMembership.role, parsed.role)) {
    throw new Error(
      "Operasi ditolak: Periksa hierarki peran (OWNER tidak dapat diubah via peran; ADMIN hanya mengelola PJ dan MEMBER)."
    );
  }

  await prisma.workspaceMember.update({
    where: {
      workspaceId_profileId: {
        workspaceId: ctx.workspace.id,
        profileId: targetProfileId,
      },
    },
    data: { role: parsed.role },
  });

  await logActivity({
    workspaceId: ctx.workspace.id,
    scope: ActivityScope.WORKSPACE,
    actorId: ctx.user.id,
    action: ActivityAction.ROLE_CHANGED,
    entityType: "WorkspaceMember",
    entityId: targetProfileId,
    metadata: {
      targetProfileId,
      oldRole: targetMembership.role,
      newRole: parsed.role,
    },
  });

  revalidateWorkspaceMemberPaths(ctx.workspace.slug);
  return { success: true };
}

export async function removeMemberAction(workspaceId: string, targetProfileId: string) {
  const ctx = await requireWorkspaceContext(workspaceId, [
    WorkspaceRole.OWNER,
    WorkspaceRole.ADMIN,
  ]);
  assertCanMutateWorkspace(ctx);

  if (!canManageMembers(ctx)) {
    throw new Error("Akses ditolak: Hanya Pemilik atau Admin yang dapat mengeluarkan anggota.");
  }

  const targetMembership = await prisma.workspaceMember.findUnique({
    where: {
      workspaceId_profileId: {
        workspaceId: ctx.workspace.id,
        profileId: targetProfileId,
      },
    },
    select: {
      id: true,
      role: true,
      profile: {
        select: { id: true, name: true },
      },
    },
  });

  if (!targetMembership) {
    throw new Error("Keanggotaan tidak ditemukan di ruang ini.");
  }

  if (!canRemoveWorkspaceMember(ctx, targetProfileId, targetMembership.role)) {
    throw new Error("Operasi ditolak: Anda tidak memiliki izin mengeluarkan anggota ini.");
  }

  // Only removes membership and workspace-scoped assignments; never deletes global Orbit profile/auth.
  await prisma.$transaction([
    prisma.coursePJ.deleteMany({
      where: {
        userId: targetProfileId,
        course: { workspaceId: ctx.workspace.id },
      },
    }),
    prisma.taskAssignment.deleteMany({
      where: {
        profileId: targetProfileId,
        task: { workspaceId: ctx.workspace.id },
      },
    }),
    prisma.workspaceMember.delete({
      where: {
        workspaceId_profileId: {
          workspaceId: ctx.workspace.id,
          profileId: targetProfileId,
        },
      },
    }),
  ]);

  await logActivity({
    workspaceId: ctx.workspace.id,
    scope: ActivityScope.WORKSPACE,
    actorId: ctx.user.id,
    action: ActivityAction.MEMBER_REMOVED,
    entityType: "WorkspaceMember",
    entityId: targetProfileId,
    metadata: {
      removedProfileId: targetProfileId,
      previousRole: targetMembership.role,
    },
  });

  revalidateWorkspaceMemberPaths(ctx.workspace.slug);
  return {
    success: true,
    message: `${targetMembership.profile.name || "Anggota"} telah dikeluarkan dari ruang ini.`,
  };
}

export async function updateProfileAction(data: { name?: string; avatarUrl?: string | null }) {
  const session = await requireUser();
  if (!session.user || !session.profile) {
    throw new Error("Anda harus login.");
  }
  assertCanMutate(session);

  const safeAvatarUrl =
    data.avatarUrl !== undefined ? strictHttpsUrlSchema.parse(data.avatarUrl) : undefined;
  const trimmedName = data.name !== undefined ? data.name.trim() || null : undefined;

  await prisma.profile.update({
    where: { id: session.user.id },
    data: {
      ...(trimmedName !== undefined ? { name: trimmedName } : {}),
      ...(safeAvatarUrl !== undefined ? { avatarUrl: safeAvatarUrl } : {}),
    },
  });

  revalidatePath("/app", "layout");
  revalidatePath("/app/profile");
  return { success: true };
}
