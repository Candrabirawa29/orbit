import { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { JoinRequestStatus, WorkspaceRole } from "@prisma/client";
import { getValidatedWorkspacePageContext } from "@/lib/auth/workspace-page";
import { MemberTable, WorkspaceMemberItem } from "@/components/members/MemberTable";
import { WorkspaceInviteManager } from "@/components/members/WorkspaceInviteManager";
import { Users } from "lucide-react";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Anggota & Peran Ruang",
};

interface ManageMembersPageProps {
  params: Promise<{ slug: string }>;
}

export default async function WorkspaceManageMembersPage({
  params,
}: ManageMembersPageProps) {
  const { slug } = await params;
  const ctx = await getValidatedWorkspacePageContext(slug, [
    WorkspaceRole.OWNER,
    WorkspaceRole.ADMIN,
  ]);

  const [rows, wsInviteMeta, invites, pendingRequests] = await Promise.all([
    prisma.workspaceMember.findMany({
      where: {
        workspaceId: ctx.workspace.id,
        profile: { deletedAt: null },
      },
      include: {
        profile: {
          select: {
            id: true,
            name: true,
            avatarUrl: true,
            isActive: true,
          },
        },
      },
      orderBy: [{ role: "asc" }, { joinedAt: "asc" }],
    }),
    prisma.workspace.findUnique({
      where: { id: ctx.workspace.id },
      select: { joinPolicy: true, inviteCode: true },
    }),
    prisma.workspaceInvite.findMany({
      where: { workspaceId: ctx.workspace.id },
      orderBy: { createdAt: "desc" },
      take: 25,
      select: {
        id: true,
        defaultRole: true,
        maxUses: true,
        useCount: true,
        expiresAt: true,
        revokedAt: true,
        createdAt: true,
      },
    }),
    prisma.workspaceJoinRequest.findMany({
      where: {
        workspaceId: ctx.workspace.id,
        status: JoinRequestStatus.PENDING,
      },
      include: {
        profile: {
          select: { name: true, email: true },
        },
      },
      orderBy: { createdAt: "asc" },
    }),
  ]);

  const members: WorkspaceMemberItem[] = rows.map((m) => ({
    profileId: m.profileId,
    name: m.profile.name,
    avatarUrl: m.profile.avatarUrl,
    isActive: m.profile.isActive,
    role: m.role,
    studyShareMode: m.studyShareMode,
    joinedAt: m.joinedAt,
  }));

  const nowMs = new Date().getTime();

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div className="border-b pb-4">
        <h1 className="text-xl font-bold tracking-tight flex items-center gap-2">
          <Users className="h-5 w-5 text-primary" />
          Anggota &amp; Peran — {ctx.workspace.name}
        </h1>
        <p className="text-xs text-muted-foreground mt-0.5">
          Kelola peran <span className="font-mono">ADMIN / PJ / MEMBER</span> dan undangan di ruang ini. Akun
          pribadi &amp; kata sandi pengguna dikelola mandiri oleh masing-masing pemilik akun.
        </p>
      </div>

      <WorkspaceInviteManager
        workspaceId={ctx.workspace.id}
        workspaceSlug={ctx.workspace.slug}
        actorRole={ctx.role}
        joinPolicy={wsInviteMeta?.joinPolicy ?? ctx.workspace.joinPolicy}
        inviteCode={wsInviteMeta?.inviteCode ?? null}
        invites={invites.map((inv) => ({
          ...inv,
          isExpired: inv.expiresAt.getTime() <= nowMs,
        }))}
        pendingRequests={pendingRequests.map((req) => ({
          id: req.id,
          profileId: req.profileId,
          name: req.profile.name,
          email: req.profile.email,
          createdAt: req.createdAt,
        }))}
      />

      <MemberTable context={ctx} members={members} />
    </div>
  );
}
