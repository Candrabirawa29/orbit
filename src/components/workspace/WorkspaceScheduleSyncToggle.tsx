"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { toggleWorkspaceScheduleSyncAction } from "@/actions/workspaces";
import { Button } from "@/components/ui/button";
import { CalendarCheck2, CalendarOff } from "lucide-react";

interface WorkspaceScheduleSyncToggleProps {
  workspaceId: string;
  initialEnabled: boolean;
}

export function WorkspaceScheduleSyncToggle({
  workspaceId,
  initialEnabled,
}: WorkspaceScheduleSyncToggleProps) {
  const router = useRouter();
  const [enabled, setEnabled] = React.useState(initialEnabled);
  const [saving, setSaving] = React.useState(false);

  const handleToggle = async () => {
    const next = !enabled;
    setEnabled(next);
    setSaving(true);
    try {
      await toggleWorkspaceScheduleSyncAction(workspaceId, next);
      toast.success(
        next
          ? "Jadwal ruang ini ditampilkan di Jadwal Hari Ini (Beranda)."
          : "Jadwal ruang ini disembunyikan dari Jadwal Hari Ini (Beranda)."
      );
      router.refresh();
    } catch (err: unknown) {
      setEnabled(!next);
      toast.error(err instanceof Error ? err.message : "Gagal memperbarui sinkronisasi jadwal.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Button
      type="button"
      variant={enabled ? "default" : "outline"}
      size="sm"
      disabled={saving}
      onClick={handleToggle}
      className="h-9 text-xs gap-1.5 shrink-0"
      title="Tampilkan atau sembunyikan jadwal ruang ini dari bagian Jadwal Hari Ini di Beranda Pribadi Anda"
    >
      {enabled ? (
        <>
          <CalendarCheck2 className="h-3.5 w-3.5" />
          <span>Tampil di Beranda</span>
        </>
      ) : (
        <>
          <CalendarOff className="h-3.5 w-3.5" />
          <span>Disembunyikan di Beranda</span>
        </>
      )}
    </Button>
  );
}
