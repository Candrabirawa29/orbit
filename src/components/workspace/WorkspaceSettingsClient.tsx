"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  archiveWorkspaceAction,
  deleteWorkspaceAction,
  leaveWorkspaceAction,
  transferWorkspaceOwnershipAction,
  unarchiveWorkspaceAction,
  updateWorkspaceSettingsAction,
} from "@/actions/workspaces";
import { WorkspaceJoinPolicy, WorkspaceRole, WorkspaceType } from "@prisma/client";
import { getWorkspaceTypePreset } from "@/lib/workspace-modules";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { Archive, Crown, Globe, Loader2, Lock, Trash2, LogOut } from "lucide-react";

interface WorkspaceSettingsClientProps {
  workspace: {
    id: string;
    name: string;
    slug: string;
    type: WorkspaceType;
    description: string | null;
    isPublic: boolean;
    joinPolicy: WorkspaceJoinPolicy;
    archivedAt: Date | string | null;
  };
  currentRole: WorkspaceRole;
  currentUserId: string;
  otherMembers: Array<{
    profileId: string;
    name: string | null;
    role: WorkspaceRole;
  }>;
}

export function WorkspaceSettingsClient({
  workspace,
  currentRole,
  otherMembers,
}: WorkspaceSettingsClientProps) {
  const router = useRouter();
  const isOwner = currentRole === WorkspaceRole.OWNER;

  const [name, setName] = React.useState(workspace.name);
  const [slug, setSlug] = React.useState(workspace.slug);
  const [type, setType] = React.useState<WorkspaceType>(workspace.type);
  const [description, setDescription] = React.useState(workspace.description ?? "");
  const [isPublic, setIsPublic] = React.useState(workspace.isPublic);
  const [joinPolicy, setJoinPolicy] = React.useState<WorkspaceJoinPolicy>(workspace.joinPolicy);
  const [saving, setSaving] = React.useState(false);

  const [transferTarget, setTransferTarget] = React.useState(
    otherMembers[0]?.profileId || ""
  );
  const [busyAction, setBusyAction] = React.useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await updateWorkspaceSettingsAction(workspace.id, {
        name: name.trim(),
        slug: slug.trim().toLowerCase(),
        type,
        description: description.trim() || null,
        isPublic,
        joinPolicy,
      });
      toast.success("Pengaturan ruang belajar diperbarui.");
      if (res.slug && res.slug !== workspace.slug) {
        router.push(`/w/${res.slug}/manage/settings`);
      } else {
        router.refresh();
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Gagal menyimpan pengaturan.");
    } finally {
      setSaving(false);
    }
  };

  const handleTransferOwnership = async () => {
    if (!transferTarget) {
      toast.error("Pilih anggota penerima kepemilikan terlebih dahulu.");
      return;
    }
    if (!confirm("Yakin ingin mentransfer peran OWNER ruang ini? Anda akan menjadi ADMIN.")) {
      return;
    }
    setBusyAction("transfer");
    try {
      await transferWorkspaceOwnershipAction(workspace.id, transferTarget);
      toast.success("Kepemilikan ruang berhasil ditransfer.");
      router.refresh();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Gagal mentransfer kepemilikan.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleArchiveToggle = async () => {
    setBusyAction("archive");
    try {
      if (workspace.archivedAt) {
        await unarchiveWorkspaceAction(workspace.id);
        toast.success("Ruang diaktifkan kembali.");
      } else {
        await archiveWorkspaceAction(workspace.id);
        toast.success("Ruang diarsipkan (mode baca-saja).");
      }
      router.refresh();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Gagal mengubah status arsip.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeleteWorkspace = async () => {
    if (!confirm(`Hapus permanen ruang "${workspace.name}" dari tampilan aktif?`)) {
      return;
    }
    setBusyAction("delete");
    try {
      await deleteWorkspaceAction(workspace.id);
      toast.success("Ruang belajar telah dihapus.");
      router.push("/app");
      router.refresh();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Gagal menghapus ruang.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleLeave = async () => {
    if (!confirm(`Keluar dari ruang "${workspace.name}"?`)) return;
    setBusyAction("leave");
    try {
      await leaveWorkspaceAction(workspace.id);
      toast.success("Anda telah keluar dari ruang ini.");
      router.push("/app");
      router.refresh();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Gagal keluar dari ruang.");
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-border/70 pb-4 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Pengaturan Ruang Belajar
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Atur identitas ruang, visibilitas etalase publik terbatas, dan tata kelola kepemilikan.
          </p>
        </div>
        {workspace.archivedAt && (
          <Badge variant="outline" className="text-amber-700 border-amber-400">
            Diarsipkan (Read-Only)
          </Badge>
        )}
      </div>

      <div className="max-w-3xl space-y-6">

      <Card>
        <CardHeader>
          <CardTitle className="text-sm font-semibold">Identitas &amp; Privasi Ruang</CardTitle>
          <CardDescription className="text-xs">
            Default ruang selalu privat (<span className="font-mono">isPublic = false</span>).
          </CardDescription>
        </CardHeader>
        <form onSubmit={handleSave}>
          <CardContent className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="edit-ws-name" className="text-xs">
                  Nama Ruang
                </Label>
                <Input
                  id="edit-ws-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  minLength={3}
                  maxLength={80}
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-ws-slug" className="text-xs">
                  URL Slug
                </Label>
                <Input
                  id="edit-ws-slug"
                  value={slug}
                  onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))}
                  required
                  minLength={3}
                  maxLength={50}
                  className="h-9 text-xs font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Tipe Ruang</Label>
                <Select value={type} onValueChange={(v) => v && setType(v as WorkspaceType)}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={WorkspaceType.STUDY_GROUP} className="text-xs">
                      Kelompok Belajar
                    </SelectItem>
                    <SelectItem value={WorkspaceType.CLASS} className="text-xs">
                      Kelas / Perkuliahan
                    </SelectItem>
                    <SelectItem value={WorkspaceType.DORM} className="text-xs">
                      Asrama / Pesantren
                    </SelectItem>
                    <SelectItem value={WorkspaceType.COMMUNITY} className="text-xs">
                      Komunitas / Riset
                    </SelectItem>
                    <SelectItem value={WorkspaceType.OTHER} className="text-xs">
                      Lainnya / Umum
                    </SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-[11px] text-muted-foreground leading-snug pt-0.5">
                  {getWorkspaceTypePreset(type).summary}
                </p>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Kebijakan Bergabung</Label>
                <Select
                  value={joinPolicy}
                  onValueChange={(v) => v && setJoinPolicy(v as WorkspaceJoinPolicy)}
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={WorkspaceJoinPolicy.INVITE_ONLY} className="text-xs">
                      Undangan Saja (INVITE_ONLY)
                    </SelectItem>
                    <SelectItem value={WorkspaceJoinPolicy.CODE_WITH_APPROVAL} className="text-xs">
                      Kode + Persetujuan (CODE_WITH_APPROVAL)
                    </SelectItem>
                    <SelectItem value={WorkspaceJoinPolicy.OPEN_CODE} className="text-xs">
                      Terbuka via Kode (OPEN_CODE)
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="edit-ws-desc" className="text-xs">
                Deskripsi
              </Label>
              <Textarea
                id="edit-ws-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={3}
                maxLength={500}
                className="text-xs resize-none"
              />
            </div>

            <div className="rounded-md border p-3 flex items-center justify-between gap-3 bg-muted/20">
              <div className="space-y-0.5">
                <p className="font-medium flex items-center gap-1.5">
                  {isPublic ? (
                    <Globe className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Lock className="h-3.5 w-3.5 text-muted-foreground" />
                  )}
                  Etalase Publik Ruang (/w/{slug})
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Hanya menampilkan nama ruang, deskripsi, dan pengumuman/materi bertanda PUBLIC.
                </p>
              </div>
              <input
                type="checkbox"
                checked={isPublic}
                onChange={(e) => setIsPublic(e.target.checked)}
                className="h-4 w-4 accent-primary cursor-pointer"
                aria-label="Etalase publik ruang"
              />
            </div>
          </CardContent>
          <CardFooter className="border-t pt-3 flex justify-end">
            <Button type="submit" size="sm" className="h-8 text-xs" disabled={saving}>
              {saving && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}
              Simpan Pengaturan
            </Button>
          </CardFooter>
        </form>
      </Card>

      {isOwner ? (
        <Card className="border-amber-300/70 dark:border-amber-900">
          <CardHeader>
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <Crown className="h-4 w-4 text-amber-600" />
              Tata Kelola Pemilik (OWNER)
            </CardTitle>
            <CardDescription className="text-xs">
              Transfer kepemilikan sebelum meninggalkan ruang atau menghapus akun Anda.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-xs">
            {otherMembers.length > 0 && (
              <div className="flex flex-col sm:flex-row gap-2">
                <Select value={transferTarget} onValueChange={(v) => v && setTransferTarget(v)}>
                  <SelectTrigger className="h-9 text-xs flex-1">
                    <SelectValue placeholder="Pilih anggota penerima OWNER" />
                  </SelectTrigger>
                  <SelectContent>
                    {otherMembers.map((m) => (
                      <SelectItem key={m.profileId} value={m.profileId} className="text-xs">
                        {m.name || "Anggota"} ({m.role})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-9 text-xs"
                  disabled={busyAction !== null}
                  onClick={handleTransferOwnership}
                >
                  Transfer OWNER
                </Button>
              </div>
            )}

            <div className="space-y-2 pt-2 border-t">
              <p className="text-[11px] text-muted-foreground leading-relaxed">
                Mengarsipkan ruang akan memindahkannya ke <strong>Arsip Ruang (Baca-Saja)</strong>:
                ruang tidak lagi mengganggu jadwal/tugas aktif maupun kuota kepemilikan, namun
                seluruh mata kuliah dan materinya tetap dapat dibuka kapan saja.
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 text-xs gap-1.5"
                  disabled={busyAction !== null}
                  onClick={handleArchiveToggle}
                >
                  <Archive className="h-3.5 w-3.5" />
                  {workspace.archivedAt ? "Aktifkan Ruang" : "Arsipkan Ruang"}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  className="h-8 text-xs gap-1.5"
                  disabled={busyAction !== null}
                  onClick={handleDeleteWorkspace}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Hapus Ruang
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="py-4 flex items-center justify-between gap-3">
            <div className="text-xs">
              <p className="font-semibold">Keluar dari Ruang Belajar</p>
              <p className="text-muted-foreground">
                Konten materi/tugas yang sudah Anda buat tetap aman terjaga di ruang ini.
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8 text-xs gap-1.5 text-red-600"
              disabled={busyAction !== null}
              onClick={handleLeave}
            >
              <LogOut className="h-3.5 w-3.5" />
              Keluar Ruang
            </Button>
          </CardContent>
        </Card>
      )}
      </div>
    </div>
  );
}
