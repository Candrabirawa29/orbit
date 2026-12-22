"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  adoptRoutineTemplateAction,
  forkRoutineTemplateAction,
  saveRoutineTemplateAction,
} from "@/actions/routines";
import {
  CourseScheduleWindow,
  ROUTINE_CATEGORIES,
  ROUTINE_DIFFICULTIES,
  RoutineCategory,
  RoutineDifficulty,
  RoutineItemInput,
} from "@/lib/routines/routine-logic";
import type { RoutineTemplateDto } from "@/lib/routines/routine-queries";
import { TemplatePreviewDialog } from "@/components/routines/TemplatePreviewDialog";
import { TemplateBuilderDialog } from "@/components/routines/TemplateBuilderDialog";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { ArrowRight, Clock, Layers, Plus, Users } from "lucide-react";

interface WorkspaceRoutinesClientProps {
  workspace: {
    id: string;
    name: string;
    slug: string;
    role: string;
    isArchived: boolean;
  };
  templates: RoutineTemplateDto[];
  courseSchedules: CourseScheduleWindow[];
  hasExistingRoutine: boolean;
  canManage: boolean;
}

export function WorkspaceRoutinesClient({
  workspace,
  templates,
  courseSchedules,
  hasExistingRoutine,
  canManage,
}: WorkspaceRoutinesClientProps) {
  const router = useRouter();
  const [selectedTemplate, setSelectedTemplate] = React.useState<RoutineTemplateDto | null>(null);
  const [previewOpen, setPreviewOpen] = React.useState(false);
  const [builderOpen, setBuilderOpen] = React.useState(false);
  const [isBusy, setIsBusy] = React.useState(false);

  const handleAdopt = async (params: {
    templateId: string;
    strategy: "CREATE_ACTIVE" | "FUSION_MERGE";
    autoShiftConflicts: boolean;
  }) => {
    setIsBusy(true);
    try {
      const res = await adoptRoutineTemplateAction(params);
      if (!res.success) {
        toast.error(res.error || "Gagal mengadopsi template rutinitas.");
        return;
      }
      toast.success("Template berhasil diadopsi ke Life Systems pribadimu.");
      setPreviewOpen(false);
      router.push("/app/routines");
      router.refresh();
    } catch {
      toast.error("Terjadi kesalahan saat mengadopsi template.");
    } finally {
      setIsBusy(false);
    }
  };

  const handleFork = async (templateId: string) => {
    setIsBusy(true);
    try {
      const res = await forkRoutineTemplateAction(templateId);
      if (!res.success) {
        toast.error(res.error || "Gagal menyalin template.");
        return;
      }
      toast.success("Salinan template dibuat di Life Systems pribadimu.");
      setPreviewOpen(false);
      router.push("/app/routines");
      router.refresh();
    } catch {
      toast.error("Terjadi kesalahan saat menyalin template.");
    } finally {
      setIsBusy(false);
    }
  };

  const handleSaveTemplate = async (payload: {
    templateId?: string;
    title: string;
    subtitle: string | null;
    description: string;
    category: RoutineCategory;
    difficulty: RoutineDifficulty;
    durationDays: number;
    scope: "PRIVATE" | "WORKSPACE";
    workspaceId: string | null;
    tags: string[];
    items: RoutineItemInput[];
  }) => {
    setIsBusy(true);
    try {
      const res = await saveRoutineTemplateAction({
        ...payload,
        scope: "WORKSPACE",
        workspaceId: workspace.id,
      });
      if (!res.success) {
        toast.error(res.error || "Gagal menyimpan template ruang.");
        return;
      }
      toast.success("Template rutinitas bersama berhasil disimpan.");
      setBuilderOpen(false);
      router.refresh();
    } catch {
      toast.error("Terjadi kesalahan saat menyimpan template ruang.");
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-border/70 pb-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Template Rutinitas — {workspace.name}
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Adopsi rutinitas harian bersama langsung ke Life Systems pribadimu. Progres harianmu tetap privat.
          </p>
        </div>
        <div className="flex flex-wrap shrink-0 items-center gap-2">
          <Link
            href="/app/routines"
            className={buttonVariants({ variant: "outline", size: "sm", className: "h-9 text-xs gap-1.5" })}
          >
            Life Systems Saya
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          {canManage && !workspace.isArchived && (
            <Button
              size="sm"
              className="h-9 text-xs gap-1.5"
              onClick={() => setBuilderOpen(true)}
            >
              <Plus className="h-3.5 w-3.5" />
              Buat Template Ruang
            </Button>
          )}
        </div>
      </div>

      {templates.length === 0 ? (
        <Card className="border-dashed bg-card/60">
          <CardContent className="py-10 flex flex-col items-center text-center space-y-3">
            <div className="h-10 w-10 rounded-xl bg-muted text-muted-foreground flex items-center justify-center">
              <Layers className="h-5 w-5" />
            </div>
            <div className="space-y-1 max-w-md">
              <p className="text-sm font-semibold">Belum ada template rutinitas bersama</p>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Pengurus ruang dapat menyusun jadwal rutinitas harian (seperti jadwal kajian,
                ritme belajar bareng, atau olahraga) untuk diadopsi semua anggota.
              </p>
            </div>
            {canManage && !workspace.isArchived && (
              <Button size="sm" className="h-8 text-xs gap-1.5" onClick={() => setBuilderOpen(true)}>
                <Plus className="h-3.5 w-3.5" />
                Buat Template Pertama
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {templates.map((tpl) => {
            const categoryLabel =
              ROUTINE_CATEGORIES.find((c) => c.value === tpl.category)?.label ?? tpl.category;
            const difficultyLabel =
              ROUTINE_DIFFICULTIES.find((d) => d.value === tpl.difficulty)?.label ?? tpl.difficulty;

            return (
              <Card
                key={tpl.id}
                className="flex flex-col justify-between border-border/80 shadow-xs hover:border-foreground/30 transition-colors"
              >
                <CardHeader className="p-4 pb-2 space-y-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant="outline" className="text-[10px]">
                      {categoryLabel}
                    </Badge>
                    <Badge variant="secondary" className="text-[10px]">
                      {difficultyLabel}
                    </Badge>
                  </div>
                  <CardTitle className="text-sm font-semibold leading-snug text-foreground">
                    {tpl.title}
                  </CardTitle>
                  {tpl.subtitle && (
                    <CardDescription className="text-xs line-clamp-2">
                      {tpl.subtitle}
                    </CardDescription>
                  )}
                </CardHeader>

                <CardContent className="p-4 pt-2 space-y-3 text-xs">
                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <Layers className="h-3 w-3" />
                      {tpl.items.length} aktivitas
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      {tpl.durationDays} hari
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3 w-3" />
                      {tpl.adoptersCount} adopsi
                    </span>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t">
                    <span className="text-[11px] text-muted-foreground truncate">
                      Oleh {tpl.authorName}
                    </span>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-xs"
                      onClick={() => {
                        setSelectedTemplate(tpl);
                        setPreviewOpen(true);
                      }}
                    >
                      Pratinjau &amp; Adopsi
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <TemplatePreviewDialog
        template={selectedTemplate}
        open={previewOpen}
        onOpenChange={setPreviewOpen}
        courseSchedules={courseSchedules}
        hasExistingRoutine={hasExistingRoutine}
        isBusy={isBusy}
        onAdopt={handleAdopt}
        onFork={handleFork}
      />

      {canManage && !workspace.isArchived && (
        <TemplateBuilderDialog
          open={builderOpen}
          onOpenChange={setBuilderOpen}
          courseSchedules={courseSchedules}
          workspaces={[
            {
              id: workspace.id,
              name: workspace.name,
              slug: workspace.slug,
              role: workspace.role,
            },
          ]}
          isBusy={isBusy}
          onSave={handleSaveTemplate}
        />
      )}
    </div>
  );
}
