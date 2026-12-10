import { Metadata } from "next";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requirePlatformPermission } from "@/lib/platform/auth";
import { hasPlatformPermission } from "@/lib/platform/permissions";
import { AdminWorkspacesClient } from "@/components/admin/AdminWorkspacesClient";
import { Building2 } from "lucide-react";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Ruang & Komunitas Platform",
  description: "Pengawasan agregat dan moderasi ruang belajar lintas ekosistem Orbit.",
};

export default async function AdminWorkspacesPage() {
  let session;
  try {
    session = await requirePlatformPermission("platform.workspaces.read");
  } catch {
    redirect("/admin");
  }

  const workspaces = await prisma.workspace.findMany({
    where: { deletedAt: null },
    orderBy: [{ archivedAt: "asc" }, { createdAt: "desc" }],
    take: 200,
    select: {
      id: true,
      name: true,
      slug: true,
      type: true,
      isPublic: true,
      storageUsedBytes: true,
      archivedAt: true,
      createdAt: true,
      _count: {
        select: {
          members: true,
          contentReports: true,
        },
      },
    },
  });

  const canModerate = hasPlatformPermission(
    session.profile!.platformRole,
    "platform.workspaces.moderate"
  );

  return (
    <div className="space-y-6">
      <div className="border-b pb-4">
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight flex items-center gap-2">
          <Building2 className="h-5 w-5 text-purple-600" />
          Ruang &amp; Komunitas Multi-Tenant
        </h1>
        <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
          Tindakan moderasi (<span className="font-mono">FORCE_PRIVATE</span>,{" "}
          <span className="font-mono">ARCHIVE</span>, <span className="font-mono">RESTORE</span>)
          menjaga batas isolasi tenant tanpa membuka data privat internal ruang.
        </p>
      </div>

      <AdminWorkspacesClient
        workspaces={workspaces.map((w) => ({
          id: w.id,
          name: w.name,
          slug: w.slug,
          type: w.type,
          isPublic: w.isPublic,
          storageUsedBytes: w.storageUsedBytes,
          archivedAtIso: w.archivedAt ? w.archivedAt.toISOString() : null,
          createdAtIso: w.createdAt.toISOString(),
          memberCount: w._count.members,
          reportCount: w._count.contentReports,
        }))}
        canModerate={canModerate}
      />
    </div>
  );
}
