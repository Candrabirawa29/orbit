"use client";

import Link from "next/link";
import { WorkspaceContext } from "@/lib/auth/session";
import { getWorkspaceRoleMeta, getWorkspaceTypeLabels } from "@/lib/workspace-labels";
import { formatDateTimeIndo } from "@/lib/date";
import { WorkspaceRole } from "@prisma/client";
import { MyTaskStatusDonut } from "./MyTaskStatusDonut";
import { TaskProgressStackedBar, ActiveTaskProgressData } from "./TaskProgressStackedBar";
import { TasksWeeklyAreaChart, WeeklyActivityPoint } from "./TasksWeeklyAreaChart";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  CheckSquare,
  Users,
  BookOpen,
  Megaphone,
  Plus,
  Activity,
  ListTodo,
} from "lucide-react";

export interface AdminDashboardActivityItem {
  id: string;
  action: string;
  createdAt: Date | string;
  metadata?: unknown;
  actor: {
    name: string | null;
  } | null;
}

interface AdminPjDashboardProps {
  context: WorkspaceContext;
  stats: {
    totalMembers: number;
    totalTasks: number;
    totalMaterials: number;
    totalAnnouncements: number;
  };
  myTaskStats: {
    todo: number;
    inProgress: number;
    review: number;
    done: number;
  };
  activeTaskProgressData: ActiveTaskProgressData[];
  weeklyActivityData: WeeklyActivityPoint[];
  recentActivities: AdminDashboardActivityItem[];
}

export function AdminPjDashboard({
  context,
  stats,
  myTaskStats,
  activeTaskProgressData,
  weeklyActivityData,
  recentActivities,
}: AdminPjDashboardProps) {
  const ws = context.workspace;
  const wsBase = `/w/${ws.slug}`;
  const isAdminOrOwner =
    context.role === WorkspaceRole.OWNER || context.role === WorkspaceRole.ADMIN;
  const labels = getWorkspaceTypeLabels(ws.type);
  const roleMeta = getWorkspaceRoleMeta(context.role);

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-border/80 p-5 sm:p-6 bg-card flex flex-col sm:flex-row items-start sm:items-end justify-between gap-4 shadow-xs">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <Badge variant="outline" className={`text-[10px] font-semibold uppercase ${roleMeta.badgeClass}`}>
              {roleMeta.label}
            </Badge>
            <Badge variant="outline" className={`text-[10px] ${labels.badgeClass}`}>
              {labels.typeLabel}
            </Badge>
            <span className="text-xs text-muted-foreground">{ws.name}</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground mt-1.5">
            Dashboard {isAdminOrOwner ? "Pengelola Ruang" : labels.pjTitle}
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Kelola {labels.courseLabel.toLowerCase()}, tugas kolaborasi, pengumuman, dan pantau progres ruang ini.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link href={`${wsBase}/manage/tasks`}>
            <Button size="sm" className="h-8 text-xs font-medium gap-1.5">
              <Plus className="h-3.5 w-3.5" />
              Kelola Tugas
            </Button>
          </Link>
          <Link href={`${wsBase}/materials`}>
            <Button size="sm" variant="outline" className="h-8 text-xs font-medium gap-1.5">
              <BookOpen className="h-3.5 w-3.5" />
              {labels.courseLabelPlural}
            </Button>
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="p-3.5 border bg-card">
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground font-medium">Anggota Ruang</span>
            <Users className="h-4 w-4 text-primary" />
          </div>
          <div className="text-2xl font-bold text-foreground mt-1.5">{stats.totalMembers}</div>
          <div className="text-[11px] text-muted-foreground mt-1">
            Anggota aktif di {ws.name}
          </div>
        </Card>

        <Card className="p-3.5 border bg-card">
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground font-medium">Total Tugas</span>
            <CheckSquare className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="text-2xl font-bold text-foreground mt-1.5">{stats.totalTasks}</div>
          <div className="text-[11px] text-muted-foreground mt-1">Tugas aktif ruang ini</div>
        </Card>

        <Card className="p-3.5 border bg-card">
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground font-medium">Materi Pembelajaran</span>
            <BookOpen className="h-4 w-4 text-blue-500" />
          </div>
          <div className="text-2xl font-bold text-foreground mt-1.5">{stats.totalMaterials}</div>
          <div className="text-[11px] text-muted-foreground mt-1">Modul &amp; tautan terkurasi</div>
        </Card>

        <Card className="p-3.5 border bg-card">
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground font-medium">Pengumuman</span>
            <Megaphone className="h-4 w-4 text-purple-500" />
          </div>
          <div className="text-2xl font-bold text-foreground mt-1.5">{stats.totalAnnouncements}</div>
          <div className="text-[11px] text-muted-foreground mt-1">Siaran informasi ruang</div>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <MyTaskStatusDonut data={myTaskStats} />

        {isAdminOrOwner ? (
          <TasksWeeklyAreaChart data={weeklyActivityData} />
        ) : (
          <div className="p-6 border rounded-lg bg-card flex flex-col justify-center text-xs text-muted-foreground space-y-2">
            <span className="font-semibold text-foreground text-sm flex items-center gap-1.5">
              <ListTodo className="h-4 w-4 text-primary" />
              Akses {labels.pjTitle}
            </span>
            <p>
              Anda memiliki akses penuh untuk mengelola materi, sub-topik, dan tugas pada{" "}
              {labels.courseLabel.toLowerCase()} yang ditugaskan kepada Anda di ruang ini.
            </p>
          </div>
        )}
      </div>

      <TaskProgressStackedBar
        data={activeTaskProgressData}
        title={isAdminOrOwner ? "Progres Tugas Aktif Ruang" : "Progres Tugas Terkait"}
        description="Agregat penyelesaian anggota ruang saat ini."
      />

      {isAdminOrOwner && recentActivities.length > 0 && (
        <Card className="border bg-card">
          <CardContent className="p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-primary" />
                <h3 className="font-semibold text-xs text-foreground">Log Aktivitas Ruang Terbaru</h3>
              </div>
              <Link
                href={`${wsBase}/manage/audit`}
                className="text-xs text-primary hover:underline font-medium"
              >
                Lihat Log Lengkap
              </Link>
            </div>

            <div className="divide-y text-xs">
              {recentActivities.map((act) => (
                <div key={act.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="space-y-0.5">
                    <span className="font-medium text-foreground">
                      {act.actor?.name || "Mantan anggota / Sistem"}
                    </span>
                    <span className="text-muted-foreground ml-1.5 text-[11px]">
                      {act.action.replace(/_/g, " ").toLowerCase()}
                    </span>
                  </div>
                  <span className="text-[11px] text-muted-foreground shrink-0">
                    {formatDateTimeIndo(act.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
