"use client";

import * as React from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  CourseScheduleWindow,
  ROUTINE_AREAS,
  ROUTINE_CATEGORIES,
  ROUTINE_DIFFICULTIES,
  ROUTINE_TIME_BLOCKS,
  formatMinuteToHHMM,
  simulateRoutinePlan,
} from "@/lib/routines/routine-logic";
import type { RoutineTemplateDto } from "@/lib/routines/routine-queries";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  GitFork,
  Layers,
  ShieldAlert,
  Sparkles,
  Users,
} from "lucide-react";

interface TemplatePreviewDialogProps {
  template: RoutineTemplateDto | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  courseSchedules: CourseScheduleWindow[];
  hasExistingRoutine: boolean;
  isBusy: boolean;
  onAdopt: (params: {
    templateId: string;
    strategy: "CREATE_ACTIVE" | "FUSION_MERGE";
    autoShiftConflicts: boolean;
  }) => void;
  onFork: (templateId: string) => void;
}

const AREA_COLOR_CLASS: Record<string, string> = {
  PHYSICAL: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
  INTELLECTUAL: "bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30",
  MENTAL: "bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/30",
  DISCIPLINE: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
};

export function TemplatePreviewDialog({
  template,
  open,
  onOpenChange,
  courseSchedules,
  hasExistingRoutine,
  isBusy,
  onAdopt,
  onFork,
}: TemplatePreviewDialogProps) {
  const [autoShiftConflicts, setAutoShiftConflicts] = React.useState<boolean>(true);

  const simulation = React.useMemo(() => {
    if (!template) return null;
    return simulateRoutinePlan(template.items, courseSchedules);
  }, [template, courseSchedules]);

  if (!template || !simulation) return null;

  const categoryLabel =
    ROUTINE_CATEGORIES.find((c) => c.value === template.category)?.label ?? template.category;
  const difficultyLabel =
    ROUTINE_DIFFICULTIES.find((d) => d.value === template.difficulty)?.label ??
    template.difficulty;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-1.5 mb-1">
            <Badge variant="outline" className="text-[10px]">
              {categoryLabel}
            </Badge>
            <Badge variant="secondary" className="text-[10px]">
              {difficultyLabel}
            </Badge>
            <Badge variant="outline" className="text-[10px] font-mono">
              v{template.version}.0 · {template.durationDays} hari
            </Badge>
          </div>
          <DialogTitle className="text-lg font-bold">{template.title}</DialogTitle>
          <DialogDescription className="text-xs leading-relaxed">
            Oleh <strong className="text-foreground">{template.authorName}</strong>
            {template.forkedFromTitle && (
              <span>
                {" "}
                · Fork dari <strong>{template.forkedFromTitle}</strong>
              </span>
            )}
            {template.subtitle ? ` — ${template.subtitle}` : ""}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 text-xs">
          <p className="text-muted-foreground leading-relaxed">{template.description}</p>

          {/* Simulasi Beban & Metrik Efektivitas */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-lg border bg-muted/20 p-2.5">
              <div className="text-[10px] text-muted-foreground flex items-center gap-1">
                <Clock className="h-3 w-3" /> Total Beban
              </div>
              <div className="text-sm font-bold mt-0.5">{simulation.totalHoursLabel}/hari</div>
              <div className="text-[10px] text-muted-foreground">
                {simulation.totalItems} aktivitas ({simulation.essentialItemsCount} inti)
              </div>
            </div>

            <div className="rounded-lg border bg-muted/20 p-2.5">
              <div className="text-[10px] text-muted-foreground flex items-center gap-1">
                <Users className="h-3 w-3" /> Pengadopsi
              </div>
              <div className="text-sm font-bold mt-0.5">{template.adoptersCount} orang</div>
              <div className="text-[10px] text-muted-foreground">
                {template.forksCount} fork komunitas
              </div>
            </div>

            <div className="rounded-lg border bg-muted/20 p-2.5">
              <div className="text-[10px] text-muted-foreground flex items-center gap-1">
                <Sparkles className="h-3 w-3" /> Efektivitas Riil
              </div>
              <div className="text-sm font-bold mt-0.5">
                {template.effectivenessPercent !== null
                  ? `${template.effectivenessPercent}%`
                  : "Baru"}
              </div>
              <div className="text-[10px] text-muted-foreground">Konsistensi 14h</div>
            </div>

            <div className="rounded-lg border bg-muted/20 p-2.5">
              <div className="text-[10px] text-muted-foreground flex items-center gap-1">
                <AlertTriangle className="h-3 w-3" /> Bentrok Kuliah
              </div>
              <div
                className={`text-sm font-bold mt-0.5 ${
                  simulation.courseConflicts.length > 0
                    ? "text-amber-600 dark:text-amber-400"
                    : "text-emerald-600 dark:text-emerald-400"
                }`}
              >
                {simulation.courseConflicts.length > 0
                  ? `${simulation.courseConflicts.length} bentrok`
                  : "Aman"}
              </div>
              <div className="text-[10px] text-muted-foreground">Cek CourseSchedule</div>
            </div>
          </div>

          {/* 4 Development Areas Breakdown */}
          <div className="rounded-xl border bg-muted/15 p-3 space-y-2">
            <div className="text-[11px] font-semibold text-foreground">
              Distribusi 4 Area Pengembangan Diri
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {simulation.areaBreakdown.map((areaItem) => {
                const areaMeta = ROUTINE_AREAS.find((a) => a.value === areaItem.area);
                return (
                  <div key={areaItem.area} className="rounded-lg border bg-background p-2">
                    <div className="text-[10px] text-muted-foreground">
                      {areaMeta?.shortLabel ?? areaItem.label}
                    </div>
                    <div className="text-xs font-bold mt-0.5">
                      {areaItem.minutes} mnt{" "}
                      <span className="font-normal text-muted-foreground">({areaItem.percent}%)</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Peringatan Overload (Anti Toxic Productivity) */}
          {simulation.overloadWarning && (
            <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 flex items-start gap-2 text-amber-800 dark:text-amber-300">
              <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
              <p className="text-[11px] leading-relaxed">{simulation.overloadWarning}</p>
            </div>
          )}

          {/* Simulasi Bentrok Jadwal Kuliah */}
          {simulation.courseConflicts.length > 0 ? (
            <div className="rounded-lg border border-amber-500/40 bg-amber-500/8 p-3 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300">
                <AlertTriangle className="h-3.5 w-3.5" />
                <span>Simulasi Mendeteksi Bentrok dengan Jadwal Kuliahmu</span>
              </div>
              <ul className="space-y-1 text-[11px] text-muted-foreground list-disc pl-4">
                {simulation.courseConflicts.map((c, idx) => (
                  <li key={`${c.itemTitle}-${idx}`}>
                    <strong className="text-foreground">{c.itemTitle}</strong> ({c.itemWindow})
                    bentrok dengan <strong>{c.courseName}</strong> ({c.dayLabels.join(", ")}{" "}
                    {c.courseWindow}). Saran geser ke{" "}
                    <span className="font-mono font-semibold text-foreground">
                      {formatMinuteToHHMM(c.suggestedStartMinute)}
                    </span>
                    .
                  </li>
                ))}
              </ul>
              <label className="flex items-center gap-2 pt-1 text-[11px] font-medium text-foreground cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoShiftConflicts}
                  onChange={(e) => setAutoShiftConflicts(e.target.checked)}
                  className="rounded accent-primary"
                />
                <span>Geser otomatis aktivitas yang bentrok ke setelah jam kuliah</span>
              </label>
            </div>
          ) : (
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/8 p-2.5 flex items-center gap-2 text-[11px] text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>Tidak ada bentrok waktu dengan jadwal kuliah aktif di akunmu.</span>
            </div>
          )}

          {/* Timeline Aktivitas per Time Block */}
          <div className="space-y-3 pt-1">
            {ROUTINE_TIME_BLOCKS.map((block) => {
              const blockItems = template.items.filter((i) => i.timeBlock === block.value);
              if (blockItems.length === 0) return null;
              return (
                <div key={block.value} className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-muted-foreground border-b pb-1">
                    <span>{block.label}</span>
                    <span className="font-mono">{block.rangeHint}</span>
                  </div>
                  <div className="space-y-1.5">
                    {blockItems.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-start justify-between gap-2 rounded-lg border bg-background px-3 py-2"
                      >
                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-[11px] font-semibold text-primary">
                              {formatMinuteToHHMM(item.startMinute)}
                            </span>
                            <span className="font-medium text-foreground">{item.title}</span>
                            {item.isEssential && (
                              <Badge variant="outline" className="text-[9px] px-1.5 py-0">
                                Inti
                              </Badge>
                            )}
                          </div>
                          {item.description && (
                            <p className="text-[11px] text-muted-foreground">{item.description}</p>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <Badge
                            variant="outline"
                            className={`text-[10px] ${AREA_COLOR_CLASS[item.area] ?? ""}`}
                          >
                            {ROUTINE_AREAS.find((a) => a.value === item.area)?.shortLabel ??
                              item.area}
                          </Badge>
                          <span className="text-[10px] font-mono text-muted-foreground">
                            {item.durationMin}m
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <DialogFooter className="flex-wrap gap-2 pt-3 border-t">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isBusy}
            onClick={() => onFork(template.id)}
            className="text-xs gap-1.5 cursor-pointer"
          >
            <GitFork className="h-3.5 w-3.5" />
            Fork sebagai Template Baru
          </Button>

          {hasExistingRoutine && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={isBusy}
              onClick={() =>
                onAdopt({
                  templateId: template.id,
                  strategy: "FUSION_MERGE",
                  autoShiftConflicts,
                })
              }
              className="text-xs gap-1.5 cursor-pointer"
            >
              <Layers className="h-3.5 w-3.5" />
              Gabung ke Rutinitas Aktif (Fusion)
            </Button>
          )}

          <Button
            type="button"
            size="sm"
            disabled={isBusy}
            onClick={() =>
              onAdopt({
                templateId: template.id,
                strategy: "CREATE_ACTIVE",
                autoShiftConflicts,
              })
            }
            className="text-xs gap-1.5 cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {isBusy ? "Memproses..." : "Adopsi & Jadikan Aktif"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
