"use client";

import * as React from "react";
import { getWorkspaceStudyAnalyticsDashboard, getWorkspaceMemberStudySummaryList } from "@/actions/admin-study-analytics";
import {
  AdminStudyPeriod,
  WorkspaceMemberStudySummaryListResponse,
  WorkspaceStudyAnalyticsDashboardData,
} from "@/types/admin-study-analytics";
import { getWorkspaceRoleMeta } from "@/lib/workspace-labels";
import { StudyShareMode } from "@prisma/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Activity,
  Clock,
  EyeOff,
  Lock,
  RefreshCw,
  Search,
  ShieldCheck,
  Users,
} from "lucide-react";

interface WorkspaceStudyAnalyticsClientProps {
  workspaceId: string;
  workspaceName: string;
  initialDashboard: WorkspaceStudyAnalyticsDashboardData;
  initialMembersSummary: WorkspaceMemberStudySummaryListResponse;
}

const PERIOD_OPTIONS: Array<{ key: AdminStudyPeriod; label: string }> = [
  { key: "7d", label: "7 Hari" },
  { key: "14d", label: "14 Hari" },
  { key: "30d", label: "30 Hari" },
  { key: "90d", label: "90 Hari" },
  { key: "year", label: "1 Tahun" },
];

export function WorkspaceStudyAnalyticsClient({
  workspaceId,
  workspaceName,
  initialDashboard,
  initialMembersSummary,
}: WorkspaceStudyAnalyticsClientProps) {
  const [dashboard, setDashboard] = React.useState(initialDashboard);
  const [membersData, setMembersData] = React.useState(initialMembersSummary);
  const [filter, setFilter] = React.useState<AdminStudyPeriod>(initialDashboard.filter);
  const [search, setSearch] = React.useState("");
  const [isPending, startTransition] = React.useTransition();

  const refreshPeriod = (nextFilter: AdminStudyPeriod, nextSearch = search, page = 1) => {
    setFilter(nextFilter);
    startTransition(async () => {
      const [nextDash, nextList] = await Promise.all([
        getWorkspaceStudyAnalyticsDashboard(workspaceId, nextFilter),
        getWorkspaceMemberStudySummaryList(workspaceId, {
          page,
          pageSize: 15,
          search: nextSearch || undefined,
          filter: nextFilter,
        }),
      ]);
      setDashboard(nextDash);
      setMembersData(nextList);
    });
  };

  const kpi = dashboard.overviewKpis;
  const cohortPrivacy = kpi.cohortPrivacy;

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b pb-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-xl font-bold tracking-tight flex items-center gap-2">
              <Activity className="h-5 w-5 text-primary" />
              Analitik Belajar Ruang — {workspaceName}
            </h1>
            <Badge
              variant="outline"
              className="text-[10px] gap-1 border-emerald-500/40 text-emerald-700 dark:text-emerald-300"
            >
              <ShieldCheck className="h-3 w-3" />
              Privasi 2-Level Opt-In
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            Menampilkan agregat total menit &amp; jumlah sesi khusus anggota berstatus{" "}
            <span className="font-mono">SHARED</span> untuk ruang ini. Sesi pribadi luar ruang dan{" "}
            <span className="font-mono">FocusSession.note</span> selalu terlindungi.
          </p>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {PERIOD_OPTIONS.map((opt) => (
            <Button
              key={opt.key}
              type="button"
              size="sm"
              variant={filter === opt.key ? "default" : "outline"}
              className="h-8 text-xs"
              disabled={isPending}
              onClick={() => refreshPeriod(opt.key)}
            >
              {opt.label}
            </Button>
          ))}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <Card>
          <CardHeader className="p-4 pb-1">
            <CardDescription className="text-[11px] flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5" />
              Partisipasi Opt-In
            </CardDescription>
            <CardTitle className="text-xl font-bold">
              {kpi.sharedMembersCount} / {kpi.totalMembers}
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-0 text-[11px] text-muted-foreground">
            {kpi.hiddenMembersCount} anggota dalam mode HIDDEN ({kpi.shareParticipationRate}% opt-in)
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="p-4 pb-1">
            <CardDescription className="text-[11px] flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5" />
              Total Menit Belajar Ruang
            </CardDescription>
            <CardTitle className="text-xl font-bold">{kpi.totalStudyMinutes} mnt</CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-0 text-[11px] text-muted-foreground">
            Dari {kpi.activeSharedUsers} anggota SHARED yang aktif belajar
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="p-4 pb-1">
            <CardDescription className="text-[11px]">Total Sesi Selesai</CardDescription>
            <CardTitle className="text-xl font-bold">{kpi.totalCompletedSessions}</CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-0 text-[11px] text-muted-foreground">
            Khusus sesi yang terikat ruang ini
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="p-4 pb-1">
            <CardDescription className="text-[11px]">Rata-rata / Anggota Aktif</CardDescription>
            <CardTitle className="text-xl font-bold">{kpi.avgMinutesPerSharedUser} mnt</CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-0 text-[11px] text-muted-foreground">
            Periode {dashboard.startDateKey} s/d {dashboard.endDateKey}
          </CardContent>
        </Card>
      </div>

      {/* Banner Kebijakan Privasi Kohort (k-Anonymity n >= 15) */}
      {cohortPrivacy.isDemoRelaxed && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
          <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
          <div>
            <p className="font-semibold">
              Mode Demo Non-Produksi: Ambang k-Anonymity Dilonggarkan
            </p>
            <p className="text-[11px] opacity-90 mt-0.5">
              Saat ini terdapat {kpi.sharedMembersCount} anggota SHARED (ambang produksi{" "}
              <span className="font-mono">n &gt;= {cohortPrivacy.cohortThreshold}</span>). Data
              agregat kohort ditampilkan khusus demo tanpa tabel menit per individu.
            </p>
          </div>
        </div>
      )}

      {!cohortPrivacy.canDisplayCohortAggregates ? (
        <Card className="border-dashed">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <Lock className="h-4 w-4 text-primary" />
              Agregat Kohort Dilindungi (Minimum {cohortPrivacy.cohortThreshold} Anggota SHARED)
            </CardTitle>
            <CardDescription className="text-xs">
              Untuk mencegah re-identitas pada ruang kecil, metrik total menit dan tren harian hanya
              ditampilkan jika minimal {cohortPrivacy.cohortThreshold} anggota mengaktifkan mode{" "}
              <span className="font-mono">SHARED</span> (saat ini: {kpi.sharedMembersCount} dari{" "}
              {kpi.totalMembers} anggota).
            </CardDescription>
          </CardHeader>
        </Card>
      ) : (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Agregat Harian Ruang</CardTitle>
            <CardDescription className="text-xs">
              Ringkasan total menit &amp; sesi harian anggota SHARED tanpa rincian per jam maupun
              per individu.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2 text-xs">
              {dashboard.activityTrends.slice(-14).map((pt) => (
                <div
                  key={pt.dateKey}
                  className="rounded-md border p-2.5 bg-muted/15 flex flex-col justify-between gap-1"
                >
                  <span className="text-[10px] text-muted-foreground">{pt.label}</span>
                  <span className="font-semibold text-sm">{pt.totalMinutes} mnt</span>
                  <span className="text-[10px] text-muted-foreground">{pt.completedSessions} sesi</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Status Opt-In Anggota (Tanpa Rincian Menit Individu) */}
      <Card>
        <CardHeader className="pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-sm font-semibold">Status Partisipasi Opt-In Anggota</CardTitle>
            <CardDescription className="text-xs">
              Menampilkan status persetujuan berbagi (<span className="font-mono">SHARED</span> /{" "}
              <span className="font-mono">HIDDEN</span>) tanpa membuka durasi belajar per individu.
            </CardDescription>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              refreshPeriod(filter, search, 1);
            }}
            className="flex items-center gap-2"
          >
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-2.5" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama anggota..."
                className="h-8 pl-8 text-xs w-48"
              />
            </div>
            <Button type="submit" size="sm" variant="outline" className="h-8 text-xs" disabled={isPending}>
              {isPending ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : "Filter"}
            </Button>
          </form>
        </CardHeader>
        <CardContent className="p-0 divide-y text-xs">
          {membersData.members.length === 0 ? (
            <div className="p-8 text-center text-muted-foreground">
              Tidak ada anggota yang cocok dengan pencarian.
            </div>
          ) : (
            membersData.members.map((m) => {
              const roleMeta = getWorkspaceRoleMeta(m.role);
              const isShared = m.studyShareMode === StudyShareMode.SHARED;
              return (
                <div
                  key={m.profileId}
                  className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Avatar className="h-7 w-7 border text-[10px]">
                      <AvatarImage src={m.avatarUrl || undefined} />
                      <AvatarFallback>{m.name.slice(0, 2).toUpperCase()}</AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-medium truncate">{m.name}</span>
                        <Badge variant="outline" className={`text-[10px] h-4 px-1 ${roleMeta.badgeClass}`}>
                          {roleMeta.label}
                        </Badge>
                      </div>
                    </div>
                  </div>

                  {isShared ? (
                    <div className="flex items-center gap-2 shrink-0">
                      <Badge variant="default" className="text-[10px] h-5">
                        SHARED (Agregat Kohort)
                      </Badge>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 text-muted-foreground shrink-0">
                      <EyeOff className="h-3.5 w-3.5" />
                      <span className="inline-flex items-center gap-1 text-[11px]">
                        <Lock className="h-3 w-3" />
                        Privasi aktif (tidak dibagikan)
                      </span>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </CardContent>
      </Card>
    </div>
  );
}
