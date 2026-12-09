"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { WorkspaceContext } from "@/lib/auth/session";
import { canManageAnnouncement } from "@/lib/auth/rbac";
import { formatDateTimeIndo } from "@/lib/date";
import { deleteAnnouncementAction } from "@/actions/announcements";
import { ReportContentButton } from "@/components/reports/ReportContentButton";
import { ReportTargetType } from "@prisma/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Loader2, Megaphone, Pin, Trash2 } from "lucide-react";
import { toast } from "sonner";

export interface AnnouncementItem {
  id: string;
  workspaceId?: string;
  title: string;
  content: string;
  isPinned: boolean;
  visibility?: string;
  publishedAt: Date | string;
  createdById: string | null;
  createdBy: { id: string; name: string | null } | null;
}

interface AnnouncementListProps {
  announcements: AnnouncementItem[];
  context: WorkspaceContext;
}

export function AnnouncementList({ announcements, context }: AnnouncementListProps) {
  const router = useRouter();
  const [deletingId, setDeletingId] = React.useState<string | null>(null);

  const handleDelete = async (id: string, title: string) => {
    if (!confirm(`Hapus pengumuman "${title}"?`)) return;
    setDeletingId(id);
    try {
      await deleteAnnouncementAction(context.workspace.id, id);
      toast.success("Pengumuman berhasil dihapus.");
      router.refresh();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Gagal menghapus pengumuman");
    } finally {
      setDeletingId(null);
    }
  };

  if (announcements.length === 0) {
    return (
      <div className="p-8 text-center border rounded-lg bg-card text-muted-foreground text-xs">
        Belum ada pengumuman yang dipublikasikan untuk ruang belajar ini.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {announcements.map((ann) => {
        const canManage = canManageAnnouncement(
          { workspaceId: ann.workspaceId ?? context.workspace.id, createdById: ann.createdById },
          context
        );

        return (
          <Card
            key={ann.id}
            className={`transition-colors bg-card ${
              ann.isPinned
                ? "border-amber-400/60 dark:border-amber-600/40 bg-amber-50/20 dark:bg-amber-950/10"
                : "hover:border-foreground/30"
            }`}
          >
            <CardContent className="p-4 space-y-2 text-xs">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5 flex-1">
                  <div className="p-2 rounded bg-muted shrink-0 mt-0.5">
                    <Megaphone className="h-4 w-4 text-primary" />
                  </div>
                  <div className="space-y-1 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-sm text-foreground leading-snug">
                        {ann.title}
                      </span>
                      {ann.isPinned && (
                        <Badge
                          variant="outline"
                          className="text-[10px] px-1.5 h-4 bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800 gap-0.5"
                        >
                          <Pin className="h-2.5 w-2.5" />
                          Penting
                        </Badge>
                      )}
                      {ann.visibility === "PUBLIC" && (
                        <Badge variant="secondary" className="text-[10px] h-4 px-1.5">
                          PUBLIC
                        </Badge>
                      )}
                    </div>
                    <p className="text-muted-foreground whitespace-pre-wrap leading-relaxed pt-1">
                      {ann.content}
                    </p>
                    <div className="flex items-center gap-3 text-[11px] text-muted-foreground pt-2">
                      <span>Oleh: {ann.createdBy?.name || "Mantan anggota"}</span>
                      <span>•</span>
                      <span>{formatDateTimeIndo(ann.publishedAt)}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <ReportContentButton
                    workspaceId={ann.workspaceId ?? context.workspace.id}
                    targetType={ReportTargetType.ANNOUNCEMENT}
                    targetId={ann.id}
                    targetTitle={ann.title}
                  />
                  {canManage && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 shrink-0"
                      disabled={deletingId === ann.id}
                      onClick={() => handleDelete(ann.id, ann.title)}
                    >
                      {deletingId === ann.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="h-3.5 w-3.5" />
                      )}
                    </Button>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
