import Link from "next/link";
import { Metadata } from "next";
import { TemplateScope, WorkspaceRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getValidatedWorkspacePageContext } from "@/lib/auth/workspace-page";
import { canManageWorkspaceSettings } from "@/lib/auth/rbac";
import { getWorkspaceTypeLabels } from "@/lib/workspace-labels";
import { workspaceHasModule } from "@/lib/workspace-modules";
import { getUserCourseScheduleWindows, type RoutineTemplateDto } from "@/lib/routines/routine-queries";
import type {
  RoutineArea,
  RoutineCategory,
  RoutineDifficulty,
  RoutineLinkedModule,
  RoutineTimeBlock,
} from "@/lib/routines/routine-logic";
import { WorkspaceRoutinesClient } from "@/components/routines/WorkspaceRoutinesClient";
import { Card, CardContent } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { Layers } from "lucide-react";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Template Rutinitas Ruang",
};

interface WorkspaceRoutinesPageProps {
  params: Promise<{ slug: string }>;
}

export default async function WorkspaceRoutinesPage({
  params,
}: WorkspaceRoutinesPageProps) {
  const { slug } = await params;
  const ctx = await getValidatedWorkspacePageContext(slug);
  const labels = getWorkspaceTypeLabels(ctx.workspace.type);
  const hasRoutines = workspaceHasModule(
    ctx.workspace.type,
    "routines",
    ctx.workspace.enabledModules
  );

  if (!hasRoutines) {
    const canEditSettings =
      ctx.role === WorkspaceRole.OWNER || ctx.role === WorkspaceRole.ADMIN;
    return (
      <div className="space-y-6">
        <div className="border-b border-border/70 pb-4">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Rutinitas — {ctx.workspace.name}
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Modul Template Rutinitas Bersama disesuaikan dengan konfigurasi modul ruang.
          </p>
        </div>

        <Card className="border-dashed bg-card/60">
          <CardContent className="py-10 flex flex-col items-center text-center space-y-3">
            <div className="h-10 w-10 rounded-xl bg-muted text-muted-foreground flex items-center justify-center">
              <Layers className="h-5 w-5" />
            </div>
            <div className="space-y-1 max-w-md">
              <p className="text-sm font-semibold">
                Template Rutinitas belum aktif di ruang {labels.typeLabel} ini
              </p>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Modul ini aktif otomatis pada tipe <strong>Asrama / Pesantren</strong> dan{" "}
                <strong>Komunitas / Riset</strong>, atau dapat diaktifkan manual di Pengaturan Ruang.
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
                  Atur Modul Ruang
                </Link>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const [rows, courseSchedules, existingRoutineCount] = await Promise.all([
    prisma.routineTemplate.findMany({
      where: {
        workspaceId: ctx.workspace.id,
        scope: TemplateScope.WORKSPACE,
        deletedAt: null,
      },
      include: {
        author: { select: { name: true } },
        forkedFrom: {
          select: {
            title: true,
            author: { select: { name: true } },
          },
        },
        items: { orderBy: { order: "asc" } },
        _count: { select: { adoptedRoutines: true, forks: true } },
      },
      orderBy: { updatedAt: "desc" },
    }),
    getUserCourseScheduleWindows(ctx.user.id),
    prisma.userRoutine.count({
      where: { userId: ctx.user.id, isActive: true },
    }),
  ]);

  const templates: RoutineTemplateDto[] = rows.map((tpl) => ({
    id: tpl.id,
    slug: tpl.slug,
    authorId: tpl.authorId,
    authorName: tpl.author?.name ?? "Pengurus Ruang",
    workspaceId: tpl.workspaceId,
    forkedFromId: tpl.forkedFromId,
    forkedFromTitle: tpl.forkedFrom?.title ?? null,
    forkedFromAuthorName: tpl.forkedFrom?.author?.name ?? null,
    title: tpl.title,
    subtitle: tpl.subtitle,
    description: tpl.description,
    category: tpl.category as RoutineCategory,
    difficulty: tpl.difficulty as RoutineDifficulty,
    durationDays: tpl.durationDays,
    version: tpl.version,
    scope: tpl.scope,
    publishStatus: tpl.publishStatus,
    isPublished: tpl.scope === TemplateScope.PUBLIC,
    tags: tpl.tags,
    adoptersCount: tpl._count.adoptedRoutines,
    forksCount: tpl._count.forks,
    effectivenessPercent: null,
    items: tpl.items.map((item) => ({
      id: item.id,
      timeBlock: item.timeBlock as RoutineTimeBlock,
      startMinute: item.startMinute,
      durationMin: item.durationMin,
      title: item.title,
      description: item.description,
      area: item.area as RoutineArea,
      linkedModule: item.linkedModule as RoutineLinkedModule,
      isEssential: item.isEssential,
      order: item.order,
    })),
    createdAt: tpl.createdAt.toISOString(),
    updatedAt: tpl.updatedAt.toISOString(),
  }));

  return (
    <WorkspaceRoutinesClient
      workspace={{
        id: ctx.workspace.id,
        name: ctx.workspace.name,
        slug: ctx.workspace.slug,
        role: ctx.role,
        isArchived: Boolean(ctx.workspace.archivedAt),
      }}
      templates={templates}
      courseSchedules={courseSchedules}
      hasExistingRoutine={existingRoutineCount > 0}
      canManage={canManageWorkspaceSettings(ctx)}
    />
  );
}
