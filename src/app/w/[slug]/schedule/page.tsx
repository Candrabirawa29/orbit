import Link from "next/link";
import { Metadata } from "next";
import { WorkspaceRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getValidatedWorkspacePageContext } from "@/lib/auth/workspace-page";
import { getWorkspaceTypeLabels } from "@/lib/workspace-labels";
import { getWorkspaceTypePreset, workspaceHasModule } from "@/lib/workspace-modules";
import { WeeklySchedule } from "@/components/courses/WeeklySchedule";
import { WorkspaceScheduleSyncToggle } from "@/components/workspace/WorkspaceScheduleSyncToggle";
import { Card, CardContent } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { Calendar } from "lucide-react";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Jadwal Ruang",
};

interface WorkspaceSchedulePageProps {
  params: Promise<{ slug: string }>;
}

export default async function WorkspaceSchedulePage({
  params,
}: WorkspaceSchedulePageProps) {
  const { slug } = await params;
  const ctx = await getValidatedWorkspacePageContext(slug);
  const wsId = ctx.workspace.id;
  const preset = getWorkspaceTypePreset(ctx.workspace.type);
  const labels = getWorkspaceTypeLabels(ctx.workspace.type);
  const hasSchedule = workspaceHasModule(
    ctx.workspace.type,
    "schedule",
    ctx.workspace.enabledModules
  );

  if (!hasSchedule) {
    const canEditSettings =
      ctx.role === WorkspaceRole.OWNER || ctx.role === WorkspaceRole.ADMIN;
    return (
      <div className="space-y-6">
        <div className="border-b border-border/70 pb-4">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Jadwal — {ctx.workspace.name}
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Modul jadwal mingguan disesuaikan otomatis dengan tipe ruang belajar.
          </p>
        </div>

        <Card className="border-dashed bg-card/60">
          <CardContent className="py-10 flex flex-col items-center text-center space-y-3">
            <div className="h-10 w-10 rounded-xl bg-muted text-muted-foreground flex items-center justify-center">
              <Calendar className="h-5 w-5" />
            </div>
            <div className="space-y-1 max-w-md">
              <p className="text-sm font-semibold">
                Jadwal mingguan tidak aktif untuk tipe {labels.typeLabel}
              </p>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Modul Jadwal Mingguan aktif otomatis untuk tipe <strong>Kelas / Matkul</strong> dan{" "}
                <strong>Asrama / Pesantren</strong>.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <Link
                href={`/w/${ctx.workspace.slug}`}
                className={buttonVariants({ variant: "outline", size: "sm", className: "h-9 text-xs" })}
              >
                Kembali ke Beranda Ruang
              </Link>
              {canEditSettings && (
                <Link
                  href={`/w/${ctx.workspace.slug}/manage/settings`}
                  className={buttonVariants({ size: "sm", className: "h-9 text-xs" })}
                >
                  Ubah Tipe Ruang
                </Link>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const [schedules, regularCourses] = await Promise.all([
    prisma.courseSchedule.findMany({
      where: {
        course: {
          workspaceId: wsId,
          kind: "REGULAR",
          archivedAt: null,
          deletedAt: null,
        },
      },
      include: {
        course: { select: { id: true, name: true, code: true, lecturer: true } },
      },
      orderBy: [{ dayOfWeek: "asc" }, { startMinute: "asc" }],
    }),
    prisma.course.findMany({
      where: {
        workspaceId: wsId,
        kind: "REGULAR",
        archivedAt: null,
        deletedAt: null,
      },
      select: { id: true, name: true, code: true },
      orderBy: { name: "asc" },
    }),
  ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-border/70 pb-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            {preset.scheduleLabel ?? "Jadwal"} — {ctx.workspace.name}
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Jadwal rutin mingguan ruang ini otomatis tersinkron ke bagian Jadwal Hari Ini di Beranda Pribadi anggota.
          </p>
        </div>
        <div className="flex flex-wrap shrink-0 items-center gap-2">
          {!ctx.workspace.archivedAt && (
            <WorkspaceScheduleSyncToggle
              workspaceId={ctx.workspace.id}
              initialEnabled={ctx.membership.includeInSchedule !== false}
            />
          )}
          <Link
            href={`/w/${ctx.workspace.slug}/materials`}
            className={buttonVariants({
              variant: "outline",
              size: "sm",
              className: "h-9 text-xs shrink-0",
            })}
          >
            Lihat {labels.courseLabelPlural}
          </Link>
        </div>
      </div>

      <WeeklySchedule context={ctx} schedules={schedules} courses={regularCourses} />
    </div>
  );
}
