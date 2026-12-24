import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth/session";
import { visibleCoursesWhere } from "@/lib/courses/course-filter";
import { buildVisibleTasksForUserWhere } from "@/lib/tasks/personal-task-logic";
import { FocusRoomClient } from "@/components/focus/FocusRoomClient";

export const dynamic = "force-dynamic";

export default async function PersonalFocusPage() {
  const session = await requireUser();
  const userId = session.user!.id;
  const userWorkspaceIds = session.workspaces.map((w) => w.id);

  const [courses, tasks] = await Promise.all([
    prisma.course.findMany({
      where: visibleCoursesWhere(session),
      select: { id: true, name: true, code: true, kind: true, workspaceId: true },
      orderBy: { name: "asc" },
    }),
    prisma.task.findMany({
      where: buildVisibleTasksForUserWhere(userId, userWorkspaceIds, { onlyPending: true }),
      select: { id: true, title: true, courseId: true, workspaceId: true },
      orderBy: [{ deadline: "asc" }, { createdAt: "desc" }],
      take: 60,
    }),
  ]);

  return <FocusRoomClient courses={courses} tasks={tasks} />;
}
