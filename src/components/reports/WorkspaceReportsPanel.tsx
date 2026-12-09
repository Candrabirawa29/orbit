"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ReportStatus, ReportTargetType } from "@prisma/client";
import { updateContentReportStatusAction } from "@/actions/reports";
import { formatWib } from "@/lib/datetime";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Flag, CheckCircle2, Eye, XCircle } from "lucide-react";
import { toast } from "sonner";

export interface WorkspaceReportItem {
  id: string;
  targetType: ReportTargetType;
  targetId: string;
  reason: string;
  details: string | null;
  status: ReportStatus;
  createdAt: Date | string;
  reporterName: string | null;
}

interface WorkspaceReportsPanelProps {
  workspaceId: string;
  reports: WorkspaceReportItem[];
}

export function WorkspaceReportsPanel({ workspaceId, reports }: WorkspaceReportsPanelProps) {
  const router = useRouter();
  const [busyId, setBusyId] = React.useState<string | null>(null);

  const handleUpdate = async (
    reportId: string,
    status: "REVIEWED" | "RESOLVED" | "DISMISSED"
  ) => {
    setBusyId(reportId);
    try {
      await updateContentReportStatusAction(workspaceId, reportId, { status });
      toast.success(`Status laporan diperbarui menjadi ${status}.`);
      router.refresh();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Gagal memperbarui laporan.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-semibold flex items-center gap-2">
          <Flag className="h-4 w-4 text-amber-600" />
          Antrean Laporan Konten Ruang ({reports.length})
        </CardTitle>
        <CardDescription className="text-xs">
          Laporan anggota terkait etika, hak cipta, atau keamanan konten di ruang ini.
        </CardDescription>
      </CardHeader>
      <CardContent className="p-0 divide-y text-xs">
        {reports.length === 0 ? (
          <div className="p-6 text-center text-muted-foreground">
            Belum ada laporan konten di ruang ini.
          </div>
        ) : (
          reports.map((rep) => (
            <div key={rep.id} className="p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline" className="text-[10px] font-mono">
                    {rep.targetType}
                  </Badge>
                  <Badge
                    variant={rep.status === ReportStatus.OPEN ? "default" : "secondary"}
                    className="text-[10px]"
                  >
                    {rep.status}
                  </Badge>
                  <span className="font-semibold">{rep.reason}</span>
                </div>
                <span className="text-[11px] text-muted-foreground">
                  {formatWib(rep.createdAt, "datetime-short")}
                </span>
              </div>

              {rep.details && (
                <p className="text-muted-foreground leading-relaxed">{rep.details}</p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="text-[11px] text-muted-foreground">
                  Pelapor: {rep.reporterName || "Mantan anggota"} · Target ID:{" "}
                  <span className="font-mono">{rep.targetId.slice(0, 8)}</span>
                </span>
                {rep.status === ReportStatus.OPEN || rep.status === ReportStatus.REVIEWED ? (
                  <div className="flex items-center gap-1.5">
                    {rep.status === ReportStatus.OPEN && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={busyId === rep.id}
                        onClick={() => handleUpdate(rep.id, "REVIEWED")}
                        className="h-7 text-[11px] gap-1"
                      >
                        <Eye className="h-3 w-3" />
                        Tinjau
                      </Button>
                    )}
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={busyId === rep.id}
                      onClick={() => handleUpdate(rep.id, "RESOLVED")}
                      className="h-7 text-[11px] gap-1 text-emerald-700 dark:text-emerald-300"
                    >
                      <CheckCircle2 className="h-3 w-3" />
                      Selesaikan
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={busyId === rep.id}
                      onClick={() => handleUpdate(rep.id, "DISMISSED")}
                      className="h-7 text-[11px] gap-1 text-muted-foreground"
                    >
                      <XCircle className="h-3 w-3" />
                      Abaikan
                    </Button>
                  </div>
                ) : null}
              </div>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}
