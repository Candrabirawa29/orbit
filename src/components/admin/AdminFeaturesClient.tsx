"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  deleteWorkspaceFeatureOverrideAction,
  toggleFeatureFlagAction,
  updatePlatformQuotaLimitsAction,
  upsertWorkspaceFeatureOverrideAction,
} from "@/actions/platform-admin";
import { LIMITS } from "@/lib/limits";
import type { PlatformQuotaLimits } from "@/lib/platform/schemas";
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
import { AlertTriangle, Plus, ShieldAlert, Sliders, Trash2 } from "lucide-react";

export interface FeatureFlagItemView {
  key: string;
  label: string;
  description: string;
  enabled: boolean;
  scope: string;
  danger?: boolean;
}

export interface WorkspaceOverrideView {
  id: string;
  workspaceId: string;
  workspaceName: string;
  workspaceSlug: string;
  featureKey: string;
  enabled: boolean;
}

interface AdminFeaturesClientProps {
  flags: FeatureFlagItemView[];
  quotaLimits: PlatformQuotaLimits;
  overrides: WorkspaceOverrideView[];
  workspaces: { id: string; name: string; slug: string }[];
  canToggleMaintenance: boolean;
  canEditQuotas: boolean;
}

export function AdminFeaturesClient({
  flags,
  quotaLimits,
  overrides,
  workspaces,
  canToggleMaintenance,
  canEditQuotas,
}: AdminFeaturesClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  // Feature Flag Modal
  const [flagModal, setFlagModal] = useState<{
    flag: FeatureFlagItemView;
    nextEnabled: boolean;
  } | null>(null);
  const [flagReason, setFlagReason] = useState("");

  // Quota State
  const [quotas, setQuotas] = useState<PlatformQuotaLimits>(quotaLimits);
  const [quotaReason, setQuotaReason] = useState("");

  // Override Form State
  const [overrideWsId, setOverrideWsId] = useState(workspaces[0]?.id ?? "");
  const [overrideKey, setOverrideKey] = useState("ai_coach");
  const [overrideEnabled, setOverrideEnabled] = useState(true);
  const [overrideReason, setOverrideReason] = useState("");

  function handleConfirmFlag() {
    if (!flagModal) return;
    if (flagReason.trim().length < 5) {
      toast.error("Alasan perubahan feature flag wajib minimal 5 karakter.");
      return;
    }

    startTransition(async () => {
      try {
        await toggleFeatureFlagAction({
          key: flagModal.flag.key,
          enabled: flagModal.nextEnabled,
          description: flagModal.flag.description,
          reason: flagReason.trim(),
        });
        toast.success(
          `Flag "${flagModal.flag.label}" diubah menjadi ${flagModal.nextEnabled ? "AKTIF" : "NONAKTIF"}.`
        );
        setFlagModal(null);
        setFlagReason("");
        router.refresh();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Gagal mengubah feature flag.");
      }
    });
  }

  function handleSaveQuotas(e: React.FormEvent) {
    e.preventDefault();
    if (quotaReason.trim().length < 5) {
      toast.error("Alasan pembaruan kuota wajib minimal 5 karakter.");
      return;
    }

    startTransition(async () => {
      try {
        await updatePlatformQuotaLimitsAction({
          limits: quotas,
          reason: quotaReason.trim(),
        });
        toast.success("Konfigurasi kuota platform berhasil diperbarui.");
        setQuotaReason("");
        router.refresh();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Gagal memperbarui kuota.");
      }
    });
  }

  function handleAddOverride(e: React.FormEvent) {
    e.preventDefault();
    if (!overrideWsId) {
      toast.error("Pilih ruang terlebih dahulu.");
      return;
    }
    if (overrideReason.trim().length < 5) {
      toast.error("Alasan override fitur ruang wajib minimal 5 karakter.");
      return;
    }

    startTransition(async () => {
      try {
        await upsertWorkspaceFeatureOverrideAction({
          workspaceId: overrideWsId,
          featureKey: overrideKey,
          enabled: overrideEnabled,
          reason: overrideReason.trim(),
        });
        toast.success("Override fitur tingkat ruang berhasil disimpan.");
        setOverrideReason("");
        router.refresh();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Gagal menyimpan override.");
      }
    });
  }

  function handleDeleteOverride(overrideId: string) {
    startTransition(async () => {
      try {
        await deleteWorkspaceFeatureOverrideAction(
          overrideId,
          "Menghapus override fitur ruang dan mengembalikan ke default platform."
        );
        toast.success("Override ruang dihapus.");
        router.refresh();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Gagal menghapus override.");
      }
    });
  }

  return (
    <div className="space-y-6">
      {/* 1. Feature Flags */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <Sliders className="h-4 w-4 text-purple-600" />
            Feature Flags Global &amp; Maintenance Control
          </CardTitle>
          <CardDescription className="text-xs">
            Perubahan flag langsung menyegarkan cache platform dan tercatat permanen di Audit Log.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0 divide-y">
          {flags.map((flag) => {
            const lockedMaintenance = flag.key === "maintenance_mode" && !canToggleMaintenance;
            return (
              <div
                key={flag.key}
                className="p-4 flex flex-wrap items-center justify-between gap-4"
              >
                <div className="space-y-1 max-w-2xl">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-foreground">{flag.label}</span>
                    <Badge variant="outline" className="text-[10px] font-mono">
                      {flag.key}
                    </Badge>
                    {flag.danger && (
                      <Badge variant="destructive" className="text-[10px] gap-1">
                        <AlertTriangle className="h-3 w-3" />
                        Superadmin Only
                      </Badge>
                    )}
                  </div>
                  <p className="text-[11px] text-muted-foreground leading-relaxed">
                    {flag.description}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <Badge
                    variant={
                      flag.enabled
                        ? flag.danger
                          ? "destructive"
                          : "default"
                        : "secondary"
                    }
                    className="text-[10px]"
                  >
                    {flag.enabled ? "AKTIF" : "NONAKTIF"}
                  </Badge>
                  <Button
                    size="sm"
                    variant={flag.danger && !flag.enabled ? "destructive" : "outline"}
                    disabled={isPending || lockedMaintenance}
                    className="h-8 text-xs"
                    onClick={() => {
                      setFlagReason("");
                      setFlagModal({ flag, nextEnabled: !flag.enabled });
                    }}
                  >
                    {flag.enabled ? "Nonaktifkan" : "Aktifkan"}
                  </Button>
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* 2. Platform Quota Limits */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-amber-600" />
            Batas Kuota &amp; Hard Safety Ceiling
          </CardTitle>
          <CardDescription className="text-xs">
            Sesuai aturan arsitektur Orbit, batas cadangan DB darurat tidak pernah dapat dinaikkan
            melampaui <span className="font-mono">1.048.576 bytes (1 MB)/file</span> dan{" "}
            <span className="font-mono">50 MB global</span>.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSaveQuotas} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs">Batas AI Harian / Pengguna</Label>
                <Input
                  type="number"
                  min={1}
                  max={200}
                  value={quotas.aiDailyLimit}
                  onChange={(e) =>
                    setQuotas({ ...quotas, aiDailyLimit: Number(e.target.value) })
                  }
                  disabled={!canEditQuotas || isPending}
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Batas AI per Menit</Label>
                <Input
                  type="number"
                  min={1}
                  max={30}
                  value={quotas.aiPerMinuteLimit}
                  onChange={(e) =>
                    setQuotas({ ...quotas, aiPerMinuteLimit: Number(e.target.value) })
                  }
                  disabled={!canEditQuotas || isPending}
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Maks Ruang Dimiliki / User</Label>
                <Input
                  type="number"
                  min={1}
                  max={50}
                  value={quotas.maxOwnedWorkspaces}
                  onChange={(e) =>
                    setQuotas({ ...quotas, maxOwnedWorkspaces: Number(e.target.value) })
                  }
                  disabled={!canEditQuotas || isPending}
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Maks Anggota / Ruang</Label>
                <Input
                  type="number"
                  min={5}
                  max={500}
                  value={quotas.maxMembersPerWorkspace}
                  onChange={(e) =>
                    setQuotas({ ...quotas, maxMembersPerWorkspace: Number(e.target.value) })
                  }
                  disabled={!canEditQuotas || isPending}
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">
                  DB Fallback Max / File (Bytes, ≤ {LIMITS.DB_BACKUP_MAX_FILE_BYTES})
                </Label>
                <Input
                  type="number"
                  min={65536}
                  max={LIMITS.DB_BACKUP_MAX_FILE_BYTES}
                  value={quotas.dbBackupMaxFileBytes}
                  onChange={(e) =>
                    setQuotas({ ...quotas, dbBackupMaxFileBytes: Number(e.target.value) })
                  }
                  disabled={!canEditQuotas || isPending}
                  className="h-9 text-xs font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">
                  DB Fallback Max Global (Bytes, ≤ {LIMITS.DB_BACKUP_MAX_GLOBAL_BYTES})
                </Label>
                <Input
                  type="number"
                  min={1048576}
                  max={LIMITS.DB_BACKUP_MAX_GLOBAL_BYTES}
                  value={quotas.dbBackupMaxGlobalBytes}
                  onChange={(e) =>
                    setQuotas({ ...quotas, dbBackupMaxGlobalBytes: Number(e.target.value) })
                  }
                  disabled={!canEditQuotas || isPending}
                  className="h-9 text-xs font-mono"
                />
              </div>
            </div>

            {canEditQuotas && (
              <div className="flex flex-col sm:flex-row gap-3 pt-2 border-t items-end">
                <div className="flex-1 w-full space-y-1">
                  <Label className="text-xs">Alasan Perubahan Kuota (Wajib)</Label>
                  <Input
                    value={quotaReason}
                    onChange={(e) => setQuotaReason(e.target.value)}
                    placeholder="Contoh: Penyesuaian kapasitas ruang belajar untuk periode ujian."
                    className="h-9 text-xs"
                  />
                </div>
                <Button type="submit" size="sm" disabled={isPending} className="h-9 text-xs">
                  {isPending ? "Menyimpan..." : "Simpan Kuota Platform"}
                </Button>
              </div>
            )}
          </form>
        </CardContent>
      </Card>

      {/* 3. Workspace Feature Overrides */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold">
            Workspace Feature Overrides (Entitlement per Ruang)
          </CardTitle>
          <CardDescription className="text-xs">
            Override berlaku khusus untuk ruang terpilih tanpa memengaruhi default global platform.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {workspaces.length > 0 && (
            <form
              onSubmit={handleAddOverride}
              className="grid grid-cols-1 md:grid-cols-12 gap-3 p-3 rounded-xl border bg-muted/20 items-end"
            >
              <div className="md:col-span-3 space-y-1">
                <Label className="text-[11px]">Ruang Target</Label>
                <select
                  value={overrideWsId}
                  onChange={(e) => setOverrideWsId(e.target.value)}
                  className="w-full h-9 rounded-md border bg-background px-2.5 text-xs"
                >
                  {workspaces.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} (/w/{w.slug})
                    </option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-3 space-y-1">
                <Label className="text-[11px]">Feature Flag</Label>
                <select
                  value={overrideKey}
                  onChange={(e) => setOverrideKey(e.target.value)}
                  className="w-full h-9 rounded-md border bg-background px-2.5 text-xs"
                >
                  {flags
                    .filter((f) => f.key !== "maintenance_mode")
                    .map((f) => (
                      <option key={f.key} value={f.key}>
                        {f.label} ({f.key})
                      </option>
                    ))}
                </select>
              </div>
              <div className="md:col-span-2 space-y-1">
                <Label className="text-[11px]">Status Override</Label>
                <select
                  value={overrideEnabled ? "true" : "false"}
                  onChange={(e) => setOverrideEnabled(e.target.value === "true")}
                  className="w-full h-9 rounded-md border bg-background px-2.5 text-xs"
                >
                  <option value="true">Izinkan (ON)</option>
                  <option value="false">Batasi (OFF)</option>
                </select>
              </div>
              <div className="md:col-span-3 space-y-1">
                <Label className="text-[11px]">Alasan (Min. 5 kar.)</Label>
                <Input
                  value={overrideReason}
                  onChange={(e) => setOverrideReason(e.target.value)}
                  placeholder="Pilot kelas riset..."
                  className="h-9 text-xs"
                />
              </div>
              <div className="md:col-span-1">
                <Button type="submit" size="sm" disabled={isPending} className="w-full h-9">
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
            </form>
          )}

          <div className="divide-y border rounded-xl overflow-hidden text-xs">
            {overrides.length === 0 ? (
              <div className="p-6 text-center text-muted-foreground">
                Belum ada override khusus ruang — seluruh ruang mengikuti default platform.
              </div>
            ) : (
              overrides.map((ov) => (
                <div
                  key={ov.id}
                  className="p-3 flex flex-wrap items-center justify-between gap-2"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{ov.workspaceName}</span>
                    <span className="text-[11px] font-mono text-muted-foreground">
                      /w/{ov.workspaceSlug}
                    </span>
                    <Badge variant="outline" className="text-[10px] font-mono">
                      {ov.featureKey}
                    </Badge>
                    <Badge variant={ov.enabled ? "default" : "destructive"} className="text-[10px]">
                      {ov.enabled ? "ON" : "OFF"}
                    </Badge>
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={isPending}
                    className="h-7 text-xs text-red-600 hover:text-red-700"
                    onClick={() => handleDeleteOverride(ov.id)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ))
            )}
          </div>
        </CardContent>
      </Card>

      {/* Flag Confirm Modal */}
      <Dialog open={Boolean(flagModal)} onOpenChange={(open) => !open && setFlagModal(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base">
              Konfirmasi Perubahan Feature Flag
            </DialogTitle>
            <DialogDescription className="text-xs">
              Ubah <span className="font-mono font-semibold">{flagModal?.flag.key}</span> menjadi{" "}
              <span className="font-semibold">
                {flagModal?.nextEnabled ? "AKTIF" : "NONAKTIF"}
              </span>
              .
              {flagModal?.flag.key === "maintenance_mode" && flagModal.nextEnabled && (
                <span className="block mt-1 text-red-600 dark:text-red-400 font-medium">
                  Perhatian: Pengunjung umum akan melihat halaman pemeliharaan, sementara rute /login
                  dan /admin tetap dapat diakses staff.
                </span>
              )}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label className="text-xs">Alasan Perubahan (Wajib, min. 5 karakter)</Label>
            <Textarea
              rows={3}
              value={flagReason}
              onChange={(e) => setFlagReason(e.target.value)}
              placeholder="Tuliskan alasan operasional perubahan flag ini..."
              className="text-xs"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setFlagModal(null)}>
              Batal
            </Button>
            <Button
              size="sm"
              variant={flagModal?.flag.danger && flagModal.nextEnabled ? "destructive" : "default"}
              disabled={isPending}
              onClick={handleConfirmFlag}
            >
              {isPending ? "Memproses..." : "Terapkan Perubahan"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
