"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { WorkspaceRole } from "@prisma/client";
import {
  archiveWorkspaceForSelfAction,
  leaveWorkspaceAction,
  unarchiveWorkspaceForSelfAction,
} from "@/actions/workspaces";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Archive, LogOut, MoreHorizontal, RotateCcw } from "lucide-react";
import { toast } from "sonner";

interface WorkspaceMemberMenuProps {
  workspaceId: string;
  workspaceName: string;
  role: WorkspaceRole;
  isGloballyArchived: boolean;
  isArchivedForSelf: boolean;
  redirectOnLeave?: boolean;
  triggerClassName?: string;
}

export function WorkspaceMemberMenu({
  workspaceId,
  workspaceName,
  role,
  isGloballyArchived,
  isArchivedForSelf,
  redirectOnLeave = false,
  triggerClassName = "h-9 w-9",
}: WorkspaceMemberMenuProps) {
  const router = useRouter();
  const [isPending, setIsPending] = React.useState(false);

  const canLeave = role !== WorkspaceRole.OWNER;
  const showSelfArchiveToggle = !isGloballyArchived;

  if (!showSelfArchiveToggle && !canLeave) {
    return null;
  }

  const handleArchiveForSelf = async () => {
    if (
      !confirm(
        `Arsipkan "${workspaceName}" untuk Anda sendiri? Ruang pindah ke Arsip Ruang, jadwal & tugasnya disembunyikan dari Beranda, namun seluruh materi tetap bisa Anda buka kapan saja tanpa memengaruhi anggota lain.`
      )
    ) {
      return;
    }
    setIsPending(true);
    try {
      await archiveWorkspaceForSelfAction(workspaceId);
      toast.success(`"${workspaceName}" dipindahkan ke Arsip pribadi Anda.`);
      router.refresh();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Gagal mengarsipkan ruang.");
    } finally {
      setIsPending(false);
    }
  };

  const handleUnarchiveForSelf = async () => {
    setIsPending(true);
    try {
      await unarchiveWorkspaceForSelfAction(workspaceId);
      toast.success(`"${workspaceName}" dikembalikan ke Ruang Aktif.`);
      router.refresh();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Gagal memulihkan ruang.");
    } finally {
      setIsPending(false);
    }
  };

  const handleLeave = async () => {
    if (
      !confirm(
        `Keluar dari ruang "${workspaceName}"? Anda akan kehilangan akses ke materi dan tugas ruang ini kecuali bergabung kembali.`
      )
    ) {
      return;
    }
    setIsPending(true);
    try {
      await leaveWorkspaceAction(workspaceId);
      toast.success(`Anda keluar dari "${workspaceName}".`);
      if (redirectOnLeave) {
        router.push("/app/workspaces");
      } else {
        router.refresh();
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Gagal keluar dari ruang.");
    } finally {
      setIsPending(false);
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            variant="outline"
            size="icon"
            disabled={isPending}
            className={triggerClassName}
            title="Opsi ruang untuk saya"
            aria-label="Opsi ruang untuk saya"
          >
            <MoreHorizontal className="h-4 w-4" />
          </Button>
        }
      />
      <DropdownMenuContent align="end" className="w-56 text-xs">
        {showSelfArchiveToggle &&
          (isArchivedForSelf ? (
            <DropdownMenuItem
              onClick={() => void handleUnarchiveForSelf()}
              className="gap-2 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Pulihkan ke Ruang Aktif</span>
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem
              onClick={() => void handleArchiveForSelf()}
              className="gap-2 cursor-pointer"
            >
              <Archive className="h-3.5 w-3.5" />
              <span>Arsipkan untuk Saya</span>
            </DropdownMenuItem>
          ))}

        {showSelfArchiveToggle && canLeave && <DropdownMenuSeparator />}

        {canLeave && (
          <DropdownMenuItem
            onClick={() => void handleLeave()}
            className="gap-2 text-destructive focus:text-destructive cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Keluar dari Ruang</span>
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
