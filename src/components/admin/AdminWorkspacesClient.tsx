"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { moderateWorkspaceAction } from "@/actions/platform-admin";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Archive, Lock, RotateCcw, Search } from "lucide-react";

export interface AdminWorkspaceRow {
  id: string;
  name: string;
  slug: string;
  type: string;
  isPublic: boolean;
  storageUsedBytes: number;
  archivedAtIso: string | null;
  createdAtIso: string;
  memberCount: number;
  reportCount: number;
}

interface AdminWorkspacesClientProps {
  workspaces: AdminWorkspaceRow[];
  canModerate: boolean;
}

type ModerationAction = "FORCE_PRIVATE" | "ARCHIVE" | "RESTORE";

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function AdminWorkspacesClient({
  workspaces,
  canModerate,
}: AdminWorkspacesClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [query, setQuery] = useState("");
  const [visibilityFilter, setVisibilityFilter] = useState<"ALL" | "PUBLIC" | "PRIVATE" | "ARCHIVED">("ALL");

  const [modal, setModal] = useState<{
    workspace: AdminWorkspaceRow;
    action: ModerationAction;
  } | null>(null);
  const [reason, setReason] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return workspaces.filter((ws) => {
      if (visibilityFilter === "PUBLIC" && (!ws.isPublic || ws.archivedAtIso)) return false;
      if (visibilityFilter === "PRIVATE" && (ws.isPublic || ws.archivedAtIso)) return false;
      if (visibilityFilter === "ARCHIVED" && !ws.archivedAtIso) return false;
      if (!q) return true;
      return (
        ws.name.toLowerCase().includes(q) ||
        ws.slug.toLowerCase().includes(q) ||
        ws.id.toLowerCase().includes(q)
      );
    });
  }, [workspaces, query, visibilityFilter]);

  function handleConfirm() {
    if (!modal) return;
    if (reason.trim().length < 5) {
      toast.error("Alasan moderasi ruang wajib minimal 5 karakter.");
      return;
    }

    startTransition(async () => {
      try {
        await moderateWorkspaceAction({
          workspaceId: modal.workspace.id,
          action: modal.action,
          reason: reason.trim(),
        });
        toast.success(`Moderasi ${modal.action} pada ruang "${modal.workspace.name}" berhasil.`);
        setModal(null);
        setReason("");
        router.refresh();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Gagal memoderasi ruang.");
      }
    });
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold">Direktori Ruang &amp; Komunitas</CardTitle>
          <CardDescription className="text-xs">
            Pengelola platform hanya melihat metadata agregat ruang — tanpa akses ke tugas privat,
            jadwal, atau catatan anggota di dalam ruang.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari nama ruang atau slug..."
              className="pl-9 h-9 text-xs"
            />
          </div>
          <select
            value={visibilityFilter}
            onChange={(e) =>
              setVisibilityFilter(e.target.value as "ALL" | "PUBLIC" | "PRIVATE" | "ARCHIVED")
            }
            aria-label="Filter status ruang"
            className="h-9 rounded-md border bg-background px-3 text-xs"
          >
            <option value="ALL">Semua Ruang ({workspaces.length})</option>
            <option value="PUBLIC">Publik (Etalase Aktif)</option>
            <option value="PRIVATE">Privat</option>
            <option value="ARCHIVED">Diarsipkan</option>
          </select>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="border-b bg-muted/40 text-left text-[11px] text-muted-foreground">
              <tr>
                <th className="py-3 px-4 font-semibold">Ruang</th>
                <th className="py-3 px-4 font-semibold">Visibilitas &amp; Status</th>
                <th className="py-3 px-4 font-semibold">Anggota</th>
                <th className="py-3 px-4 font-semibold">Penyimpanan</th>
                <th className="py-3 px-4 font-semibold text-right">Moderasi</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-muted-foreground">
                    Belum ada ruang yang cocok dengan filter.
                  </td>
                </tr>
              ) : (
                filtered.map((ws) => (
                  <tr key={ws.id} className="hover:bg-muted/20">
                    <td className="py-3 px-4">
                      <div className="font-medium text-foreground">{ws.name}</div>
                      <div className="text-[11px] text-muted-foreground font-mono">
                        /w/{ws.slug} · {ws.type}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant={ws.isPublic ? "default" : "secondary"} className="text-[10px]">
                          {ws.isPublic ? "Publik" : "Privat"}
                        </Badge>
                        {ws.archivedAtIso && (
                          <Badge variant="destructive" className="text-[10px]">
                            Diarsipkan
                          </Badge>
                        )}
                        {ws.reportCount > 0 && (
                          <Badge variant="outline" className="text-[10px] border-amber-500/40 text-amber-700 dark:text-amber-300">
                            {ws.reportCount} laporan
                          </Badge>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-muted-foreground">{ws.memberCount} anggota</td>
                    <td className="py-3 px-4 font-mono text-[11px] text-muted-foreground">
                      {formatBytes(ws.storageUsedBytes)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      {canModerate && (
                        <div className="inline-flex items-center gap-1.5">
                          {ws.isPublic && !ws.archivedAtIso && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={isPending}
                              className="h-7 text-[11px] gap-1"
                              onClick={() => {
                                setReason("");
                                setModal({ workspace: ws, action: "FORCE_PRIVATE" });
                              }}
                            >
                              <Lock className="h-3.5 w-3.5" />
                              Paksa Privat
                            </Button>
                          )}
                          {!ws.archivedAtIso ? (
                            <Button
                              size="sm"
                              variant="destructive"
                              disabled={isPending}
                              className="h-7 text-[11px] gap-1"
                              onClick={() => {
                                setReason("");
                                setModal({ workspace: ws, action: "ARCHIVE" });
                              }}
                            >
                              <Archive className="h-3.5 w-3.5" />
                              Arsipkan
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={isPending}
                              className="h-7 text-[11px] gap-1"
                              onClick={() => {
                                setReason("");
                                setModal({ workspace: ws, action: "RESTORE" });
                              }}
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              Pulihkan
                            </Button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Dialog open={Boolean(modal)} onOpenChange={(open) => !open && setModal(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base">
              Konfirmasi Moderasi Ruang ({modal?.action})
            </DialogTitle>
            <DialogDescription className="text-xs">
              Ruang: <span className="font-semibold">{modal?.workspace.name}</span> (/w/
              {modal?.workspace.slug}). Tindakan ini akan dicatat di Platform Audit Log.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label className="text-xs">Alasan Moderasi (Wajib, min. 5 karakter)</Label>
            <Textarea
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Contoh: Etalase publik ruang dilaporkan memuat tautan eksternal melanggar etika layanan."
              className="text-xs"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setModal(null)}>
              Batal
            </Button>
            <Button
              size="sm"
              variant={modal?.action === "ARCHIVE" ? "destructive" : "default"}
              disabled={isPending}
              onClick={handleConfirm}
            >
              {isPending ? "Memproses..." : "Konfirmasi Moderasi"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
