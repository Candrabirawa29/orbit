import { Metadata } from "next";
import { ActivityScope, WorkspaceRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getValidatedWorkspacePageContext } from "@/lib/auth/workspace-page";
import { WorkspaceReportsPanel } from "@/components/reports/WorkspaceReportsPanel";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatWib } from "@/lib/datetime";
import { ShieldCheck } from "lucide-react";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Log Audit Ruang",
};

interface ManageAuditPageProps {
  params: Promise<{ slug: string }>;
}

export default async function WorkspaceManageAuditPage({
  params,
}: ManageAuditPageProps) {
  const { slug } = await params;
  const ctx = await getValidatedWorkspacePageContext(slug, [
    WorkspaceRole.OWNER,
    WorkspaceRole.ADMIN,
  ]);

  const [logs, contentReports] = await Promise.all([
    prisma.activityLog.findMany({
      where: {
        workspaceId: ctx.workspace.id,
        scope: ActivityScope.WORKSPACE,
      },
      include: {
        actor: { select: { name: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    prisma.contentReport.findMany({
      where: {
        workspaceId: ctx.workspace.id,
      },
      include: {
        reporter: { select: { name: true } },
      },
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      take: 50,
    }),
  ]);

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div className="border-b pb-4">
        <h1 className="text-xl font-bold tracking-tight flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-primary" />
          Log Audit &amp; Moderasi Ruang — {ctx.workspace.name}
        </h1>
        <p className="text-xs text-muted-foreground mt-0.5">
          Catatan tindakan ruang terisolasi (perubahan peran, pengelolaan materi/tugas, pengaturan
          ruang, serta laporan etika konten). Tidak menampilkan log ruang lain ataupun error sistem global.
        </p>
      </div>

      <WorkspaceReportsPanel
        workspaceId={ctx.workspace.id}
        reports={contentReports.map((r) => ({
          id: r.id,
          targetType: r.targetType,
          targetId: r.targetId,
          reason: r.reason,
          details: r.details,
          status: r.status,
          createdAt: r.createdAt,
          reporterName: r.reporter?.name ?? null,
        }))}
      />

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">
            100 Aktivitas Ruang Terbaru ({logs.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0 divide-y text-xs">
          {logs.length === 0 ? (
            <div className="p-8 text-center text-muted-foreground">
              Belum ada catatan aktivitas di ruang ini.
            </div>
          ) : (
            logs.map((log) => (
              <div key={log.id} className="p-4 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline" className="text-[10px] font-mono">
                      {log.action}
                    </Badge>
                    <span className="font-semibold">
                      {log.actor?.name || "Mantan anggota / Sistem"}
                    </span>
                    <span className="text-muted-foreground">({log.entityType})</span>
                  </div>
                  <span className="text-[11px] text-muted-foreground">
                    {formatWib(log.createdAt, "datetime-short")}
                  </span>
                </div>
                {log.metadata && (
                  <pre className="text-[11px] text-muted-foreground bg-muted/40 rounded p-2 overflow-x-auto">
                    {log.metadata}
                  </pre>
                )}
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
