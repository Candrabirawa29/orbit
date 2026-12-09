import Link from "next/link";
import { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth/session";
import { getWorkspaceRoleMeta, getWorkspaceTypeLabels } from "@/lib/workspace-labels";
import { CreateWorkspaceDialog } from "@/components/layout/CreateWorkspaceDialog";
import { JoinWorkspaceByCodeDialog } from "@/components/layout/JoinWorkspaceByCodeDialog";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatWib } from "@/lib/datetime";
import {
  ArrowRight,
  BarChart2,
  BookA,
  CheckSquare,
  FolderKanban,
  Layers,
  Lock,
  Globe,
  Timer,
  Wind,
} from "lucide-react";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Area Belajar Pribadi",
  description: "Pusat alat produktivitas belajar mandiri dan akses ke semua ruang kolaborasi Anda di Orbit.",
};

const PERSONAL_TOOLS = [
  {
    href: "/app/focus",
    title: "Ruang Fokus",
    desc: "Pomodoro & Stopwatch terstruktur dengan catatan sesi pribadi.",
    icon: Timer,
  },
  {
    href: "/app/breathing",
    title: "Box Breathing",
    desc: "Latihan regulasi napas 4 fase sebelum atau di sela belajar.",
    icon: Wind,
  },
  {
    href: "/app/routines",
    title: "Life Systems",
    desc: "Adopsi dan pantau kebiasaan harian serta simulasi jadwal.",
    icon: Layers,
  },
  {
    href: "/app/knowledge",
    title: "Knowledge & Kamus",
    desc: "Catatan Markdown/Tiptap terstruktur & flashcard Leitner.",
    icon: BookA,
  },
  {
    href: "/app/analytics",
    title: "Analitik & AI Coach",
    desc: "Statistik fokus pribadi, heatmap, dan mentor belajar AI.",
    icon: BarChart2,
  },
];

export default async function PersonalHomePage() {
  const session = await requireUser();
  const userId = session.user!.id;
  const userWorkspaceIds = session.workspaces.map((w) => w.id);

  const upcomingTasks =
    userWorkspaceIds.length > 0
      ? await prisma.task.findMany({
          where: {
            workspaceId: { in: userWorkspaceIds },
            deletedAt: null,
            OR: [
              { targetType: "ALL" },
              { assignments: { some: { profileId: userId } } },
            ],
            progresses: {
              none: {
                profileId: userId,
                status: "DONE",
              },
            },
          },
          select: {
            id: true,
            title: true,
            priority: true,
            deadline: true,
            workspace: { select: { name: true, slug: true } },
            course: { select: { name: true } },
          },
          orderBy: [{ deadline: "asc" }, { createdAt: "desc" }],
          take: 6,
        })
      : [];

  return (
    <div className="space-y-8 max-w-6xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b pb-5">
        <div>
          <h1 className="text-xl font-bold tracking-tight">
            Halo, {session.profile?.name || session.user?.email.split("@")[0]}
          </h1>
          <p className="text-xs text-muted-foreground mt-1">
            Area Pribadi Orbit — semua alat belajar mandiri tetap dapat dipakai meskipun Anda memiliki 0 ruang kolaborasi.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <JoinWorkspaceByCodeDialog />
          <CreateWorkspaceDialog />
        </div>
      </div>

      {/* 5 Alat Belajar Pribadi */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold tracking-tight">Alat Belajar Pribadi</h2>
          <Link
            href="/app/settings"
            className="text-xs text-muted-foreground hover:text-foreground underline underline-offset-4"
          >
            Pengaturan & Privasi
          </Link>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {PERSONAL_TOOLS.map((tool) => {
            const Icon = tool.icon;
            return (
              <Link key={tool.href} href={tool.href} className="group block">
                <Card className="h-full transition-colors hover:border-primary/40 hover:bg-muted/20">
                  <CardHeader className="p-4 pb-2 space-y-2">
                    <div className="h-8 w-8 rounded-md bg-primary/10 text-primary flex items-center justify-center">
                      <Icon className="h-4 w-4" />
                    </div>
                    <CardTitle className="text-xs font-semibold flex items-center justify-between">
                      {tool.title}
                      <ArrowRight className="h-3.5 w-3.5 text-muted-foreground group-hover:translate-x-0.5 transition-transform" />
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="p-4 pt-0">
                    <CardDescription className="text-[11px] leading-relaxed">
                      {tool.desc}
                    </CardDescription>
                  </CardContent>
                </Card>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Ruang Belajar yang Diikuti */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold tracking-tight flex items-center gap-2">
            <FolderKanban className="h-4 w-4 text-primary" />
            Ruang Kolaborasi Anda ({session.workspaces.length})
          </h2>
        </div>

        {session.workspaces.length === 0 ? (
          <Card className="border-dashed bg-muted/10">
            <CardContent className="py-8 flex flex-col items-center text-center space-y-3">
              <FolderKanban className="h-8 w-8 text-muted-foreground/70" />
              <div className="space-y-1 max-w-md">
                <p className="text-sm font-medium">Anda belum tergabung ke ruang belajar mana pun</p>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Tidak masalah — Anda bisa langsung memakai Ruang Fokus, Box Breathing, Rutinitas, Knowledge Space, dan AI Coach tanpa ruang kolaborasi, atau buat ruang baru untuk kelompok belajar Anda.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <JoinWorkspaceByCodeDialog triggerLabel="Gabung dengan Kode" />
                <CreateWorkspaceDialog triggerLabel="Buat Ruang Pertama" />
              </div>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {session.workspaces.map((ws) => {
              const typeLabels = getWorkspaceTypeLabels(ws.type);
              const roleMeta = getWorkspaceRoleMeta(ws.role);
              return (
                <Link key={ws.id} href={`/w/${ws.slug}`} className="group block">
                  <Card className="h-full transition-colors hover:border-primary/40 hover:bg-muted/20">
                    <CardHeader className="p-4 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant="outline" className={`text-[10px] ${typeLabels.badgeClass}`}>
                          {typeLabels.typeLabel}
                        </Badge>
                        <div className="flex items-center gap-1.5">
                          {ws.isPublic ? (
                            <Globe className="h-3.5 w-3.5 text-emerald-600" aria-label="Publik" />
                          ) : (
                            <Lock className="h-3.5 w-3.5 text-muted-foreground" aria-label="Privat" />
                          )}
                          <Badge variant="outline" className={`text-[10px] ${roleMeta.badgeClass}`}>
                            {roleMeta.label}
                          </Badge>
                        </div>
                      </div>
                      <CardTitle className="text-sm font-semibold group-hover:underline">
                        {ws.name}
                      </CardTitle>
                      <CardDescription className="text-[11px] font-mono">
                        /w/{ws.slug}
                      </CardDescription>
                    </CardHeader>
                  </Card>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {/* Tugas Mendatang Lintas Ruang */}
      {session.workspaces.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold tracking-tight flex items-center gap-2">
              <CheckSquare className="h-4 w-4 text-primary" />
              Tugas Mendatang Lintas Ruang
            </h2>
            <Link href="/app/tasks">
              <Button variant="ghost" size="sm" className="h-7 text-xs gap-1">
                Semua Tugas <ArrowRight className="h-3 w-3" />
              </Button>
            </Link>
          </div>
          {upcomingTasks.length === 0 ? (
            <Card>
              <CardContent className="py-6 text-center text-xs text-muted-foreground">
                Tidak ada tugas aktif yang tertunda di ruang belajar Anda.
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardContent className="p-0 divide-y text-xs">
                {upcomingTasks.map((t) => (
                  <Link
                    key={t.id}
                    href={`/w/${t.workspace.slug}/tasks`}
                    className="flex items-center justify-between gap-3 p-3.5 hover:bg-muted/30 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="font-medium truncate">{t.title}</p>
                      <p className="text-[11px] text-muted-foreground truncate mt-0.5">
                        {t.workspace.name} • {t.course?.name || "Umum"}
                      </p>
                    </div>
                    <div className="shrink-0 text-right space-y-0.5">
                      <Badge variant="outline" className="text-[10px]">
                        {t.priority}
                      </Badge>
                      {t.deadline && (
                        <p className="text-[10px] text-muted-foreground">
                          {formatWib(t.deadline, "date-short")}
                        </p>
                      )}
                    </div>
                  </Link>
                ))}
              </CardContent>
            </Card>
          )}
        </section>
      )}
    </div>
  );
}
