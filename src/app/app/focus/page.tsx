import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth/session";
import { visibleCoursesWhere } from "@/lib/courses/course-filter";
import { FocusRoomClient } from "@/components/focus/FocusRoomClient";
import { Badge } from "@/components/ui/badge";

export const dynamic = "force-dynamic";

export default async function PersonalFocusPage() {
  const session = await requireUser();
  const userWorkspaceIds = session.workspaces.map((w) => w.id);

  const [courses, tasks] = await Promise.all([
    prisma.course.findMany({
      where: visibleCoursesWhere(session),
      select: { id: true, name: true, code: true, kind: true },
      orderBy: { name: "asc" },
    }),
    userWorkspaceIds.length > 0
      ? prisma.task.findMany({
          where: {
            workspaceId: { in: userWorkspaceIds },
            deletedAt: null,
            OR: [
              { courseId: null },
              { course: { archivedAt: null, deletedAt: null } },
            ],
          },
          select: { id: true, title: true, courseId: true },
          orderBy: [{ deadline: "asc" }, { createdAt: "desc" }],
          take: 50,
        })
      : Promise.resolve([]),
  ]);

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b pb-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold tracking-tight">Ruang Fokus Belajar</h1>
            <Badge
              variant="outline"
              className="text-[10px] bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
            >
              Pribadi
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Tingkatkan konsentrasi belajar dengan metode Pomodoro atau Stopwatch. Berfungsi penuh tanpa harus bergabung ruang.
          </p>
        </div>
      </div>

      <FocusRoomClient courses={courses} tasks={tasks} />
    </div>
  );
}
