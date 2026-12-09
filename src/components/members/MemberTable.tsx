"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { removeMemberAction, updateMemberRoleAction } from "@/actions/members";
import { WorkspaceContext } from "@/lib/auth/session";
import { canChangeMemberRole, canRemoveWorkspaceMember } from "@/lib/auth/rbac";
import { getWorkspaceRoleMeta } from "@/lib/workspace-labels";
import { formatDateIndo } from "@/lib/date";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { StudyShareMode, WorkspaceRole } from "@prisma/client";
import { Loader2, Search, Shield, Trash2 } from "lucide-react";
import { toast } from "sonner";

export interface WorkspaceMemberItem {
  profileId: string;
  name: string | null;
  avatarUrl: string | null;
  isActive: boolean;
  role: WorkspaceRole;
  studyShareMode: StudyShareMode;
  joinedAt: Date | string;
}

interface MemberTableProps {
  context: WorkspaceContext;
  members: WorkspaceMemberItem[];
}

export function MemberTable({ context, members }: MemberTableProps) {
  const router = useRouter();
  const [search, setSearch] = React.useState("");
  const [roleFilter, setRoleFilter] = React.useState<string>("all");

  const [roleTarget, setRoleTarget] = React.useState<WorkspaceMemberItem | null>(null);
  const [nextRole, setNextRole] = React.useState<WorkspaceRole>(WorkspaceRole.MEMBER);
  const [busyId, setBusyId] = React.useState<string | null>(null);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return members.filter((m) => {
      if (roleFilter !== "all" && m.role !== roleFilter) return false;
      if (q && !(m.name || "anggota").toLowerCase().includes(q)) return false;
      return true;
    });
  }, [members, search, roleFilter]);

  const handleOpenRoleDialog = (member: WorkspaceMemberItem) => {
    setRoleTarget(member);
    setNextRole(member.role === WorkspaceRole.OWNER ? WorkspaceRole.ADMIN : member.role);
  };

  const handleSaveRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roleTarget) return;
    setBusyId(roleTarget.profileId);
    try {
      await updateMemberRoleAction(context.workspace.id, roleTarget.profileId, nextRole);
      toast.success(`Peran ${roleTarget.name || "anggota"} diperbarui menjadi ${nextRole}.`);
      setRoleTarget(null);
      router.refresh();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Gagal memperbarui peran.");
    } finally {
      setBusyId(null);
    }
  };

  const handleRemoveMember = async (member: WorkspaceMemberItem) => {
    if (
      !confirm(
        `Keluarkan ${member.name || "anggota ini"} dari ruang "${context.workspace.name}"? Konten materi dan tugas buatannya tetap dipertahankan.`
      )
    ) {
      return;
    }
    setBusyId(member.profileId);
    try {
      const res = await removeMemberAction(context.workspace.id, member.profileId);
      toast.success(res.message || "Anggota dikeluarkan dari ruang.");
      router.refresh();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Gagal mengeluarkan anggota.");
    } finally {
      setBusyId(null);
    }
  };

  const assignableRoles =
    context.role === WorkspaceRole.OWNER
      ? [WorkspaceRole.ADMIN, WorkspaceRole.PJ, WorkspaceRole.MEMBER]
      : [WorkspaceRole.PJ, WorkspaceRole.MEMBER];

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row gap-2 sm:items-center justify-between">
        <div className="relative flex-1 max-w-sm">
          <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-2.5" />
          <Input
            placeholder="Cari nama anggota..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-8 pl-8 text-xs"
          />
        </div>
        <Select value={roleFilter} onValueChange={(v) => v && setRoleFilter(v)}>
          <SelectTrigger className="h-8 text-xs w-44">
            <SelectValue placeholder="Filter peran" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all" className="text-xs">Semua Peran ({members.length})</SelectItem>
            <SelectItem value={WorkspaceRole.OWNER} className="text-xs">OWNER</SelectItem>
            <SelectItem value={WorkspaceRole.ADMIN} className="text-xs">ADMIN</SelectItem>
            <SelectItem value={WorkspaceRole.PJ} className="text-xs">PJ</SelectItem>
            <SelectItem value={WorkspaceRole.MEMBER} className="text-xs">MEMBER</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="rounded-lg border bg-card overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="text-xs">
              <TableHead>Anggota</TableHead>
              <TableHead>Peran Ruang</TableHead>
              <TableHead>Privasi Belajar</TableHead>
              <TableHead>Bergabung</TableHead>
              <TableHead className="text-right">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="text-center py-8 text-xs text-muted-foreground">
                  Tidak ada anggota ditemukan.
                </TableCell>
              </TableRow>
            ) : (
              filtered.map((m) => {
                const roleMeta = getWorkspaceRoleMeta(m.role);
                const isSelf = m.profileId === context.user.id;
                const allowRoleChange =
                  !isSelf &&
                  m.role !== WorkspaceRole.OWNER &&
                  (context.role === WorkspaceRole.OWNER ||
                    (m.role !== WorkspaceRole.ADMIN &&
                      canChangeMemberRole(context, m.profileId, m.role, WorkspaceRole.PJ)));
                const allowRemove = canRemoveWorkspaceMember(context, m.profileId, m.role);

                return (
                  <TableRow key={m.profileId} className="text-xs">
                    <TableCell>
                      <div className="flex items-center gap-2.5">
                        <Avatar className="h-7 w-7 border text-[10px]">
                          <AvatarImage src={m.avatarUrl || undefined} />
                          <AvatarFallback>
                            {(m.name || "AG").slice(0, 2).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <div>
                          <div className="font-medium flex items-center gap-1.5">
                            {m.name || "Anggota"}
                            {isSelf && (
                              <Badge variant="secondary" className="text-[9px] h-4 px-1">
                                Anda
                              </Badge>
                            )}
                          </div>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className={`text-[10px] ${roleMeta.badgeClass}`}>
                        {roleMeta.label}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="text-[10px] font-mono">
                        {m.studyShareMode}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {formatDateIndo(m.joinedAt)}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {allowRoleChange && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-7 text-[11px] gap-1"
                            disabled={busyId === m.profileId}
                            onClick={() => handleOpenRoleDialog(m)}
                          >
                            <Shield className="h-3 w-3" />
                            Ubah Peran
                          </Button>
                        )}
                        {allowRemove && (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="h-7 text-[11px] text-red-600 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/30 gap-1"
                            disabled={busyId === m.profileId}
                            onClick={() => handleRemoveMember(m)}
                          >
                            {busyId === m.profileId ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <Trash2 className="h-3 w-3" />
                            )}
                            Keluarkan
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>

      <Dialog open={Boolean(roleTarget)} onOpenChange={(o) => !o && setRoleTarget(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-sm font-semibold">Ubah Peran Anggota</DialogTitle>
            <DialogDescription className="text-xs">
              Ubah peran {roleTarget?.name || "anggota"} di ruang {context.workspace.name}.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveRole} className="space-y-4">
            <div className="space-y-1.5">
              <Label className="text-xs">Peran Baru</Label>
              <Select value={nextRole} onValueChange={(v) => v && setNextRole(v as WorkspaceRole)}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {assignableRoles.map((r) => (
                    <SelectItem key={r} value={r} className="text-xs">
                      {r}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="text-xs"
                onClick={() => setRoleTarget(null)}
              >
                Batal
              </Button>
              <Button type="submit" size="sm" className="text-xs" disabled={busyId !== null}>
                Simpan Peran
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
