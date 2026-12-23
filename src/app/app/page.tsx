import Link from "next/link";
import { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth/session";
import {
  splitActiveAndArchivedWorkspaces,
  workspaceHasModule,
} from "@/lib/workspace-modules";
import { getDailyStudyAggregation } from "@/lib/analytics/study-queries";
import { getRecentlyAccessedDocuments } from "@/lib/knowledge/knowledge-queries";
import { DOCUMENT_TYPE_MAP } from "@/lib/knowledge/knowledge-logic";
import { DAYS_OF_WEEK_INDO, minutesToTimeString } from "@/lib/date";
import {
  formatWib,
  getWibDayOfWeek,
  offsetDateKey,
  wibDayKey,
} from "@/lib/datetime";
import { buildVisibleTasksForUserWhere } from "@/lib/tasks/personal-task-logic";
import { HomeRoutineCard } from "@/components/home/HomeRoutineCard";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  ArrowRight,
  Brain,
  Calendar,
  CheckSquare,
  Clock,
  FileText,
  MapPin,
  Plus,
  Timer,
} from "lucide-react";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Beranda Pribadi",
  description: "Ringkasan jadwal, tugas terdekat, progres fokus, Active Recall, dan catatan terbaru hari ini di Orbit.",
};

const PRIORITY_BADGE_CLASS: Record<string, string> = {
  URGENT: "border-rose-500/40 bg-rose-500/12 text-rose-700 dark:text-rose-300",
  HIGH: "border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400",
  MEDIUM: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400",
  LOW: "border-border bg-muted/60 text-muted-foreground",
};

function formatMinutesCompact(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes));
  if (safe < 60) return `${safe} mnt`;
  const hours = Math.floor(safe / 60);
  const mins = safe % 60;
  return mins === 0 ? `${hours}j` : `${hours}j ${mins}m`;
}

function getWibGreeting(now: Date): string {
  const hourStr = formatWib(now, "time-only").split(":")[0] ?? "12";
  const hour = Number(hourStr);
  if (hour >= 4 && hour < 11) return "Selamat pagi";
  if (hour >= 11 && hour < 15) return "Selamat siang";
  if (hour >= 15 && hour < 18) return "Selamat sore";
  return "Selamat malam";
}

export default async function PersonalHomePage() {
  const session = await requireUser();
  const userId = session.user!.id;
  const { active: activeWorkspaces } = splitActiveAndArchivedWorkspaces(session.workspaces);
  const activeWorkspaceIds = activeWorkspaces.map((w) => w.id);
  const scheduleWorkspaceIds = activeWorkspaces
    .filter(
      (w) =>
        workspaceHasModule(w.type, "schedule", w.enabledModules) &&
        w.includeInSchedule !== false
    )
    .map((w) => w.id);

  const now = new Date();
  const todayKey = wibDayKey(now);
  const todayDow = getWibDayOfWeek(now);
  const weekStartKey = offsetDateKey(todayKey, -(todayDow - 1));
  const greeting = getWibGreeting(now);
  const todayDateLabel = formatWib(now, "day-date");
  const displayName =
    session.profile?.name?.trim().split(/\s+/)[0] ||
    session.user?.email.split("@")[0] ||
    "Pelajar";

  const [
    upcomingTasks,
    dueRecallCount,
    totalRecallCount,
    allSchedules,
    weeklyFocusRows,
    studyPreference,
    activeRoutine,
    recentDocs,
  ] = await Promise.all([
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
    prisma.glossaryTerm.count({
      where: {
        userId,
        archivedAt: null,
        OR: [{ nextReviewAt: null }, { nextReviewAt: { lte: now } }],
      },
    }),
    prisma.glossaryTerm.count({
      where: { userId, archivedAt: null },
    }),
    scheduleWorkspaceIds.length > 0
      ? prisma.courseSchedule.findMany({
          where: {
            course: {
              workspaceId: { in: scheduleWorkspaceIds },
              kind: "REGULAR",
              archivedAt: null,
              deletedAt: null,
            },
          },
          select: {
            id: true,
            dayOfWeek: true,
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
          orderBy: [{ dayOfWeek: "asc" }, { startMinute: "asc" }],
        })
      : Promise.resolve([]),
    getDailyStudyAggregation(userId, weekStartKey, todayKey),
    prisma.studyPreference.findUnique({
      where: { userId },
      select: { weeklyTargetMin: true },
    }),
    prisma.userRoutine.findFirst({
      where: { userId, isActive: true },
      select: {
        title: true,
        recoveryMode: true,
        items: {
          where: { isEnabled: true },
          orderBy: [{ startMinute: "asc" }, { order: "asc" }],
          select: {
            id: true,
            title: true,
            startMinute: true,
            durationMin: true,
            isEssential: true,
            dailyLogs: {
              where: { dayKey: todayKey },
              select: { id: true },
            },
          },
        },
      },
    }),
    getRecentlyAccessedDocuments(userId, 4),
  ]);

  const todaySchedules = allSchedules.filter((s) => s.dayOfWeek === todayDow);
  let nextScheduleDay: {
    dayOfWeek: number;
    dayLabel: string;
    isTomorrow: boolean;
    items: typeof allSchedules;
  } | null = null;

  if (todaySchedules.length === 0 && allSchedules.length > 0) {
    for (let offset = 1; offset <= 6; offset += 1) {
      const candidateDow = ((todayDow - 1 + offset) % 7) + 1;
      const items = allSchedules.filter((s) => s.dayOfWeek === candidateDow);
      if (items.length > 0) {
        nextScheduleDay = {
          dayOfWeek: candidateDow,
          dayLabel: DAYS_OF_WEEK_INDO[candidateDow] ?? "",
          isTomorrow: offset === 1,
          items,
        };
        break;
      }
    }
  }

  const displayedSchedules =
    todaySchedules.length > 0 ? todaySchedules : (nextScheduleDay?.items ?? []);
  const scheduleCardTitle =
    todaySchedules.length > 0
      ? "Jadwal Hari Ini"
      : nextScheduleDay
        ? nextScheduleDay.isTomorrow
          ? "Jadwal Berikutnya · Besok"
          : `Jadwal Berikutnya · ${nextScheduleDay.dayLabel}`
        : "Jadwal Hari Ini";

  const todayMinutes =
    weeklyFocusRows.find((row) => row.day_key === todayKey)?.total_minutes ?? 0;
  const weekMinutes = weeklyFocusRows.reduce((sum, row) => sum + (row.total_minutes ?? 0), 0);
  const weeklyTargetMin = Math.max(60, studyPreference?.weeklyTargetMin ?? 600);
  const weeklyProgressPct = Math.min(100, Math.round((weekMinutes / weeklyTargetMin) * 100));

  const visibleRoutineItems = activeRoutine
    ? activeRoutine.items
        .filter((item) => (activeRoutine.recoveryMode ? item.isEssential : true))
        .map((item) => ({
          id: item.id,
          title: item.title,
          startMinute: item.startMinute,
          durationMin: item.durationMin,
          completed: item.dailyLogs.length > 0,
        }))
    : [];

  return (
    <div className="space-y-6">
      {/* Unified Single-Row Editorial Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-border/70 pb-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            {greeting}, {displayName}
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">{todayDateLabel}</p>
        </div>

        <div className="flex flex-wrap shrink-0 items-center gap-2">
          <Link
            href="/app/knowledge/new"
            className={buttonVariants({
              variant: "outline",
              size: "sm",
              className: "h-9 px-3 text-xs gap-1.5",
            })}
          >
            <Plus className="h-3.5 w-3.5" />
            Catatan Baru
          </Link>
          <Link
            href="/app/focus"
            className={buttonVariants({
              size: "sm",
              className: "h-9 px-3.5 text-xs gap-1.5",
            })}
          >
            <Timer className="h-3.5 w-3.5" />
            Mulai Fokus
          </Link>
        </div>
      </div>

      {/* Row 1: Jadwal (Hari Ini / Berikutnya) + Fokus Hari Ini (sama tinggi) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-7 min-w-0">
          <Card className="h-full border-border/80 shadow-xs flex flex-col overflow-hidden">
            <CardHeader className="p-4 pb-2.5 border-b border-border/60 flex flex-row items-center justify-between gap-2 space-y-0">
              <CardTitle className="text-xs font-semibold text-foreground flex items-center gap-2 min-w-0">
                <Calendar className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                <span className="truncate">{scheduleCardTitle}</span>
              </CardTitle>
              {displayedSchedules.length > 0 ? (
                <span className="text-[11px] font-mono tabular-nums text-muted-foreground shrink-0">
                  {displayedSchedules.length} sesi
                </span>
              ) : (
                <Link
                  href="/app/workspaces"
                  className="text-[11px] text-muted-foreground hover:text-foreground transition-colors shrink-0"
                >
                  Ruang →
                </Link>
              )}
            </CardHeader>
            <CardContent className="p-0 flex-1 flex flex-col divide-y divide-border/60 text-xs">
              {displayedSchedules.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center p-6 text-center text-xs text-muted-foreground">
                  <p>Tidak ada jadwal kelas atau kajian aktif yang disinkronkan.</p>
                </div>
              ) : (
                displayedSchedules.map((item) => {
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
                        <p className="font-semibold text-foreground truncate">
                          {item.course.name}
                        </p>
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
                })
              )}
            </CardContent>
          </Card>
        </div>

        <div className="lg:col-span-5 min-w-0">
          <Card className="h-full border-border/80 shadow-xs flex flex-col">
            <CardHeader className="p-4 pb-2.5 border-b border-border/60 flex flex-row items-center justify-between gap-2 space-y-0">
              <CardTitle className="text-xs font-semibold text-foreground">
                Fokus Hari Ini
              </CardTitle>
              <Link
                href="/app/analytics"
                className="text-[11px] text-muted-foreground hover:text-foreground transition-colors shrink-0"
              >
                Analitik →
              </Link>
            </CardHeader>
            <CardContent className="p-4 flex-1 flex flex-col justify-center gap-3">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-2xl font-bold tracking-tight font-mono tabular-nums text-foreground">
                  {formatMinutesCompact(todayMinutes)}
                </span>
                <span className="text-[11px] text-muted-foreground font-mono tabular-nums">
                  {formatMinutesCompact(weekMinutes)} / {formatMinutesCompact(weeklyTargetMin)} mgg
                </span>
              </div>
              <div className="space-y-1.5">
                <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                  <div
                    className="h-full rounded-full bg-foreground transition-all"
                    style={{ width: `${weeklyProgressPct}%` }}
                  />
                </div>
                <p className="text-[11px] text-muted-foreground font-mono tabular-nums">
                  {weeklyProgressPct}% target minggu ini tercapai
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Row 2: Tugas Terdekat + Active Recall & Life Systems (sama tinggi) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-7 min-w-0">
          <Card className="h-full border-border/80 shadow-xs flex flex-col overflow-hidden">
            <CardHeader className="p-4 pb-2.5 border-b border-border/60 flex flex-row items-center justify-between gap-2 space-y-0">
              <CardTitle className="text-xs font-semibold text-foreground flex items-center gap-2">
                <CheckSquare className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                <span>Tugas Terdekat</span>
              </CardTitle>
              <Link
                href="/app/tasks"
                className="text-[11px] text-muted-foreground hover:text-foreground transition-colors shrink-0"
              >
                Lihat semua →
              </Link>
            </CardHeader>
            <CardContent className="p-0 flex-1 flex flex-col divide-y divide-border/60 text-xs">
              {upcomingTasks.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-2 text-xs text-muted-foreground">
                  <p>Tidak ada tugas yang tertunda saat ini.</p>
                  <Link
                    href="/app/tasks"
                    className={buttonVariants({
                      variant: "outline",
                      size: "sm",
                      className: "h-8 text-xs",
                    })}
                  >
                    Kelola Tugas Saya
                  </Link>
                </div>
              ) : (
                upcomingTasks.map((t) => {
                  const isOverdue = Boolean(t.deadline && t.deadline.getTime() < now.getTime());
                  return (
                    <Link
                      key={t.id}
                      href={t.workspace ? `/w/${t.workspace.slug}/tasks` : "/app/tasks"}
                      className="flex items-center justify-between gap-3 p-3.5 hover:bg-muted/40 transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-foreground truncate">{t.title}</p>
                        <p className="text-[11px] text-muted-foreground truncate mt-0.5">
                          {t.workspace ? t.workspace.name : "Pribadi"}
                          {t.course?.name ? ` · ${t.course.name}` : ""}
                        </p>
                      </div>
                      <div className="shrink-0 text-right space-y-1">
                        <Badge
                          variant="outline"
                          className={`text-[10px] font-semibold ${PRIORITY_BADGE_CLASS[t.priority] || ""}`}
                        >
                          {t.priority}
                        </Badge>
                        {t.deadline && (
                          <p
                            className={`text-[10px] font-mono tabular-nums ${
                              isOverdue
                                ? "text-rose-600 dark:text-rose-400 font-semibold"
                                : "text-muted-foreground"
                            }`}
                          >
                            {isOverdue ? "Terlewat · " : ""}
                            {formatWib(t.deadline, "date-short")}
                          </p>
                        )}
                      </div>
                    </Link>
                  );
                })
              )}
            </CardContent>
          </Card>
        </div>

        <div className="lg:col-span-5 min-w-0 flex flex-col gap-4">
          <Card
            className={
              activeRoutine && visibleRoutineItems.length > 0
                ? "border-border/80 shadow-xs"
                : "h-full border-border/80 shadow-xs flex flex-col"
            }
          >
            <CardHeader className="p-4 pb-2.5 border-b border-border/60 flex flex-row items-center justify-between gap-2 space-y-0">
              <CardTitle className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                <Brain className="h-3.5 w-3.5 text-muted-foreground" />
                Active Recall (FSRS)
              </CardTitle>
              <Link
                href="/app/knowledge"
                className="text-[11px] text-muted-foreground hover:text-foreground transition-colors shrink-0"
              >
                Pengetahuan →
              </Link>
            </CardHeader>
            <CardContent className="p-4 flex-1 flex items-center justify-between gap-3">
              <div className="min-w-0">
                {dueRecallCount > 0 ? (
                  <>
                    <p className="text-sm font-semibold text-foreground">
                      <span className="font-mono tabular-nums">{dueRecallCount}</span> kartu jatuh tempo
                    </p>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      Ulang singkat sekarang untuk menjaga retensi.
                    </p>
                  </>
                ) : totalRecallCount > 0 ? (
                  <>
                    <p className="text-sm font-semibold text-foreground">Semua kartu aman hari ini</p>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      {totalRecallCount} kartu recall aktif tersimpan.
                    </p>
                  </>
                ) : (
                  <>
                    <p className="text-sm font-semibold text-foreground">Belum ada kartu recall</p>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      Buat kartu langsung dari dalam catatan Anda.
                    </p>
                  </>
                )}
              </div>
              <Link
                href="/app/knowledge"
                className={buttonVariants({
                  variant: dueRecallCount > 0 ? "default" : "outline",
                  size: "sm",
                  className: "h-8 text-xs shrink-0",
                })}
              >
                {dueRecallCount > 0 ? "Latih Recall" : "Buka"}
              </Link>
            </CardContent>
          </Card>

          {activeRoutine && visibleRoutineItems.length > 0 && (
            <HomeRoutineCard
              routineTitle={activeRoutine.title}
              recoveryMode={activeRoutine.recoveryMode}
              todayKey={todayKey}
              initialItems={visibleRoutineItems}
              className="flex-1"
            />
          )}
        </div>
      </div>

      {/* Lanjutkan Catatan Terakhir (ala Notion Recently Visited) */}
      {recentDocs.length > 0 && (
        <section className="space-y-2.5 pt-2 border-t border-border/60">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold tracking-tight text-foreground flex items-center gap-2">
              <FileText className="h-4 w-4 text-muted-foreground" />
              Lanjutkan Catatan Terakhir
            </h2>
            <Link
              href="/app/knowledge"
              className="text-xs text-muted-foreground hover:text-foreground transition-colors"
            >
              Semua catatan →
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {recentDocs.map((doc) => {
              const typeMeta = DOCUMENT_TYPE_MAP[doc.type];
              return (
                <Link key={doc.id} href={`/app/knowledge/${doc.id}`} className="group block">
                  <Card className="h-full border-border/80 shadow-xs transition-colors hover:border-foreground/30 hover:bg-muted/20">
                    <CardContent className="p-3.5 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-medium text-muted-foreground">
                          {typeMeta?.shortLabel || doc.type}
                        </span>
                        <ArrowRight className="h-3 w-3 text-muted-foreground/70 group-hover:text-foreground group-hover:translate-x-0.5 transition-all" />
                      </div>
                      <p className="text-xs font-semibold text-foreground line-clamp-1">
                        {doc.title}
                      </p>
                      <p className="text-[10px] text-muted-foreground font-mono tabular-nums">
                        {formatWib(doc.lastAccessedAt || doc.updatedAt, "date-short")}
                      </p>
                    </CardContent>
                  </Card>
                </Link>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
