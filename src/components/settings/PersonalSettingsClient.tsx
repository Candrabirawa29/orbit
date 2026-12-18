"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { updateProfileAction } from "@/actions/members";
import { toggleStudyShareModeAction } from "@/actions/workspaces";
import { changePasswordAction } from "@/actions/auth";
import { deleteAccountAction } from "@/actions/account";
import {
  ACCOUNT_DELETION_CONFIRM_PHRASE,
  AccountDeletionMode,
} from "@/lib/auth/account-lifecycle";
import { formatDateTimeIndo } from "@/lib/date";
import { WorkspaceSummary } from "@/lib/auth/session";
import { StudyShareMode } from "@prisma/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { PasswordInput } from "@/components/ui/password-input";
import { PasswordRequirements } from "@/components/auth/PasswordRequirements";
import { isPasswordFullyCompliant } from "@/lib/auth/password-rules";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  AlertTriangle,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Shield,
  Trash2,
  User,
} from "lucide-react";
import { toast } from "sonner";

interface PersonalSettingsClientProps {
  initialName: string;
  email: string;
  workspaces: WorkspaceSummary[];
  initialLastExportedAt?: string | null;
  soleOwnedWorkspaces?: Array<{ id: string; name: string; slug: string }>;
}

export function PersonalSettingsClient({
  initialName,
  email,
  workspaces: initialWorkspaces,
  initialLastExportedAt = null,
  soleOwnedWorkspaces = [],
}: PersonalSettingsClientProps) {
  const router = useRouter();
  const [name, setName] = React.useState(initialName);
  const [isUpdatingProfile, setIsUpdatingProfile] = React.useState(false);

  const [newPassword, setNewPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [isUpdatingPassword, setIsUpdatingPassword] = React.useState(false);

  const [shareStates, setShareStates] = React.useState<Record<string, StudyShareMode>>(() =>
    Object.fromEntries(initialWorkspaces.map((w) => [w.id, w.studyShareMode]))
  );
  const [togglingWsId, setTogglingWsId] = React.useState<string | null>(null);

  const [lastExportedAt, setLastExportedAt] = React.useState<string | null>(initialLastExportedAt);
  const [isExporting, setIsExporting] = React.useState(false);

  const [deleteMode, setDeleteMode] = React.useState<AccountDeletionMode>("KEEP_SHARED_MANTAN");
  const [deleteConfirmText, setDeleteConfirmText] = React.useState("");
  const [isDeletingAccount, setIsDeletingAccount] = React.useState(false);

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error("Nama tampilan tidak boleh kosong.");
      return;
    }

    setIsUpdatingProfile(true);
    try {
      await updateProfileAction({ name: name.trim() });
      toast.success("Profil berhasil diperbarui!");
      router.refresh();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Gagal memperbarui profil");
    } finally {
      setIsUpdatingProfile(false);
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isPasswordFullyCompliant(newPassword)) {
      toast.error("Kata sandi baru belum memenuhi kriteria keamanan.");
      return;
    }

    if (newPassword !== confirmPassword) {
      toast.error("Konfirmasi password baru tidak cocok.");
      return;
    }

    setIsUpdatingPassword(true);
    try {
      const formData = new FormData();
      formData.set("newPassword", newPassword);
      formData.set("confirmPassword", confirmPassword);

      const res = await changePasswordAction(null, formData);
      if (!res.success) {
        toast.error(res.error || "Gagal mengubah password.");
      } else {
        toast.success("Kata sandi Anda berhasil diperbarui!");
        setNewPassword("");
        setConfirmPassword("");
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Gagal mengubah password");
    } finally {
      setIsUpdatingPassword(false);
    }
  };

  const handleToggleStudyShare = async (ws: WorkspaceSummary) => {
    const current = shareStates[ws.id] ?? StudyShareMode.HIDDEN;
    const next =
      current === StudyShareMode.SHARED ? StudyShareMode.HIDDEN : StudyShareMode.SHARED;
    setTogglingWsId(ws.id);
    try {
      await toggleStudyShareModeAction(ws.id, next);
      setShareStates((prev) => ({ ...prev, [ws.id]: next }));
      toast.success(
        next === StudyShareMode.SHARED
          ? `Anda membagikan agregat menit & jumlah sesi untuk "${ws.name}".`
          : `Data fokus untuk "${ws.name}" kembali disetel privat (HIDDEN).`
      );
      router.refresh();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Gagal mengubah mode berbagi belajar.");
    } finally {
      setTogglingWsId(null);
    }
  };

  const handleExportJson = async () => {
    setIsExporting(true);
    try {
      const response = await fetch("/api/account/export", { method: "POST" });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error || "Gagal mengekspor data akun.");
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `orbit-data-export-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      setLastExportedAt(new Date().toISOString());
      toast.success("Arsip data pribadi (JSON) berhasil diunduh.");
      router.refresh();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Gagal mengunduh ekspor JSON.");
    } finally {
      setIsExporting(false);
    }
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (soleOwnedWorkspaces.length > 0) {
      toast.error("Transfer atau hapus ruang yang Anda miliki terlebih dahulu.");
      return;
    }
    if (deleteConfirmText.trim().toUpperCase() !== ACCOUNT_DELETION_CONFIRM_PHRASE) {
      toast.error(`Ketik "${ACCOUNT_DELETION_CONFIRM_PHRASE}" untuk mengonfirmasi.`);
      return;
    }

    setIsDeletingAccount(true);
    try {
      const res = await deleteAccountAction({
        mode: deleteMode,
        confirmPhrase: deleteConfirmText.trim(),
      });
      toast.success(res.message);
      router.push("/login");
      router.refresh();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Gagal menghapus akun.");
    } finally {
      setIsDeletingAccount(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-border/70 pb-4">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          Profil, Privasi &amp; Keamanan Akun
        </h1>
        <p className="text-sm text-muted-foreground mt-0.5">
          Kelola identitas Orbit Anda, izin berbagi analitik belajar per ruang, dan kata sandi.
        </p>
      </div>

      <div className="max-w-3xl space-y-6">

      {/* Profil */}
      <Card className="bg-card">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <User className="h-4 w-4 text-primary" />
            Profil Pengguna
          </CardTitle>
          <CardDescription className="text-xs">
            Akun terdaftar atas alamat email <span className="font-mono">{email}</span>.
          </CardDescription>
        </CardHeader>
        <form onSubmit={handleUpdateProfile}>
          <CardContent className="space-y-3 text-xs">
            <div className="space-y-1.5">
              <Label htmlFor="prof-name" className="text-xs font-medium">
                Nama Tampilan
              </Label>
              <Input
                id="prof-name"
                placeholder="Nama tampilan Anda"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                className="h-9 text-xs"
              />
            </div>
          </CardContent>
          <CardFooter className="pt-2 border-t flex justify-end">
            <Button
              type="submit"
              size="sm"
              className="h-8 text-xs font-medium cursor-pointer"
              disabled={isUpdatingProfile}
            >
              {isUpdatingProfile && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}
              Simpan Perubahan
            </Button>
          </CardFooter>
        </form>
      </Card>

      {/* Kontrol Privasi StudyShareMode per Workspace */}
      <Card className="bg-card">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <Shield className="h-4 w-4 text-primary" />
            Privasi Statistik Belajar (Opt-In 2 Tingkat)
          </CardTitle>
          <CardDescription className="text-xs">
            Secara default (<span className="font-mono">HIDDEN</span>), pengurus ruang tidak melihat
            data fokus Anda. Jika disetel ke <span className="font-mono">SHARED</span>, Pemilik/Admin
            hanya melihat total menit &amp; jumlah sesi ruang terkait (tanpa jam detail, sesi
            pribadi, atau catatan fokus).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2.5 text-xs">
          {initialWorkspaces.length === 0 ? (
            <p className="text-muted-foreground text-xs py-2">
              Anda belum bergabung ke ruang kolaborasi mana pun.
            </p>
          ) : (
            initialWorkspaces.map((ws) => {
              const mode = shareStates[ws.id] ?? StudyShareMode.HIDDEN;
              const isShared = mode === StudyShareMode.SHARED;
              return (
                <div
                  key={ws.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-md border p-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Link href={`/w/${ws.slug}`} className="font-semibold hover:underline truncate">
                        {ws.name}
                      </Link>
                      <Badge
                        variant={isShared ? "default" : "outline"}
                        className="text-[10px] h-4 px-1.5"
                      >
                        {mode}
                      </Badge>
                    </div>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      {isShared
                        ? "Membagikan total menit & jumlah sesi terikat ruang ini."
                        : "Privat — data fokus Anda disembunyikan dari pengurus ruang."}
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant={isShared ? "outline" : "default"}
                    className="h-8 text-xs gap-1.5 shrink-0"
                    disabled={togglingWsId === ws.id}
                    onClick={() => handleToggleStudyShare(ws)}
                  >
                    {togglingWsId === ws.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : isShared ? (
                      <EyeOff className="h-3.5 w-3.5" />
                    ) : (
                      <Eye className="h-3.5 w-3.5" />
                    )}
                    {isShared ? "Setel Privat (HIDDEN)" : "Bagikan Agregat (SHARED)"}
                  </Button>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      {/* Keamanan Password */}
      <Card className="bg-card">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-primary" />
            Ubah Kata Sandi
          </CardTitle>
          <CardDescription className="text-xs">
            Perbarui kata sandi masuk akun Orbit Anda kapan saja.
          </CardDescription>
        </CardHeader>
        <form onSubmit={handleUpdatePassword}>
          <CardContent className="space-y-3 text-xs">
            <div className="space-y-1.5">
              <Label htmlFor="prof-new-pass" className="text-xs font-medium">
                Password Baru
              </Label>
              <PasswordInput
                id="prof-new-pass"
                placeholder="Min. 8 karakter, huruf besar, kecil, & angka"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                className="h-9 text-xs"
              />
              <PasswordRequirements password={newPassword} className="mt-1.5" />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="prof-conf-pass" className="text-xs font-medium">
                Konfirmasi Password Baru
              </Label>
              <PasswordInput
                id="prof-conf-pass"
                placeholder="Ulangi password baru"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                className="h-9 text-xs"
              />
            </div>
          </CardContent>
          <CardFooter className="pt-2 border-t flex justify-end">
            <Button
              type="submit"
              variant="outline"
              size="sm"
              className="h-8 text-xs font-medium cursor-pointer"
              disabled={isUpdatingPassword}
            >
              {isUpdatingPassword && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}
              Update Password
            </Button>
          </CardFooter>
        </form>
      </Card>

      {/* Ekspor Data Pribadi JSON */}
      <Card className="bg-card">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <Download className="h-4 w-4 text-primary" />
            Ekspor Data Pribadi (JSON)
          </CardTitle>
          <CardDescription className="text-xs">
            Unduh salinan lengkap profil, keanggotaan ruang, sesi fokus, catatan Knowledge Space,
            kamus Leitner, rutinitas, dan riwayat AI Coach Anda (batas 1x setiap 24 jam).
          </CardDescription>
        </CardHeader>
        <CardContent className="text-xs space-y-2">
          {lastExportedAt ? (
            <p className="text-[11px] text-muted-foreground">
              Ekspor terakhir: <strong>{formatDateTimeIndo(lastExportedAt)}</strong>
            </p>
          ) : (
            <p className="text-[11px] text-muted-foreground">Belum pernah mengekspor data akun.</p>
          )}
        </CardContent>
        <CardFooter className="pt-2 border-t flex justify-end">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isExporting}
            onClick={handleExportJson}
            className="h-8 text-xs gap-1.5"
          >
            {isExporting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            {isExporting ? "Menyiapkan Arsip..." : "Unduh Arsip JSON"}
          </Button>
        </CardFooter>
      </Card>

      {/* Zona Berbahaya: Hapus Akun 2 Mode */}
      <Card className="border-red-500/40 bg-card">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold text-red-600 dark:text-red-400 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4" />
            Hapus Akun Mandiri (2 Mode)
          </CardTitle>
          <CardDescription className="text-xs leading-relaxed">
            Kendali penuh hak subjek data digital: pilih apakah kontribusi belajar bersama di ruang
            dipertahankan anonim sebagai <span className="font-mono">&quot;Mantan anggota&quot;</span>{" "}
            atau ikut disembunyikan melalui soft-delete berjangka 30 hari.
          </CardDescription>
        </CardHeader>

        <form onSubmit={handleDeleteAccount}>
          <CardContent className="space-y-4 text-xs">
            {soleOwnedWorkspaces.length > 0 && (
              <div className="p-3 rounded-md border border-amber-500/40 bg-amber-500/10 space-y-1.5">
                <p className="font-semibold text-amber-800 dark:text-amber-300">
                  Penghapusan sementara diblokir: Anda Pemilik tunggal di {soleOwnedWorkspaces.length}{" "}
                  ruang
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Transfer peran OWNER ke anggota lain atau hapus ruang terlebih dahulu sebelum
                  menghapus akun:
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  {soleOwnedWorkspaces.map((ws) => (
                    <Link
                      key={ws.id}
                      href={`/w/${ws.slug}/manage/settings`}
                      className="text-[11px] underline text-primary font-medium"
                    >
                      Kelola {ws.name}
                    </Link>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2">
              <label className="flex items-start gap-2.5 p-3 rounded-md border cursor-pointer hover:bg-muted/30">
                <input
                  type="radio"
                  name="delete-mode"
                  value="KEEP_SHARED_MANTAN"
                  checked={deleteMode === "KEEP_SHARED_MANTAN"}
                  onChange={() => setDeleteMode("KEEP_SHARED_MANTAN")}
                  className="mt-0.5"
                />
                <div className="space-y-0.5">
                  <p className="font-semibold">
                    Mode 1 — Hapus Identitas Pribadi &amp; Pertahankan Kontribusi Ruang
                  </p>
                  <p className="text-[11px] text-muted-foreground leading-relaxed">
                    Data fokus, catatan pribadi, dan akun login Anda dihapus segera, sedangkan materi,
                    tugas, dan pengumuman yang pernah Anda bagikan tetap utuh di ruang sebagai{" "}
                    <strong>&quot;Mantan anggota&quot;</strong>.
                  </p>
                </div>
              </label>

              <label className="flex items-start gap-2.5 p-3 rounded-md border cursor-pointer hover:bg-muted/30">
                <input
                  type="radio"
                  name="delete-mode"
                  value="SOFT_DELETE_30_DAYS"
                  checked={deleteMode === "SOFT_DELETE_30_DAYS"}
                  onChange={() => setDeleteMode("SOFT_DELETE_30_DAYS")}
                  className="mt-0.5"
                />
                <div className="space-y-0.5">
                  <p className="font-semibold">
                    Mode 2 — Soft-Delete Akun &amp; Kontribusi (Masa Tenggang 30 Hari)
                  </p>
                  <p className="text-[11px] text-muted-foreground leading-relaxed">
                    Menonaktifkan akun dan menyembunyikan materi/tugas/pengumuman serta catatan Anda
                    sebelum pembersihan permanen setelah 30 hari.
                  </p>
                </div>
              </label>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="delete-confirm-phrase" className="text-xs">
                Ketik{" "}
                <span className="font-mono font-semibold text-red-600 dark:text-red-400">
                  {ACCOUNT_DELETION_CONFIRM_PHRASE}
                </span>{" "}
                untuk mengonfirmasi:
              </Label>
              <Input
                id="delete-confirm-phrase"
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value)}
                placeholder={ACCOUNT_DELETION_CONFIRM_PHRASE}
                disabled={soleOwnedWorkspaces.length > 0}
                className="h-9 text-xs font-mono"
              />
            </div>
          </CardContent>
          <CardFooter className="pt-2 border-t flex justify-end">
            <Button
              type="submit"
              variant="destructive"
              size="sm"
              disabled={
                isDeletingAccount ||
                soleOwnedWorkspaces.length > 0 ||
                deleteConfirmText.trim().toUpperCase() !== ACCOUNT_DELETION_CONFIRM_PHRASE
              }
              className="h-8 text-xs gap-1.5"
            >
              {isDeletingAccount ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Trash2 className="h-3.5 w-3.5" />
              )}
              {isDeletingAccount ? "Memproses..." : "Hapus Akun Saya"}
            </Button>
          </CardFooter>
        </form>
      </Card>
      </div>
    </div>
  );
}
