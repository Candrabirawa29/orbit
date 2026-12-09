"use client";

import * as React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  CourseScheduleWindow,
  ROUTINE_AREAS,
  ROUTINE_LINKED_MODULES,
  RoutineArea,
  RoutineLinkedModule,
  formatMinuteToHHMM,
  inferTimeBlockFromMinute,
  simulateRoutinePlan,
} from "@/lib/routines/routine-logic";
import type {
  UserRoutineDto,
  UserRoutineItemDto,
  UserRoutineSummaryTabItem,
} from "@/lib/routines/routine-queries";
import { AlertTriangle, CheckCircle2, Plus, Shield, Trash2 } from "lucide-react";

interface MySystemCustomizerProps {
  activeRoutine: UserRoutineDto | null;
  allUserRoutines: UserRoutineSummaryTabItem[];
  courseSchedules: CourseScheduleWindow[];
  isBusy: boolean;
  onSwitchRoutine: (routineId: string) => Promise<void>;
  onUpsertItem: (params: {
    routineId: string;
    item: {
      id?: string;
      startMinute: number;
      durationMin: number;
      title: string;
      description?: string | null;
      area: RoutineArea;
      linkedModule: RoutineLinkedModule;
      isEssential: boolean;
      isEnabled?: boolean;
    };
  }) => Promise<void>;
  onDeleteItem: (itemId: string) => Promise<void>;
  onGoExplore: () => void;
}

function hhmmToMinute(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(":");
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 480;
  return Math.max(0, Math.min(1439, h * 60 + m));
}

export function MySystemCustomizer({
  activeRoutine,
  allUserRoutines,
  courseSchedules,
  isBusy,
  onSwitchRoutine,
  onUpsertItem,
  onDeleteItem,
  onGoExplore,
}: MySystemCustomizerProps) {
  const [newTitle, setNewTitle] = React.useState("");
  const [newTime, setNewTime] = React.useState("07:00");
  const [newDuration, setNewDuration] = React.useState(25);
  const [newArea, setNewArea] = React.useState<RoutineArea>("INTELLECTUAL");
  const [newLinked, setNewLinked] = React.useState<RoutineLinkedModule>("NONE");
  const [newEssential, setNewEssential] = React.useState(true);

  const simulation = React.useMemo(() => {
    if (!activeRoutine) return null;
    return simulateRoutinePlan(activeRoutine.items, courseSchedules);
  }, [activeRoutine, courseSchedules]);

  if (!activeRoutine || !simulation) {
    return (
      <Card className="border">
        <CardContent className="p-8 text-center space-y-3">
          <p className="text-sm font-semibold">Belum ada Life System yang diadopsi</p>
          <p className="text-xs text-muted-foreground max-w-md mx-auto">
            Pilih dan adopsi template dari tab Explore terlebih dahulu, lalu kamu bisa
            menggeser jam, mengubah durasi, atau menambahkan aktivitas khusus di sini.
          </p>
          <Button type="button" size="sm" onClick={onGoExplore} className="cursor-pointer">
            Jelajahi Template
          </Button>
        </CardContent>
      </Card>
    );
  }

  const handleAddCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newTitle.trim().length < 2) return;
    await onUpsertItem({
      routineId: activeRoutine.id,
      item: {
        startMinute: hhmmToMinute(newTime),
        durationMin: Math.max(5, Math.min(240, newDuration || 25)),
        title: newTitle.trim(),
        area: newArea,
        linkedModule: newLinked,
        isEssential: newEssential,
      },
    });
    setNewTitle("");
  };

  return (
    <div className="space-y-5">
      {/* Daftar Sistem yang Tersimpan di Akun */}
      {allUserRoutines.length > 1 && (
        <Card className="border bg-muted/15">
          <CardContent className="p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-medium text-muted-foreground">
              Sistem Tersimpan di Akunmu ({allUserRoutines.length}):
            </span>
            <div className="flex flex-wrap gap-1.5">
              {allUserRoutines.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  disabled={r.isActive || isBusy}
                  onClick={() => onSwitchRoutine(r.id)}
                  className={`px-3 py-1 rounded-full border text-[11px] font-medium cursor-pointer transition-colors ${
                    r.isActive
                      ? "bg-primary text-primary-foreground border-primary"
                      : "bg-background text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {r.title} ({r.itemCount})
                </button>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Simulasi Beban & Bentrok Kuliah Sistem Aktif */}
      <Card className="border">
        <CardHeader className="pb-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-sm font-semibold">
              Kustomisasi &ldquo;{activeRoutine.title}&rdquo;
            </CardTitle>
            <div className="flex items-center gap-2 text-xs">
              <Badge variant="outline">Total {simulation.totalHoursLabel}/hari</Badge>
              {simulation.courseConflicts.length === 0 ? (
                <Badge
                  variant="outline"
                  className="border-emerald-500/40 text-emerald-600 dark:text-emerald-400 gap-1"
                >
                  <CheckCircle2 className="h-3 w-3" /> Bebas Bentrok Kuliah
                </Badge>
              ) : (
                <Badge
                  variant="outline"
                  className="border-amber-500/40 text-amber-600 dark:text-amber-400 gap-1"
                >
                  <AlertTriangle className="h-3 w-3" /> {simulation.courseConflicts.length} Bentrok Kuliah
                </Badge>
              )}
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-4 text-xs">
          {simulation.courseConflicts.length > 0 && (
            <div className="rounded-lg border border-amber-500/35 bg-amber-500/8 p-2.5 text-[11px] space-y-1">
              <div className="font-semibold text-amber-700 dark:text-amber-300">
                Aktivitas berikut bersinggungan dengan jadwal kuliahmu:
              </div>
              {simulation.courseConflicts.map((c, idx) => (
                <div key={idx} className="text-muted-foreground">
                  • <strong className="text-foreground">{c.itemTitle}</strong> ({c.itemWindow}) vs{" "}
                  {c.courseName} ({c.dayLabels.join(", ")} {c.courseWindow}) — coba ubah jam ke{" "}
                  <span className="font-mono font-semibold text-foreground">
                    {formatMinuteToHHMM(c.suggestedStartMinute)}
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* Daftar Item Aktif */}
          <div className="divide-y rounded-xl border bg-background">
            {activeRoutine.items.map((item: UserRoutineItemDto) => (
              <div
                key={item.id}
                className={`p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                  !item.isEnabled ? "opacity-55" : ""
                }`}
              >
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <Input
                    type="time"
                    value={formatMinuteToHHMM(item.startMinute)}
                    disabled={isBusy}
                    onChange={(e) => {
                      const nextMin = hhmmToMinute(e.target.value);
                      onUpsertItem({
                        routineId: activeRoutine.id,
                        item: {
                          id: item.id,
                          startMinute: nextMin,
                          durationMin: item.durationMin,
                          title: item.title,
                          description: item.description,
                          area: item.area,
                          linkedModule: item.linkedModule,
                          isEssential: item.isEssential,
                          isEnabled: item.isEnabled,
                        },
                      });
                    }}
                    className="w-24 h-7 text-xs font-mono"
                    title={`Blok: ${inferTimeBlockFromMinute(item.startMinute)}`}
                  />

                  <div className="min-w-0">
                    <div className="font-medium text-foreground truncate">{item.title}</div>
                    <div className="text-[11px] text-muted-foreground flex items-center gap-1.5">
                      <span>{item.durationMin} mnt</span>
                      <span>·</span>
                      <span>{ROUTINE_AREAS.find((a) => a.value === item.area)?.shortLabel}</span>
                      {item.linkedModule !== "NONE" && (
                        <>
                          <span>·</span>
                          <span className="text-primary font-medium">
                            Terhubung:{" "}
                            {
                              ROUTINE_LINKED_MODULES.find((m) => m.value === item.linkedModule)
                                ?.label
                            }
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                  <Button
                    type="button"
                    variant={item.isEssential ? "secondary" : "ghost"}
                    size="sm"
                    disabled={isBusy}
                    onClick={() =>
                      onUpsertItem({
                        routineId: activeRoutine.id,
                        item: {
                          id: item.id,
                          startMinute: item.startMinute,
                          durationMin: item.durationMin,
                          title: item.title,
                          description: item.description,
                          area: item.area,
                          linkedModule: item.linkedModule,
                          isEssential: !item.isEssential,
                          isEnabled: item.isEnabled,
                        },
                      })
                    }
                    className="h-7 px-2 text-[10px] gap-1 cursor-pointer"
                    title="Tandai tetap tampil saat Recovery Mode aktif"
                  >
                    <Shield className="h-3 w-3" />
                    {item.isEssential ? "Inti" : "Opsional"}
                  </Button>

                  <Button
                    type="button"
                    variant={item.isEnabled ? "outline" : "ghost"}
                    size="sm"
                    disabled={isBusy}
                    onClick={() =>
                      onUpsertItem({
                        routineId: activeRoutine.id,
                        item: {
                          id: item.id,
                          startMinute: item.startMinute,
                          durationMin: item.durationMin,
                          title: item.title,
                          description: item.description,
                          area: item.area,
                          linkedModule: item.linkedModule,
                          isEssential: item.isEssential,
                          isEnabled: !item.isEnabled,
                        },
                      })
                    }
                    className="h-7 px-2 text-[10px] cursor-pointer"
                  >
                    {item.isEnabled ? "Aktif" : "Nonaktif"}
                  </Button>

                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={isBusy}
                    onClick={() => onDeleteItem(item.id)}
                    className="h-7 w-7 text-muted-foreground hover:text-destructive cursor-pointer"
                    title="Hapus aktivitas"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </div>

          {/* Form Tambah Aktivitas Kustom */}
          <form
            onSubmit={handleAddCustom}
            className="rounded-xl border bg-muted/20 p-3 space-y-2.5"
          >
            <div className="font-semibold text-foreground text-xs">
              Tambah Aktivitas Kustom ke Rutinitas Saya
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <div className="sm:col-span-2">
                <Input
                  type="time"
                  value={newTime}
                  onChange={(e) => setNewTime(e.target.value)}
                  className="h-8 text-xs font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <Input
                  type="number"
                  min={5}
                  max={240}
                  value={newDuration}
                  onChange={(e) => setNewDuration(Number(e.target.value))}
                  className="h-8 text-xs"
                  title="Durasi (menit)"
                />
              </div>
              <div className="sm:col-span-4">
                <Input
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Contoh: Latihan Flutter / Lari Sore..."
                  className="h-8 text-xs"
                  required
                />
              </div>
              <div className="sm:col-span-2">
                <select
                  value={newArea}
                  onChange={(e) => setNewArea(e.target.value as RoutineArea)}
                  className="w-full h-8 rounded-md border bg-background px-2 text-xs"
                >
                  {ROUTINE_AREAS.map((a) => (
                    <option key={a.value} value={a.value}>
                      {a.shortLabel}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <select
                  value={newLinked}
                  onChange={(e) => setNewLinked(e.target.value as RoutineLinkedModule)}
                  className="w-full h-8 rounded-md border bg-background px-2 text-xs"
                >
                  {ROUTINE_LINKED_MODULES.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex items-center gap-1.5 text-[11px] text-muted-foreground cursor-pointer">
                <input
                  type="checkbox"
                  checked={newEssential}
                  onChange={(e) => setNewEssential(e.target.checked)}
                  className="accent-primary"
                />
                <span>Masukkan ke aktivitas inti (tetap tampil di Recovery Mode)</span>
              </label>

              <Button
                type="submit"
                size="sm"
                disabled={isBusy || newTitle.trim().length < 2}
                className="h-8 text-xs gap-1.5 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Tambah Aktivitas
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
