import { NextRequest, NextResponse } from "next/server";
import { ActivityAction, ActivityScope } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { deleteCloudinaryAsset } from "@/lib/cloudinary";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  computeCleanupCutoffs,
  verifyCronSecret,
} from "@/lib/cron/cleanup-logic";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BATCH_SIZE = 50;

async function handleCleanup(req: NextRequest) {
  const authHeader = req.headers.get("authorization");
  if (!verifyCronSecret(authHeader, process.env.CRON_SECRET)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const cutoffs = computeCleanupCutoffs(new Date());

  // 1. Bersihkan FileBackupBlob kedaluwarsa
  const expiredBlobs = await prisma.fileBackupBlob.findMany({
    where: {
      expiresAt: { lt: cutoffs.now },
    },
    select: { id: true },
    take: BATCH_SIZE,
  });
  let purgedBackupBlobs = 0;
  if (expiredBlobs.length > 0) {
    const res = await prisma.fileBackupBlob.deleteMany({
      where: { id: { in: expiredBlobs.map((b) => b.id) } },
    });
    purgedBackupBlobs = res.count;
  }

  // 2. Bersihkan WorkspaceInvite kedaluwarsa / dicabut > 30 hari
  const staleInvites = await prisma.workspaceInvite.findMany({
    where: {
      OR: [
        { expiresAt: { lt: cutoffs.staleInviteCutoff } },
        { revokedAt: { lt: cutoffs.staleInviteCutoff } },
      ],
    },
    select: { id: true },
    take: BATCH_SIZE,
  });
  let purgedInvites = 0;
  if (staleInvites.length > 0) {
    const res = await prisma.workspaceInvite.deleteMany({
      where: { id: { in: staleInvites.map((i) => i.id) } },
    });
    purgedInvites = res.count;
  }

  // 3. Bersihkan Material soft-deleted > 30 hari beserta aset Cloudinary-nya (idempoten)
  const staleMaterials = await prisma.material.findMany({
    where: { deletedAt: { lt: cutoffs.softDeleteGraceCutoff } },
    select: { id: true, publicId: true },
    take: BATCH_SIZE,
  });
  let purgedMaterials = 0;
  if (staleMaterials.length > 0) {
    for (const mat of staleMaterials) {
      if (mat.publicId) {
        await deleteCloudinaryAsset(mat.publicId).catch(() => {});
      }
    }
    const res = await prisma.material.deleteMany({
      where: { id: { in: staleMaterials.map((m) => m.id) } },
    });
    purgedMaterials = res.count;
  }

  // 4. Bersihkan Task, Announcement, StudyDocument, RoutineTemplate soft-deleted > 30 hari
  const [staleTasks, staleAnnouncements, staleDocs, staleTemplates] = await Promise.all([
    prisma.task.deleteMany({
      where: { deletedAt: { lt: cutoffs.softDeleteGraceCutoff } },
    }),
    prisma.announcement.deleteMany({
      where: { deletedAt: { lt: cutoffs.softDeleteGraceCutoff } },
    }),
    prisma.studyDocument.deleteMany({
      where: { deletedAt: { lt: cutoffs.softDeleteGraceCutoff } },
    }),
    prisma.routineTemplate.deleteMany({
      where: { deletedAt: { lt: cutoffs.softDeleteGraceCutoff } },
    }),
  ]);

  // 5. Bersihkan akun soft-deleted > 30 hari (Supabase Auth + Profile via SetNull)
  const staleProfiles = await prisma.profile.findMany({
    where: { deletedAt: { lt: cutoffs.softDeleteGraceCutoff } },
    select: { id: true },
    take: 25,
  });
  let purgedProfiles = 0;
  if (staleProfiles.length > 0) {
    const adminClient = createAdminClient();
    for (const prof of staleProfiles) {
      if (adminClient) {
        await adminClient.auth.admin.deleteUser(prof.id).catch(() => {});
      }
    }
    const res = await prisma.profile.deleteMany({
      where: { id: { in: staleProfiles.map((p) => p.id) } },
    });
    purgedProfiles = res.count;
  }

  // 6. Retensi ActivityLog & AiUsage agar ukuran PostgreSQL terkendali
  const [purgedLoginLogs, purgedSystemLogs, purgedWorkspaceLogs, purgedAiUsage] =
    await Promise.all([
      prisma.activityLog.deleteMany({
        where: {
          action: { in: [ActivityAction.USER_LOGIN, ActivityAction.PASSWORD_RESET] },
          createdAt: { lt: cutoffs.loginLogCutoff },
        },
      }),
      prisma.activityLog.deleteMany({
        where: {
          scope: ActivityScope.SYSTEM,
          createdAt: { lt: cutoffs.systemLogCutoff },
        },
      }),
      prisma.activityLog.deleteMany({
        where: {
          scope: ActivityScope.WORKSPACE,
          createdAt: { lt: cutoffs.workspaceLogCutoff },
        },
      }),
      prisma.aiUsage.deleteMany({
        where: {
          date: { lt: cutoffs.aiUsageCutoffKey },
        },
      }),
    ]);

  return NextResponse.json({
    success: true,
    executedAt: cutoffs.now.toISOString(),
    purged: {
      backupBlobs: purgedBackupBlobs,
      invites: purgedInvites,
      materials: purgedMaterials,
      tasks: staleTasks.count,
      announcements: staleAnnouncements.count,
      studyDocuments: staleDocs.count,
      routineTemplates: staleTemplates.count,
      profiles: purgedProfiles,
      loginLogs: purgedLoginLogs.count,
      systemLogs: purgedSystemLogs.count,
      workspaceLogs: purgedWorkspaceLogs.count,
      aiUsages: purgedAiUsage.count,
    },
  });
}

export async function GET(req: NextRequest) {
  return handleCleanup(req);
}

export async function POST(req: NextRequest) {
  return handleCleanup(req);
}
