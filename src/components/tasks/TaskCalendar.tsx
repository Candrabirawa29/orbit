"use client";

import * as React from "react";
import { WorkspaceContext } from "@/lib/auth/session";
import { formatRelativeDeadline } from "@/lib/date";
import { wibDayKey, formatWib, parseWibLocal } from "@/lib/datetime";


import { TaskDetailData, TaskDetailModal } from "./TaskDetailModal";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Calendar as CalendarIcon, Clock, CheckCircle2, Send } from "lucide-react";

interface TaskCalendarProps {
  tasks: TaskDetailData[];
  context: WorkspaceContext;
  courses?: { id: string; name: string; code?: string | null }[];
  members?: { id: string; name: string | null; email?: string | null }[];
}

export function TaskCalendar({ tasks, context, courses = [], members = [] }: TaskCalendarProps) {
  const [selectedTask, setSelectedTask] = React.useState<TaskDetailData | null>(null);
  const [detailOpen, setDetailOpen] = React.useState(false);

  // Filter & sort tasks by deadline
  const tasksWithDeadline = React.useMemo(() => {
    return tasks
      .filter((t) => t.deadline !== null)
      .sort((a, b) => {
        const timeA = parseWibLocal(a.deadline)?.getTime() ?? 0;
        const timeB = parseWibLocal(b.deadline)?.getTime() ?? 0;
        return timeA - timeB;
      });
  }, [tasks]);

  const tasksWithoutDeadline = React.useMemo(() => {
    return tasks.filter((t) => t.deadline === null);
  }, [tasks]);

  // Kelompokkan berdasarkan tanggal menggunakan wibDayKey
  const groupedTasks = React.useMemo(() => {
    const map = new Map<string, { label: string; items: TaskDetailData[] }>();
    for (const t of tasksWithDeadline) {
      const key = wibDayKey(t.deadline);
      if (!key) continue;
      if (!map.has(key)) {
        map.set(key, {
          label: formatWib(t.deadline, "day-date"),
          items: [],
        });
      }
      map.get(key)!.items.push(t);
    }
    // Urutkan berdasarkan tanggal (YYYY-MM-DD)
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [tasksWithDeadline]);

  const priorityColor = {
    LOW: "border-l-zinc-400",
    MEDIUM: "border-l-blue-500",
    HIGH: "border-l-amber-500",
    URGENT: "border-l-red-500",
  };

  return (
    <div className="space-y-6">
      <div className="space-y-4">
        {groupedTasks.length === 0 ? (
          <div className="p-8 text-center border rounded-lg bg-card text-muted-foreground text-xs">
            Belum ada tugas yang memiliki batas waktu (deadline).
          </div>
        ) : (
          groupedTasks.map(([dayKey, group]) => (
            <div key={dayKey} className="space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-foreground px-1">
                <CalendarIcon className="h-4 w-4 text-primary" />
                <span>{group.label}</span>
                <span className="text-[11px] text-muted-foreground font-normal">
                  ({group.items.length} tugas)
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {group.items.map((task) => {
                  const deadline = formatRelativeDeadline(task.deadline);
                  const myProg = task.progresses.find(
                    (p) => p.profileId === context.user.id
                  );

                  return (
                    <Card
                      key={task.id}
                      onClick={() => {
                        setSelectedTask(task);
                        setDetailOpen(true);
                      }}
                      className={`cursor-pointer hover:shadow-sm transition-all border-l-4 ${
                        priorityColor[task.priority]
                      } bg-card`}
                    >
                      <CardContent className="p-3 space-y-2 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            {task.course ? (
                              <Badge variant="secondary" className="text-[10px] font-medium py-0 h-4">
                                {task.course.name}
                              </Badge>
                            ) : (
                              <span className="text-[11px] text-muted-foreground">Umum</span>
                            )}
                            <Badge variant="outline" className="text-[10px] uppercase font-semibold">
                              {task.priority}
                            </Badge>
                          </div>

                          {task.submissionUrl && (
                            <a
                              href={task.submissionUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="inline-flex items-center gap-1 text-[10px] font-semibold text-primary bg-primary/10 hover:bg-primary/20 px-1.5 py-0.5 rounded transition-colors"
                            >
                              <Send className="h-2.5 w-2.5" />
                              Kumpulkan
                            </a>
                          )}
                        </div>

                        <div className="font-semibold text-xs leading-snug line-clamp-2">
                          {task.title}
                        </div>

                        <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-1 border-t">
                          <span className="flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            {deadline.text}
                          </span>
                          {myProg && (
                            <span className="flex items-center gap-1 font-medium text-foreground">
                              <CheckCircle2 className="h-3 w-3 text-primary" />
                              {myProg.progress}%
                            </span>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            </div>
          ))
        )}

        {tasksWithoutDeadline.length > 0 && (
          <div className="pt-4 border-t space-y-2">
            <div className="text-xs font-semibold text-muted-foreground px-1">
              Tugas Tanpa Batas Waktu ({tasksWithoutDeadline.length})
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {tasksWithoutDeadline.map((task) => (
                <Card
                  key={task.id}
                  onClick={() => {
                    setSelectedTask(task);
                    setDetailOpen(true);
                  }}
                  className="cursor-pointer hover:shadow-sm transition-all bg-card"
                >
                  <CardContent className="p-3 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between gap-1">
                      <div className="font-medium text-xs line-clamp-1">{task.title}</div>
                      {task.submissionUrl && (
                        <a
                          href={task.submissionUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1 text-[10px] font-semibold text-primary bg-primary/10 hover:bg-primary/20 px-1.5 py-0.5 rounded shrink-0"
                        >
                          <Send className="h-2.5 w-2.5" />
                          Kumpulkan
                        </a>
                      )}
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      {task.course ? task.course.name : "Umum"}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        )}
      </div>

      <TaskDetailModal
        task={selectedTask}
        open={detailOpen}
        onOpenChange={setDetailOpen}
        context={context}
        courses={courses}
        members={members}
      />
    </div>
  );
}
