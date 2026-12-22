import Link from "next/link";
import { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth/session";
import { getWorkspaceRoleMeta, getWorkspaceTypeLabels } from "@/lib/workspace-labels";
import {
  splitActiveAndArchivedWorkspaces,
  workspaceHasModule,
} from "@/lib/workspace-modules";
import { minutesToTimeString } from "@/lib/date";
import { getWibDayOfWeek } from "@/lib/datetime";
import { CreateWorkspaceDialog } from "@/components/layout/CreateWorkspaceDialog";
import { JoinWorkspaceByCodeDialog } from "@/components/layout/JoinWorkspaceByCodeDialog";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatWib } from "@/lib/datetime";
import { buildVisibleTasksForUserWhere } from "@/lib/tasks/personal-task-logic";
import {
  Archive,
  ArrowRight,
  BarChart2,
  BookA,
  Brain,
  Calendar,
  CheckSquare,
  Clock,
  FileText,
  FolderKanban,
  Layers,
  Lock,
  Globe,
  MapPin,
  MessageSquare,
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
    desc: "Pomodoro & Flowtime terstruktur dengan catatan sesi pribadi.",
    icon: Timer,
    iconBoxClass: "bg-indigo-500/12 text-indigo-600 dark:text-indigo-400 ring-1 ring-indigo-500/20",
    hoverBorderClass: "hover:border-indigo-500/40",
  },
  {
    href: "/app/breathing",
    title: "Box Breathing",
    desc: "Latihan regulasi napas 4 fase sebelum atau di sela belajar.",
    icon: Wind,
    iconBoxClass: "bg-sky-500/12 text-sky-600 dark:text-sky-400 ring-1 ring-sky-500/20",
    hoverBorderClass: "hover:border-sky-500/40",
  },
  {
    href: "/app/routines",
    title: "Life Systems",
    desc: "Adopsi dan pantau kebiasaan harian serta simulasi jadwal.",
    icon: Layers,
    iconBoxClass: "bg-amber-500/12 text-amber-600 dark:text-amber-400 ring-1 ring-amber-500/20",
    hoverBorderClass: "hover:border-amber-500/40",
  },
  {
    href: "/app/knowledge",
    title: "Ruang Pengetahuan",
    desc: "Catatan, konsep pengetahuan, Uji Catatan instan, & Active Recall (FSRS).",
    icon: BookA,
    iconBoxClass: "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 ring-1 ring-emerald-500/20",
    hoverBorderClass: "hover:border-emerald-500/40",
  },
  {
    href: "/app/analytics",
    title: "Analitik Belajar",
    desc: "Tren fokus pribadi, retensi FSRS, heatmap, dan refleksi mingguan.",
    icon: BarChart2,
    iconBoxClass: "bg-violet-500/12 text-violet-600 dark:text-violet-400 ring-1 ring-violet-500/20",
    hoverBorderClass: "hover:border-violet-500/40",
  },
  {
    href: "/app/coach",
    title: "AI Study Coach",
    desc: "Ruang diskusi belajar mandiri berbasis Mode Sokratik & catatan pribadi.",
    icon: MessageSquare,
    iconBoxClass: "bg-muted text-foreground ring-1 ring-border",
    hoverBorderClass: "hover:border-foreground/30",
  },
];

const PRIORITY_BADGE_CLASS: Record<string, string> = {
  HIGH: "border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400",
  MEDIUM: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400",
  LOW: "border-border bg-muted/60 text-muted-foreground",
};

export default async function PersonalHomePage() {
  const session = await requireUser();
  const userId = session.user!.id;
  const { active: activeWorkspaces, archived: archivedWorkspaces } =
    splitActiveAndArchivedWorkspaces(session.workspaces);
  const activeWorkspaceIds = activeWorkspaces.map((w) => w.id);
  const scheduleWorkspaceIds = activeWorkspaces
    .filter(
      (w) =>
        workspaceHasModule(w.type, "schedule", w.enabledModules) &&
        w.includeInSchedule !== false
    )
    .map((w) => w.id);
  const todayDow = getWibDayOfWeek();
  const now = new Date();

  const [upcomingTasks, totalDocsCount, dueRecallCount, todaySchedules] = await Promise.all([
    prisma.task.findMany({
      where: buildVisibleTasksForUserWhere(userId, activeWorkspaceIds, { onlyPending: true }),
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
    }),
    prisma.studyDocument.count({
      where: { ownerId: userId, deletedAt: null, archivedAt: null },
    }),
    prisma.glossaryTerm.count({
      where: {
        userId,
        archivedAt: null,
        OR: [{ nextReviewAt: null }, { nextReviewAt: { lte: now } }],
      },
    }),
    scheduleWorkspaceIds.length > 0
      ? prisma.courseSchedule.findMany({
          where: {
            dayOfWeek: todayDow,
            course: {
              workspaceId: { in: scheduleWorkspaceIds },
              kind: "REGULAR",
              archivedAt: null,
              deletedAt: null,
            },
          },
          select: {
            id: true,
            startMinute: true,
            endMinute: true,
            room: true,
            course: {
              select: {
                id: true,
                name: true,
                lecturer: true,
                workspace: { select: { name: true, slug: true } },
              },
            },
          },
          orderBy: { startMinute: "asc" },
        })
      : Promise.resolve([]),
  ]);

  return (
    <div className="space-y-7">
      {/* Editorial Greeting Header (Notion-clean, adapts to active theme preset) */}
      <div className="rounded-2xl border border-border/80 bg-card p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Halo, {session.profile?.name || session.user?.email.split("@")[0]}
            </h1>
            <p className="text-sm text-muted-foreground mt-0.5">
              Area Pribadi Orbit — semua alat belajar mandiri siap dipakai kapan saja, dengan atau tanpa ruang kolaborasi.
            </p>
          </div>
          <div className="flex flex-wrap shrink-0 items-center gap-2">
            <JoinWorkspaceByCodeDialog />
            <CreateWorkspaceDialog />
          </div>
        </div>

        {/* Inline Context Summary Strip (DESIGN.md — ringkas tanpa wall stat cards) */}
        <div className="flex flex-wrap items-center gap-2 border-t border-border/60 pt-3 text-xs">
          <Link
            href="/app/tasks"
            className="inline-flex items-center gap-1.5 rounded-lg border border-border/80 bg-background/80 px-2.5 py-1 text-muted-foreground transition hover:border-amber-500/40 hover:text-foreground"
          >
            <CheckSquare className="h-3.5 w-3.5 text-amber-500" />
            <span className="font-mono tabular-nums font-semibold text-foreground">
              {upcomingTasks.length}
            </span>
            <span>tugas aktif</span>
          </Link>

          <Link
            href="/app/knowledge"
            className="inline-flex items-center gap-1.5 rounded-lg border border-border/80 bg-background/80 px-2.5 py-1 text-muted-foreground transition hover:border-emerald-500/40 hover:text-foreground"
          >
            <FileText className="h-3.5 w-3.5 text-emerald-500" />
            <span className="font-mono tabular-nums font-semibold text-foreground">
              {totalDocsCount}
            </span>
            <span>catatan</span>
          </Link>

          <Link
            href="/app/knowledge"
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 transition ${
              dueRecallCount > 0
                ? "border-primary/30 bg-primary/8 text-primary hover:bg-primary/12"
                : "border-border/80 bg-background/80 text-muted-foreground hover:text-foreground"
            }`}
          >
            <Brain className="h-3.5 w-3.5" />
            <span className="font-mono tabular-nums font-semibold">
              {dueRecallCount}
            </span>
            <span>kartu FSRS jatuh tempo</span>
          </Link>
        </div>
      </div>

      {/* 5 Alat Belajar Pribadi dengan Semantic Domain Accents */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold tracking-tight text-foreground">
            Alat Belajar Pribadi
          </h2>
          <Link
            href="/app/settings"
            className="text-xs text-muted-foreground hover:text-primary transition-colors"
          >
            Pengaturan &amp; Privasi →
          </Link>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {PERSONAL_TOOLS.map((tool) => {
            const Icon = tool.icon;
            return (
              <Link key={tool.href} href={tool.href} className="group block">
                <Card
                  className={`h-full border-border/80 shadow-xs transition-all duration-150 hover:-translate-y-0.5 hover:shadow-sm ${tool.hoverBorderClass}`}
                >
                  <CardHeader className="p-4 pb-2 space-y-2.5">
                    <div
                      className={`h-9 w-9 rounded-xl flex items-center justify-center ${tool.iconBoxClass}`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <CardTitle className="text-xs font-semibold flex items-center justify-between text-foreground">
                      <span>{tool.title}</span>
                      <ArrowRight className="h-3.5 w-3.5 text-muted-foreground group-hover:text-foreground group-hover:translate-x-0.5 transition-all" />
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

      {/* Jadwal Hari Ini dari Ruang Tipe Kelas / Asrama Aktif */}
      {todaySchedules.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold tracking-tight flex items-center gap-2">
              <Calendar className="h-4 w-4 text-muted-foreground" />
              Jadwal Hari Ini ({todaySchedules.length})
            </h2>
          </div>
          <Card className="border-border/80 shadow-xs overflow-hidden">
            <CardContent className="p-0 divide-y divide-border/60 text-xs">
              {todaySchedules.map((item) => {
                const wsSlug = item.course.workspace?.slug;
                const href = wsSlug
                  ? `/w/${wsSlug}/materials/${item.course.id}`
                  : "/app/workspaces";
                return (
                  <Link
                    key={item.id}
                    href={href}
                    className="flex items-center justify-between gap-3 p-3.5 hover:bg-muted/40 transition-colors"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="font-semibold text-foreground truncate">{item.course.name}</p>
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-muted-foreground">
                        {item.course.workspace && <span>{item.course.workspace.name}</span>}
                        {item.room && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3 w-3" />
                            {item.room}
                          </span>
                        )}
                        {item.course.lecturer && (
                          <span className="truncate">{item.course.lecturer}</span>
                        )}
                      </div>
                    </div>
                    <div className="shrink-0 inline-flex items-center gap-1 font-mono tabular-nums text-[11px] font-medium text-foreground bg-muted px-2 py-1 rounded-md">
                      <Clock className="h-3 w-3 text-muted-foreground" />
                      {minutesToTimeString(item.startMinute)}–{minutesToTimeString(item.endMinute)}
                    </div>
                  </Link>
                );
              })}
            </CardContent>
          </Card>
        </section>
      )}

      {/* Ruang Belajar yang Diikuti */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold tracking-tight flex items-center gap-2">
            <FolderKanban className="h-4 w-4 text-primary" />
            Ruang Kolaborasi Aktif ({activeWorkspaces.length})
          </h2>
          <Link
            href="/app/workspaces"
            className="text-xs text-muted-foreground hover:text-foreground transition-colors"
          >
            Lihat semua →
          </Link>
        </div>

        {activeWorkspaces.length === 0 ? (
          <Card className="border-dashed bg-card/60">
            <CardContent className="py-8 flex flex-col items-center text-center space-y-3">
              <div className="h-10 w-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                <FolderKanban className="h-5 w-5" />
              </div>
              <div className="space-y-1 max-w-md">
                <p className="text-sm font-semibold">Anda belum tergabung ke ruang belajar aktif</p>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Tidak masalah — Anda bisa langsung memakai Ruang Fokus, Box Breathing, Rutinitas, Knowledge Space, dan AI Coach secara mandiri, atau buat ruang baru untuk kelompok belajar Anda.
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
            {activeWorkspaces.map((ws) => {
              const typeLabels = getWorkspaceTypeLabels(ws.type);
              const roleMeta = getWorkspaceRoleMeta(ws.role);
              return (
                <Link key={ws.id} href={`/w/${ws.slug}`} className="group block">
                  <Card className="h-full border-border/80 shadow-xs transition-all duration-150 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-sm">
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
                      <CardTitle className="text-sm font-semibold group-hover:text-primary transition-colors">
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

        {archivedWorkspaces.length > 0 && (
          <div className="pt-2 flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 text-muted-foreground font-medium">
              <Archive className="h-3.5 w-3.5" />
              Arsip Ruang:
            </span>
            {archivedWorkspaces.map((ws) => (
              <Link
                key={ws.id}
                href={`/w/${ws.slug}/materials`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border/80 bg-muted/30 px-2.5 py-1 text-muted-foreground hover:text-foreground hover:border-foreground/30 transition-colors"
              >
                <span className="truncate max-w-[180px]">{ws.name}</span>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Tugas Mendatang Lintas Ruang */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold tracking-tight flex items-center gap-2">
            <CheckSquare className="h-4 w-4 text-amber-500" />
            Tugas Mendatang (Pribadi &amp; Ruang)
          </h2>
          <Link href="/app/tasks">
            <Button variant="ghost" size="sm" className="h-7 text-xs gap-1">
              Kelola Tugas <ArrowRight className="h-3 w-3" />
            </Button>
          </Link>
        </div>
        {upcomingTasks.length === 0 ? (
          <Card className="border-dashed bg-card/60">
            <CardContent className="py-6 text-center text-xs text-muted-foreground">
              Belum ada tugas mendatang. Buat tugas pribadi di menu Tugas Saya kapan saja.
            </CardContent>
          </Card>
        ) : (
          <Card className="border-border/80 shadow-xs overflow-hidden">
            <CardContent className="p-0 divide-y divide-border/60 text-xs">
              {upcomingTasks.map((t) => (
                <Link
                  key={t.id}
                  href={t.workspace ? `/w/${t.workspace.slug}/tasks` : "/app/tasks"}
                  className="flex items-center justify-between gap-3 p-3.5 hover:bg-muted/40 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-foreground truncate">{t.title}</p>
                    <p className="text-[11px] text-muted-foreground truncate mt-0.5">
                      {t.workspace ? t.workspace.name : "Pribadi"} • {t.course?.name || "Umum"}
                    </p>
                  </div>
                  <div className="shrink-0 text-right space-y-0.5">
                    <Badge
                      variant="outline"
                      className={`text-[10px] font-semibold ${PRIORITY_BADGE_CLASS[t.priority] || ""}`}
                    >
                      {t.priority}
                    </Badge>
                    {t.deadline && (
                      <p className="text-[10px] font-mono tabular-nums text-muted-foreground">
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
    </div>
  );
}
