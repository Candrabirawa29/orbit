import Link from "next/link";
import { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { getCurrentSession } from "@/lib/auth/session";
import {
  evaluateInviteEligibility,
  hashInviteToken,
} from "@/lib/auth/invite-logic";
import { isDemoOverrideEmail } from "@/lib/limits";
import { JoinInviteClient } from "@/components/workspace/JoinInviteClient";
import { ArrowLeft } from "lucide-react";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Gabung Ruang Belajar — Orbit",
  description: "Terima tautan undangan aman untuk bergabung ke ruang belajar di Orbit.",
};

interface JoinTokenPageProps {
  params: Promise<{ inviteToken: string }>;
}

export default async function JoinTokenPage({ params }: JoinTokenPageProps) {
  const { inviteToken } = await params;
  const rawToken = decodeURIComponent(inviteToken || "").trim();
  const session = await getCurrentSession();
  const isLoggedIn = Boolean(session.user && session.profile);

  const tokenHash = rawToken ? hashInviteToken(rawToken) : "";
  const invite = tokenHash
    ? await prisma.workspaceInvite.findUnique({
        where: { tokenHash },
        include: {
          workspace: {
            select: {
              id: true,
              name: true,
              slug: true,
              type: true,
              description: true,
              deletedAt: true,
              archivedAt: true,
            },
          },
        },
      })
    : null;

  const alreadyMember = Boolean(
    isLoggedIn &&
      invite?.workspace &&
      session.workspaces.some((ws) => ws.id === invite.workspace.id)
  );

  const activeMemberCount = invite?.workspace
    ? await prisma.workspaceMember.count({
        where: {
          workspaceId: invite.workspace.id,
          profile: { isActive: true, deletedAt: null },
        },
      })
    : 0;

  const eligibility = evaluateInviteEligibility({
    workspace: invite?.workspace ?? null,
    invite: invite
      ? {
          expiresAt: invite.expiresAt,
          revokedAt: invite.revokedAt,
          maxUses: invite.maxUses,
          useCount: invite.useCount,
        }
      : null,
    activeMemberCount,
    bypassLimits: isDemoOverrideEmail(session.profile?.email),
    alreadyMember,
  });

  const mappedStatus = eligibility.ok
    ? "VALID"
    : eligibility.reason === "NOT_FOUND"
      ? "INVALID"
      : eligibility.reason === "WORKSPACE_FULL"
        ? "FULL"
        : eligibility.reason;

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-muted/20 p-4">
      <div className="w-full max-w-md space-y-4">
        <Link
          href={isLoggedIn ? "/app" : "/"}
          className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          {isLoggedIn ? "Kembali ke Area Belajar Saya" : "Kembali ke Beranda Orbit"}
        </Link>

        <JoinInviteClient
          rawToken={rawToken}
          isLoggedIn={isLoggedIn}
          alreadyMember={alreadyMember}
          status={mappedStatus}
          errorMessage={!eligibility.ok ? eligibility.message : undefined}
          workspace={
            invite?.workspace
              ? {
                  name: invite.workspace.name,
                  slug: invite.workspace.slug,
                  type: invite.workspace.type,
                  description: invite.workspace.description,
                  defaultRole: invite.defaultRole,
                }
              : null
          }
        />
      </div>
    </div>
  );
}
