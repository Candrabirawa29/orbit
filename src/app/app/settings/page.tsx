import { Metadata } from "next";
import { WorkspaceRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth/session";
import { PersonalSettingsClient } from "@/components/settings/PersonalSettingsClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Profil, Privasi & Akun",
  description:
    "Pengaturan akun Orbit, kontrol privasi StudyShareMode per ruang, ekspor JSON, dan penghapusan akun.",
};

export default async function PersonalSettingsPage() {
  const session = await requireUser();
  const userId = session.profile!.id;

  const [profileMeta, ownedMemberships] = await Promise.all([
    prisma.profile.findUnique({
      where: { id: userId },
      select: { lastExportedAt: true },
    }),
    prisma.workspaceMember.findMany({
      where: {
        profileId: userId,
        role: WorkspaceRole.OWNER,
        workspace: { deletedAt: null },
      },
      include: {
        workspace: { select: { id: true, name: true, slug: true } },
      },
    }),
  ]);

  const soleOwnedWorkspaces = (
    await Promise.all(
      ownedMemberships.map(async (m) => {
        const ownersCount = await prisma.workspaceMember.count({
          where: {
            workspaceId: m.workspace.id,
            role: WorkspaceRole.OWNER,
            profile: { isActive: true, deletedAt: null },
          },
        });
        return ownersCount <= 1
          ? { id: m.workspace.id, name: m.workspace.name, slug: m.workspace.slug }
          : null;
      })
    )
  ).filter((w): w is { id: string; name: string; slug: string } => Boolean(w));

  return (
    <PersonalSettingsClient
      initialName={session.profile?.name || ""}
      email={session.profile?.email || ""}
      workspaces={session.workspaces}
      initialLastExportedAt={profileMeta?.lastExportedAt?.toISOString() ?? null}
      soleOwnedWorkspaces={soleOwnedWorkspaces}
    />
  );
}
