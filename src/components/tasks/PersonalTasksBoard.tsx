"use client";

import * as React from "react";
import Link from "next/link";
import { TaskPriority, TaskStatus } from "@prisma/client";
import {
  deletePersonalTaskAction,
  setPersonalTaskStatusAction,
} from "@/actions/personal-tasks";
import { formatWib, wibDayKey } from "@/lib/datetime";
import {
  EditablePersonalTask,
  PersonalTaskCourseOption,
  PersonalTaskFormDialog,
} from "./PersonalTaskFormDialog";
import { CreateWorkspaceDialog } from "@/components/layout/CreateWorkspaceDialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { buildGoogleCalendarTaskUrl } from "@/lib/calendar/ics";
import {
  ArrowRight,
  CalendarDays,
  CalendarPlus,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Edit3,
  ExternalLink,
  KanbanSquare,
  List,
  Search,
  Timer,
  Trash2,
  Users,
} from "lucide-react";
import { toast } from "sonner";

export interface PersonalTaskRow extends EditablePersonalTask {
  createdAt: string;
  course: { id: string; name: string; code: string | null } | null;
}

export interface CrossWorkspaceTaskRow {
  id: string;
  title: string;
  priority: TaskPriority;
  deadline: string | null;
  workspace: { id: string; name: string; slug: string };
  course: { name: string; code: string | null } | null;
  myStatus: TaskStatus;
  myProgress: number;
}

interface PersonalTasksBoardProps {
  personalTasks: PersonalTaskRow[];
  workspaceTasks: CrossWorkspaceTaskRow[];
  courses: PersonalTaskCourseOption[];
  joinedWorkspaceCount: number;
  nowIso: string;
}

const PRIORITY_BADGE_MAP: Record<TaskPriority, { label: string; className: string }> = {
  LOW: {
    label: "LOW",
    className: "border-zinc-300 text-zinc-700 dark:border-zinc-700 dark:text-zinc-300",
  },
  MEDIUM: {
    label: "MEDIUM",
    className: "border-sky-300 text-sky-700 dark:border-sky-800 dark:text-sky-300",
  },
  HIGH: {
    label: "HIGH",
    className: "border-amber-300 text-amber-800 dark:border-amber-800 dark:text-amber-300",
  },
  URGENT: {
    label: "URGENT",
    className: "border-red-300 text-red-700 dark:border-red-800 dark:text-red-300",
  },
};

const STATUS_LABEL_MAP: Record<TaskStatus, string> = {
  TODO: "Belum",
  IN_PROGRESS: "Dikerjakan",
  REVIEW: "Tinjau",
  DONE: "Selesai",
};

const KANBAN_COLUMNS: {
  status: TaskStatus;
  title: string;
  dotClass: string;
  headerBgClass: string;
}[] = [
  {
    status: TaskStatus.TODO,
    title: "Belum",
    dotClass: "bg-slate-400",
    headerBgClass: "bg-muted/50",
  },
  {
    status: TaskStatus.IN_PROGRESS,
    title: "Dikerjakan",
    dotClass: "bg-indigo-500",
    headerBgClass: "bg-indigo-500/8",
  },
  {
    status: TaskStatus.REVIEW,
    title: "Tinjau",
    dotClass: "bg-amber-500",
    headerBgClass: "bg-amber-500/8",
  },
  {
    status: TaskStatus.DONE,
    title: "Selesai",
    dotClass: "bg-emerald-500",
    headerBgClass: "bg-emerald-500/8",
  },
];

const WEEKDAY_HEADERS = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];
const MONTH_NAMES_ID = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

type UnifiedBoardTask =
  | {
      kind: "personal";
      id: string;
      title: string;
      priority: TaskPriority;
      status: TaskStatus;
      deadline: string | null;
      courseName: string | null;
      raw: PersonalTaskRow;
    }
  | {
      kind: "workspace";
      id: string;
      title: string;
      priority: TaskPriority;
      status: TaskStatus;
      deadline: string | null;
      courseName: string | null;
      workspaceName: string;
      workspaceSlug: string;
      progress: number;
      raw: CrossWorkspaceTaskRow;
    };

function buildMonthCalendarCells(year: number, monthIndex: number) {
  const firstDay = new Date(Date.UTC(year, monthIndex, 1));
  const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  // Konversi Minggu=0..Sabtu=6 ke Senin=0..Minggu=6
  const startOffset = (firstDay.getUTCDay() + 6) % 7;

  const cells: { dayKey: string | null; dayNumber: number | null }[] = [];
  for (let i = 0; i < startOffset; i++) {
    cells.push({ dayKey: null, dayNumber: null });
  }
  const mm = String(monthIndex + 1).padStart(2, "0");
  for (let d = 1; d <= daysInMonth; d++) {
    const dd = String(d).padStart(2, "0");
    cells.push({ dayKey: `${year}-${mm}-${dd}`, dayNumber: d });
  }
  while (cells.length % 7 !== 0) {
    cells.push({ dayKey: null, dayNumber: null });
  }
  return cells;
}

export function PersonalTasksBoard({
  personalTasks,
  workspaceTasks,
  courses,
  joinedWorkspaceCount,
  nowIso,
}: PersonalTasksBoardProps) {
  const referenceNowMs = React.useMemo(() => new Date(nowIso).getTime(), [nowIso]);
  const todayDayKey = React.useMemo(() => wibDayKey(nowIso), [nowIso]);

  const [localPersonalTasks, setLocalPersonalTasks] =
    React.useState<PersonalTaskRow[]>(personalTasks);
  React.useEffect(() => {
    setLocalPersonalTasks(personalTasks);
  }, [personalTasks]);

  const [viewMode, setViewMode] = React.useState<"list" | "kanban" | "calendar">("list");
  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<string>("all");
  const [priorityFilter, setPriorityFilter] = React.useState<string>("all");
  const [scopeTab, setScopeTab] = React.useState<"all" | "personal" | "workspace">("all");
  const [editingTask, setEditingTask] = React.useState<PersonalTaskRow | null>(null);
  const [pendingTaskId, setPendingTaskId] = React.useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = React.useState<string | null>(null);
  const [draggedTaskId, setDraggedTaskId] = React.useState<string | null>(null);
  const [dragOverStatus, setDragOverStatus] = React.useState<TaskStatus | null>(null);

  const initialParts = React.useMemo(() => {
    const [y, m] = todayDayKey.split("-").map(Number);
    return {
      year: Number.isFinite(y) ? y : new Date().getFullYear(),
      month: Number.isFinite(m) ? m - 1 : new Date().getMonth(),
    };
  }, [todayDayKey]);
  const [calendarYear, setCalendarYear] = React.useState(initialParts.year);
  const [calendarMonth, setCalendarMonth] = React.useState(initialParts.month);

  const normalizedSearch = search.trim().toLowerCase();

  const filteredPersonal = React.useMemo(() => {
    return localPersonalTasks.filter((t) => {
      if (normalizedSearch) {
        const match =
          t.title.toLowerCase().includes(normalizedSearch) ||
          (t.description?.toLowerCase().includes(normalizedSearch) ?? false);
        if (!match) return false;
      }
      if (statusFilter !== "all" && t.status !== statusFilter) return false;
      if (priorityFilter !== "all" && t.priority !== priorityFilter) return false;
      return true;
    });
  }, [localPersonalTasks, normalizedSearch, statusFilter, priorityFilter]);

  const filteredWorkspace = React.useMemo(() => {
    return workspaceTasks.filter((t) => {
      if (normalizedSearch) {
        const match =
          t.title.toLowerCase().includes(normalizedSearch) ||
          t.workspace.name.toLowerCase().includes(normalizedSearch);
        if (!match) return false;
      }
      if (statusFilter !== "all" && t.myStatus !== statusFilter) return false;
      if (priorityFilter !== "all" && t.priority !== priorityFilter) return false;
      return true;
    });
  }, [workspaceTasks, normalizedSearch, statusFilter, priorityFilter]);

  const handleStatusChange = async (taskId: string, nextStatus: TaskStatus) => {
    const prevSnapshot = localPersonalTasks;
    const target = localPersonalTasks.find((t) => t.id === taskId);
    if (!target || target.status === nextStatus) return;

    // Optimistic UI: langsung pindah status / kolom Kanban tanpa menunggu reload
    setLocalPersonalTasks((prev) =>
      prev.map((t) => (t.id === taskId ? { ...t, status: nextStatus } : t))
    );
    setPendingTaskId(taskId);
    try {
      await setPersonalTaskStatusAction(taskId, nextStatus);
      toast.success(
        nextStatus === TaskStatus.DONE
          ? "Tugas pribadi ditandai selesai!"
          : `Status diperbarui ke ${STATUS_LABEL_MAP[nextStatus]}.`
      );
    } catch (err: unknown) {
      setLocalPersonalTasks(prevSnapshot);
      toast.error(err instanceof Error ? err.message : "Gagal memperbarui status.");
    } finally {
      setPendingTaskId(null);
    }
  };

  const handleDelete = async (taskId: string) => {
    const prevSnapshot = localPersonalTasks;
    setLocalPersonalTasks((prev) => prev.filter((t) => t.id !== taskId));
    setConfirmDeleteId(null);
    setPendingTaskId(taskId);
    try {
      await deletePersonalTaskAction(taskId);
      toast.success("Tugas pribadi berhasil dihapus.");
    } catch (err: unknown) {
      setLocalPersonalTasks(prevSnapshot);
      toast.error(err instanceof Error ? err.message : "Gagal menghapus tugas.");
    } finally {
      setPendingTaskId(null);
    }
  };

  const showPersonal = scopeTab === "all" || scopeTab === "personal";
  const showWorkspace = scopeTab === "all" || scopeTab === "workspace";

  const unifiedTasks = React.useMemo<UnifiedBoardTask[]>(() => {
    const list: UnifiedBoardTask[] = [];
    if (showPersonal) {
      for (const t of filteredPersonal) {
        list.push({
          kind: "personal",
          id: t.id,
          title: t.title,
          priority: t.priority,
          status: t.status,
          deadline: t.deadline
            ? typeof t.deadline === "string"
              ? t.deadline
              : t.deadline.toISOString()
            : null,
          courseName: t.course?.name ?? null,
          raw: t,
        });
      }
    }
    if (showWorkspace) {
      for (const t of filteredWorkspace) {
        list.push({
          kind: "workspace",
          id: t.id,
          title: t.title,
          priority: t.priority,
          status: t.myStatus,
          deadline: t.deadline,
          courseName: t.course?.name ?? null,
          workspaceName: t.workspace.name,
          workspaceSlug: t.workspace.slug,
          progress: t.myProgress,
          raw: t,
        });
      }
    }
    return list;
  }, [filteredPersonal, filteredWorkspace, showPersonal, showWorkspace]);

  const calendarCells = React.useMemo(
    () => buildMonthCalendarCells(calendarYear, calendarMonth),
    [calendarYear, calendarMonth]
  );

  const tasksByDayKey = React.useMemo(() => {
    const map = new Map<string, UnifiedBoardTask[]>();
    for (const item of unifiedTasks) {
      if (!item.deadline) continue;
      const key = wibDayKey(item.deadline);
      if (!key) continue;
      const bucket = map.get(key) ?? [];
      bucket.push(item);
      map.set(key, bucket);
    }
    return map;
  }, [unifiedTasks]);

  const unscheduledTasks = React.useMemo(
    () => unifiedTasks.filter((t) => !t.deadline),
    [unifiedTasks]
  );

  const shiftMonth = (delta: number) => {
    const nextDate = new Date(Date.UTC(calendarYear, calendarMonth + delta, 1));
    setCalendarYear(nextDate.getUTCFullYear());
    setCalendarMonth(nextDate.getUTCMonth());
  };

  return (
    <div className="space-y-5">
      {/* Scope Switcher + View Mode Switcher (Daftar | Kanban | Kalender) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-border/80 bg-muted/40 p-1 text-xs">
          <button
            type="button"
            onClick={() => setScopeTab("all")}
            className={`px-3 py-1.5 rounded-lg font-semibold transition cursor-pointer ${
              scopeTab === "all"
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Semua ({localPersonalTasks.length + workspaceTasks.length})
          </button>
          <button
            type="button"
            onClick={() => setScopeTab("personal")}
            className={`px-3 py-1.5 rounded-lg font-semibold transition cursor-pointer ${
              scopeTab === "personal"
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Pribadi ({localPersonalTasks.length})
          </button>
          <button
            type="button"
            onClick={() => setScopeTab("workspace")}
            className={`px-3 py-1.5 rounded-lg font-semibold transition cursor-pointer ${
              scopeTab === "workspace"
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Ruang ({workspaceTasks.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div
            role="tablist"
            aria-label="Mode tampilan tugas"
            className="inline-flex rounded-xl border border-border/80 bg-muted/40 p-1 text-xs"
          >
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === "list"}
              onClick={() => setViewMode("list")}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg font-semibold transition cursor-pointer ${
                viewMode === "list"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <List className="h-3.5 w-3.5" />
              <span>Daftar</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === "kanban"}
              onClick={() => setViewMode("kanban")}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg font-semibold transition cursor-pointer ${
                viewMode === "kanban"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <KanbanSquare className="h-3.5 w-3.5 text-primary" />
              <span>Kanban</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === "calendar"}
              onClick={() => setViewMode("calendar")}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg font-semibold transition cursor-pointer ${
                viewMode === "calendar"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <CalendarDays className="h-3.5 w-3.5 text-amber-500" />
              <span>Kalender</span>
            </button>
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <Card>
        <CardContent className="p-3 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari judul tugas atau ruang..."
              className="pl-8 h-8 text-xs"
            />
          </div>

          <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v || "all")}>
            <SelectTrigger className="h-8 text-xs">
              <SelectValue placeholder="Semua Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all" className="text-xs">
                Semua Status
              </SelectItem>
              <SelectItem value={TaskStatus.TODO} className="text-xs">
                Belum (TODO)
              </SelectItem>
              <SelectItem value={TaskStatus.IN_PROGRESS} className="text-xs">
                Dikerjakan (IN PROGRESS)
              </SelectItem>
              <SelectItem value={TaskStatus.REVIEW} className="text-xs">
                Tinjau (REVIEW)
              </SelectItem>
              <SelectItem value={TaskStatus.DONE} className="text-xs">
                Selesai (DONE)
              </SelectItem>
            </SelectContent>
          </Select>

          <Select value={priorityFilter} onValueChange={(v) => setPriorityFilter(v || "all")}>
            <SelectTrigger className="h-8 text-xs">
              <SelectValue placeholder="Semua Prioritas" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all" className="text-xs">
                Semua Prioritas
              </SelectItem>
              <SelectItem value={TaskPriority.URGENT} className="text-xs">
                Mendesak (Urgent)
              </SelectItem>
              <SelectItem value={TaskPriority.HIGH} className="text-xs">
                Tinggi (High)
              </SelectItem>
              <SelectItem value={TaskPriority.MEDIUM} className="text-xs">
                Sedang (Medium)
              </SelectItem>
              <SelectItem value={TaskPriority.LOW} className="text-xs">
                Rendah (Low)
              </SelectItem>
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      {/* MODE 2: KANBAN BOARD (4 KOLOM DRAG & DROP) */}
      {viewMode === "kanban" && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3 items-start">
          {KANBAN_COLUMNS.map((col) => {
            const colItems = unifiedTasks.filter((t) => t.status === col.status);
            const isDropTarget = dragOverStatus === col.status && draggedTaskId !== null;
            return (
              <div
                key={col.status}
                onDragOver={(e) => {
                  if (!draggedTaskId) return;
                  e.preventDefault();
                  setDragOverStatus(col.status);
                }}
                onDragLeave={() => {
                  if (dragOverStatus === col.status) setDragOverStatus(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const taskId = draggedTaskId;
                  setDraggedTaskId(null);
                  setDragOverStatus(null);
                  if (taskId) {
                    void handleStatusChange(taskId, col.status);
                  }
                }}
                className={`rounded-2xl border p-2.5 space-y-2.5 min-h-[260px] transition ${
                  isDropTarget
                    ? "border-primary bg-primary/5 ring-1 ring-primary/30"
                    : "border-border/80 bg-muted/25"
                }`}
              >
                <div
                  className={`flex items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold ${col.headerBgClass}`}
                >
                  <span className="flex items-center gap-2 text-foreground">
                    <span className={`h-2 w-2 rounded-full ${col.dotClass}`} />
                    {col.title}
                  </span>
                  <span className="rounded-full bg-background/90 px-2 py-0.5 text-[10px] font-mono tabular-nums text-muted-foreground">
                    {colItems.length}
                  </span>
                </div>

                {colItems.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-border/70 px-3 py-8 text-center text-[11px] text-muted-foreground">
                    {isDropTarget ? "Lepas di sini untuk memindahkan" : "Kosong"}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {colItems.map((item) => {
                      const prio = PRIORITY_BADGE_MAP[item.priority];
                      const isOverdue =
                        item.status !== TaskStatus.DONE &&
                        item.deadline &&
                        new Date(item.deadline).getTime() < referenceNowMs;

                      return (
                        <div
                          key={`${item.kind}-${item.id}`}
                          draggable={item.kind === "personal"}
                          onDragStart={() => {
                            if (item.kind === "personal") setDraggedTaskId(item.id);
                          }}
                          onDragEnd={() => {
                            setDraggedTaskId(null);
                            setDragOverStatus(null);
                          }}
                          className={`rounded-xl border border-border/80 bg-card p-3 shadow-xs space-y-2 transition hover:border-primary/40 ${
                            item.kind === "personal" ? "cursor-grab active:cursor-grabbing" : ""
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <Badge variant="outline" className={`text-[10px] ${prio.className}`}>
                              {prio.label}
                            </Badge>
                            {item.kind === "workspace" ? (
                              <span className="inline-flex items-center gap-1 rounded-md bg-indigo-500/10 px-1.5 py-0.5 text-[10px] font-medium text-indigo-700 dark:text-indigo-300">
                                <Users className="h-2.5 w-2.5" />
                                {item.workspaceName}
                              </span>
                            ) : (
                              <span className="rounded-md bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                                Pribadi
                              </span>
                            )}
                          </div>

                          <div
                            className={`text-xs font-semibold leading-snug ${
                              item.status === TaskStatus.DONE
                                ? "line-through text-muted-foreground"
                                : "text-foreground"
                            }`}
                          >
                            {item.title}
                          </div>

                          {(item.courseName || item.deadline) && (
                            <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] text-muted-foreground">
                              <span className="truncate max-w-[130px]">
                                {item.courseName || "Umum"}
                              </span>
                              {item.deadline && (
                                <span
                                  className={`font-mono tabular-nums ${
                                    isOverdue ? "font-semibold text-destructive" : ""
                                  }`}
                                >
                                  {formatWib(item.deadline, "date-short")}
                                </span>
                              )}
                            </div>
                          )}

                          <div className="flex items-center justify-between gap-1.5 border-t border-border/60 pt-2">
                            {item.kind === "personal" ? (
                              <>
                                <Select
                                  value={item.status}
                                  disabled={pendingTaskId === item.id}
                                  onValueChange={(val) => {
                                    if (val) void handleStatusChange(item.id, val as TaskStatus);
                                  }}
                                >
                                  <SelectTrigger className="h-7 flex-1 text-[10px]">
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {KANBAN_COLUMNS.map((c) => (
                                      <SelectItem key={c.status} value={c.status} className="text-xs">
                                        {c.title}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7 shrink-0"
                                  onClick={() => setEditingTask(item.raw)}
                                  title="Edit tugas"
                                >
                                  <Edit3 className="h-3 w-3" />
                                </Button>
                                {item.deadline && (
                                  <a
                                    href={buildGoogleCalendarTaskUrl({
                                      title: item.title,
                                      deadline: item.deadline,
                                      description: item.raw.description,
                                      courseName: item.courseName,
                                      workspaceName: "Pribadi",
                                      attachmentUrl: item.raw.attachmentUrl,
                                    })}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    title="Tambahkan ke Google Calendar"
                                    aria-label="Tambahkan ke Google Calendar"
                                    className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                                  >
                                    <CalendarPlus className="h-3 w-3" />
                                  </a>
                                )}
                              </>
                            ) : (
                              <div className="flex w-full items-center justify-between gap-2">
                                <Link
                                  href={`/w/${item.workspaceSlug}/tasks`}
                                  className="inline-flex flex-1 items-center justify-between text-[11px] font-medium text-primary hover:underline"
                                >
                                  <span>Progres {item.progress}%</span>
                                  <span className="inline-flex items-center gap-0.5">
                                    Buka <ArrowRight className="h-3 w-3" />
                                  </span>
                                </Link>
                                {item.deadline && (
                                  <a
                                    href={buildGoogleCalendarTaskUrl({
                                      title: item.title,
                                      deadline: item.deadline,
                                      courseName: item.courseName,
                                      workspaceName: item.workspaceName,
                                    })}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    title="Tambahkan ke Google Calendar"
                                    aria-label="Tambahkan ke Google Calendar"
                                    className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                                  >
                                    <CalendarPlus className="h-3 w-3" />
                                  </a>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* MODE 3: CALENDAR VIEW (KALENDER BULANAN INTERAKTIF) */}
      {viewMode === "calendar" && (
        <div className="space-y-4">
          <Card className="border-border/80 shadow-xs overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 bg-muted/20 px-4 py-3">
              <div className="flex items-center gap-2">
                <CalendarDays className="h-4 w-4 text-amber-500" />
                <h2 className="text-sm font-bold tracking-tight">
                  {MONTH_NAMES_ID[calendarMonth]} {calendarYear}
                </h2>
              </div>
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => shiftMonth(-1)}
                  className="h-7 w-7 p-0"
                  aria-label="Bulan sebelumnya"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setCalendarYear(initialParts.year);
                    setCalendarMonth(initialParts.month);
                  }}
                  className="h-7 px-2.5 text-[11px]"
                >
                  Hari Ini
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => shiftMonth(1)}
                  className="h-7 w-7 p-0"
                  aria-label="Bulan berikutnya"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <div className="min-w-[640px]">
                <div className="grid grid-cols-7 border-b border-border/70 bg-muted/30">
                  {WEEKDAY_HEADERS.map((day) => (
                    <div
                      key={day}
                      className="px-2 py-2 text-center text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"
                    >
                      {day}
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-7 divide-x divide-y divide-border/60">
                  {calendarCells.map((cell, idx) => {
                    if (!cell.dayKey) {
                      return (
                        <div key={`empty-${idx}`} className="min-h-[96px] bg-muted/15 p-1.5" />
                      );
                    }
                    const dayItems = tasksByDayKey.get(cell.dayKey) ?? [];
                    const isToday = cell.dayKey === todayDayKey;
                    return (
                      <div
                        key={cell.dayKey}
                        className={`min-h-[96px] p-1.5 space-y-1 transition ${
                          isToday ? "bg-primary/[0.04]" : "bg-card"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span
                            className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-mono tabular-nums ${
                              isToday
                                ? "bg-primary font-bold text-primary-foreground"
                                : "font-medium text-muted-foreground"
                            }`}
                          >
                            {cell.dayNumber}
                          </span>
                          {dayItems.length > 0 && (
                            <span className="text-[10px] font-mono text-muted-foreground">
                              {dayItems.length}
                            </span>
                          )}
                        </div>

                        <div className="space-y-1">
                          {dayItems.slice(0, 3).map((item) => {
                            const isDone = item.status === TaskStatus.DONE;
                            const isOverdue =
                              !isDone &&
                              item.deadline &&
                              new Date(item.deadline).getTime() < referenceNowMs;
                            const pillTone = isDone
                              ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 line-through opacity-75"
                              : isOverdue
                              ? "bg-rose-500/12 text-rose-700 dark:text-rose-300 font-semibold"
                              : item.kind === "workspace"
                              ? "bg-indigo-500/12 text-indigo-700 dark:text-indigo-300"
                              : "bg-amber-500/12 text-amber-800 dark:text-amber-300";

                            return item.kind === "personal" ? (
                              <button
                                key={`${item.kind}-${item.id}`}
                                type="button"
                                onClick={() => setEditingTask(item.raw)}
                                title={`${item.title} (${STATUS_LABEL_MAP[item.status]})`}
                                className={`block w-full truncate rounded-md px-1.5 py-0.5 text-left text-[10px] transition hover:opacity-85 cursor-pointer ${pillTone}`}
                              >
                                {item.title}
                              </button>
                            ) : (
                              <Link
                                key={`${item.kind}-${item.id}`}
                                href={`/w/${item.workspaceSlug}/tasks`}
                                title={`${item.title} · ${item.workspaceName}`}
                                className={`block w-full truncate rounded-md px-1.5 py-0.5 text-left text-[10px] transition hover:opacity-85 ${pillTone}`}
                              >
                                {item.title}
                              </Link>
                            );
                          })}
                          {dayItems.length > 3 && (
                            <div className="px-1 text-[10px] font-medium text-muted-foreground">
                              +{dayItems.length - 3} lagi
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </Card>

          {unscheduledTasks.length > 0 && (
            <Card className="border-dashed bg-card/70">
              <CardContent className="p-4 space-y-2">
                <div className="text-xs font-semibold text-foreground">
                  Tugas Tanpa Tenggat Waktu ({unscheduledTasks.length})
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {unscheduledTasks.map((item) =>
                    item.kind === "personal" ? (
                      <button
                        key={`${item.kind}-${item.id}`}
                        type="button"
                        onClick={() => setEditingTask(item.raw)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 py-1 text-[11px] font-medium hover:border-primary/40 cursor-pointer"
                      >
                        <span className="truncate max-w-[200px]">{item.title}</span>
                        <span className="text-[10px] text-muted-foreground">
                          ({STATUS_LABEL_MAP[item.status]})
                        </span>
                      </button>
                    ) : (
                      <Link
                        key={`${item.kind}-${item.id}`}
                        href={`/w/${item.workspaceSlug}/tasks`}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 py-1 text-[11px] font-medium hover:border-primary/40"
                      >
                        <span className="truncate max-w-[200px]">{item.title}</span>
                        <span className="text-[10px] text-indigo-600 dark:text-indigo-400">
                          {item.workspaceName}
                        </span>
                      </Link>
                    )
                  )}
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* MODE 1: DAFTAR — Bagian 1: Tugas Pribadi */}
      {viewMode === "list" && showPersonal && (
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold tracking-tight">Tugas Pribadi</h2>
          </div>

          {filteredPersonal.length === 0 ? (
            <Card className="border-dashed bg-muted/10">
              <CardContent className="py-8 flex flex-col items-center text-center gap-3">
                <div className="space-y-1 max-w-md">
                  <p className="text-xs font-medium">
                    {personalTasks.length === 0
                      ? "Belum ada tugas pribadi"
                      : "Tidak ada tugas pribadi yang cocok dengan filter"}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    Buat daftar tugas belajar pribadi Anda sendiri di sini tanpa perlu bergabung ke ruang kolaborasi.
                  </p>
                </div>
                {personalTasks.length === 0 && <PersonalTaskFormDialog courses={courses} />}
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardContent className="p-0 divide-y text-xs">
                {filteredPersonal.map((task) => {
                  const isDone = task.status === TaskStatus.DONE;
                  const isPending = pendingTaskId === task.id;
                  const prio = PRIORITY_BADGE_MAP[task.priority];
                  const isOverdue =
                    !isDone && task.deadline && new Date(task.deadline).getTime() < referenceNowMs;

                  return (
                    <div
                      key={task.id}
                      className="p-3.5 sm:p-4 flex flex-col gap-2.5 hover:bg-muted/20 transition-colors"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-2.5 min-w-0 flex-1">
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() =>
                              handleStatusChange(
                                task.id,
                                isDone ? TaskStatus.TODO : TaskStatus.DONE
                              )
                            }
                            aria-label={isDone ? "Tandai belum selesai" : "Tandai selesai"}
                            className="mt-0.5 text-muted-foreground hover:text-primary transition-colors shrink-0"
                          >
                            {isDone ? (
                              <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                            ) : (
                              <Circle className="h-4 w-4" />
                            )}
                          </button>

                          <div className="space-y-1 min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`font-semibold text-sm ${
                                  isDone ? "line-through text-muted-foreground" : ""
                                }`}
                              >
                                {task.title}
                              </span>
                              <Badge variant="outline" className={`text-[10px] ${prio.className}`}>
                                {prio.label}
                              </Badge>
                              {task.course && (
                                <Badge variant="secondary" className="text-[10px]">
                                  {task.course.name}
                                </Badge>
                              )}
                              {isOverdue && (
                                <Badge variant="destructive" className="text-[10px]">
                                  Melewati tenggat
                                </Badge>
                              )}
                            </div>

                            {task.description && (
                              <p className="text-[11px] text-muted-foreground leading-relaxed line-clamp-2">
                                {task.description}
                              </p>
                            )}

                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                              <span>
                                {task.deadline
                                  ? `Tenggat: ${formatWib(task.deadline, "datetime-short")} WIB`
                                  : "Tanpa tenggat waktu"}
                              </span>
                              {task.attachmentUrl && (
                                <a
                                  href={task.attachmentUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-primary hover:underline"
                                >
                                  Referensi <ExternalLink className="h-3 w-3" />
                                </a>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          <Select
                            value={task.status}
                            disabled={isPending}
                            onValueChange={(val) => {
                              if (val) handleStatusChange(task.id, val as TaskStatus);
                            }}
                          >
                            <SelectTrigger className="h-7 w-[112px] text-[11px]">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value={TaskStatus.TODO} className="text-xs">
                                Belum
                              </SelectItem>
                              <SelectItem value={TaskStatus.IN_PROGRESS} className="text-xs">
                                Dikerjakan
                              </SelectItem>
                              <SelectItem value={TaskStatus.REVIEW} className="text-xs">
                                Tinjau
                              </SelectItem>
                              <SelectItem value={TaskStatus.DONE} className="text-xs">
                                Selesai
                              </SelectItem>
                            </SelectContent>
                          </Select>

                          {task.deadline && (
                            <a
                              href={buildGoogleCalendarTaskUrl({
                                title: task.title,
                                deadline: task.deadline,
                                description: task.description,
                                courseName: task.course?.name ?? null,
                                workspaceName: "Pribadi",
                                attachmentUrl: task.attachmentUrl,
                              })}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Tambahkan ke Google Calendar"
                              aria-label="Tambahkan ke Google Calendar"
                            >
                              <Button variant="outline" size="sm" className="h-7 px-2 text-[11px]">
                                <CalendarPlus className="h-3 w-3" />
                              </Button>
                            </a>
                          )}

                          <Link href="/app/focus" title="Mulai sesi fokus di Ruang Fokus">
                            <Button variant="outline" size="sm" className="h-7 px-2 text-[11px] gap-1">
                              <Timer className="h-3 w-3" />
                              <span className="hidden md:inline">Fokus</span>
                            </Button>
                          </Link>

                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-7 px-2 text-[11px]"
                            disabled={isPending}
                            onClick={() => setEditingTask(task)}
                            title="Edit tugas pribadi"
                          >
                            <Edit3 className="h-3 w-3" />
                          </Button>

                          {confirmDeleteId === task.id ? (
                            <div className="flex items-center gap-1">
                              <Button
                                type="button"
                                variant="destructive"
                                size="sm"
                                className="h-7 px-2 text-[11px]"
                                disabled={isPending}
                                onClick={() => handleDelete(task.id)}
                              >
                                Yakin Hapus
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-7 px-2 text-[11px]"
                                onClick={() => setConfirmDeleteId(null)}
                              >
                                Batal
                              </Button>
                            </div>
                          ) : (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="h-7 px-2 text-[11px] text-red-600 dark:text-red-400 hover:bg-red-500/10"
                              disabled={isPending}
                              onClick={() => setConfirmDeleteId(task.id)}
                              title="Hapus tugas pribadi"
                            >
                              <Trash2 className="h-3 w-3" />
                            </Button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          )}
        </section>
      )}

      {/* MODE 1: DAFTAR — Bagian 2: Tugas Lintas Ruang Kolaborasi */}
      {viewMode === "list" && showWorkspace && (
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold tracking-tight flex items-center gap-1.5">
              <Users className="h-4 w-4 text-primary" />
              Tugas Ruang Kolaborasi
            </h2>
            <span className="text-[11px] text-muted-foreground">
              {joinedWorkspaceCount} ruang belajar tergabung
            </span>
          </div>

          {joinedWorkspaceCount === 0 ? (
            <Card className="border-dashed bg-muted/10">
              <CardContent className="py-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
                <p className="text-muted-foreground">
                  Anda belum bergabung ke ruang kolaborasi mana pun. Tugas Pribadi di atas tetap berjalan penuh tanpa ruang.
                </p>
                <CreateWorkspaceDialog />
              </CardContent>
            </Card>
          ) : filteredWorkspace.length === 0 ? (
            <Card>
              <CardContent className="py-6 text-center text-xs text-muted-foreground">
                {workspaceTasks.length === 0
                  ? "Belum ada tugas aktif pada ruang kolaborasi Anda."
                  : "Tidak ada tugas ruang yang cocok dengan filter."}
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardContent className="p-0 divide-y text-xs">
                {filteredWorkspace.map((task) => {
                  const prio = PRIORITY_BADGE_MAP[task.priority];
                  return (
                    <div
                      key={task.id}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-muted/20 transition-colors"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-sm">{task.title}</span>
                          <Badge variant="outline" className={`text-[10px] ${prio.className}`}>
                            {prio.label}
                          </Badge>
                          <Badge variant="secondary" className="text-[10px]">
                            {STATUS_LABEL_MAP[task.myStatus]} ({task.myProgress}%)
                          </Badge>
                        </div>
                        <p className="text-[11px] text-muted-foreground">
                          {task.workspace.name} • {task.course?.name || "Umum"}
                          {task.deadline
                            ? ` • Tenggat: ${formatWib(task.deadline, "datetime-short")} WIB`
                            : ""}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {task.deadline && (
                          <a
                            href={buildGoogleCalendarTaskUrl({
                              title: task.title,
                              deadline: task.deadline,
                              courseName: task.course?.name ?? null,
                              workspaceName: task.workspace.name,
                            })}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Tambahkan ke Google Calendar"
                            aria-label="Tambahkan ke Google Calendar"
                          >
                            <Button variant="outline" size="sm" className="h-7 px-2 text-[11px]">
                              <CalendarPlus className="h-3 w-3" />
                            </Button>
                          </a>
                        )}
                        <Link href={`/w/${task.workspace.slug}/tasks`}>
                          <Button variant="outline" size="sm" className="h-7 text-xs gap-1">
                            Buka di Ruang <ArrowRight className="h-3 w-3" />
                          </Button>
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          )}
        </section>
      )}

      {/* Dialog Edit Tugas Pribadi */}
      <PersonalTaskFormDialog
        mode="edit"
        task={editingTask}
        courses={courses}
        open={Boolean(editingTask)}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setEditingTask(null);
        }}
      />
    </div>
  );
}
