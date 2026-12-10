import { Metadata } from "next";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requirePlatformPermission } from "@/lib/platform/auth";
import { hasPlatformPermission } from "@/lib/platform/permissions";
import { AdminUsersClient } from "@/components/admin/AdminUsersClient";
import { Users } from "lucide-react";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Pengguna & Peran Platform",
  description: "Kelola akun pengguna dan delegasi peran staff platform Orbit.",
};

export default async function AdminUsersPage() {
  let session;
  try {
    session = await requirePlatformPermission("platform.users.read");
  } catch {
    redirect("/admin");
  }

  const profiles = await prisma.profile.findMany({
    where: { deletedAt: null },
    orderBy: [{ platformRole: "desc" }, { createdAt: "desc" }],
    take: 250,
    select: {
      id: true,
      name: true,
      email: true,
      platformRole: true,
      isActive: true,
      createdAt: true,
      _count: {
        select: { memberships: true },
      },
    },
  });

  const actorRole = session.profile!.platformRole;

  return (
    <div className="space-y-6">
      <div className="border-b pb-4">
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight flex items-center gap-2">
          <Users className="h-5 w-5 text-purple-600" />
          Pengguna &amp; Hierarki Peran Platform
        </h1>
        <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
          Pemisahan peran platform (<span className="font-mono">SUPERADMIN</span>,{" "}
          <span className="font-mono">PLATFORM_ADMIN</span>,{" "}
          <span className="font-mono">MODERATOR</span>,{" "}
          <span className="font-mono">CONTENT_EDITOR</span>) terpisah total dari peran ruang
          (<span className="font-mono">OWNER/ADMIN/PJ/MEMBER</span>).
        </p>
      </div>

      <AdminUsersClient
        users={profiles.map((p) => ({
          id: p.id,
          name: p.name,
          email: p.email,
          platformRole: p.platformRole,
          isActive: p.isActive,
          createdAtIso: p.createdAt.toISOString(),
          membershipCount: p._count.memberships,
        }))}
        currentActorId={session.profile!.id}
        canManageRoles={hasPlatformPermission(actorRole, "platform.roles.manage")}
        canManageStatus={hasPlatformPermission(actorRole, "platform.users.manage")}
      />
    </div>
  );
}
