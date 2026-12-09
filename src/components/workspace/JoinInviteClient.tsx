"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { WorkspaceRole, WorkspaceType } from "@prisma/client";
import { acceptInviteTokenAction } from "@/actions/invites";
import { getWorkspaceRoleMeta, getWorkspaceTypeLabels } from "@/lib/workspace-labels";
import { Button } from "@/components/ui/button";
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
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  FolderKanban,
  Loader2,
  LogIn,
  ShieldCheck,
  UserPlus,
} from "lucide-react";
import { toast } from "sonner";

interface JoinInviteClientProps {
  rawToken: string;
  isLoggedIn: boolean;
  alreadyMember: boolean;
  status: "VALID" | "INVALID" | "EXPIRED" | "REVOKED" | "MAX_USES" | "ARCHIVED" | "FULL";
  errorMessage?: string;
  workspace?: {
    name: string;
    slug: string;
    type: WorkspaceType;
    description: string | null;
    defaultRole: WorkspaceRole;
  } | null;
}

export function JoinInviteClient({
  rawToken,
  isLoggedIn,
  alreadyMember,
  status,
  errorMessage,
  workspace,
}: JoinInviteClientProps) {
  const router = useRouter();
  const [joining, setJoining] = React.useState(false);

  const handleAccept = async () => {
    setJoining(true);
    try {
      const res = await acceptInviteTokenAction(rawToken);
      toast.success(
        res.alreadyMember
          ? `Anda sudah menjadi anggota "${res.workspaceName}".`
          : `Berhasil bergabung ke ruang "${res.workspaceName}"!`
      );
      router.push(`/w/${res.workspaceSlug}`);
      router.refresh();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Gagal bergabung ke ruang belajar.");
    } finally {
      setJoining(false);
    }
  };

  if (!workspace || status !== "VALID") {
    return (
      <Card className="shadow-sm border">
        <CardHeader className="text-center space-y-2 pb-3">
          <div className="mx-auto h-11 w-11 rounded-full bg-red-500/10 text-red-600 dark:text-red-400 flex items-center justify-center">
            <AlertCircle className="h-5 w-5" />
          </div>
          <CardTitle className="text-lg font-bold">Undangan Tidak Dapat Diproses</CardTitle>
          <CardDescription className="text-xs leading-relaxed">
            {errorMessage || "Tautan undangan tidak valid, sudah kedaluwarsa, atau telah dicabut."}
          </CardDescription>
        </CardHeader>
        <CardFooter className="flex flex-col sm:flex-row gap-2 justify-center">
          <Link href={isLoggedIn ? "/app" : "/login"} className="w-full sm:w-auto">
            <Button variant="outline" className="w-full sm:w-auto h-9 text-xs">
              {isLoggedIn ? "Kembali ke Area Pribadi" : "Masuk ke Orbit"}
            </Button>
          </Link>
        </CardFooter>
      </Card>
    );
  }

  const typeMeta = getWorkspaceTypeLabels(workspace.type);
  const roleMeta = getWorkspaceRoleMeta(workspace.defaultRole);
  const nextPath = `/join/${encodeURIComponent(rawToken)}`;

  return (
    <Card className="shadow-sm border">
      <CardHeader className="space-y-3 pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Badge variant="outline" className={`text-[10px] ${typeMeta.badgeClass}`}>
            {typeMeta.typeLabel}
          </Badge>
          <Badge variant="outline" className={`text-[10px] ${roleMeta.badgeClass}`}>
            Peran Awal: {roleMeta.label}
          </Badge>
        </div>
        <div className="flex items-start gap-3">
          <div className="h-10 w-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <FolderKanban className="h-5 w-5" />
          </div>
          <div>
            <CardTitle className="text-lg font-bold tracking-tight">
              Undangan ke {workspace.name}
            </CardTitle>
            {workspace.description && (
              <CardDescription className="text-xs mt-1 leading-relaxed">
                {workspace.description}
              </CardDescription>
            )}
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-3 text-xs">
        <div className="rounded-lg border bg-muted/30 p-3 space-y-1.5 text-[11px] text-muted-foreground">
          <p className="font-semibold text-foreground flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
            Privasi Belajar Terlindungi Secara Default
          </p>
          <p className="leading-relaxed">
            Setelah bergabung, mode berbagi statistik belajar Anda (<span className="font-mono">StudyShareMode</span>) otomatis disetel <strong>HIDDEN</strong>. Pengurus ruang tidak dapat melihat riwayat fokus maupun catatan pribadi Anda kecuali Anda mengaktifkannya sendiri.
          </p>
        </div>
      </CardContent>

      <CardFooter className="flex flex-col gap-2 pt-2">
        {alreadyMember ? (
          <Link href={`/w/${workspace.slug}`} className="w-full">
            <Button className="w-full h-9 text-xs gap-1.5">
              <CheckCircle2 className="h-4 w-4" />
              Sudah Tergabung — Buka Ruang Belajar
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </Link>
        ) : isLoggedIn ? (
          <Button
            type="button"
            disabled={joining}
            onClick={handleAccept}
            className="w-full h-9 text-xs font-medium gap-1.5"
          >
            {joining ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <UserPlus className="h-3.5 w-3.5" />
            )}
            {joining ? "Memproses Keanggotaan..." : "Gabung ke Ruang Sekarang"}
          </Button>
        ) : (
          <div className="w-full space-y-2">
            <Link href={`/login?next=${encodeURIComponent(nextPath)}`} className="block w-full">
              <Button className="w-full h-9 text-xs font-medium gap-1.5">
                <LogIn className="h-3.5 w-3.5" />
                Masuk untuk Menerima Undangan
              </Button>
            </Link>
            <Link href={`/register?next=${encodeURIComponent(nextPath)}`} className="block w-full">
              <Button variant="outline" className="w-full h-9 text-xs font-medium gap-1.5">
                <UserPlus className="h-3.5 w-3.5" />
                Belum Punya Akun? Daftar Gratis
              </Button>
            </Link>
          </div>
        )}
      </CardFooter>
    </Card>
  );
}
