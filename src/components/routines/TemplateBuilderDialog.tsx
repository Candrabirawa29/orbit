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
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  CourseScheduleWindow,
  ROUTINE_AREAS,
  ROUTINE_CATEGORIES,
  ROUTINE_DIFFICULTIES,
  ROUTINE_LINKED_MODULES,
  RoutineArea,
  RoutineCategory,
  RoutineDifficulty,
  RoutineItemInput,
  RoutineLinkedModule,
  formatMinuteToHHMM,
  inferTimeBlockFromMinute,
  simulateRoutinePlan,
} from "@/lib/routines/routine-logic";
import type { RoutineTemplateDto } from "@/lib/routines/routine-queries";
import { Plus, Save, Trash2 } from "lucide-react";

interface TemplateBuilderDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingTemplate?: RoutineTemplateDto | null;
  courseSchedules: CourseScheduleWindow[];
  workspaces?: { id: string; name: string; slug: string; role: string }[];
  isBusy: boolean;
  onSave: (payload: {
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
  }) => Promise<void>;
}

function hhmmToMinute(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(":");
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 480;
  return Math.max(0, Math.min(1439, h * 60 + m));
}

function makeDefaultDraftItem(order: number): RoutineItemInput {
  return {
    timeBlock: "MORNING",
    startMinute: 360,
    durationMin: 30,
    title: "",
    description: "",
    area: "DISCIPLINE",
    linkedModule: "NONE",
    isEssential: true,
    order,
  };
}

export function TemplateBuilderDialog({
  open,
  onOpenChange,
  editingTemplate,
  courseSchedules,
  workspaces = [],
  isBusy,
  onSave,
}: TemplateBuilderDialogProps) {
  const [title, setTitle] = React.useState("");
  const [subtitle, setSubtitle] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [category, setCategory] = React.useState<RoutineCategory>("SELF_DEVELOPMENT");
  const [difficulty, setDifficulty] = React.useState<RoutineDifficulty>("INTERMEDIATE");
  const [durationDays, setDurationDays] = React.useState<number>(30);
  const [scope, setScope] = React.useState<"PRIVATE" | "WORKSPACE">("PRIVATE");
  const [selectedWorkspaceId, setSelectedWorkspaceId] = React.useState<string>("");
  const [items, setItems] = React.useState<RoutineItemInput[]>([makeDefaultDraftItem(1)]);

  React.useEffect(() => {
    if (!open) return;
    if (editingTemplate) {
      setTitle(editingTemplate.title);
      setSubtitle(editingTemplate.subtitle ?? "");
      setDescription(editingTemplate.description);
      setCategory(editingTemplate.category);
      setDifficulty(editingTemplate.difficulty);
      setDurationDays(editingTemplate.durationDays);
      const nextScope = editingTemplate.scope === "WORKSPACE" && workspaces.length > 0 ? "WORKSPACE" : "PRIVATE";
      setScope(nextScope);
      setSelectedWorkspaceId(editingTemplate.workspaceId ?? workspaces[0]?.id ?? "");
      setItems(
        editingTemplate.items.length > 0
          ? editingTemplate.items.map((item, idx) => ({
              timeBlock: item.timeBlock,
              startMinute: item.startMinute,
              durationMin: item.durationMin,
              title: item.title,
              description: item.description ?? "",
              area: item.area,
              linkedModule: item.linkedModule,
              isEssential: item.isEssential,
              order: idx + 1,
            }))
          : [makeDefaultDraftItem(1)]
      );
    } else {
      setTitle("");
      setSubtitle("");
      setDescription("");
      setCategory("SELF_DEVELOPMENT");
      setDifficulty("INTERMEDIATE");
      setDurationDays(30);
      setScope("PRIVATE");
      setSelectedWorkspaceId(workspaces[0]?.id ?? "");
      setItems([makeDefaultDraftItem(1)]);
    }
  }, [open, editingTemplate, workspaces]);

  const simulation = React.useMemo(
    () =>
      simulateRoutinePlan(
        items.filter((i) => i.title.trim().length > 0),
        courseSchedules
      ),
    [items, courseSchedules]
  );

  const handleUpdateItem = (idx: number, patch: Partial<RoutineItemInput>) => {
    setItems((prev) =>
      prev.map((item, i) => {
        if (i !== idx) return item;
        const next = { ...item, ...patch };
        if (patch.startMinute !== undefined) {
          next.timeBlock = inferTimeBlockFromMinute(patch.startMinute);
        }
        return next;
      })
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedItems = items
      .filter((i) => i.title.trim().length >= 2)
      .map((i, idx) => ({
        ...i,
        title: i.title.trim(),
        description: i.description?.trim() || null,
        timeBlock: inferTimeBlockFromMinute(i.startMinute),
        order: idx + 1,
      }));

    if (title.trim().length < 3 || description.trim().length < 10 || cleanedItems.length === 0) {
      return;
    }

    await onSave({
      templateId: editingTemplate?.id,
      title: title.trim(),
      subtitle: subtitle.trim() || null,
      description: description.trim(),
      category,
      difficulty,
      durationDays: Math.max(7, Math.min(90, durationDays || 30)),
      scope: scope === "WORKSPACE" && workspaces.length > 0 ? "WORKSPACE" : "PRIVATE",
      workspaceId:
        scope === "WORKSPACE" && workspaces.length > 0
          ? selectedWorkspaceId || workspaces[0]?.id || null
          : null,
      tags: [
        ROUTINE_CATEGORIES.find((c) => c.value === category)?.label ?? "System",
        `${durationDays} Hari`,
      ],
      items: cleanedItems,
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-base font-bold">
            {editingTemplate
              ? `Edit Template (Rilis v${editingTemplate.version + 1}.0)`
              : "Buat Life System Template Baru"}
          </DialogTitle>
          <DialogDescription className="text-xs">
            Rancang blueprint sistem harianmu. Anggota lain dapat mensimulasikan beban waktu,
            mengadopsi, atau men-fork template ini.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="font-medium">Judul Sistem / Template</label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Contoh: Deep Coder Morning System"
                required
                minLength={3}
                maxLength={80}
                className="text-xs h-8"
              />
            </div>

            <div className="space-y-1">
              <label className="font-medium">Subjudul Singkat (Opsional)</label>
              <Input
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="Tagline 1 kalimat tujuan sistem ini"
                maxLength={140}
                className="text-xs h-8"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="font-medium">Deskripsi &amp; Filosofi Sistem (min. 10 karakter)</label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Jelaskan untuk siapa template ini dirancang dan hasil yang ingin dibangun..."
              required
              minLength={10}
              rows={2}
              className="text-xs"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="space-y-1">
              <label className="font-medium">Kategori</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as RoutineCategory)}
                className="w-full h-8 rounded-md border bg-background px-2 text-xs"
              >
                {ROUTINE_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="font-medium">Tingkat</label>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as RoutineDifficulty)}
                className="w-full h-8 rounded-md border bg-background px-2 text-xs"
              >
                {ROUTINE_DIFFICULTIES.map((d) => (
                  <option key={d.value} value={d.value}>
                    {d.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="font-medium">Target Siklus (Hari)</label>
              <Input
                type="number"
                min={7}
                max={90}
                value={durationDays}
                onChange={(e) => setDurationDays(Number(e.target.value))}
                className="h-8 text-xs"
              />
            </div>

            <div className="space-y-1">
              <label className="font-medium">Visibilitas Template</label>
              <select
                value={scope}
                onChange={(e) => setScope(e.target.value as "PRIVATE" | "WORKSPACE")}
                className="w-full h-8 rounded-md border bg-background px-2 text-xs"
              >
                <option value="PRIVATE">Pribadi (Hanya Saya)</option>
                {workspaces.length > 0 && (
                  <option value="WORKSPACE">Bagikan ke Ruang Belajar</option>
                )}
              </select>
            </div>
          </div>

          {scope === "WORKSPACE" && workspaces.length > 0 && (
            <div className="space-y-1">
              <label className="font-medium">Pilih Ruang Belajar Tujuan</label>
              <select
                value={selectedWorkspaceId}
                onChange={(e) => setSelectedWorkspaceId(e.target.value)}
                className="w-full h-8 rounded-md border bg-background px-2 text-xs"
              >
                {workspaces.map((ws) => (
                  <option key={ws.id} value={ws.id}>
                    {ws.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Live Simulation Bar inside Builder */}
          <div className="rounded-lg border bg-muted/20 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span>
              Simulasi Beban: <strong>{simulation.totalItems} item</strong> ·{" "}
              <strong>{simulation.totalHoursLabel}/hari</strong>
            </span>
            {simulation.courseConflicts.length > 0 && (
              <Badge variant="outline" className="text-[10px] border-amber-500/40 text-amber-600">
                {simulation.courseConflicts.length} slot bersinggungan jadwal kuliahmu
              </Badge>
            )}
          </div>

          {/* Items List */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-foreground">Daftar Aktivitas Harian</span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setItems((prev) => [...prev, makeDefaultDraftItem(prev.length + 1)])
                }
                disabled={items.length >= 24}
                className="h-7 text-[11px] gap-1 cursor-pointer"
              >
                <Plus className="h-3 w-3" />
                Tambah Aktivitas
              </Button>
            </div>

            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {items.map((item, idx) => (
                <div key={idx} className="rounded-lg border bg-muted/15 p-2.5 space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                    <div className="sm:col-span-3">
                      <Input
                        type="time"
                        value={formatMinuteToHHMM(item.startMinute)}
                        onChange={(e) =>
                          handleUpdateItem(idx, { startMinute: hhmmToMinute(e.target.value) })
                        }
                        className="h-7 text-xs font-mono"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <Input
                        type="number"
                        min={5}
                        max={240}
                        value={item.durationMin}
                        onChange={(e) =>
                          handleUpdateItem(idx, {
                            durationMin: Math.max(5, Math.min(240, Number(e.target.value) || 15)),
                          })
                        }
                        placeholder="Menit"
                        className="h-7 text-xs"
                        title="Durasi (menit)"
                      />
                    </div>
                    <div className="sm:col-span-6">
                      <Input
                        value={item.title}
                        onChange={(e) => handleUpdateItem(idx, { title: e.target.value })}
                        placeholder="Nama aktivitas rutin..."
                        className="h-7 text-xs"
                        required
                      />
                    </div>
                    <div className="sm:col-span-1 flex justify-end">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={items.length <= 1}
                        onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                        className="h-7 w-7 text-muted-foreground hover:text-destructive cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-center">
                    <select
                      value={item.area}
                      onChange={(e) =>
                        handleUpdateItem(idx, { area: e.target.value as RoutineArea })
                      }
                      className="h-7 rounded-md border bg-background px-2 text-[11px]"
                    >
                      {ROUTINE_AREAS.map((a) => (
                        <option key={a.value} value={a.value}>
                          Area: {a.shortLabel}
                        </option>
                      ))}
                    </select>

                    <select
                      value={item.linkedModule}
                      onChange={(e) =>
                        handleUpdateItem(idx, {
                          linkedModule: e.target.value as RoutineLinkedModule,
                        })
                      }
                      className="h-7 rounded-md border bg-background px-2 text-[11px]"
                    >
                      {ROUTINE_LINKED_MODULES.map((m) => (
                        <option key={m.value} value={m.value}>
                          Aksi: {m.label}
                        </option>
                      ))}
                    </select>

                    <label className="flex items-center gap-1.5 text-[11px] cursor-pointer px-1">
                      <input
                        type="checkbox"
                        checked={item.isEssential}
                        onChange={(e) =>
                          handleUpdateItem(idx, { isEssential: e.target.checked })
                        }
                        className="accent-primary"
                      />
                      <span>Aktivitas Inti (Recovery Mode)</span>
                    </label>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <DialogFooter className="pt-2 border-t gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onOpenChange(false)}
              className="text-xs"
            >
              Batal
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={
                isBusy ||
                title.trim().length < 3 ||
                description.trim().length < 10 ||
                items.every((i) => i.title.trim().length < 2)
              }
              className="text-xs gap-1.5 cursor-pointer"
            >
              <Save className="h-3.5 w-3.5" />
              {isBusy ? "Menyimpan..." : editingTemplate ? "Simpan Versi Baru" : "Publikasikan Template"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
