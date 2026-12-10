"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { PlatformRole } from "@prisma/client";
import { toast } from "sonner";
import {
  toggleUserActiveStatusAction,
  updateUserPlatformRoleAction,
} from "@/actions/platform-admin";
import { PLATFORM_ROLE_META } from "@/lib/platform/permissions";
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
import { Search, ShieldCheck, UserCheck, UserX } from "lucide-react";

export interface AdminUserRow {
  id: string;
  name: string | null;
  email: string;
  platformRole: PlatformRole;
  isActive: boolean;
  createdAtIso: string;
  membershipCount: number;
}

interface AdminUsersClientProps {
  users: AdminUserRow[];
  currentActorId: string;
  canManageRoles: boolean;
  canManageStatus: boolean;
}

const ALL_ROLES: PlatformRole[] = [
  PlatformRole.USER,
  PlatformRole.CONTENT_EDITOR,
  PlatformRole.MODERATOR,
  PlatformRole.PLATFORM_ADMIN,
  PlatformRole.SUPERADMIN,
];

export function AdminUsersClient({
  users,
  currentActorId,
  canManageRoles,
  canManageStatus,
}: AdminUsersClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<string>("ALL");

  const [roleModal, setRoleModal] = useState<{
    user: AdminUserRow;
    nextRole: PlatformRole;
  } | null>(null);
  const [statusModal, setStatusModal] = useState<{
    user: AdminUserRow;
    nextIsActive: boolean;
  } | null>(null);
  const [reason, setReason] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== "ALL" && u.platformRole !== roleFilter) return false;
      if (!q) return true;
      return (
        (u.name || "").toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.id.toLowerCase().includes(q)
      );
    });
  }, [users, query, roleFilter]);

  function handleRoleSubmit() {
    if (!roleModal) return;
    if (reason.trim().length < 5) {
      toast.error("Alasan perubahan peran wajib minimal 5 karakter.");
      return;
    }

    startTransition(async () => {
      try {
        await updateUserPlatformRoleAction({
          targetUserId: roleModal.user.id,
          nextRole: roleModal.nextRole,
          reason: reason.trim(),
        });
        toast.success(`Peran ${roleModal.user.email} diperbarui ke ${roleModal.nextRole}.`);
        setRoleModal(null);
        setReason("");
        router.refresh();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Gagal memperbarui peran.");
      }
    });
  }

  function handleStatusSubmit() {
    if (!statusModal) return;
    if (reason.trim().length < 5) {
      toast.error("Alasan perubahan status akun wajib minimal 5 karakter.");
      return;
    }

    startTransition(async () => {
      try {
        await toggleUserActiveStatusAction({
          targetUserId: statusModal.user.id,
          nextIsActive: statusModal.nextIsActive,
          reason: reason.trim(),
        });
        toast.success(
          statusModal.nextIsActive
            ? `Akun ${statusModal.user.email} diaktifkan kembali.`
            : `Akun ${statusModal.user.email} dinonaktifkan.`
        );
        setStatusModal(null);
        setReason("");
        router.refresh();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Gagal mengubah status akun.");
      }
    });
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold">Filter &amp; Pencarian Pengguna</CardTitle>
          <CardDescription className="text-xs">
            Sesuai kebijakan privasi Orbit, account impersonation tidak disediakan — seluruh
            pengelolaan akun hanya mengubah peran/status dengan audit log wajib.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari nama, email, atau ID pengguna..."
              className="pl-9 h-9 text-xs"
            />
          </div>
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            aria-label="Filter peran platform"
            className="h-9 rounded-md border bg-background px-3 text-xs"
          >
            <option value="ALL">Semua Peran ({users.length})</option>
            {ALL_ROLES.map((r) => (
              <option key={r} value={r}>
                {PLATFORM_ROLE_META[r].label}
              </option>
            ))}
          </select>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="border-b bg-muted/40 text-left text-[11px] text-muted-foreground">
              <tr>
                <th className="py-3 px-4 font-semibold">Pengguna</th>
                <th className="py-3 px-4 font-semibold">Peran Platform</th>
                <th className="py-3 px-4 font-semibold">Ruang</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold text-right">Aksi Terkendali</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-muted-foreground">
                    Tidak ada pengguna yang cocok dengan filter.
                  </td>
                </tr>
              ) : (
                filtered.map((user) => {
                  const isSelf = user.id === currentActorId;
                  const meta = PLATFORM_ROLE_META[user.platformRole];
                  return (
                    <tr key={user.id} className="hover:bg-muted/20">
                      <td className="py-3 px-4">
                        <div className="font-medium text-foreground flex items-center gap-1.5">
                          <span>{user.name || "Tanpa Nama"}</span>
                          {isSelf && (
                            <Badge variant="secondary" className="text-[10px]">
                              Anda
                            </Badge>
                          )}
                        </div>
                        <div className="text-[11px] text-muted-foreground font-mono">
                          {user.email}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <Badge variant="outline" className={`text-[10px] ${meta.badgeClass}`}>
                          {meta.label}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 text-muted-foreground">
                        {user.membershipCount} ruang
                      </td>
                      <td className="py-3 px-4">
                        <Badge
                          variant={user.isActive ? "secondary" : "destructive"}
                          className="text-[10px]"
                        >
                          {user.isActive ? "Aktif" : "Nonaktif"}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-2">
                          {canManageRoles && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={isSelf || isPending}
                              className="h-7 text-[11px] gap-1"
                              onClick={() => {
                                setReason("");
                                setRoleModal({ user, nextRole: user.platformRole });
                              }}
                            >
                              <ShieldCheck className="h-3.5 w-3.5" />
                              Ubah Peran
                            </Button>
                          )}
                          {canManageStatus && (
                            <Button
                              size="sm"
                              variant={user.isActive ? "destructive" : "outline"}
                              disabled={isSelf || isPending}
                              className="h-7 text-[11px] gap-1"
                              onClick={() => {
                                setReason("");
                                setStatusModal({ user, nextIsActive: !user.isActive });
                              }}
                            >
                              {user.isActive ? (
                                <>
                                  <UserX className="h-3.5 w-3.5" />
                                  Suspend
                                </>
                              ) : (
                                <>
                                  <UserCheck className="h-3.5 w-3.5" />
                                  Aktifkan
                                </>
                              )}
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Role Modal */}
      <Dialog open={Boolean(roleModal)} onOpenChange={(open) => !open && setRoleModal(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base">Ubah Peran Platform</DialogTitle>
            <DialogDescription className="text-xs">
              Target: <span className="font-mono">{roleModal?.user.email}</span>. Perubahan peran
              staff dicatat permanen di Platform Audit Log.
            </DialogDescription>
          </DialogHeader>
          {roleModal && (
            <div className="space-y-4 py-2">
              <div className="space-y-1.5">
                <Label className="text-xs">Peran Baru</Label>
                <select
                  value={roleModal.nextRole}
                  onChange={(e) =>
                    setRoleModal({
                      ...roleModal,
                      nextRole: e.target.value as PlatformRole,
                    })
                  }
                  className="w-full h-9 rounded-md border bg-background px-3 text-xs"
                >
                  {ALL_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {PLATFORM_ROLE_META[r].label} — {PLATFORM_ROLE_META[r].description}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Alasan Administratif (Wajib, min. 5 karakter)</Label>
                <Textarea
                  rows={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Contoh: Penugasan moderator konten untuk tim operasional semester genap."
                  className="text-xs"
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setRoleModal(null)}>
              Batal
            </Button>
            <Button size="sm" disabled={isPending} onClick={handleRoleSubmit}>
              {isPending ? "Menyimpan..." : "Konfirmasi Perubahan"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Status Modal */}
      <Dialog open={Boolean(statusModal)} onOpenChange={(open) => !open && setStatusModal(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base">
              {statusModal?.nextIsActive ? "Aktifkan Kembali Akun" : "Nonaktifkan (Suspend) Akun"}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Target: <span className="font-mono">{statusModal?.user.email}</span>. Tindakan ini
              tercatat pada Platform Audit Log.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label className="text-xs">Alasan Tindakan (Wajib, min. 5 karakter)</Label>
            <Textarea
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Tuliskan alasan penonaktifan atau pemulihan akun secara jelas..."
              className="text-xs"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setStatusModal(null)}>
              Batal
            </Button>
            <Button
              size="sm"
              variant={statusModal?.nextIsActive ? "default" : "destructive"}
              disabled={isPending}
              onClick={handleStatusSubmit}
            >
              {isPending ? "Memproses..." : "Konfirmasi"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
