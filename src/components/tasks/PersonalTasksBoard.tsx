"use client";

import * as React from "react";
import Link from "next/link";
import { TaskPriority, TaskStatus } from "@prisma/client";
import {
  deletePersonalTaskAction,
  setPersonalTaskStatusAction,
} from "@/actions/personal-tasks";
import { formatWib } from "@/lib/datetime";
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
import {
  ArrowRight,
  CheckCircle2,
  Circle,
  Edit3,
  ExternalLink,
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

export function PersonalTasksBoard({
  personalTasks,
  workspaceTasks,
  courses,
  joinedWorkspaceCount,
  nowIso,
}: PersonalTasksBoardProps) {
  const referenceNowMs = React.useMemo(() => new Date(nowIso).getTime(), [nowIso]);
  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<string>("all");
  const [priorityFilter, setPriorityFilter] = React.useState<string>("all");
  const [scopeTab, setScopeTab] = React.useState<"all" | "personal" | "workspace">("all");
  const [editingTask, setEditingTask] = React.useState<PersonalTaskRow | null>(null);
  const [pendingTaskId, setPendingTaskId] = React.useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = React.useState<string | null>(null);

  const normalizedSearch = search.trim().toLowerCase();

  const filteredPersonal = React.useMemo(() => {
    return personalTasks.filter((t) => {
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
  }, [personalTasks, normalizedSearch, statusFilter, priorityFilter]);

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

  const activePersonalCount = personalTasks.filter((t) => t.status !== TaskStatus.DONE).length;
  const donePersonalCount = personalTasks.filter((t) => t.status === TaskStatus.DONE).length;

  const handleStatusChange = async (taskId: string, nextStatus: TaskStatus) => {
    setPendingTaskId(taskId);
    try {
      await setPersonalTaskStatusAction(taskId, nextStatus);
      toast.success(
        nextStatus === TaskStatus.DONE
          ? "Tugas pribadi ditandai selesai!"
          : `Status diperbarui ke ${STATUS_LABEL_MAP[nextStatus]}.`
      );
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Gagal memperbarui status.");
    } finally {
      setPendingTaskId(null);
    }
  };

  const handleDelete = async (taskId: string) => {
    setPendingTaskId(taskId);
    try {
      await deletePersonalTaskAction(taskId);
      setConfirmDeleteId(null);
      toast.success("Tugas pribadi berhasil dihapus.");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Gagal menghapus tugas.");
    } finally {
      setPendingTaskId(null);
    }
  };

  const showPersonal = scopeTab === "all" || scopeTab === "personal";
  const showWorkspace = scopeTab === "all" || scopeTab === "workspace";

  return (
    <div className="space-y-5">
      {/* Ringkasan & Switch Tab */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border bg-muted/30 p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setScopeTab("all")}
            className={`px-3 py-1.5 rounded-md font-medium transition-colors ${
              scopeTab === "all"
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Semua ({personalTasks.length + workspaceTasks.length})
          </button>
          <button
            type="button"
            onClick={() => setScopeTab("personal")}
            className={`px-3 py-1.5 rounded-md font-medium transition-colors ${
              scopeTab === "personal"
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Pribadi ({personalTasks.length})
          </button>
          <button
            type="button"
            onClick={() => setScopeTab("workspace")}
            className={`px-3 py-1.5 rounded-md font-medium transition-colors ${
              scopeTab === "workspace"
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Ruang Kolaborasi ({workspaceTasks.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
          <span>{activePersonalCount} pribadi aktif</span>
          <span>•</span>
          <span>{donePersonalCount} selesai</span>
          <span>•</span>
          <span>{joinedWorkspaceCount} ruang tergabung</span>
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

      {/* Bagian 1: Tugas Pribadi */}
      {showPersonal && (
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold tracking-tight">Tugas Pribadi</h2>
            <span className="text-[11px] text-muted-foreground">
              Tersimpan privat hanya untuk akun Anda
            </span>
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

      {/* Bagian 2: Tugas Lintas Ruang Kolaborasi */}
      {showWorkspace && (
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
                      <Link href={`/w/${task.workspace.slug}/tasks`} className="shrink-0">
                        <Button variant="outline" size="sm" className="h-7 text-xs gap-1">
                          Buka di Ruang <ArrowRight className="h-3 w-3" />
                        </Button>
                      </Link>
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
