"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ReportStatus } from "@prisma/client";
import { toast } from "sonner";
import { reviewPlatformReportAction } from "@/actions/platform-admin";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { CheckCircle2, Eye, XCircle } from "lucide-react";

export interface AdminReportRow {
  id: string;
  targetType: string;
  targetId: string;
  reason: string;
  details: string | null;
  status: ReportStatus;
  resolutionNote: string | null;
  createdAtLabel: string;
  workspaceName: string | null;
  workspaceSlug: string | null;
  reporterEmail: string | null;
  reviewerEmail: string | null;
}

interface AdminReportsClientProps {
  reports: AdminReportRow[];
}

export function AdminReportsClient({ reports }: AdminReportsClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [statusFilter, setStatusFilter] = useState<string>("OPEN");

  const [modal, setModal] = useState<{
    report: AdminReportRow;
    nextStatus: "REVIEWED" | "RESOLVED" | "DISMISSED";
  } | null>(null);
  const [resolutionNote, setResolutionNote] = useState("");

  const filtered = useMemo(() => {
    if (statusFilter === "ALL") return reports;
    return reports.filter((r) => r.status === statusFilter);
  }, [reports, statusFilter]);

  function handleSubmit() {
    if (!modal) return;
    if (resolutionNote.trim().length < 5) {
      toast.error("Catatan resolusi wajib minimal 5 karakter.");
      return;
    }

    startTransition(async () => {
      try {
        await reviewPlatformReportAction({
          reportId: modal.report.id,
          status: modal.nextStatus,
          resolutionNote: resolutionNote.trim(),
        });
        toast.success(`Laporan diperbarui menjadi ${modal.nextStatus}.`);
        setModal(null);
        setResolutionNote("");
        router.refresh();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Gagal memperbarui laporan.");
      }
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {(["OPEN", "REVIEWED", "RESOLVED", "DISMISSED", "ALL"] as const).map((st) => {
          const count = st === "ALL" ? reports.length : reports.filter((r) => r.status === st).length;
          return (
            <Button
              key={st}
              size="sm"
              variant={statusFilter === st ? "default" : "outline"}
              className="h-8 text-xs"
              onClick={() => setStatusFilter(st)}
            >
              {st} ({count})
            </Button>
          );
        })}
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">
            Daftar Laporan ({filtered.length})
          </CardTitle>
          <CardDescription className="text-xs">
            Setiap keputusan moderasi menyertakan catatan resolusi dan tercatat di Platform Audit
            Log.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0 divide-y text-xs">
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-muted-foreground">
              Tidak ada laporan pada filter status ini.
            </div>
          ) : (
            filtered.map((rep) => (
              <div key={rep.id} className="p-4 space-y-2.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge
                        variant={
                          rep.status === "OPEN"
                            ? "destructive"
                            : rep.status === "RESOLVED"
                              ? "default"
                              : "secondary"
                        }
                        className="text-[10px]"
                      >
                        {rep.status}
                      </Badge>
                      <Badge variant="outline" className="text-[10px] font-mono">
                        {rep.targetType}
                      </Badge>
                      <span className="font-semibold text-foreground">{rep.reason}</span>
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      Pelapor: {rep.reporterEmail || "Anonim / Mantan Anggota"}
                      {rep.workspaceName
                        ? ` · Ruang: ${rep.workspaceName} (/w/${rep.workspaceSlug})`
                        : " · Tingkat Platform"}
                      {" · "}Target ID: <span className="font-mono">{rep.targetId.slice(0, 12)}</span>
                    </p>
                  </div>
                  <span className="text-[11px] text-muted-foreground">{rep.createdAtLabel}</span>
                </div>

                {rep.details && (
                  <p className="text-xs bg-muted/40 rounded-lg p-2.5 text-foreground/90 whitespace-pre-line">
                    {rep.details}
                  </p>
                )}

                {rep.resolutionNote && (
                  <p className="text-[11px] text-muted-foreground border-l-2 pl-2.5">
                    Resolusi ({rep.reviewerEmail || "Pengelola"}): {rep.resolutionNote}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={isPending}
                    className="h-7 text-[11px] gap-1"
                    onClick={() => {
                      setResolutionNote(rep.resolutionNote || "");
                      setModal({ report: rep, nextStatus: "REVIEWED" });
                    }}
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Tandai Ditinjau
                  </Button>
                  <Button
                    size="sm"
                    variant="default"
                    disabled={isPending}
                    className="h-7 text-[11px] gap-1"
                    onClick={() => {
                      setResolutionNote(rep.resolutionNote || "");
                      setModal({ report: rep, nextStatus: "RESOLVED" });
                    }}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Selesaikan (Resolved)
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={isPending}
                    className="h-7 text-[11px] gap-1 text-muted-foreground"
                    onClick={() => {
                      setResolutionNote(rep.resolutionNote || "");
                      setModal({ report: rep, nextStatus: "DISMISSED" });
                    }}
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    Tolak (Dismiss)
                  </Button>
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <Dialog open={Boolean(modal)} onOpenChange={(open) => !open && setModal(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base">
              Keputusan Moderasi ({modal?.nextStatus})
            </DialogTitle>
            <DialogDescription className="text-xs">
              Alasan laporan: {modal?.report.reason}. Berikan catatan resolusi yang jelas untuk
              rekam jejak audit.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label className="text-xs">Catatan Resolusi (Wajib, min. 5 karakter)</Label>
            <Textarea
              rows={3}
              value={resolutionNote}
              onChange={(e) => setResolutionNote(e.target.value)}
              placeholder="Contoh: Konten telah ditinjau dan etalase ruang terkait disesuaikan menjadi privat."
              className="text-xs"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setModal(null)}>
              Batal
            </Button>
            <Button size="sm" disabled={isPending} onClick={handleSubmit}>
              {isPending ? "Menyimpan..." : "Simpan Keputusan"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
