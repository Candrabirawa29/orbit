"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { TemplatePreviewDialog } from "./TemplatePreviewDialog";
import { TemplateBuilderDialog } from "./TemplateBuilderDialog";
import { MySystemCustomizer } from "./MySystemCustomizer";
import {
  ROUTINE_AREAS,
  ROUTINE_CATEGORIES,
  ROUTINE_DIFFICULTIES,
  ROUTINE_LINKED_MODULES,
  ROUTINE_TIME_BLOCKS,
  RoutineCategory,
  RoutineItemInput,
  filterVisibleRoutineItems,
  formatMinuteToHHMM,
  simulateRoutinePlan,
} from "@/lib/routines/routine-logic";
import type {
  RoutineTemplateDto,
  RoutineWorkspaceData,
} from "@/lib/routines/routine-queries";
import {
  adoptRoutineTemplateAction,
  deleteRoutineTemplateAction,
  deleteUserRoutineItemAction,
  forkRoutineTemplateAction,
  saveRoutineTemplateAction,
  switchActiveUserRoutineAction,
  toggleRoutineDailyCheckAction,
  toggleUserRecoveryModeAction,
  upsertUserRoutineItemAction,
} from "@/actions/routines";
import { toast } from "sonner";
import {
  ArrowRight,
  CheckCircle2,
  Circle,
  Clock,
  Compass,
  GitFork,
  HeartPulse,
  Layers,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Users,
  Wind,
} from "lucide-react";

interface LifeSystemsClientProps {
  initialData: RoutineWorkspaceData;
  currentUserId: string;
  workspaces?: { id: string; name: string; slug: string; role: string }[];
}

const AREA_BADGE_MAP: Record<string, string> = {
  PHYSICAL: "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  INTELLECTUAL: "border-sky-500/35 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  MENTAL: "border-violet-500/35 bg-violet-500/10 text-violet-700 dark:text-violet-300",
  DISCIPLINE: "border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300",
};

export function LifeSystemsClient({
  initialData,
  currentUserId,
  workspaces = [],
}: LifeSystemsClientProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = React.useState<"today" | "explore" | "customize">(
    initialData.activeRoutine ? "today" : "explore"
  );
  const [searchQuery, setSearchQuery] = React.useState("");
  const [selectedCategory, setSelectedCategory] = React.useState<"ALL" | RoutineCategory>("ALL");

  const [previewTemplate, setPreviewTemplate] = React.useState<RoutineTemplateDto | null>(null);
  const [builderOpen, setBuilderOpen] = React.useState(false);
  const [editingTemplate, setEditingTemplate] = React.useState<RoutineTemplateDto | null>(null);
  const [isBusy, setIsBusy] = React.useState(false);

  // State optimistik checklist harian tanpa useEffect setState
  const [optimisticDoneIds, setOptimisticDoneIds] = React.useState<
    Record<string, { target: boolean; base: boolean }>
  >({});

  const { activeRoutine, templates, courseSchedules, allUserRoutines, verifiedToday } =
    initialData;

  const visibleItems = React.useMemo(() => {
    if (!activeRoutine) return [];
    return filterVisibleRoutineItems(activeRoutine.items, activeRoutine.recoveryMode);
  }, [activeRoutine]);

  const isItemDone = (itemId: string, defaultVal: boolean) => {
    const override = optimisticDoneIds[itemId];
    if (!override) return defaultVal;
    return override.base === defaultVal ? override.target : defaultVal;
  };

  const completedTodayCount = visibleItems.filter((i) =>
    isItemDone(i.id, i.completedToday)
  ).length;
  const todayProgressPercent =
    visibleItems.length > 0
      ? Math.round((completedTodayCount / visibleItems.length) * 100)
      : 0;

  const filteredTemplates = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return templates.filter((t) => {
      if (selectedCategory !== "ALL" && t.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.authorName.toLowerCase().includes(q) ||
        t.tags.some((tag) => tag.toLowerCase().includes(q))
      );
    });
  }, [templates, selectedCategory, searchQuery]);

  const handleToggleItem = async (itemId: string, currentVal: boolean) => {
    const nextVal = !currentVal;
    setOptimisticDoneIds((prev) => ({
      ...prev,
      [itemId]: { target: nextVal, base: currentVal },
    }));

    const res = await toggleRoutineDailyCheckAction({
      routineItemId: itemId,
      dayKey: initialData.todayKey,
    });

    if (!res.success) {
      setOptimisticDoneIds((prev) => {
        const clone = { ...prev };
        delete clone[itemId];
        return clone;
      });
      toast.error(res.error || "Gagal menyimpan progres checklist.");
      return;
    }

    if (res.verifiedSource === "FOCUS_SESSION") {
      toast.success("Terverifikasi otomatis dengan sesi Fokus hari ini!");
    } else if (res.verifiedSource === "BREATHING_SESSION") {
      toast.success("Terverifikasi dengan sesi Box Breathing hari ini!");
    }
    router.refresh();
  };

  const handleToggleRecoveryMode = async () => {
    if (!activeRoutine || isBusy) return;
    setIsBusy(true);
    try {
      const res = await toggleUserRecoveryModeAction({
        routineId: activeRoutine.id,
        recoveryMode: !activeRoutine.recoveryMode,
      });
      if (!res.success) {
        toast.error(res.error || "Gagal mengubah Recovery Mode.");
        return;
      }
      toast.success(
        !activeRoutine.recoveryMode
          ? "Recovery Mode aktif: hanya menampilkan aktivitas inti."
          : "Mode penuh aktif kembali."
      );
      router.refresh();
    } finally {
      setIsBusy(false);
    }
  };

  const handleAdopt = async (params: {
    templateId: string;
    strategy: "CREATE_ACTIVE" | "FUSION_MERGE";
    autoShiftConflicts: boolean;
  }) => {
    setIsBusy(true);
    try {
      const res = await adoptRoutineTemplateAction(params);
      if (!res.success) {
        toast.error(res.error || "Gagal mengadopsi template.");
        return;
      }
      setPreviewTemplate(null);
      setActiveTab("today");
      const msgParts = [
        params.strategy === "FUSION_MERGE"
          ? `Routine Fusion berhasil (+${res.addedCount ?? 0} aktivitas baru)`
          : "Template berhasil diadopsi sebagai rutinitas aktif!",
      ];
      if ((res.shiftedCount ?? 0) > 0) {
        msgParts.push(`${res.shiftedCount} jadwal otomatis digeser menghindari jam kuliah`);
      }
      if ((res.skippedDuplicates ?? 0) > 0) {
        msgParts.push(`${res.skippedDuplicates} duplikat dilewati`);
      }
      toast.success(msgParts.join(" · "));
      router.refresh();
    } finally {
      setIsBusy(false);
    }
  };

  const handleFork = async (templateId: string) => {
    setIsBusy(true);
    try {
      const res = await forkRoutineTemplateAction(templateId);
      if (!res.success) {
        toast.error(res.error || "Gagal melakukan fork template.");
        return;
      }
      setPreviewTemplate(null);
      toast.success("Template di-fork ke katalogmu! Klik Edit jika ingin memodifikasinya.");
      router.refresh();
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
    difficulty: "BEGINNER" | "INTERMEDIATE" | "INTENSE";
    durationDays: number;
    scope: "PRIVATE" | "WORKSPACE";
    workspaceId: string | null;
    tags: string[];
    items: RoutineItemInput[];
  }) => {
    setIsBusy(true);
    try {
      const res = await saveRoutineTemplateAction(payload);
      if (!res.success) {
        toast.error(res.error || "Gagal menyimpan template.");
        return;
      }
      setBuilderOpen(false);
      setEditingTemplate(null);
      toast.success(
        payload.templateId
          ? "Versi baru template berhasil dirilis!"
          : payload.scope === "WORKSPACE"
          ? "Template baru dibagikan ke katalog ruang belajar!"
          : "Template pribadi berhasil disimpan!"
      );
      router.refresh();
    } finally {
      setIsBusy(false);
    }
  };

  const handleDeleteTemplate = async (templateId: string) => {
    setIsBusy(true);
    try {
      const res = await deleteRoutineTemplateAction(templateId);
      if (!res.success) {
        toast.error(res.error || "Gagal menghapus template.");
        return;
      }
      toast.success("Template berhasil dihapus.");
      router.refresh();
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Unified Single-Row Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Life Systems
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Adopsi template rutinitas harian, cek bentrok jadwal, dan jaga konsistensi secara realistis.
          </p>
        </div>

        <Button
          type="button"
          size="sm"
          onClick={() => {
            setEditingTemplate(null);
            setBuilderOpen(true);
          }}
          className="h-9 rounded-lg px-3.5 text-xs font-semibold gap-1.5 cursor-pointer shrink-0"
        >
          <Plus className="h-3.5 w-3.5" />
          Buat Template
        </Button>
      </div>

      {/* Main Segmented Tabs Bar (DESIGN.md 3-Tab Pattern) */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
        <div
          role="tablist"
          aria-label="Navigasi Life Systems"
          className="inline-flex items-center gap-1 rounded-xl border border-border/80 bg-muted/40 p-1 overflow-x-auto max-w-full"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "today"}
            onClick={() => setActiveTab("today")}
            className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition whitespace-nowrap cursor-pointer ${
              activeTab === "today"
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
            <span>Eksekusi Hari Ini</span>
            {activeRoutine && (
              <span className="rounded-full bg-muted px-1.5 py-0.2 text-[10px] font-mono tabular-nums text-muted-foreground">
                {completedTodayCount}/{visibleItems.length}
              </span>
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "explore"}
            onClick={() => setActiveTab("explore")}
            className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition whitespace-nowrap cursor-pointer ${
              activeTab === "explore"
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Compass className="h-3.5 w-3.5 text-amber-500" />
            <span>Explore Templates</span>
            <span className="rounded-full bg-muted px-1.5 py-0.2 text-[10px] font-mono tabular-nums text-muted-foreground">
              {templates.length}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "customize"}
            onClick={() => setActiveTab("customize")}
            className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition whitespace-nowrap cursor-pointer ${
              activeTab === "customize"
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-primary" />
            <span>Kustomisasi</span>
          </button>
        </div>
      </div>

      {/* =====================================================================
          TAB 1: EKSEKUSI HARI INI (DAILY EXECUTION ENGINE)
         ===================================================================== */}
      {activeTab === "today" && (
        <div className="space-y-5">
          {!activeRoutine ? (
            <Card className="border bg-muted/15">
              <CardContent className="p-8 text-center space-y-3">
                <Layers className="h-10 w-10 text-primary mx-auto opacity-80" />
                <h2 className="text-base font-bold">Belum Ada Sistem Rutinitas Aktif</h2>
                <p className="text-xs text-muted-foreground max-w-lg mx-auto leading-relaxed">
                  Pilih blueprint dari katalog <strong>Explore Templates</strong> (seperti{" "}
                  <em>Perfect Man Routine</em> atau <em>The Academic Weapon</em>), simulasikan
                  bentroknya dengan jadwal kuliahmu, lalu adopsi ke akun pribadimu.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setActiveTab("explore")}
                    className="gap-1.5 cursor-pointer"
                  >
                    <Compass className="h-4 w-4" />
                    Buka Explore Templates
                  </Button>
                </div>
              </CardContent>
            </Card>
          ) : (
            <>
              {/* Header Ringkasan & Recovery Mode */}
              <Card className="border bg-card/90 shadow-xs">
                <CardContent className="p-4 sm:p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base font-bold text-foreground">
                          {activeRoutine.title}
                        </h2>
                        {activeRoutine.sourceTemplateTitle && (
                          <Badge variant="outline" className="text-[10px]">
                            Dari: {activeRoutine.sourceTemplateTitle} v{activeRoutine.adoptedVersion}
                          </Badge>
                        )}
                        {activeRoutine.recoveryMode && (
                          <Badge className="text-[10px] bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30">
                            Recovery Mode Aktif
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Konsistensi 7 hari terakhir:{" "}
                        <strong className="text-foreground">
                          {activeRoutine.last7DaysCompletionPercent}%
                        </strong>{" "}
                        · Aktivitas terverifikasi hari ini:{" "}
                        <span className="font-mono">
                          {verifiedToday.focusMinutesToday}m Fokus ·{" "}
                          {verifiedToday.breathingSessionsToday}x Napas
                        </span>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        variant={activeRoutine.recoveryMode ? "default" : "outline"}
                        size="sm"
                        disabled={isBusy}
                        onClick={handleToggleRecoveryMode}
                        className="h-8 text-xs gap-1.5 cursor-pointer"
                        title="Saat lelah/padat kuliah, cukup jalankan aktivitas inti tanpa merasa gagal"
                      >
                        <HeartPulse className="h-3.5 w-3.5" />
                        {activeRoutine.recoveryMode ? "Matikan Recovery" : "Recovery Mode"}
                      </Button>

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setActiveTab("customize")}
                        className="h-8 text-xs gap-1.5 cursor-pointer"
                      >
                        <SlidersHorizontal className="h-3.5 w-3.5" />
                        Atur Jam
                      </Button>
                    </div>
                  </div>

                  {/* Progress Bar */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-muted-foreground">
                        Progres Hari Ini ({completedTodayCount} dari {visibleItems.length} aktivitas)
                      </span>
                      <span className="font-mono font-bold text-primary">
                        {todayProgressPercent}%
                      </span>
                    </div>
                    <Progress value={todayProgressPercent} className="h-2" />
                  </div>
                </CardContent>
              </Card>

              {/* Checklist per Time Block */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {ROUTINE_TIME_BLOCKS.map((block) => {
                  const blockItems = visibleItems.filter((i) => i.timeBlock === block.value);
                  if (blockItems.length === 0) return null;

                  const blockDoneCount = blockItems.filter((i) =>
                    isItemDone(i.id, i.completedToday)
                  ).length;

                  return (
                    <Card key={block.value} className="border">
                      <CardHeader className="pb-2.5">
                        <div className="flex items-center justify-between">
                          <div>
                            <CardTitle className="text-sm font-semibold">{block.label}</CardTitle>
                            <p className="text-[11px] text-muted-foreground font-mono">
                              {block.rangeHint}
                            </p>
                          </div>
                          <Badge variant="outline" className="text-[11px] font-mono">
                            {blockDoneCount}/{blockItems.length}
                          </Badge>
                        </div>
                      </CardHeader>

                      <CardContent className="space-y-2">
                        {blockItems.map((item) => {
                          const done = isItemDone(item.id, item.completedToday);
                          const linkedMeta = ROUTINE_LINKED_MODULES.find(
                            (m) => m.value === item.linkedModule
                          );

                          return (
                            <div
                              key={item.id}
                              className={`rounded-xl border p-3 transition-colors flex items-start justify-between gap-2.5 ${
                                done
                                  ? "bg-emerald-500/6 border-emerald-500/30"
                                  : "bg-background hover:bg-muted/20"
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => handleToggleItem(item.id, done)}
                                className="flex items-start gap-2.5 text-left flex-1 min-w-0 cursor-pointer"
                              >
                                {done ? (
                                  <CheckCircle2 className="h-4.5 w-4.5 text-emerald-500 shrink-0 mt-0.5" />
                                ) : (
                                  <Circle className="h-4.5 w-4.5 text-muted-foreground shrink-0 mt-0.5" />
                                )}

                                <div className="space-y-1 min-w-0">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="font-mono text-[11px] font-semibold text-primary">
                                      {formatMinuteToHHMM(item.startMinute)}
                                    </span>
                                    <span
                                      className={`text-xs font-semibold ${
                                        done
                                          ? "line-through text-muted-foreground"
                                          : "text-foreground"
                                      }`}
                                    >
                                      {item.title}
                                    </span>
                                  </div>

                                  {item.description && (
                                    <p className="text-[11px] text-muted-foreground leading-relaxed">
                                      {item.description}
                                    </p>
                                  )}

                                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                    <Badge
                                      variant="outline"
                                      className={`text-[10px] ${AREA_BADGE_MAP[item.area] ?? ""}`}
                                    >
                                      {ROUTINE_AREAS.find((a) => a.value === item.area)?.shortLabel}
                                    </Badge>
                                    <span className="text-[10px] font-mono text-muted-foreground">
                                      {item.durationMin}m
                                    </span>
                                    {done &&
                                      (item.verifiedSourceToday === "FOCUS_SESSION" ||
                                        item.verifiedSourceToday === "BREATHING_SESSION") && (
                                        <Badge
                                          variant="outline"
                                          className="text-[9px] border-emerald-500/40 text-emerald-600 dark:text-emerald-400 gap-0.5"
                                        >
                                          <ShieldCheck className="h-2.5 w-2.5" />
                                          Terverifikasi
                                        </Badge>
                                      )}
                                  </div>
                                </div>
                              </button>

                              {/* Aksi langsung ke modul terkait di tab yang sama */}
                              {linkedMeta?.href && (
                                <Link
                                  href={linkedMeta.href}
                                  className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full border bg-muted/30 hover:bg-primary hover:text-primary-foreground hover:border-primary text-[10px] font-medium transition-colors"
                                  title={`Buka ${linkedMeta.label}`}
                                >
                                  {item.linkedModule === "BREATHING" && (
                                    <Wind className="h-3 w-3" />
                                  )}
                                  <span>
                                    {item.linkedModule === "FOCUS"
                                      ? "Fokus"
                                      : item.linkedModule === "BREATHING"
                                      ? "Napas"
                                      : item.linkedModule === "KOSAKATA"
                                      ? "Kosakata"
                                      : "Tugas"}
                                  </span>
                                  <ArrowRight className="h-2.5 w-2.5" />
                                </Link>
                              )}
                            </div>
                          );
                        })}
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}

      {/* =====================================================================
          TAB 2: EXPLORE TEMPLATES (KATALOG, SIMULASI, FORK & EFISIENSI)
         ===================================================================== */}
      {activeTab === "explore" && (
        <div className="space-y-4">
          {/* Search & Category Filters */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative w-full sm:w-72">
              <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari template, kategori, atau pembuat..."
                className="pl-8 h-8 text-xs"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedCategory("ALL")}
                className={`px-3 py-1 rounded-full text-xs border cursor-pointer transition-colors ${
                  selectedCategory === "ALL"
                    ? "bg-primary text-primary-foreground border-primary font-medium"
                    : "bg-muted/25 text-muted-foreground hover:text-foreground"
                }`}
              >
                Semua
              </button>
              {ROUTINE_CATEGORIES.map((cat) => (
                <button
                  key={cat.value}
                  type="button"
                  onClick={() => setSelectedCategory(cat.value)}
                  className={`px-3 py-1 rounded-full text-xs border cursor-pointer transition-colors ${
                    selectedCategory === cat.value
                      ? "bg-primary text-primary-foreground border-primary font-medium"
                      : "bg-muted/25 text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </div>

          {/* Grid Katalog */}
          {filteredTemplates.length === 0 ? (
            <Card className="border">
              <CardContent className="p-8 text-center text-xs text-muted-foreground">
                Tidak ada template yang cocok dengan pencarianmu.
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredTemplates.map((template) => {
                const sim = simulateRoutinePlan(template.items, courseSchedules);
                const canManageWorkspaceTemplate =
                  template.scope === "WORKSPACE" &&
                  Boolean(
                    template.workspaceId &&
                      workspaces.some(
                        (w) =>
                          w.id === template.workspaceId &&
                          (w.role === "OWNER" || w.role === "ADMIN")
                      )
                  );
                const canManage =
                  template.authorId === currentUserId ||
                  (canManageWorkspaceTemplate && !template.slug?.startsWith("starter-"));
                const catLabel =
                  ROUTINE_CATEGORIES.find((c) => c.value === template.category)?.label ??
                  template.category;
                const diffLabel =
                  ROUTINE_DIFFICULTIES.find((d) => d.value === template.difficulty)?.label ??
                  template.difficulty;

                return (
                  <Card
                    key={template.id}
                    className="border flex flex-col justify-between hover:border-primary/40 transition-colors"
                  >
                    <CardHeader className="pb-2 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant="outline" className="text-[10px]">
                            {catLabel}
                          </Badge>
                          <Badge variant="secondary" className="text-[10px]">
                            {diffLabel}
                          </Badge>
                        </div>
                        <span className="text-[10px] font-mono text-muted-foreground">
                          v{template.version}.0
                        </span>
                      </div>

                      <div>
                        <CardTitle className="text-sm font-bold leading-snug">
                          {template.title}
                        </CardTitle>
                        <p className="text-[11px] text-muted-foreground mt-0.5">
                          Oleh <span className="text-foreground font-medium">{template.authorName}</span>
                          {template.forkedFromTitle && (
                            <span className="block text-[10px] text-primary mt-0.5">
                              ↳ Fork dari {template.forkedFromTitle}
                            </span>
                          )}
                        </p>
                      </div>
                    </CardHeader>

                    <CardContent className="space-y-3 text-xs flex-1 flex flex-col justify-between">
                      <div className="space-y-2.5">
                        <p className="text-[11px] text-muted-foreground line-clamp-3 leading-relaxed">
                          {template.subtitle || template.description}
                        </p>

                        {/* 4 Mini Area Badges */}
                        <div className="flex flex-wrap gap-1">
                          {sim.areaBreakdown
                            .filter((a) => a.count > 0)
                            .map((a) => (
                              <Badge
                                key={a.area}
                                variant="outline"
                                className={`text-[9px] px-1.5 py-0 ${AREA_BADGE_MAP[a.area] ?? ""}`}
                              >
                                {a.label} {a.minutes}m
                              </Badge>
                            ))}
                        </div>

                        {/* Simulasi Beban & Jadwal */}
                        <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px] pt-1 border-t">
                          <span className="flex items-center gap-1 text-muted-foreground">
                            <Clock className="h-3 w-3" />
                            {sim.totalItems} aktivitas · {sim.totalHoursLabel}/h
                          </span>
                          <span
                            className={`text-[10px] font-medium ${
                              sim.courseConflicts.length > 0
                                ? "text-amber-600 dark:text-amber-400"
                                : "text-emerald-600 dark:text-emerald-400"
                            }`}
                          >
                            {sim.courseConflicts.length > 0
                              ? `${sim.courseConflicts.length} bentrok kuliah`
                              : "Cocok dg jadwal"}
                          </span>
                        </div>
                      </div>

                      {/* Footer Statistik Efektivitas & Tombol */}
                      <div className="space-y-2.5 pt-2">
                        <div className="flex items-center justify-between text-[10px] text-muted-foreground bg-muted/25 rounded-lg px-2.5 py-1.5">
                          <span className="flex items-center gap-1">
                            <Users className="h-3 w-3" /> {template.adoptersCount} pengadopsi
                          </span>
                          <span className="flex items-center gap-1">
                            <GitFork className="h-3 w-3" /> {template.forksCount} fork
                          </span>
                          <span className="flex items-center gap-1 font-medium text-foreground">
                            <Sparkles className="h-3 w-3 text-primary" />
                            {template.effectivenessPercent !== null
                              ? `${template.effectivenessPercent}% efektif`
                              : "Siap dicoba"}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => setPreviewTemplate(template)}
                            className="flex-1 h-8 text-xs cursor-pointer"
                          >
                            Preview &amp; Simulasi
                          </Button>

                          {canManage && (
                            <>
                              <Button
                                type="button"
                                variant="outline"
                                size="icon"
                                onClick={() => {
                                  setEditingTemplate(template);
                                  setBuilderOpen(true);
                                }}
                                className="h-8 w-8 cursor-pointer"
                                title="Edit & Rilis Versi Baru"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>

                              {!template.slug?.startsWith("starter-") && (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  disabled={isBusy}
                                  onClick={() => handleDeleteTemplate(template.id)}
                                  className="h-8 w-8 text-muted-foreground hover:text-destructive cursor-pointer"
                                  title="Hapus template"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* =====================================================================
          TAB 3: KUSTOMISASI SISTEMKU (MY SYSTEM CUSTOMIZER)
         ===================================================================== */}
      {activeTab === "customize" && (
        <MySystemCustomizer
          activeRoutine={activeRoutine}
          allUserRoutines={allUserRoutines}
          courseSchedules={courseSchedules}
          isBusy={isBusy}
          onSwitchRoutine={async (routineId) => {
            setIsBusy(true);
            try {
              const res = await switchActiveUserRoutineAction(routineId);
              if (!res.success) toast.error(res.error || "Gagal mengganti sistem aktif.");
              else {
                toast.success("Sistem rutinitas aktif diganti.");
                router.refresh();
              }
            } finally {
              setIsBusy(false);
            }
          }}
          onUpsertItem={async (params) => {
            setIsBusy(true);
            try {
              const res = await upsertUserRoutineItemAction(params);
              if (!res.success) toast.error(res.error || "Gagal memperbarui aktivitas.");
              else {
                toast.success("Perubahan aktivitas disimpan.");
                router.refresh();
              }
            } finally {
              setIsBusy(false);
            }
          }}
          onDeleteItem={async (itemId) => {
            setIsBusy(true);
            try {
              const res = await deleteUserRoutineItemAction(itemId);
              if (!res.success) toast.error(res.error || "Gagal menghapus aktivitas.");
              else {
                toast.success("Aktivitas dihapus.");
                router.refresh();
              }
            } finally {
              setIsBusy(false);
            }
          }}
          onGoExplore={() => setActiveTab("explore")}
        />
      )}

      {/* Dialog Preview & Simulasi */}
      <TemplatePreviewDialog
        template={previewTemplate}
        open={Boolean(previewTemplate)}
        onOpenChange={(open) => {
          if (!open) setPreviewTemplate(null);
        }}
        courseSchedules={courseSchedules}
        hasExistingRoutine={Boolean(activeRoutine)}
        isBusy={isBusy}
        onAdopt={handleAdopt}
        onFork={handleFork}
      />

      {/* Dialog Template Builder */}
      <TemplateBuilderDialog
        open={builderOpen}
        onOpenChange={(open) => {
          setBuilderOpen(open);
          if (!open) setEditingTemplate(null);
        }}
        editingTemplate={editingTemplate}
        courseSchedules={courseSchedules}
        workspaces={workspaces}
        isBusy={isBusy}
        onSave={handleSaveTemplate}
      />
    </div>
  );
}
