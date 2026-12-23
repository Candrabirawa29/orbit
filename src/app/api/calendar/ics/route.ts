import { NextRequest, NextResponse } from "next/server";
import { TaskStatus } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentSession, requireWorkspaceContext } from "@/lib/auth/session";
import {
  buildIcsCalendar,
  type IcsScheduleEventInput,
  type IcsTaskEventInput,
} from "@/lib/calendar/ics";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UuidSchema = z.string().uuid();

function safeFilename(raw: string): string {
  return (
    raw
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "orbit-kalender"
  );
}

export async function GET(req: NextRequest) {
  const session = await getCurrentSession();
  if (!session.user || !session.profile) {
    return NextResponse.json({ error: "Sesi tidak valid. Silakan login kembali." }, { status: 401 });
  }

  const userId = session.user.id;
  const scopeParam = req.nextUrl.searchParams.get("scope") || "all";
  const scope = scopeParam === "tasks" || scopeParam === "schedules" ? scopeParam : "all";
  const includeDone = req.nextUrl.searchParams.get("includeDone") === "1";
  const rawWorkspaceId = req.nextUrl.searchParams.get("workspaceId");

  let scopedWorkspace: { id: string; name: string; slug: string } | null = null;
  if (rawWorkspaceId) {
    if (!UuidSchema.safeParse(rawWorkspaceId).success) {
      return NextResponse.json({ error: "ID ruang tidak valid." }, { status: 400 });
    }
    try {
      const ctx = await requireWorkspaceContext(rawWorkspaceId);
      scopedWorkspace = {
        id: ctx.workspace.id,
        name: ctx.workspace.name,
        slug: ctx.workspace.slug,
      };
    } catch {
      return NextResponse.json(
        { error: "Akses ditolak: Anda bukan anggota ruang ini." },
        { status: 403 }
      );
    }
  }

  const wantTasks = scope === "all" || scope === "tasks";
  const wantSchedules = scope === "all" || scope === "schedules";

  let tasks: IcsTaskEventInput[] = [];
  let schedules: IcsScheduleEventInput[] = [];

  if (wantTasks) {
    if (scopedWorkspace) {
      const rows = await prisma.task.findMany({
        where: {
          workspaceId: scopedWorkspace.id,
          deletedAt: null,
          deadline: { not: null },
          OR: [{ targetType: "ALL" }, { assignments: { some: { profileId: userId } } }],
        },
        select: {
          id: true,
          title: true,
          description: true,
          deadline: true,
          attachmentUrl: true,
          course: { select: { name: true } },
          progresses: {
            where: { profileId: userId },
            select: { status: true },
          },
        },
        orderBy: { deadline: "asc" },
        take: 150,
      });

      tasks = rows
        .filter((t) => includeDone || t.progresses[0]?.status !== TaskStatus.DONE)
        .flatMap((t) =>
          t.deadline
            ? [
                {
                  id: t.id,
                  title: t.title,
                  deadline: t.deadline,
                  description: t.description,
                  courseName: t.course?.name ?? null,
                  workspaceName: scopedWorkspace!.name,
                  attachmentUrl: t.attachmentUrl,
                  isDone: t.progresses[0]?.status === TaskStatus.DONE,
                },
              ]
            : []
        );
    } else {
      const activeWorkspaceIds = session.workspaces
        .filter((w) => !w.archivedAt)
        .map((w) => w.id);

      const [personalRows, workspaceRows] = await Promise.all([
        prisma.task.findMany({
          where: {
            workspaceId: null,
            createdById: userId,
            deletedAt: null,
            deadline: { not: null },
            ...(includeDone ? {} : { status: { not: TaskStatus.DONE } }),
          },
          select: {
            id: true,
            title: true,
            description: true,
            deadline: true,
            status: true,
            attachmentUrl: true,
            course: { select: { name: true } },
          },
          orderBy: { deadline: "asc" },
          take: 150,
        }),
        activeWorkspaceIds.length > 0
          ? prisma.task.findMany({
              where: {
                workspaceId: { in: activeWorkspaceIds },
                deletedAt: null,
                deadline: { not: null },
                OR: [{ targetType: "ALL" }, { assignments: { some: { profileId: userId } } }],
              },
              select: {
                id: true,
                title: true,
                description: true,
                deadline: true,
                attachmentUrl: true,
                workspace: { select: { name: true } },
                course: { select: { name: true } },
                progresses: {
                  where: { profileId: userId },
                  select: { status: true },
                },
              },
              orderBy: { deadline: "asc" },
              take: 150,
            })
          : Promise.resolve([]),
      ]);

      tasks = [
        ...personalRows.flatMap((t) =>
          t.deadline
            ? [
                {
                  id: t.id,
                  title: t.title,
                  deadline: t.deadline,
                  description: t.description,
                  courseName: t.course?.name ?? null,
                  workspaceName: "Pribadi",
                  attachmentUrl: t.attachmentUrl,
                  isDone: t.status === TaskStatus.DONE,
                },
              ]
            : []
        ),
        ...workspaceRows
          .filter((t) => includeDone || t.progresses[0]?.status !== TaskStatus.DONE)
          .flatMap((t) =>
            t.deadline
              ? [
                  {
                    id: t.id,
                    title: t.title,
                    deadline: t.deadline,
                    description: t.description,
                    courseName: t.course?.name ?? null,
                    workspaceName: t.workspace?.name ?? null,
                    attachmentUrl: t.attachmentUrl,
                    isDone: t.progresses[0]?.status === TaskStatus.DONE,
                  },
                ]
              : []
          ),
      ];
    }
  }

  if (wantSchedules) {
    let targetWsIds: string[] = [];
    if (scopedWorkspace) {
      targetWsIds = [scopedWorkspace.id];
    } else {
      const memberships = await prisma.workspaceMember.findMany({
        where: {
          profileId: userId,
          includeInSchedule: true,
          workspace: { deletedAt: null, archivedAt: null },
        },
        select: { workspaceId: true },
      });
      targetWsIds = memberships.map((m) => m.workspaceId);
    }

    if (targetWsIds.length > 0) {
      const schedRows = await prisma.courseSchedule.findMany({
        where: {
          course: {
            workspaceId: { in: targetWsIds },
            deletedAt: null,
            archivedAt: null,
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
              name: true,
              code: true,
              lecturer: true,
              workspace: { select: { name: true } },
            },
          },
        },
        orderBy: [{ dayOfWeek: "asc" }, { startMinute: "asc" }],
        take: 150,
      });

      schedules = schedRows.map((s) => ({
        id: s.id,
        courseName: s.course.name,
        courseCode: s.course.code,
        lecturer: s.course.lecturer,
        room: s.room,
        dayOfWeek: s.dayOfWeek,
        startMinute: s.startMinute,
        endMinute: s.endMinute,
        workspaceName: s.course.workspace?.name ?? null,
      }));
    }
  }

  const calName = scopedWorkspace
    ? scope === "schedules"
      ? `Orbit — Jadwal ${scopedWorkspace.name}`
      : scope === "tasks"
        ? `Orbit — Tugas ${scopedWorkspace.name}`
        : `Orbit — ${scopedWorkspace.name}`
    : scope === "schedules"
      ? "Orbit — Jadwal Kuliah"
      : scope === "tasks"
        ? "Orbit — Tenggat Tugas"
        : "Orbit — Tugas & Jadwal Kuliah";

  const fileStem = safeFilename(
    scopedWorkspace ? `orbit-${scopedWorkspace.slug}-${scope}` : `orbit-${scope}`
  );

  const icsContent = buildIcsCalendar({
    calendarName: calName,
    tasks,
    schedules,
  });

  return new NextResponse(icsContent, {
    status: 200,
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="${fileStem}.ics"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
