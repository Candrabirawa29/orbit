"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { WorkspaceJoinPolicy, WorkspaceRole } from "@prisma/client";
import {
  createWorkspaceInviteAction,
  reviewJoinRequestAction,
  revokeWorkspaceInviteAction,
  rotateWorkspaceInviteCodeAction,
} from "@/actions/invites";
import { formatDateTimeIndo } from "@/lib/date";
import { getWorkspaceRoleMeta } from "@/lib/workspace-labels";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Check, Copy, KeyRound, Link2, Loader2, RefreshCw, Shield, Trash2, UserCheck, X } from "lucide-react";
import { toast } from "sonner";

export interface InviteListItem {
  id: string;
  defaultRole: WorkspaceRole;
  maxUses: number | null;
  useCount: number;
  expiresAt: Date | string;
  isExpired: boolean;
  revokedAt: Date | string | null;
  createdAt: Date | string;
}

export interface PendingJoinRequestItem {
  id: string;
  profileId: string;
  name: string | null;
  email: string;
  createdAt: Date | string;
}

interface WorkspaceInviteManagerProps {
  workspaceId: string;
  workspaceSlug: string;
  actorRole: WorkspaceRole;
  joinPolicy: WorkspaceJoinPolicy;
  inviteCode: string | null;
  invites: InviteListItem[];
  pendingRequests: PendingJoinRequestItem[];
}

export function WorkspaceInviteManager({
  workspaceId,
  workspaceSlug,
  actorRole,
  joinPolicy,
  inviteCode: initialCode,
  invites,
  pendingRequests,
}: WorkspaceInviteManagerProps) {
  const router = useRouter();
  const [inviteCode, setInviteCode] = React.useState<string | null>(initialCode);
  const [rotatingCode, setRotatingCode] = React.useState(false);

  const [defaultRole, setDefaultRole] = React.useState<WorkspaceRole>(WorkspaceRole.MEMBER);
  const [expiresInDays, setExpiresInDays] = React.useState("7");
  const [maxUses, setMaxUses] = React.useState("");
  const [creatingInvite, setCreatingInvite] = React.useState(false);
  const [latestJoinUrl, setLatestJoinUrl] = React.useState<string | null>(null);
  const [busyId, setBusyId] = React.useState<string | null>(null);

  const canGrantAdminInvite = actorRole === WorkspaceRole.OWNER;

  const copyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${label} disalin ke clipboard!`);
    } catch {
      toast.error("Gagal menyalin teks ke clipboard.");
    }
  };

  const handleRotateCode = async () => {
    setRotatingCode(true);
    try {
      const res = await rotateWorkspaceInviteCodeAction(workspaceId);
      setInviteCode(res.inviteCode);
      toast.success("Kode undangan ruang diperbarui.");
      router.refresh();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Gagal memperbarui kode.");
    } finally {
      setRotatingCode(false);
    }
  };

  const handleCreateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingInvite(true);
    try {
      const res = await createWorkspaceInviteAction(workspaceId, {
        defaultRole,
        expiresInDays: Number(expiresInDays) || 7,
        maxUses: maxUses.trim() ? Number(maxUses) : null,
      });
      const fullUrl =
        typeof window !== "undefined" ? `${window.location.origin}${res.joinPath}` : res.joinPath;
      setLatestJoinUrl(fullUrl);
      toast.success("Tautan undangan dibuat! Salin tautan sebelum menutup halaman.");
      router.refresh();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Gagal membuat undangan.");
    } finally {
      setCreatingInvite(false);
    }
  };

  const handleRevoke = async (inviteId: string) => {
    setBusyId(inviteId);
    try {
      await revokeWorkspaceInviteAction(workspaceId, inviteId);
      toast.success("Tautan undangan dicabut.");
      router.refresh();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Gagal mencabut undangan.");
    } finally {
      setBusyId(null);
    }
  };

  const handleReviewRequest = async (reqId: string, decision: "APPROVED" | "REJECTED") => {
    setBusyId(reqId);
    try {
      await reviewJoinRequestAction(workspaceId, reqId, decision);
      toast.success(decision === "APPROVED" ? "Pemohon diterima ke ruang." : "Permintaan ditolak.");
      router.refresh();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Gagal memproses permintaan.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Kartu 1: Kode Singkat & Kebijakan Gabung */}
        <Card className="bg-card">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-primary" />
              Kode Gabung Ruang
            </CardTitle>
            <CardDescription className="text-xs">
              Kebijakan saat ini:{" "}
              <Badge variant="outline" className="text-[10px] font-mono ml-1">
                {joinPolicy}
              </Badge>
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            {joinPolicy === WorkspaceJoinPolicy.INVITE_ONLY ? (
              <div className="p-3 rounded-md border bg-muted/30 text-muted-foreground space-y-1.5">
                <p>
                  Ruang berstatus <strong>INVITE_ONLY</strong>. Kode singkat dinonaktifkan — hanya pengguna dengan tautan undangan <span className="font-mono">/join/[token]</span> yang dapat bergabung.
                </p>
                <Link
                  href={`/w/${workspaceSlug}/manage/settings`}
                  className="inline-block text-primary underline underline-offset-2 font-medium"
                >
                  Ubah kebijakan gabung di Pengaturan Ruang
                </Link>
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="flex items-center gap-2">
                  <Input
                    readOnly
                    value={inviteCode || "Belum dibuat — klik Putar Kode"}
                    className="h-9 text-xs font-mono tracking-wider bg-muted/40"
                  />
                  {inviteCode && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-9 text-xs gap-1 shrink-0"
                      onClick={() => copyText(inviteCode, "Kode ruang")}
                    >
                      <Copy className="h-3.5 w-3.5" />
                      Salin
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={rotatingCode}
                    className="h-9 text-xs gap-1 shrink-0"
                    onClick={handleRotateCode}
                  >
                    {rotatingCode ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="h-3.5 w-3.5" />
                    )}
                    {inviteCode ? "Putar" : "Buat Kode"}
                  </Button>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  {joinPolicy === WorkspaceJoinPolicy.CODE_WITH_APPROVAL
                    ? "Pemilik kode akan masuk daftar persetujuan Admin terlebih dahulu."
                    : "Pemilik kode langsung bergabung sebagai MEMBER (maks. 50 anggota)."}
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Kartu 2: Buat Tautan Undangan Khusus (/join/[token]) */}
        <Card className="bg-card">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <Link2 className="h-4 w-4 text-primary" />
              Buat Tautan Undangan (/join/[token])
            </CardTitle>
            <CardDescription className="text-xs">
              Token disimpan ter-hash di server dan mendukung masa berlaku serta batas kuota pemakaian.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <form onSubmit={handleCreateInvite} className="space-y-3">
              <div className="grid grid-cols-3 gap-2">
                <div className="space-y-1">
                  <Label className="text-[11px]">Peran Awal</Label>
                  <Select
                    value={defaultRole}
                    onValueChange={(v) => v && setDefaultRole(v as WorkspaceRole)}
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={WorkspaceRole.MEMBER} className="text-xs">
                        MEMBER
                      </SelectItem>
                      <SelectItem value={WorkspaceRole.PJ} className="text-xs">
                        PJ
                      </SelectItem>
                      {canGrantAdminInvite && (
                        <SelectItem value={WorkspaceRole.ADMIN} className="text-xs">
                          ADMIN
                        </SelectItem>
                      )}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">Berlaku (hari)</Label>
                  <Input
                    type="number"
                    min={1}
                    max={30}
                    value={expiresInDays}
                    onChange={(e) => setExpiresInDays(e.target.value)}
                    className="h-8 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">Maks. Pakai</Label>
                  <Input
                    type="number"
                    min={1}
                    max={200}
                    placeholder="Bebas"
                    value={maxUses}
                    onChange={(e) => setMaxUses(e.target.value)}
                    className="h-8 text-xs"
                  />
                </div>
              </div>

              <Button
                type="submit"
                size="sm"
                disabled={creatingInvite}
                className="w-full h-8 text-xs gap-1.5"
              >
                {creatingInvite && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Buat Tautan Undangan Baru
              </Button>
            </form>

            {latestJoinUrl && (
              <div className="p-2.5 rounded-md border border-emerald-500/40 bg-emerald-500/10 space-y-1.5">
                <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                  Tautan Undangan Siap Dibagikan (tampil sekali):
                </p>
                <div className="flex items-center gap-2">
                  <Input
                    readOnly
                    value={latestJoinUrl}
                    className="h-8 text-[11px] font-mono bg-background"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8 text-xs shrink-0 gap-1"
                    onClick={() => copyText(latestJoinUrl, "Tautan undangan")}
                  >
                    <Copy className="h-3 w-3" />
                    Salin
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Daftar Permintaan Bergabung Pending (CODE_WITH_APPROVAL) */}
      {pendingRequests.length > 0 && (
        <Card className="border-amber-500/40 bg-card">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <UserCheck className="h-4 w-4 text-amber-600" />
              Permintaan Bergabung Menunggu Persetujuan ({pendingRequests.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="divide-y p-0 text-xs">
            {pendingRequests.map((req) => (
              <div
                key={req.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3.5"
              >
                <div>
                  <p className="font-semibold">{req.name || "Pengguna Orbit"}</p>
                  <p className="text-[11px] text-muted-foreground">
                    Diajukan {formatDateTimeIndo(req.createdAt)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    disabled={busyId === req.id}
                    className="h-7 text-xs gap-1"
                    onClick={() => handleReviewRequest(req.id, "APPROVED")}
                  >
                    <Check className="h-3.5 w-3.5" />
                    Terima
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busyId === req.id}
                    className="h-7 text-xs gap-1 text-red-600"
                    onClick={() => handleReviewRequest(req.id, "REJECTED")}
                  >
                    <X className="h-3.5 w-3.5" />
                    Tolak
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Riwayat Tautan Undangan Aktif */}
      {invites.length > 0 && (
        <Card className="bg-card">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <Shield className="h-4 w-4 text-primary" />
              Tautan Undangan Ruang ({invites.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0 divide-y text-xs">
            {invites.map((inv) => {
              const isExpired = inv.isExpired;
              const isRevoked = Boolean(inv.revokedAt);
              const isMaxed = inv.maxUses !== null && inv.useCount >= inv.maxUses;
              const roleMeta = getWorkspaceRoleMeta(inv.defaultRole);
              return (
                <div
                  key={inv.id}
                  className="flex flex-wrap items-center justify-between gap-2 p-3"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline" className={`text-[10px] ${roleMeta.badgeClass}`}>
                      {roleMeta.label}
                    </Badge>
                    <span className="text-muted-foreground">
                      Terpakai {inv.useCount}
                      {inv.maxUses ? ` / ${inv.maxUses}` : ""}x • Kedaluwarsa{" "}
                      {formatDateTimeIndo(inv.expiresAt)}
                    </span>
                    {isRevoked && (
                      <Badge variant="outline" className="text-[10px] text-red-600 border-red-300">
                        Dicabut
                      </Badge>
                    )}
                    {!isRevoked && isExpired && (
                      <Badge variant="outline" className="text-[10px] text-amber-600 border-amber-300">
                        Kedaluwarsa
                      </Badge>
                    )}
                    {!isRevoked && !isExpired && isMaxed && (
                      <Badge variant="outline" className="text-[10px]">
                        Kuota Habis
                      </Badge>
                    )}
                  </div>
                  {!isRevoked && !isExpired && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={busyId === inv.id}
                      onClick={() => handleRevoke(inv.id)}
                      className="h-7 text-xs text-red-600 hover:text-red-700 gap-1"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Cabut
                    </Button>
                  )}
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
