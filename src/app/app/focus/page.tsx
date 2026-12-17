import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth/session";
import { visibleCoursesWhere } from "@/lib/courses/course-filter";
import { buildVisibleTasksForUserWhere } from "@/lib/tasks/personal-task-logic";
import { FocusRoomClient } from "@/components/focus/FocusRoomClient";
import { Badge } from "@/components/ui/badge";
import { Timer } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function PersonalFocusPage() {
  const session = await requireUser();
  const userId = session.user!.id;
  const userWorkspaceIds = session.workspaces.map((w) => w.id);

  const [courses, tasks] = await Promise.all([
    prisma.course.findMany({
      where: visibleCoursesWhere(session),
      select: { id: true, name: true, code: true, kind: true },
      orderBy: { name: "asc" },
    }),
    prisma.task.findMany({
      where: buildVisibleTasksForUserWhere(userId, userWorkspaceIds, { onlyPending: true }),
      select: { id: true, title: true, courseId: true },
      orderBy: [{ deadline: "asc" }, { createdAt: "desc" }],
      take: 60,
    }),
  ]);

  return (
    <div className="space-y-6 max-w-4xl mx-auto pb-8">
      <div className="rounded-2xl border border-border/80 bg-gradient-to-br from-card via-card to-indigo-500/[0.05] p-5 shadow-xs">
        <div className="flex items-start gap-3.5">
          <div className="h-10 w-10 rounded-xl bg-indigo-500/12 text-indigo-600 dark:text-indigo-400 ring-1 ring-indigo-500/20 flex items-center justify-center shrink-0">
            <Timer className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight text-foreground">
                Ruang Fokus Belajar
              </h1>
              <Badge
                variant="outline"
                className="text-[10px] font-semibold border-indigo-500/30 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300"
              >
                Pomodoro &amp; Flowtime
              </Badge>
            </div>
            <p className="text-sm text-muted-foreground mt-0.5">
              Kelola sesi fokus mendalam tanpa distraksi dengan jeda terukur dan catatan sesi pribadi.
            </p>
          </div>
        </div>
      </div>

      <FocusRoomClient courses={courses} tasks={tasks} />
    </div>
  );
}
