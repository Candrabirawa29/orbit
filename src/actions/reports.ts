"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  ActivityAction,
  ActivityScope,
  AnnouncementVisibility,
  MaterialVisibility,
  ReportStatus,
  ReportTargetType,
  WorkspaceRole,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  assertCanMutate,
  assertCanMutateWorkspace,
  requireUser,
  requireWorkspaceContext,
} from "@/lib/auth/session";
import { logActivity } from "@/lib/activity";
import { LIMITS, isDemoOverrideEmail } from "@/lib/limits";
import { createContentReportSchema } from "@/lib/validations";

const updateReportStatusSchema = z.object({
  status: z.enum([ReportStatus.REVIEWED, ReportStatus.RESOLVED, ReportStatus.DISMISSED]),
  resolutionNote: z.string().trim().max(500).optional().nullable(),
});

export async function createContentReportAction(input: {
  workspaceId?: string | null;
  targetType: ReportTargetType;
  targetId: string;
  reason: string;
  details?: string | null;
}) {
  const session = await requireUser();
  if (!session.user || !session.profile) {
    throw new Error("Anda harus masuk untuk melaporkan konten.");
  }
  assertCanMutate(session);

  const parsed = createContentReportSchema.parse(input);
  const userId = session.profile.id;
  const bypassLimits = isDemoOverrideEmail(session.profile.email);

  if (!bypassLimits) {
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
    const recentCount = await prisma.contentReport.count({
      where: {
        reporterId: userId,
        createdAt: { gte: oneHourAgo },
      },
    });
    if (recentCount >= LIMITS.CONTENT_REPORT_RATE_PER_HOUR) {
      throw new Error(
        `Terlalu banyak laporan dikirim dalam 1 jam (maks. ${LIMITS.CONTENT_REPORT_RATE_PER_HOUR}).`
      );
    }
  }

  let resolvedWorkspaceId: string | null = parsed.workspaceId ?? null;
  let workspaceSlugForRevalidate: string | null = null;

  if (parsed.targetType === ReportTargetType.MATERIAL) {
    const mat = await prisma.material.findFirst({
      where: { id: parsed.targetId, deletedAt: null },
      include: {
        workspace: { select: { id: true, slug: true, isPublic: true, deletedAt: true } },
      },
    });
    if (!mat || !mat.workspace || mat.workspace.deletedAt) {
      throw new Error("Materi target laporan tidak ditemukan.");
    }
    const isMember = session.workspaces.some((w) => w.id === mat.workspaceId);
    const isPublicAllowed = mat.workspace.isPublic && mat.visibility === MaterialVisibility.PUBLIC;
    if (!isMember && !isPublicAllowed) {
      throw new Error("Akses ditolak: Anda tidak memiliki akses ke materi tersebut.");
    }
    resolvedWorkspaceId = mat.workspaceId;
    workspaceSlugForRevalidate = mat.workspace.slug;
  } else if (parsed.targetType === ReportTargetType.ANNOUNCEMENT) {
    const ann = await prisma.announcement.findFirst({
      where: { id: parsed.targetId, deletedAt: null },
      include: {
        workspace: { select: { id: true, slug: true, isPublic: true, deletedAt: true } },
      },
    });
    if (!ann || ann.workspace.deletedAt) {
      throw new Error("Pengumuman target laporan tidak ditemukan.");
    }
    const isMember = session.workspaces.some((w) => w.id === ann.workspaceId);
    const isPublicAllowed =
      ann.workspace.isPublic && ann.visibility === AnnouncementVisibility.PUBLIC;
    if (!isMember && !isPublicAllowed) {
      throw new Error("Akses ditolak: Anda tidak memiliki akses ke pengumuman tersebut.");
    }
    resolvedWorkspaceId = ann.workspaceId;
    workspaceSlugForRevalidate = ann.workspace.slug;
  } else if (parsed.targetType === ReportTargetType.WORKSPACE) {
    const ws = await prisma.workspace.findFirst({
      where: { id: parsed.targetId, deletedAt: null },
      select: { id: true, slug: true, isPublic: true },
    });
    if (!ws) {
      throw new Error("Ruang target laporan tidak ditemukan.");
    }
    const isMember = session.workspaces.some((w) => w.id === ws.id);
    if (!isMember && !ws.isPublic) {
      throw new Error("Akses ditolak: Anda tidak memiliki akses ke ruang tersebut.");
    }
    resolvedWorkspaceId = ws.id;
    workspaceSlugForRevalidate = ws.slug;
  }

  const report = await prisma.contentReport.create({
    data: {
      workspaceId: resolvedWorkspaceId,
      reporterId: userId,
      targetType: parsed.targetType,
      targetId: parsed.targetId,
      reason: parsed.reason,
      details: parsed.details || null,
      status: ReportStatus.OPEN,
    },
    select: { id: true },
  });

  await logActivity({
    workspaceId: resolvedWorkspaceId,
    scope: resolvedWorkspaceId ? ActivityScope.WORKSPACE : ActivityScope.USER,
    actorId: userId,
    action: ActivityAction.CONTENT_REPORTED,
    entityType: "ContentReport",
    entityId: report.id,
    metadata: {
      targetType: parsed.targetType,
      targetId: parsed.targetId,
      reason: parsed.reason,
    },
  });

  if (workspaceSlugForRevalidate) {
    revalidatePath(`/w/${workspaceSlugForRevalidate}/manage/audit`);
  }

  return {
    success: true,
    reportId: report.id,
    message: "Laporan telah dicatat untuk ditinjau oleh pengurus ruang / pengelola platform.",
  };
}

export async function updateContentReportStatusAction(
  workspaceId: string,
  reportId: string,
  input: {
    status: "REVIEWED" | "RESOLVED" | "DISMISSED";
    resolutionNote?: string | null;
  }
) {
  const ctx = await requireWorkspaceContext(workspaceId, [
    WorkspaceRole.OWNER,
    WorkspaceRole.ADMIN,
  ]);
  assertCanMutateWorkspace(ctx);

  const parsed = updateReportStatusSchema.parse(input);

  const existing = await prisma.contentReport.findFirst({
    where: {
      id: reportId,
      workspaceId: ctx.workspace.id,
    },
    select: { id: true, targetType: true, targetId: true },
  });

  if (!existing) {
    throw new Error("Laporan tidak ditemukan di ruang ini.");
  }

  await prisma.contentReport.update({
    where: { id: existing.id },
    data: {
      status: parsed.status,
      reviewedById: ctx.user.id,
      reviewedAt: new Date(),
      resolutionNote: parsed.resolutionNote || null,
    },
  });

  await logActivity({
    workspaceId: ctx.workspace.id,
    scope: ActivityScope.WORKSPACE,
    actorId: ctx.user.id,
    action: ActivityAction.CONTENT_REPORTED,
    entityType: "ContentReport",
    entityId: existing.id,
    metadata: {
      action: "REPORT_STATUS_UPDATED",
      status: parsed.status,
      targetType: existing.targetType,
      targetId: existing.targetId,
    },
  });

  revalidatePath(`/w/${ctx.workspace.slug}/manage/audit`);
  return { success: true };
}
