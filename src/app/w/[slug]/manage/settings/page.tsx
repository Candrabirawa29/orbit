import { Metadata } from "next";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { WorkspaceRole } from "@prisma/client";
import { getValidatedWorkspacePageContext } from "@/lib/auth/workspace-page";
import { WorkspaceSettingsClient } from "@/components/workspace/WorkspaceSettingsClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Pengaturan Ruang Belajar",
};

interface ManageSettingsPageProps {
  params: Promise<{ slug: string }>;
}

export default async function WorkspaceManageSettingsPage({
  params,
}: ManageSettingsPageProps) {
  const { slug } = await params;
  const ctx = await getValidatedWorkspacePageContext(slug, [
    WorkspaceRole.OWNER,
    WorkspaceRole.ADMIN,
  ]);

  const [workspaceRecord, otherMembers] = await Promise.all([
    prisma.workspace.findUnique({
      where: { id: ctx.workspace.id },
      select: {
        id: true,
        name: true,
        slug: true,
        type: true,
        enabledModules: true,
        description: true,
        isPublic: true,
        joinPolicy: true,
        archivedAt: true,
      },
    }),
    prisma.workspaceMember.findMany({
      where: {
        workspaceId: ctx.workspace.id,
        profileId: { not: ctx.user.id },
        profile: { isActive: true, deletedAt: null },
      },
      select: {
        profileId: true,
        role: true,
        profile: { select: { name: true } },
      },
      orderBy: { joinedAt: "asc" },
    }),
  ]);

  if (!workspaceRecord) {
    notFound();
  }

  return (
    <WorkspaceSettingsClient
      workspace={workspaceRecord}
      currentRole={ctx.role}
      currentUserId={ctx.user.id}
      otherMembers={otherMembers.map((m) => ({
        profileId: m.profileId,
        name: m.profile.name,
        role: m.role,
      }))}
    />
  );
}
