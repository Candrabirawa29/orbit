import { Metadata } from "next";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requirePlatformPermission } from "@/lib/platform/auth";
import { formatWib } from "@/lib/datetime";
import { AdminReportsClient } from "@/components/admin/AdminReportsClient";
import { Flag } from "lucide-react";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Antrean Moderasi Laporan",
  description: "Tinjau dan selesaikan laporan konten lintas platform Orbit.",
};

export default async function AdminReportsPage() {
  try {
    await requirePlatformPermission("platform.reports.review");
  } catch {
    redirect("/admin");
  }

  const reports = await prisma.contentReport.findMany({
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    take: 150,
    include: {
      workspace: { select: { name: true, slug: true } },
      reporter: { select: { email: true } },
      reviewedBy: { select: { email: true } },
    },
  });

  return (
    <div className="space-y-6">
      <div className="border-b pb-4">
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight flex items-center gap-2">
          <Flag className="h-5 w-5 text-purple-600" />
          Antrean Moderasi Konten Global
        </h1>
        <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
          Tinjau laporan etika dan pelanggaran lintas ruang secara terpusat dengan rekam jejak
          audit.
        </p>
      </div>

      <AdminReportsClient
        reports={reports.map((r) => ({
          id: r.id,
          targetType: r.targetType,
          targetId: r.targetId,
          reason: r.reason,
          details: r.details,
          status: r.status,
          resolutionNote: r.resolutionNote,
          createdAtLabel: formatWib(r.createdAt, "datetime-short"),
          workspaceName: r.workspace?.name ?? null,
          workspaceSlug: r.workspace?.slug ?? null,
          reporterEmail: r.reporter?.email ?? null,
          reviewerEmail: r.reviewedBy?.email ?? null,
        }))}
      />
    </div>
  );
}
