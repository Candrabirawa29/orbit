"use server";

import { revalidatePath } from "next/cache";
import {
  ActivityAction,
  ActivityScope,
  JoinRequestStatus,
  StudyShareMode,
  WorkspaceRole,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getEffectivePlatformQuotaLimits } from "@/lib/platform/config-loader";
import {
  assertCanMutate,
  assertCanMutateWorkspace,
  requireUser,
  requireWorkspaceContext,
} from "@/lib/auth/session";
import { canManageMembers } from "@/lib/auth/rbac";
import {
  canCreateInviteWithRole,
  evaluateCodeJoinPolicy,
  evaluateInviteEligibility,
  generateRawInviteToken,
  generateShortInviteCode,
  hashInviteToken,
  normalizeInviteCode,
} from "@/lib/auth/invite-logic";
import { logActivity } from "@/lib/activity";
import { isDemoOverrideEmail } from "@/lib/limits";
import { createInviteSchema, joinByCodeSchema } from "@/lib/validations";

function revalidateJoinPaths(slug: string) {
  revalidatePath("/app", "layout");
  revalidatePath(`/w/${slug}`, "layout");
  revalidatePath(`/w/${slug}/manage/members`);
}

export async function createWorkspaceInviteAction(
  workspaceId: string,
  data: {
    defaultRole?: WorkspaceRole;
    expiresInDays?: number;
    maxUses?: number | null;
  }
) {
  const ctx = await requireWorkspaceContext(workspaceId, [
    WorkspaceRole.OWNER,
    WorkspaceRole.ADMIN,
  ]);
  assertCanMutateWorkspace(ctx);

  if (!canManageMembers(ctx)) {
    throw new Error("Akses ditolak: Hanya Pemilik atau Admin ruang yang dapat membuat undangan.");
  }

  const parsed = createInviteSchema.parse(data);
  if (!canCreateInviteWithRole(ctx.role, parsed.defaultRole)) {
    throw new Error(
      "Operasi ditolak: Hanya Pemilik ruang yang dapat membuat tautan undangan dengan peran ADMIN."
    );
  }

  const rawToken = generateRawInviteToken();
  const tokenHash = hashInviteToken(rawToken);
  const expiresAt = new Date(Date.now() + parsed.expiresInDays * 24 * 60 * 60 * 1000);

  const invite = await prisma.workspaceInvite.create({
    data: {
      workspaceId: ctx.workspace.id,
      tokenHash,
      defaultRole: parsed.defaultRole,
      maxUses: parsed.maxUses ?? null,
      expiresAt,
      createdById: ctx.user.id,
    },
    select: {
      id: true,
      defaultRole: true,
      maxUses: true,
      expiresAt: true,
      createdAt: true,
    },
  });

  await logActivity({
    workspaceId: ctx.workspace.id,
    scope: ActivityScope.WORKSPACE,
    actorId: ctx.user.id,
    action: ActivityAction.WORKSPACE_UPDATED,
    entityType: "WorkspaceInvite",
    entityId: invite.id,
    metadata: {
      action: "INVITE_CREATED",
      defaultRole: invite.defaultRole,
      maxUses: invite.maxUses,
      expiresAt: invite.expiresAt.toISOString(),
    },
  });

  revalidateJoinPaths(ctx.workspace.slug);
  return {
    success: true,
    invite,
    rawToken,
    joinPath: `/join/${rawToken}`,
  };
}

export async function revokeWorkspaceInviteAction(workspaceId: string, inviteId: string) {
  const ctx = await requireWorkspaceContext(workspaceId, [
    WorkspaceRole.OWNER,
    WorkspaceRole.ADMIN,
  ]);
  assertCanMutateWorkspace(ctx);

  if (!canManageMembers(ctx)) {
    throw new Error("Akses ditolak: Hanya Pemilik atau Admin yang dapat mencabut undangan.");
  }

  const existing = await prisma.workspaceInvite.findFirst({
    where: {
      id: inviteId,
      workspaceId: ctx.workspace.id,
      revokedAt: null,
    },
    select: { id: true },
  });

  if (!existing) {
    throw new Error("Undangan tidak ditemukan atau sudah dicabut.");
  }

  await prisma.workspaceInvite.update({
    where: { id: existing.id },
    data: { revokedAt: new Date() },
  });

  revalidateJoinPaths(ctx.workspace.slug);
  return { success: true };
}

export async function rotateWorkspaceInviteCodeAction(workspaceId: string) {
  const ctx = await requireWorkspaceContext(workspaceId, [
    WorkspaceRole.OWNER,
    WorkspaceRole.ADMIN,
  ]);
  assertCanMutateWorkspace(ctx);

  if (!canManageMembers(ctx)) {
    throw new Error("Akses ditolak: Hanya Pemilik atau Admin yang dapat mengubah kode gabung.");
  }

  let newCode = generateShortInviteCode();
  for (let attempt = 0; attempt < 5; attempt++) {
    const conflict = await prisma.workspace.findUnique({
      where: { inviteCode: newCode },
      select: { id: true },
    });
    if (!conflict) break;
    newCode = generateShortInviteCode();
  }

  await prisma.workspace.update({
    where: { id: ctx.workspace.id },
    data: { inviteCode: newCode },
  });

  await logActivity({
    workspaceId: ctx.workspace.id,
    scope: ActivityScope.WORKSPACE,
    actorId: ctx.user.id,
    action: ActivityAction.WORKSPACE_UPDATED,
    entityType: "Workspace",
    entityId: ctx.workspace.id,
    metadata: { action: "INVITE_CODE_ROTATED" },
  });

  revalidateJoinPaths(ctx.workspace.slug);
  return { success: true, inviteCode: newCode };
}

export async function acceptInviteTokenAction(rawToken: string) {
  const session = await requireUser();
  if (!session.user || !session.profile) {
    throw new Error("Anda harus masuk terlebih dahulu untuk menerima undangan.");
  }
  assertCanMutate(session);

  const cleanToken = rawToken.trim();
  if (!cleanToken) {
    throw new Error("Token undangan tidak valid.");
  }

  const tokenHash = hashInviteToken(cleanToken);
  const bypassLimits = isDemoOverrideEmail(session.profile.email);

  const outcome = await prisma.$transaction(async (tx) => {
    const invite = await tx.workspaceInvite.findUnique({
      where: { tokenHash },
      include: {
        workspace: {
          select: {
            id: true,
            name: true,
            slug: true,
            deletedAt: true,
            archivedAt: true,
          },
        },
      },
    });

    if (!invite) {
      throw new Error("Tautan undangan tidak valid atau telah kedaluwarsa.");
    }

    const existingMembership = await tx.workspaceMember.findUnique({
      where: {
        workspaceId_profileId: {
          workspaceId: invite.workspace.id,
          profileId: session.user!.id,
        },
      },
      select: { id: true },
    });

    const activeMembers = await tx.workspaceMember.count({
      where: {
        workspaceId: invite.workspace.id,
        profile: { isActive: true, deletedAt: null },
      },
    });

    const eligibility = evaluateInviteEligibility({
      workspace: invite.workspace,
      invite,
      activeMemberCount: activeMembers,
      bypassLimits,
      alreadyMember: Boolean(existingMembership),
    });

    if (!eligibility.ok) {
      throw new Error(eligibility.message);
    }

    if (existingMembership) {
      return {
        alreadyMember: true,
        workspaceId: invite.workspace.id,
        workspaceName: invite.workspace.name,
        slug: invite.workspace.slug,
      };
    }

    if (invite.maxUses !== null) {
      const updatedInvite = await tx.workspaceInvite.updateMany({
        where: {
          id: invite.id,
          revokedAt: null,
          useCount: { lt: invite.maxUses },
        },
        data: { useCount: { increment: 1 } },
      });
      if (updatedInvite.count === 0) {
        throw new Error("Kuota pemakaian tautan undangan ini telah habis.");
      }
    } else {
      await tx.workspaceInvite.update({
        where: { id: invite.id },
        data: { useCount: { increment: 1 } },
      });
    }

    await tx.workspaceMember.create({
      data: {
        workspaceId: invite.workspace.id,
        profileId: session.user!.id,
        role: invite.defaultRole,
        studyShareMode: StudyShareMode.HIDDEN,
      },
    });

    await tx.workspaceJoinRequest.updateMany({
      where: {
        workspaceId: invite.workspace.id,
        profileId: session.user!.id,
        status: JoinRequestStatus.PENDING,
      },
      data: {
        status: JoinRequestStatus.APPROVED,
        reviewedAt: new Date(),
      },
    });

    return {
      alreadyMember: false,
      workspaceId: invite.workspace.id,
      workspaceName: invite.workspace.name,
      slug: invite.workspace.slug,
      role: invite.defaultRole,
    };
  });

  if (!outcome.alreadyMember) {
    await logActivity({
      workspaceId: outcome.workspaceId,
      scope: ActivityScope.WORKSPACE,
      actorId: session.user.id,
      action: ActivityAction.MEMBER_JOINED,
      entityType: "WorkspaceMember",
      entityId: session.user.id,
      metadata: { via: "INVITE_LINK", role: outcome.role },
    });
  }

  revalidateJoinPaths(outcome.slug);
  return {
    success: true,
    alreadyMember: outcome.alreadyMember,
    workspaceSlug: outcome.slug,
    workspaceName: outcome.workspaceName,
  };
}

export async function joinWorkspaceByCodeAction(rawCode: string) {
  const session = await requireUser();
  if (!session.user || !session.profile) {
    throw new Error("Anda harus masuk terlebih dahulu.");
  }
  assertCanMutate(session);

  const parsed = joinByCodeSchema.parse({ code: rawCode });
  const normalizedCode = normalizeInviteCode(parsed.code);

  const workspace = await prisma.workspace.findFirst({
    where: {
      inviteCode: normalizedCode,
      deletedAt: null,
    },
    select: {
      id: true,
      name: true,
      slug: true,
      joinPolicy: true,
      archivedAt: true,
    },
  });

  if (!workspace) {
    throw new Error("Kode ruang tidak ditemukan atau sudah diganti oleh pengurus.");
  }

  if (workspace.archivedAt) {
    throw new Error("Ruang ini telah diarsipkan (read-only) dan tidak menerima anggota baru.");
  }

  const existingMembership = await prisma.workspaceMember.findUnique({
    where: {
      workspaceId_profileId: {
        workspaceId: workspace.id,
        profileId: session.user.id,
      },
    },
    select: { id: true },
  });

  if (existingMembership) {
    return {
      success: true,
      status: "ALREADY_MEMBER" as const,
      workspaceSlug: workspace.slug,
      workspaceName: workspace.name,
    };
  }

  const policyCheck = evaluateCodeJoinPolicy(workspace.joinPolicy);
  if (!policyCheck.ok) {
    throw new Error(policyCheck.message);
  }

  const bypassLimits = isDemoOverrideEmail(session.profile.email);
  if (!bypassLimits) {
    const [activeMembers, platformLimits] = await Promise.all([
      prisma.workspaceMember.count({
        where: {
          workspaceId: workspace.id,
          profile: { isActive: true, deletedAt: null },
        },
      }),
      getEffectivePlatformQuotaLimits(),
    ]);
    if (activeMembers >= platformLimits.maxMembersPerWorkspace) {
      throw new Error(
        `Kapasitas anggota ruang penuh (maksimal ${platformLimits.maxMembersPerWorkspace} anggota).`
      );
    }
  }

  if (policyCheck.immediateMember) {
    await prisma.workspaceMember.create({
      data: {
        workspaceId: workspace.id,
        profileId: session.user.id,
        role: WorkspaceRole.MEMBER,
        studyShareMode: StudyShareMode.HIDDEN,
      },
    });

    await logActivity({
      workspaceId: workspace.id,
      scope: ActivityScope.WORKSPACE,
      actorId: session.user.id,
      action: ActivityAction.MEMBER_JOINED,
      entityType: "WorkspaceMember",
      entityId: session.user.id,
      metadata: { via: "INVITE_CODE", policy: workspace.joinPolicy },
    });

    revalidateJoinPaths(workspace.slug);
    return {
      success: true,
      status: "JOINED" as const,
      workspaceSlug: workspace.slug,
      workspaceName: workspace.name,
    };
  }

  await prisma.workspaceJoinRequest.upsert({
    where: {
      workspaceId_profileId: {
        workspaceId: workspace.id,
        profileId: session.user.id,
      },
    },
    update: {
      status: JoinRequestStatus.PENDING,
      reviewedById: null,
      reviewedAt: null,
    },
    create: {
      workspaceId: workspace.id,
      profileId: session.user.id,
      status: JoinRequestStatus.PENDING,
    },
  });

  revalidateJoinPaths(workspace.slug);
  return {
    success: true,
    status: "PENDING_APPROVAL" as const,
    workspaceSlug: workspace.slug,
    workspaceName: workspace.name,
  };
}

export async function reviewJoinRequestAction(
  workspaceId: string,
  requestId: string,
  decision: "APPROVED" | "REJECTED"
) {
  const ctx = await requireWorkspaceContext(workspaceId, [
    WorkspaceRole.OWNER,
    WorkspaceRole.ADMIN,
  ]);
  assertCanMutateWorkspace(ctx);

  if (!canManageMembers(ctx)) {
    throw new Error("Akses ditolak.");
  }

  const req = await prisma.workspaceJoinRequest.findFirst({
    where: {
      id: requestId,
      workspaceId: ctx.workspace.id,
      status: JoinRequestStatus.PENDING,
    },
    include: {
      profile: {
        select: { id: true, email: true, isActive: true, deletedAt: true },
      },
    },
  });

  if (!req) {
    throw new Error("Permintaan bergabung tidak ditemukan atau sudah diproses.");
  }

  if (decision === "APPROVED") {
    if (!req.profile.isActive || req.profile.deletedAt) {
      throw new Error("Akun pemohon sudah tidak aktif.");
    }

    const bypassLimits = isDemoOverrideEmail(req.profile.email);
    const [activeMembers, platformLimits] = await Promise.all([
      prisma.workspaceMember.count({
        where: {
          workspaceId: ctx.workspace.id,
          profile: { isActive: true, deletedAt: null },
        },
      }),
      getEffectivePlatformQuotaLimits(),
    ]);
    if (!bypassLimits && activeMembers >= platformLimits.maxMembersPerWorkspace) {
      throw new Error(
        `Kapasitas ruang penuh (maksimal ${platformLimits.maxMembersPerWorkspace} anggota).`
      );
    }

    await prisma.$transaction([
      prisma.workspaceMember.upsert({
        where: {
          workspaceId_profileId: {
            workspaceId: ctx.workspace.id,
            profileId: req.profileId,
          },
        },
        update: {},
        create: {
          workspaceId: ctx.workspace.id,
          profileId: req.profileId,
          role: WorkspaceRole.MEMBER,
          studyShareMode: StudyShareMode.HIDDEN,
        },
      }),
      prisma.workspaceJoinRequest.update({
        where: { id: req.id },
        data: {
          status: JoinRequestStatus.APPROVED,
          reviewedById: ctx.user.id,
          reviewedAt: new Date(),
        },
      }),
    ]);

    await logActivity({
      workspaceId: ctx.workspace.id,
      scope: ActivityScope.WORKSPACE,
      actorId: ctx.user.id,
      action: ActivityAction.MEMBER_JOINED,
      entityType: "WorkspaceMember",
      entityId: req.profileId,
      metadata: { via: "JOIN_REQUEST_APPROVED" },
    });
  } else {
    await prisma.workspaceJoinRequest.update({
      where: { id: req.id },
      data: {
        status: JoinRequestStatus.REJECTED,
        reviewedById: ctx.user.id,
        reviewedAt: new Date(),
      },
    });
  }

  revalidateJoinPaths(ctx.workspace.slug);
  return { success: true };
}
