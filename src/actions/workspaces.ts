"use server";

import { revalidatePath } from "next/cache";
import {
  ActivityAction,
  ActivityScope,
  Prisma,
  StudyShareMode,
  WorkspaceJoinPolicy,
  WorkspaceRole,
  WorkspaceType,
} from "@prisma/client";
import type { WorkspaceModuleKey } from "@/lib/workspace-modules";
import { prisma } from "@/lib/prisma";
import {
  assertCanMutate,
  assertCanMutateWorkspace,
  requireUser,
  requireWorkspaceContext,
} from "@/lib/auth/session";
import {
  canDeleteOrArchiveWorkspace,
  canLeaveWorkspace,
  canManageWorkspaceSettings,
  canTransferOwnership,
} from "@/lib/auth/rbac";
import { logActivity } from "@/lib/activity";
import { getEffectivePlatformQuotaLimits } from "@/lib/platform/config-loader";
import { LIMITS, isDemoOverrideEmail } from "@/lib/limits";
import { generateShortInviteCode } from "@/lib/auth/invite-logic";
import { createWorkspaceSchema, updateWorkspaceSchema } from "@/lib/validations";

function revalidateWorkspacePaths(slug: string) {
  revalidatePath("/app", "layout");
  revalidatePath(`/w/${slug}`, "layout");
}

export async function createWorkspaceAction(data: {
  name: string;
  slug: string;
  type?: WorkspaceType;
  description?: string | null;
  isPublic?: boolean;
}) {
  const session = await requireUser();
  if (!session.user || !session.profile) {
    throw new Error("Anda harus login.");
  }
  assertCanMutate(session);

  const parsed = createWorkspaceSchema.parse(data);
  const bypassLimits = isDemoOverrideEmail(session.profile.email);

  if (!bypassLimits) {
    const [ownedCount, platformLimits] = await Promise.all([
      prisma.workspaceMember.count({
        where: {
          profileId: session.user.id,
          role: WorkspaceRole.OWNER,
          workspace: { deletedAt: null, archivedAt: null },
        },
      }),
      getEffectivePlatformQuotaLimits(),
    ]);
    if (ownedCount >= platformLimits.maxOwnedWorkspaces) {
      throw new Error(
        `Batas tercapai: Maksimal ${platformLimits.maxOwnedWorkspaces} ruang aktif yang dapat dimiliki per akun.`
      );
    }

    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
    const recentCreateCount = await prisma.activityLog.count({
      where: {
        actorId: session.user.id,
        action: ActivityAction.WORKSPACE_CREATED,
        createdAt: { gte: oneHourAgo },
      },
    });
    if (recentCreateCount >= LIMITS.WORKSPACE_CREATE_RATE_PER_HOUR) {
      throw new Error(
        `Terlalu banyak permintaan pembuatan ruang. Maksimal ${LIMITS.WORKSPACE_CREATE_RATE_PER_HOUR} ruang per jam.`
      );
    }
  }

  const existingSlug = await prisma.workspace.findUnique({
    where: { slug: parsed.slug },
    select: { id: true },
  });
  if (existingSlug) {
    throw new Error(`Slug "${parsed.slug}" sudah digunakan ruang lain.`);
  }

  const workspace = await prisma.$transaction(async (tx) => {
    const created = await tx.workspace.create({
      data: {
        name: parsed.name,
        slug: parsed.slug,
        type: parsed.type,
        description: parsed.description?.trim() || null,
        isPublic: parsed.isPublic ?? false,
        createdById: session.user!.id,
      },
    });

    await tx.workspaceMember.create({
      data: {
        workspaceId: created.id,
        profileId: session.user!.id,
        role: WorkspaceRole.OWNER,
        studyShareMode: StudyShareMode.HIDDEN,
      },
    });

    return created;
  });

  await logActivity({
    workspaceId: workspace.id,
    scope: ActivityScope.WORKSPACE,
    actorId: session.user.id,
    action: ActivityAction.WORKSPACE_CREATED,
    entityType: "Workspace",
    entityId: workspace.id,
    metadata: {
      slug: workspace.slug,
      type: workspace.type,
      isPublic: workspace.isPublic,
    },
  });

  revalidateWorkspacePaths(workspace.slug);
  return {
    success: true,
    workspace: {
      id: workspace.id,
      name: workspace.name,
      slug: workspace.slug,
    },
  };
}

export async function updateWorkspaceSettingsAction(
  workspaceId: string,
  data: {
    name?: string;
    slug?: string;
    type?: WorkspaceType;
    enabledModules?: WorkspaceModuleKey[] | null;
    description?: string | null;
    isPublic?: boolean;
    joinPolicy?: WorkspaceJoinPolicy;
  }
) {
  const ctx = await requireWorkspaceContext(workspaceId, [
    WorkspaceRole.OWNER,
    WorkspaceRole.ADMIN,
  ]);
  assertCanMutateWorkspace(ctx);

  if (!canManageWorkspaceSettings(ctx)) {
    throw new Error("Akses ditolak: Hanya Pemilik atau Admin ruang yang dapat mengubah pengaturan.");
  }

  const parsed = updateWorkspaceSchema.parse(data);

  if (parsed.slug && parsed.slug !== ctx.workspace.slug) {
    const conflict = await prisma.workspace.findUnique({
      where: { slug: parsed.slug },
      select: { id: true },
    });
    if (conflict && conflict.id !== ctx.workspace.id) {
      throw new Error(`Slug "${parsed.slug}" sudah digunakan ruang lain.`);
    }
  }

  let autoInviteCode: string | undefined;
  if (parsed.joinPolicy && parsed.joinPolicy !== WorkspaceJoinPolicy.INVITE_ONLY) {
    const currentWs = await prisma.workspace.findUnique({
      where: { id: ctx.workspace.id },
      select: { inviteCode: true },
    });
    if (!currentWs?.inviteCode) {
      autoInviteCode = generateShortInviteCode();
    }
  }

  const updated = await prisma.workspace.update({
    where: { id: ctx.workspace.id },
    data: {
      ...(parsed.name !== undefined ? { name: parsed.name } : {}),
      ...(parsed.slug !== undefined ? { slug: parsed.slug } : {}),
      ...(parsed.type !== undefined ? { type: parsed.type } : {}),
      ...(parsed.enabledModules !== undefined
        ? {
            enabledModules:
              parsed.enabledModules === null ? Prisma.JsonNull : parsed.enabledModules,
          }
        : {}),
      ...(parsed.description !== undefined
        ? { description: parsed.description?.trim() || null }
        : {}),
      ...(parsed.isPublic !== undefined ? { isPublic: parsed.isPublic } : {}),
      ...(parsed.joinPolicy !== undefined ? { joinPolicy: parsed.joinPolicy } : {}),
      ...(autoInviteCode !== undefined ? { inviteCode: autoInviteCode } : {}),
    },
  });

  await logActivity({
    workspaceId: ctx.workspace.id,
    scope: ActivityScope.WORKSPACE,
    actorId: ctx.user.id,
    action: ActivityAction.WORKSPACE_UPDATED,
    entityType: "Workspace",
    entityId: ctx.workspace.id,
    metadata: {
      changedFields: Object.keys(parsed),
      isPublic: updated.isPublic,
      joinPolicy: updated.joinPolicy,
    },
  });

  revalidateWorkspacePaths(ctx.workspace.slug);
  if (updated.slug !== ctx.workspace.slug) {
    revalidateWorkspacePaths(updated.slug);
  }
  return { success: true, slug: updated.slug };
}

export async function toggleStudyShareModeAction(
  workspaceId: string,
  mode: StudyShareMode
) {
  const ctx = await requireWorkspaceContext(workspaceId);
  assertCanMutateWorkspace(ctx);

  if (mode !== StudyShareMode.HIDDEN && mode !== StudyShareMode.SHARED) {
    throw new Error("Mode berbagi belajar tidak valid.");
  }

  const previousMode = ctx.membership.studyShareMode;

  await prisma.workspaceMember.update({
    where: {
      workspaceId_profileId: {
        workspaceId: ctx.workspace.id,
        profileId: ctx.user.id,
      },
    },
    data: {
      studyShareMode: mode,
      analyticsConsentAt: mode === StudyShareMode.SHARED ? new Date() : null,
    },
  });

  await logActivity({
    workspaceId: ctx.workspace.id,
    scope: ActivityScope.WORKSPACE,
    actorId: ctx.user.id,
    action: ActivityAction.WORKSPACE_UPDATED,
    entityType: "StudyShareMode",
    entityId: ctx.membership.id,
    metadata: {
      previousMode,
      studyShareMode: mode,
    },
  });

  revalidateWorkspacePaths(ctx.workspace.slug);
  return { success: true, studyShareMode: mode };
}

export async function toggleWorkspaceScheduleSyncAction(
  workspaceId: string,
  includeInSchedule: boolean
) {
  const ctx = await requireWorkspaceContext(workspaceId);
  assertCanMutate({ user: ctx.user, profile: ctx.profile, workspaces: [] });

  const nextValue = Boolean(includeInSchedule);

  await prisma.workspaceMember.update({
    where: {
      workspaceId_profileId: {
        workspaceId: ctx.workspace.id,
        profileId: ctx.user.id,
      },
    },
    data: {
      includeInSchedule: nextValue,
    },
  });

  revalidateWorkspacePaths(ctx.workspace.slug);
  return { success: true, includeInSchedule: nextValue };
}

export async function transferWorkspaceOwnershipAction(
  workspaceId: string,
  targetProfileId: string
) {
  const ctx = await requireWorkspaceContext(workspaceId, [WorkspaceRole.OWNER]);
  assertCanMutateWorkspace(ctx);

  if (!canTransferOwnership(ctx)) {
    throw new Error("Akses ditolak: Hanya Pemilik ruang yang dapat mentransfer kepemilikan.");
  }

  if (!targetProfileId || targetProfileId === ctx.user.id) {
    throw new Error("Pilih anggota lain di ruang ini untuk menerima kepemilikan.");
  }

  const targetMembership = await prisma.workspaceMember.findUnique({
    where: {
      workspaceId_profileId: {
        workspaceId: ctx.workspace.id,
        profileId: targetProfileId,
      },
    },
    include: {
      profile: {
        select: { id: true, isActive: true, deletedAt: true },
      },
    },
  });

  if (
    !targetMembership ||
    !targetMembership.profile.isActive ||
    targetMembership.profile.deletedAt
  ) {
    throw new Error("Target penerima kepemilikan bukan anggota aktif ruang ini.");
  }

  await prisma.$transaction([
    prisma.workspaceMember.update({
      where: {
        workspaceId_profileId: {
          workspaceId: ctx.workspace.id,
          profileId: ctx.user.id,
        },
      },
      data: { role: WorkspaceRole.ADMIN },
    }),
    prisma.workspaceMember.update({
      where: {
        workspaceId_profileId: {
          workspaceId: ctx.workspace.id,
          profileId: targetProfileId,
        },
      },
      data: { role: WorkspaceRole.OWNER },
    }),
  ]);

  await logActivity({
    workspaceId: ctx.workspace.id,
    scope: ActivityScope.WORKSPACE,
    actorId: ctx.user.id,
    action: ActivityAction.OWNERSHIP_TRANSFERRED,
    entityType: "Workspace",
    entityId: ctx.workspace.id,
    metadata: {
      fromProfileId: ctx.user.id,
      toProfileId: targetProfileId,
    },
  });

  revalidateWorkspacePaths(ctx.workspace.slug);
  return { success: true };
}

export async function archiveWorkspaceAction(workspaceId: string) {
  const ctx = await requireWorkspaceContext(workspaceId, [WorkspaceRole.OWNER]);
  assertCanMutateWorkspace(ctx);

  if (!canDeleteOrArchiveWorkspace(ctx)) {
    throw new Error("Hanya Pemilik ruang yang dapat mengarsipkan ruang.");
  }

  await prisma.workspace.update({
    where: { id: ctx.workspace.id },
    data: { archivedAt: new Date() },
  });

  await logActivity({
    workspaceId: ctx.workspace.id,
    scope: ActivityScope.WORKSPACE,
    actorId: ctx.user.id,
    action: ActivityAction.WORKSPACE_UPDATED,
    entityType: "Workspace",
    entityId: ctx.workspace.id,
    metadata: { archived: true },
  });

  revalidateWorkspacePaths(ctx.workspace.slug);
  return { success: true };
}

export async function unarchiveWorkspaceAction(workspaceId: string) {
  const ctx = await requireWorkspaceContext(workspaceId, [WorkspaceRole.OWNER]);
  assertCanMutate({ user: ctx.user, profile: ctx.profile, workspaces: [] });

  if (!canDeleteOrArchiveWorkspace(ctx)) {
    throw new Error("Hanya Pemilik ruang yang dapat mengaktifkan kembali ruang.");
  }

  await prisma.workspace.update({
    where: { id: ctx.workspace.id },
    data: { archivedAt: null },
  });

  await logActivity({
    workspaceId: ctx.workspace.id,
    scope: ActivityScope.WORKSPACE,
    actorId: ctx.user.id,
    action: ActivityAction.WORKSPACE_UPDATED,
    entityType: "Workspace",
    entityId: ctx.workspace.id,
    metadata: { archived: false },
  });

  revalidateWorkspacePaths(ctx.workspace.slug);
  return { success: true };
}

export async function deleteWorkspaceAction(workspaceId: string) {
  const ctx = await requireWorkspaceContext(workspaceId, [WorkspaceRole.OWNER]);
  assertCanMutate({ user: ctx.user, profile: ctx.profile, workspaces: [] });

  if (!canDeleteOrArchiveWorkspace(ctx)) {
    throw new Error("Hanya Pemilik ruang yang dapat menghapus ruang.");
  }

  await prisma.workspace.update({
    where: { id: ctx.workspace.id },
    data: { deletedAt: new Date(), isPublic: false },
  });

  await logActivity({
    workspaceId: ctx.workspace.id,
    scope: ActivityScope.WORKSPACE,
    actorId: ctx.user.id,
    action: ActivityAction.WORKSPACE_UPDATED,
    entityType: "Workspace",
    entityId: ctx.workspace.id,
    metadata: { softDeleted: true },
  });

  revalidateWorkspacePaths(ctx.workspace.slug);
  return { success: true };
}

export async function leaveWorkspaceAction(workspaceId: string) {
  const ctx = await requireWorkspaceContext(workspaceId);
  assertCanMutate({ user: ctx.user, profile: ctx.profile, workspaces: [] });

  if (!canLeaveWorkspace(ctx)) {
    throw new Error(
      "Pemilik ruang tidak bisa keluar sebelum mentransfer kepemilikan ke anggota lain."
    );
  }

  await prisma.$transaction([
    prisma.coursePJ.deleteMany({
      where: {
        userId: ctx.user.id,
        course: { workspaceId: ctx.workspace.id },
      },
    }),
    prisma.workspaceMember.delete({
      where: {
        workspaceId_profileId: {
          workspaceId: ctx.workspace.id,
          profileId: ctx.user.id,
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
    entityId: ctx.user.id,
    metadata: { leftVoluntarily: true, previousRole: ctx.role },
  });

  revalidateWorkspacePaths(ctx.workspace.slug);
  revalidatePath("/app");
  revalidatePath("/app/tasks");
  revalidatePath("/app/workspaces");
  return { success: true };
}

export async function archiveWorkspaceForSelfAction(workspaceId: string) {
  const ctx = await requireWorkspaceContext(workspaceId);
  assertCanMutate({ user: ctx.user, profile: ctx.profile, workspaces: [] });

  await prisma.workspaceMember.update({
    where: {
      workspaceId_profileId: {
        workspaceId: ctx.workspace.id,
        profileId: ctx.user.id,
      },
    },
    data: { archivedByMemberAt: new Date() },
  });

  revalidateWorkspacePaths(ctx.workspace.slug);
  revalidatePath("/app");
  revalidatePath("/app/tasks");
  revalidatePath("/app/workspaces");
  return { success: true };
}

export async function unarchiveWorkspaceForSelfAction(workspaceId: string) {
  const ctx = await requireWorkspaceContext(workspaceId);
  assertCanMutate({ user: ctx.user, profile: ctx.profile, workspaces: [] });

  await prisma.workspaceMember.update({
    where: {
      workspaceId_profileId: {
        workspaceId: ctx.workspace.id,
        profileId: ctx.user.id,
      },
    },
    data: { archivedByMemberAt: null },
  });

  revalidateWorkspacePaths(ctx.workspace.slug);
  revalidatePath("/app");
  revalidatePath("/app/tasks");
  revalidatePath("/app/workspaces");
  return { success: true };
}
