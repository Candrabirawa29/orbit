import { NextResponse } from "next/server";
import { ActivityAction, ActivityScope } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getCurrentSession } from "@/lib/auth/session";
import { logActivity } from "@/lib/activity";
import { isDemoOverrideEmail } from "@/lib/limits";
import {
  buildExportFileName,
  evaluateExportCooldown,
} from "@/lib/auth/account-lifecycle";

export async function POST() {
  const session = await getCurrentSession();
  if (!session.user || !session.profile || !session.profile.isActive || session.profile.deletedAt) {
    return NextResponse.json({ error: "Autentikasi diperlukan." }, { status: 401 });
  }

  const userId = session.profile.id;
  const profileRow = await prisma.profile.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      name: true,
      platformRole: true,
      lastExportedAt: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  if (!profileRow) {
    return NextResponse.json({ error: "Profil tidak ditemukan." }, { status: 404 });
  }

  const bypassLimits = isDemoOverrideEmail(profileRow.email);
  const cooldown = evaluateExportCooldown({
    lastExportedAt: profileRow.lastExportedAt,
    bypassLimits,
  });

  if (!cooldown.allowed) {
    return NextResponse.json(
      {
        error: cooldown.message,
        nextAllowedAt: cooldown.nextAllowedAt.toISOString(),
      },
      { status: 429 }
    );
  }

  const now = new Date();
  const [
    studyPreference,
    memberships,
    personalTasks,
    focusSessions,
    breathingSessions,
    glossaryTerms,
    studyDocuments,
    userRoutines,
    aiChatMessages,
  ] = await Promise.all([
    prisma.studyPreference.findUnique({
      where: { userId },
    }),
    prisma.workspaceMember.findMany({
      where: { profileId: userId, workspace: { deletedAt: null } },
      select: {
        role: true,
        studyShareMode: true,
        analyticsConsentAt: true,
        joinedAt: true,
        workspace: {
          select: {
            id: true,
            name: true,
            slug: true,
            type: true,
          },
        },
      },
    }),
    prisma.task.findMany({
      where: {
        workspaceId: null,
        createdById: userId,
        deletedAt: null,
      },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        title: true,
        description: true,
        status: true,
        priority: true,
        deadline: true,
        attachmentUrl: true,
        courseId: true,
        createdAt: true,
        updatedAt: true,
      },
    }),
    prisma.focusSession.findMany({
      where: { userId },
      orderBy: { startedAt: "desc" },
      select: {
        id: true,
        workspaceId: true,
        courseId: true,
        taskId: true,
        mode: true,
        plannedSec: true,
        accumulatedSec: true,
        status: true,
        note: true,
        startedAt: true,
        endedAt: true,
      },
    }),
    prisma.breathingSession.findMany({
      where: { userId },
      orderBy: { completedAt: "desc" },
    }),
    prisma.glossaryTerm.findMany({
      where: { userId },
      orderBy: { updatedAt: "desc" },
    }),
    prisma.studyDocument.findMany({
      where: { ownerId: userId, deletedAt: null },
      orderBy: { updatedAt: "desc" },
      select: {
        id: true,
        workspaceId: true,
        courseId: true,
        title: true,
        type: true,
        content: true,
        plainText: true,
        visibility: true,
        wordCount: true,
        createdAt: true,
        updatedAt: true,
      },
    }),
    prisma.userRoutine.findMany({
      where: { userId },
      include: {
        items: {
          orderBy: { order: "asc" },
          include: {
            dailyLogs: {
              orderBy: { dayKey: "desc" },
              take: 180,
            },
          },
        },
      },
    }),
    prisma.aiChatMessage.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 200,
    }),
  ]);

  await prisma.profile.update({
    where: { id: userId },
    data: { lastExportedAt: now },
  });

  await logActivity({
    workspaceId: null,
    scope: ActivityScope.USER,
    actorId: userId,
    action: ActivityAction.DATA_EXPORTED,
    entityType: "Profile",
    entityId: userId,
    metadata: {
      focusCount: focusSessions.length,
      breathingCount: breathingSessions.length,
      glossaryCount: glossaryTerms.length,
      documentCount: studyDocuments.length,
    },
  });

  const payload = {
    schemaVersion: "orbit-export-v1",
    exportedAt: now.toISOString(),
    profile: {
      id: profileRow.id,
      email: profileRow.email,
      name: profileRow.name,
      platformRole: profileRow.platformRole,
      createdAt: profileRow.createdAt,
    },
    memberships,
    studyPreference,
    personalData: {
      personalTasks,
      focusSessions,
      breathingSessions,
      glossaryTerms,
      studyDocuments,
      userRoutines,
      aiChatMessages,
    },
  };

  return new NextResponse(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${buildExportFileName(now)}"`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-store",
    },
  });
}
