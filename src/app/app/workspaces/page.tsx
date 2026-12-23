import Link from "next/link";
import { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { getWorkspaceRoleMeta, getWorkspaceTypeLabels } from "@/lib/workspace-labels";
import {
  getWorkspaceTypePreset,
  splitActiveAndArchivedWorkspaces,
} from "@/lib/workspace-modules";
import { CreateWorkspaceDialog } from "@/components/layout/CreateWorkspaceDialog";
import { JoinWorkspaceByCodeDialog } from "@/components/layout/JoinWorkspaceByCodeDialog";
import { WorkspaceMemberMenu } from "@/components/workspace/WorkspaceMemberMenu";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Archive, ArrowRight, FolderKanban, Globe, Lock } from "lucide-react";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Ruang Kolaborasi",
  description: "Kelola kelas aktif, kelompok belajar, komunitas, serta arsip ruang masa lalu Anda.",
};

export default async function WorkspacesHubPage() {
  const session = await requireUser();
  const { active: activeWorkspaces, archived: archivedWorkspaces } =
    splitActiveAndArchivedWorkspaces(session.workspaces);

  return (
    <div className="space-y-7">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-border/70 pb-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Ruang Kolaborasi
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Akses ruang belajar aktif sesuai tipenya, atau buka kembali materi dari kelas yang telah diarsipkan.
          </p>
        </div>
        <div className="flex flex-wrap shrink-0 items-center gap-2">
          <JoinWorkspaceByCodeDialog triggerClassName="h-9 text-xs gap-1.5" />
          <CreateWorkspaceDialog triggerClassName="h-9 text-xs gap-1.5" />
        </div>
      </div>

      {/* Ruang Aktif */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold tracking-tight text-foreground">
            Ruang Aktif ({activeWorkspaces.length})
          </h2>
        </div>

        {activeWorkspaces.length === 0 ? (
          <Card className="border-dashed bg-card/60">
            <CardContent className="py-10 flex flex-col items-center text-center space-y-3">
              <div className="h-10 w-10 rounded-xl bg-muted text-muted-foreground flex items-center justify-center">
                <FolderKanban className="h-5 w-5" />
              </div>
              <div className="space-y-1 max-w-md">
                <p className="text-sm font-semibold">Belum ada ruang aktif</p>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Buat ruang baru (Kelas, Kelompok Belajar, Asrama, atau Komunitas) atau gabung
                  menggunakan kode undangan dari pengurus ruang.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <JoinWorkspaceByCodeDialog triggerLabel="Gabung via Kode" />
                <CreateWorkspaceDialog triggerLabel="Buat Ruang Pertama" />
              </div>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {activeWorkspaces.map((ws) => {
              const typeLabels = getWorkspaceTypeLabels(ws.type);
              const roleMeta = getWorkspaceRoleMeta(ws.role);
              const preset = getWorkspaceTypePreset(ws.type);

              return (
                <Card
                  key={ws.id}
                  className="group h-full border-border/80 shadow-xs transition-all duration-150 hover:border-foreground/30 hover:shadow-sm"
                >
                  <CardHeader className="p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="outline" className={`text-[10px] ${typeLabels.badgeClass}`}>
                        {typeLabels.typeLabel}
                      </Badge>
                      <div className="flex items-center gap-1.5">
                        {ws.isPublic ? (
                          <Globe className="h-3.5 w-3.5 text-emerald-600" aria-label="Publik" />
                        ) : (
                          <Lock
                            className="h-3.5 w-3.5 text-muted-foreground"
                            aria-label="Privat"
                          />
                        )}
                        <Badge variant="outline" className={`text-[10px] ${roleMeta.badgeClass}`}>
                          {roleMeta.label}
                        </Badge>
                        <WorkspaceMemberMenu
                          workspaceId={ws.id}
                          workspaceName={ws.name}
                          role={ws.role}
                          isGloballyArchived={Boolean(ws.archivedAt)}
                          isArchivedForSelf={Boolean(ws.archivedByMemberAt)}
                          triggerClassName="h-7 w-7"
                        />
                      </div>
                    </div>
                    <Link href={`/w/${ws.slug}`} className="block space-y-1.5">
                      <CardTitle className="text-sm font-semibold flex items-center justify-between gap-2 text-foreground">
                        <span className="truncate">{ws.name}</span>
                        <ArrowRight className="h-3.5 w-3.5 text-muted-foreground shrink-0 group-hover:translate-x-0.5 group-hover:text-foreground transition-all" />
                      </CardTitle>
                      <CardDescription className="text-[11px] leading-relaxed line-clamp-2">
                        {preset.summary}
                      </CardDescription>
                    </Link>
                  </CardHeader>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      {/* Arsip Ruang (Baca-Saja) */}
      {archivedWorkspaces.length > 0 && (
        <section className="space-y-3 pt-2 border-t border-border/60">
          <div className="space-y-0.5">
            <h2 className="text-sm font-semibold tracking-tight text-foreground flex items-center gap-2">
              <Archive className="h-4 w-4 text-muted-foreground" />
              Arsip Ruang ({archivedWorkspaces.length})
            </h2>
            <p className="text-xs text-muted-foreground">
              Kelas atau kelompok belajar yang telah selesai. Seluruh materi dan mata kuliahnya tetap bisa dibuka kembali kapan saja.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {archivedWorkspaces.map((ws) => {
              const typeLabels = getWorkspaceTypeLabels(ws.type);
              const isSelfOnly = !ws.archivedAt && Boolean(ws.archivedByMemberAt);
              return (
                <Card
                  key={ws.id}
                  className="group h-full border-border/80 bg-muted/20 transition-all duration-150 hover:border-foreground/30 hover:bg-card"
                >
                  <CardHeader className="p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="outline" className="text-[10px] text-muted-foreground">
                        {typeLabels.typeLabel}
                      </Badge>
                      <div className="flex items-center gap-1.5">
                        <Badge
                          variant="outline"
                          className="text-[10px] border-amber-300/80 text-amber-700 dark:border-amber-800 dark:text-amber-300 gap-1"
                        >
                          <Archive className="h-2.5 w-2.5" />
                          {isSelfOnly ? "Arsip Pribadi" : "Arsip Ruang"}
                        </Badge>
                        <WorkspaceMemberMenu
                          workspaceId={ws.id}
                          workspaceName={ws.name}
                          role={ws.role}
                          isGloballyArchived={Boolean(ws.archivedAt)}
                          isArchivedForSelf={Boolean(ws.archivedByMemberAt)}
                          triggerClassName="h-7 w-7"
                        />
                      </div>
                    </div>
                    <Link href={`/w/${ws.slug}/materials`} className="block space-y-1.5">
                      <CardTitle className="text-sm font-semibold flex items-center justify-between gap-2 text-foreground">
                        <span className="truncate">{ws.name}</span>
                        <ArrowRight className="h-3.5 w-3.5 text-muted-foreground shrink-0 group-hover:translate-x-0.5 group-hover:text-foreground transition-all" />
                      </CardTitle>
                      <CardDescription className="text-[11px]">
                        Buka kembali {typeLabels.courseLabelPlural.toLowerCase()} (baca-saja)
                      </CardDescription>
                    </Link>
                  </CardHeader>
                </Card>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
