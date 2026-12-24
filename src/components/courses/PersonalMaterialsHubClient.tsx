"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createExtraCourseAction } from "@/actions/courses";
import { deletePersonalMaterialAction } from "@/actions/personal-materials";
import {
  filterHubCourses,
  filterHubPersonalMaterials,
  filterHubSchedules,
  paginateItems,
  type HubCourseItem,
  type HubPersonalMaterialItem,
  type HubScheduleItem,
  type MaterialsHubScope,
  type MaterialsSwitcherWorkspace,
} from "@/lib/courses/materials-hub-logic";
import { DAYS_OF_WEEK_INDO, minutesToTimeString } from "@/lib/date";
import { getWibDayOfWeek } from "@/lib/datetime";
import {
  PersonalMaterialUploadDialog,
  type PersonalMaterialCourseOption,
} from "@/components/materials/PersonalMaterialUploadDialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PaginationBar } from "@/components/ui/pagination-bar";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import {
  Archive,
  ArrowRight,
  BookOpen,
  Calendar,
  CalendarPlus,
  CheckSquare,
  Clock,
  ExternalLink,
  FileText,
  Layers,
  Loader2,
  MapPin,
  MessageSquare,
  Plus,
  Search,
  Trash2,
  User,
  X,
} from "lucide-react";
import { toast } from "sonner";

interface PersonalMaterialsHubClientProps {
  initialScope?: MaterialsHubScope;
  activeWorkspaces: MaterialsSwitcherWorkspace[];
  archivedWorkspaces: MaterialsSwitcherWorkspace[];
  courses: HubCourseItem[];
  schedules: HubScheduleItem[];
  personalMaterials: HubPersonalMaterialItem[];
  uploadCourseOptions: PersonalMaterialCourseOption[];
  usedBytes: number;
  limitBytes: number;
}

const COURSES_PAGE_SIZE = 12;
const MATERIALS_PAGE_SIZE = 10;

function formatBytes(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function PersonalMaterialsHubClient({
  initialScope = "all",
  activeWorkspaces,
  archivedWorkspaces,
  courses,
  schedules,
  personalMaterials,
  uploadCourseOptions,
  usedBytes,
  limitBytes,
}: PersonalMaterialsHubClientProps) {
  const router = useRouter();
  const [scope, setScope] = React.useState<MaterialsHubScope>(initialScope);
  const [searchQuery, setSearchQuery] = React.useState("");
  const [selectedTopicId, setSelectedTopicId] = React.useState<string | null>(null);
  const [coursesPage, setCoursesPage] = React.useState(1);
  const [materialsPage, setMaterialsPage] = React.useState(1);

  // Add personal topic dialog
  const [topicDialogOpen, setTopicDialogOpen] = React.useState(false);
  const [topicName, setTopicName] = React.useState("");
  const [topicDesc, setTopicDesc] = React.useState("");
  const [isCreatingTopic, setIsCreatingTopic] = React.useState(false);

  // Delete personal material state
  const [deletingMaterialId, setDeletingMaterialId] = React.useState<string | null>(null);

  const currentDayOfWeek = React.useMemo(() => getWibDayOfWeek(), []);
  const [activeMobileDay, setActiveMobileDay] = React.useState<number>(currentDayOfWeek);

  const hasArchivedItems = React.useMemo(
    () =>
      archivedWorkspaces.length > 0 ||
      courses.some((c) => Boolean(c.archivedAt) || c.workspaceArchived),
    [archivedWorkspaces.length, courses]
  );

  // Reset pagination whenever scope, search, or topic filter changes
  const handleScopeChange = (nextScope: MaterialsHubScope) => {
    setScope(nextScope);
    setSelectedTopicId(null);
    setCoursesPage(1);
    setMaterialsPage(1);
  };

  const handleSearchChange = (value: string) => {
    setSearchQuery(value);
    setCoursesPage(1);
    setMaterialsPage(1);
  };

  const handleSelectTopicFilter = (courseId: string | null) => {
    setSelectedTopicId(courseId);
    setMaterialsPage(1);
  };

  const activeWorkspaceObj = React.useMemo(
    () => activeWorkspaces.find((ws) => ws.id === scope) ?? null,
    [activeWorkspaces, scope]
  );

  const filteredSchedules = React.useMemo(
    () => filterHubSchedules(schedules, scope),
    [schedules, scope]
  );

  const daysToShow = React.useMemo(() => {
    const hasWeekend = filteredSchedules.some((s) => s.dayOfWeek >= 6);
    return hasWeekend ? [1, 2, 3, 4, 5, 6, 7] : [1, 2, 3, 4, 5];
  }, [filteredSchedules]);

  const filteredCourses = React.useMemo(
    () => filterHubCourses(courses, scope, searchQuery),
    [courses, scope, searchQuery]
  );

  const paginatedCourses = React.useMemo(
    () => paginateItems(filteredCourses, coursesPage, COURSES_PAGE_SIZE),
    [filteredCourses, coursesPage]
  );

  const filteredPersonalMaterials = React.useMemo(
    () => filterHubPersonalMaterials(personalMaterials, scope, selectedTopicId, searchQuery),
    [personalMaterials, scope, selectedTopicId, searchQuery]
  );

  const paginatedMaterials = React.useMemo(
    () => paginateItems(filteredPersonalMaterials, materialsPage, MATERIALS_PAGE_SIZE),
    [filteredPersonalMaterials, materialsPage]
  );

  const selectedTopicObj = React.useMemo(
    () => courses.find((c) => c.id === selectedTopicId) ?? null,
    [courses, selectedTopicId]
  );

  const showPersonalMaterialsSection =
    scope === "all" || scope === "personal" || filteredPersonalMaterials.length > 0;

  const usedPercent =
    limitBytes > 0 ? Math.min(100, Math.round((usedBytes / limitBytes) * 100)) : 0;

  const icsHref = activeWorkspaceObj
    ? `/api/calendar/ics?scope=schedules&workspaceId=${encodeURIComponent(activeWorkspaceObj.id)}`
    : "/api/calendar/ics?scope=schedules";

  const handleCreateTopic = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = topicName.trim();
    if (trimmed.length < 2) {
      toast.error("Nama topik belajar mandiri minimal 2 karakter.");
      return;
    }
    setIsCreatingTopic(true);
    try {
      await createExtraCourseAction({
        name: trimmed,
        description: topicDesc.trim() || null,
      });
      toast.success("Topik belajar mandiri berhasil dibuat.");
      setTopicName("");
      setTopicDesc("");
      setTopicDialogOpen(false);
      router.refresh();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Gagal membuat topik baru.");
    } finally {
      setIsCreatingTopic(false);
    }
  };

  const handleDeletePersonalMaterial = async (mat: HubPersonalMaterialItem) => {
    if (!confirm(`Hapus materi pribadi "${mat.title}"? Tindakan ini tidak dapat dibatalkan.`)) {
      return;
    }
    setDeletingMaterialId(mat.id);
    try {
      await deletePersonalMaterialAction(mat.id);
      toast.success("Materi pribadi berhasil dihapus.");
      router.refresh();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Gagal menghapus materi pribadi.");
    } finally {
      setDeletingMaterialId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Unified Single-Row Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-border/70 pb-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Jadwal &amp; Materi
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Pantau jadwal mingguan, mata kuliah lintas ruang, serta materi pribadi Anda di satu tempat.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setTopicDialogOpen(true)}
            className="h-9 gap-1.5 rounded-lg text-xs cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Topik Mandiri</span>
          </Button>
          <PersonalMaterialUploadDialog
            courses={uploadCourseOptions}
            usedBytes={usedBytes}
            limitBytes={limitBytes}
            defaultCourseId={selectedTopicId}
          />
        </div>
      </div>

      {/* Dynamic Scope Switcher (Personal + Active Workspaces + Archive) */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div
          role="tablist"
          aria-label="Filter ruang jadwal dan materi"
          className="flex items-center gap-1 overflow-x-auto rounded-xl border border-border/60 bg-muted/40 p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={scope === "all"}
            onClick={() => handleScopeChange("all")}
            className={cn(
              "inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs transition-colors whitespace-nowrap cursor-pointer",
              scope === "all"
                ? "bg-background font-semibold text-foreground shadow-2xs"
                : "font-medium text-muted-foreground hover:bg-background/70 hover:text-foreground"
            )}
          >
            <Layers className="h-3.5 w-3.5 shrink-0" />
            <span>Semua</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={scope === "personal"}
            onClick={() => handleScopeChange("personal")}
            className={cn(
              "inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs transition-colors whitespace-nowrap cursor-pointer",
              scope === "personal"
                ? "bg-background font-semibold text-foreground shadow-2xs"
                : "font-medium text-muted-foreground hover:bg-background/70 hover:text-foreground"
            )}
          >
            <span>Pribadi</span>
          </button>

          {activeWorkspaces.length > 0 && (
            <span className="mx-0.5 h-4 w-px shrink-0 bg-border/80" aria-hidden="true" />
          )}

          {activeWorkspaces.map((ws) => (
            <button
              key={ws.id}
              type="button"
              role="tab"
              aria-selected={scope === ws.id}
              onClick={() => handleScopeChange(ws.id)}
              className={cn(
                "inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs transition-colors whitespace-nowrap cursor-pointer",
                scope === ws.id
                  ? "bg-background font-semibold text-foreground shadow-2xs"
                  : "font-medium text-muted-foreground hover:bg-background/70 hover:text-foreground"
              )}
            >
              <span className="max-w-[160px] truncate">{ws.name}</span>
            </button>
          ))}

          {hasArchivedItems && (
            <>
              <span className="mx-0.5 h-4 w-px shrink-0 bg-border/80" aria-hidden="true" />
              <button
                type="button"
                role="tab"
                aria-selected={scope === "archived"}
                onClick={() => handleScopeChange("archived")}
                className={cn(
                  "inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs transition-colors whitespace-nowrap cursor-pointer",
                  scope === "archived"
                    ? "bg-background font-semibold text-foreground shadow-2xs"
                    : "font-medium text-muted-foreground hover:bg-background/70 hover:text-foreground"
                )}
              >
                <Archive className="h-3.5 w-3.5 shrink-0" />
                <span>Arsip</span>
              </button>
            </>
          )}
        </div>

        <div className="relative w-full sm:w-64 shrink-0">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={searchQuery}
            onChange={(e) => handleSearchChange(e.target.value)}
            placeholder="Cari matkul, topik, materi..."
            className="h-9 pl-8 text-xs rounded-lg"
          />
        </div>
      </div>

      {/* Contextual shortcut when a specific workspace is selected */}
      {activeWorkspaceObj && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/70 bg-card px-4 py-2.5 text-xs">
          <span className="text-muted-foreground">
            Menampilkan jadwal dan mata kuliah dari{" "}
            <strong className="text-foreground">{activeWorkspaceObj.name}</strong>.
          </span>
          <Link
            href={`/w/${activeWorkspaceObj.slug}/materials`}
            className="inline-flex items-center gap-1 font-medium text-primary hover:underline whitespace-nowrap"
          >
            <span>Buka halaman ruang {activeWorkspaceObj.name}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      )}

      {/* SECTION 1: Jadwal Mingguan */}
      {filteredSchedules.length > 0 && (
        <section className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-base font-semibold text-foreground">
                <Calendar className="h-4 w-4 text-primary" />
                <span>Jadwal Mingguan</span>
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                {scope === "all"
                  ? "Gabungan jadwal aktif dari seluruh ruang berjadwal Anda."
                  : `Jadwal mingguan aktif pada ${activeWorkspaceObj?.name ?? "ruang terpilih"}.`}
              </p>
            </div>
            <a href={icsHref} download>
              <Button size="sm" variant="outline" className="h-8 gap-1.5 text-xs cursor-pointer">
                <CalendarPlus className="h-3.5 w-3.5" />
                <span>Ekspor .ics</span>
              </Button>
            </a>
          </div>

          {/* Desktop Grid */}
          <div
            className={cn(
              "hidden md:grid gap-3",
              daysToShow.length > 5 ? "md:grid-cols-7" : "md:grid-cols-5"
            )}
          >
            {daysToShow.map((day) => {
              const daySchedules = filteredSchedules
                .filter((s) => s.dayOfWeek === day)
                .sort((a, b) => a.startMinute - b.startMinute);
              const isToday = day === currentDayOfWeek;

              return (
                <div
                  key={day}
                  className={cn(
                    "flex min-h-[150px] flex-col rounded-xl border p-2.5",
                    isToday
                      ? "border-primary/40 bg-primary/5 ring-1 ring-primary/15"
                      : "border-border/70 bg-muted/20"
                  )}
                >
                  <div className="mb-2 flex items-center justify-between border-b border-border/60 pb-2">
                    <span className="text-xs font-semibold text-foreground">
                      {DAYS_OF_WEEK_INDO[day]}
                    </span>
                    {isToday && (
                      <Badge variant="default" className="h-4 px-1.5 py-0 text-[9px]">
                        Hari Ini
                      </Badge>
                    )}
                  </div>

                  <div className="flex-1 space-y-2">
                    {daySchedules.length === 0 ? (
                      <div className="py-6 text-center text-[11px] text-muted-foreground">
                        Tidak ada jadwal
                      </div>
                    ) : (
                      daySchedules.map((s) => (
                        <Link
                          key={s.id}
                          href={`/w/${s.workspaceSlug}/materials/${s.course.id}`}
                          className="block rounded-lg border border-border/70 bg-card p-2.5 transition-colors hover:border-primary/40 hover:bg-accent/30"
                        >
                          <div className="flex items-center gap-1 text-[10px] font-mono text-muted-foreground">
                            <Clock className="h-3 w-3 shrink-0" />
                            <span>
                              {minutesToTimeString(s.startMinute)}–
                              {minutesToTimeString(s.endMinute)}
                            </span>
                          </div>
                          <div className="mt-1 text-xs font-semibold leading-snug text-foreground line-clamp-2">
                            {s.course.name}
                          </div>
                          {scope === "all" && (
                            <div className="mt-1 text-[10px] text-muted-foreground truncate">
                              {s.workspaceName}
                            </div>
                          )}
                          {s.room && (
                            <div className="mt-1 flex items-center gap-1 text-[10px] text-muted-foreground truncate">
                              <MapPin className="h-2.5 w-2.5 shrink-0" />
                              <span className="truncate">{s.room}</span>
                            </div>
                          )}
                        </Link>
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Mobile Day Selector */}
          <div className="space-y-3 md:hidden">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {daysToShow.map((day) => (
                <button
                  key={day}
                  type="button"
                  onClick={() => setActiveMobileDay(day)}
                  className={cn(
                    "shrink-0 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                    activeMobileDay === day
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border/70 bg-card text-muted-foreground"
                  )}
                >
                  {DAYS_OF_WEEK_INDO[day]}
                </button>
              ))}
            </div>

            <div className="space-y-2">
              {filteredSchedules
                .filter((s) => s.dayOfWeek === activeMobileDay)
                .sort((a, b) => a.startMinute - b.startMinute)
                .map((s) => (
                  <Link
                    key={s.id}
                    href={`/w/${s.workspaceSlug}/materials/${s.course.id}`}
                    className="block rounded-xl border border-border/70 bg-card p-3 transition-colors hover:border-primary/40"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-foreground">{s.course.name}</span>
                      <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                        {minutesToTimeString(s.startMinute)}–{minutesToTimeString(s.endMinute)}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                      {scope === "all" && <span>{s.workspaceName}</span>}
                      {s.room && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3 w-3" />
                          {s.room}
                        </span>
                      )}
                      {s.course.lecturer && (
                        <span className="inline-flex items-center gap-1">
                          <User className="h-3 w-3" />
                          {s.course.lecturer}
                        </span>
                      )}
                    </div>
                  </Link>
                ))}
              {filteredSchedules.filter((s) => s.dayOfWeek === activeMobileDay).length === 0 && (
                <div className="rounded-xl border border-dashed border-border/80 py-6 text-center text-xs text-muted-foreground">
                  Tidak ada jadwal pada hari {DAYS_OF_WEEK_INDO[activeMobileDay]}.
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* SECTION 2: Mata Kuliah & Topik Belajar */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-foreground">
              <BookOpen className="h-4 w-4 text-primary" />
              <span>Mata Kuliah &amp; Topik Belajar</span>
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              {scope === "archived"
                ? "Riwayat mata kuliah dan topik yang telah diarsipkan (baca-saja)."
                : "Buka materi mata kuliah lintas ruang atau saring topik belajar mandiri."}
            </p>
          </div>
        </div>

        {paginatedCourses.items.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border/80 bg-muted/15 py-10 px-4 text-center">
            <p className="text-sm font-medium text-foreground">
              Belum ada mata kuliah atau topik yang cocok.
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Tambahkan topik belajar mandiri baru atau pilih ruang lain pada switcher di atas.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            {paginatedCourses.items.map((course) => {
              const isWorkspaceCourse = Boolean(course.workspaceSlug && course.workspaceId);
              const isSelectedFilter = selectedTopicId === course.id;

              return (
                <Card
                  key={course.id}
                  className={cn(
                    "flex flex-col justify-between rounded-xl border border-border/80 bg-card shadow-2xs transition-colors",
                    isSelectedFilter ? "border-primary ring-1 ring-primary/20" : "hover:border-primary/40"
                  )}
                >
                  <CardHeader className="pb-2">
                    <div className="flex items-start justify-between gap-2">
                      <CardTitle className="text-sm font-semibold leading-snug text-foreground line-clamp-2">
                        {course.name}
                      </CardTitle>
                      {course.code && (
                        <Badge variant="outline" className="shrink-0 font-mono text-[10px] px-1.5 py-0">
                          {course.code}
                        </Badge>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                      <span>{course.workspaceName ?? "Pribadi"}</span>
                      {course.termLabel && <span>· {course.termLabel}</span>}
                      {(course.archivedAt || course.workspaceArchived) && (
                        <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                          Arsip
                        </Badge>
                      )}
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-2 pb-3 text-xs text-muted-foreground">
                    {course.description ? (
                      <p className="line-clamp-2 leading-relaxed">{course.description}</p>
                    ) : course.lecturer ? (
                      <div className="flex items-center gap-1.5 truncate">
                        <User className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{course.lecturer}</span>
                      </div>
                    ) : null}

                    <div className="flex items-center gap-3 text-[11px]">
                      <span className="inline-flex items-center gap-1">
                        <FileText className="h-3 w-3" />
                        {course.materialCount} materi
                      </span>
                      {isWorkspaceCourse && (
                        <span className="inline-flex items-center gap-1">
                          <CheckSquare className="h-3 w-3" />
                          {course.taskCount} tugas
                        </span>
                      )}
                    </div>
                  </CardContent>

                  <CardFooter className="flex items-center justify-between gap-2 border-t border-border/60 pt-2.5">
                    {isWorkspaceCourse ? (
                      <Link
                        href={`/w/${course.workspaceSlug}/materials/${course.id}`}
                        className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                      >
                        <span>Buka Materi</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          handleSelectTopicFilter(isSelectedFilter ? null : course.id)
                        }
                        className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline cursor-pointer"
                      >
                        <span>{isSelectedFilter ? "Tampilkan Semua" : "Filter Materi"}</span>
                      </button>
                    )}

                    <Link
                      href={`/app/coach?sourceType=COURSE&sourceId=${encodeURIComponent(course.id)}`}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-foreground"
                    >
                      <MessageSquare className="h-3 w-3" />
                      <span>Tanya AI</span>
                    </Link>
                  </CardFooter>
                </Card>
              );
            })}
          </div>
        )}

        <PaginationBar
          page={paginatedCourses.page}
          totalPages={paginatedCourses.totalPages}
          totalItems={paginatedCourses.totalCount}
          pageSize={COURSES_PAGE_SIZE}
          itemLabel="mata kuliah / topik"
          onPageChange={setCoursesPage}
        />
      </section>

      {/* SECTION 3: Materi Pribadi */}
      {showPersonalMaterialsSection && (
        <section className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-base font-semibold text-foreground">
                <FileText className="h-4 w-4 text-primary" />
                <span>Materi Pribadi</span>
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Berkas dan tautan referensi pribadi yang tersimpan di akun Anda.
              </p>
            </div>

            <div className="flex items-center gap-2.5 text-xs text-muted-foreground">
              <div className="w-28 overflow-hidden rounded-full bg-muted h-1.5">
                <div
                  className="h-full rounded-full bg-primary transition-all"
                  style={{ width: `${usedPercent}%` }}
                />
              </div>
              <span className="font-mono text-[11px] whitespace-nowrap">
                {(usedBytes / (1024 * 1024)).toFixed(1)} / {(limitBytes / (1024 * 1024)).toFixed(0)} MB
              </span>
            </div>
          </div>

          {selectedTopicObj && (
            <div className="flex items-center gap-2 text-xs">
              <span className="text-muted-foreground">Filter topik aktif:</span>
              <Badge variant="secondary" className="gap-1.5 pr-1">
                <span>{selectedTopicObj.name}</span>
                <button
                  type="button"
                  onClick={() => handleSelectTopicFilter(null)}
                  className="rounded-full p-0.5 hover:bg-background/80 cursor-pointer"
                  aria-label="Hapus filter topik"
                >
                  <X className="h-3 w-3" />
                </button>
              </Badge>
            </div>
          )}

          {paginatedMaterials.items.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border/80 bg-muted/15 py-10 px-4 text-center">
              <p className="text-sm font-medium text-foreground">
                Belum ada materi pribadi yang tersimpan.
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Klik tombol <strong>Materi Pribadi</strong> di kanan atas untuk mengunggah PDF, PPT, DOC, gambar, atau tautan HTTPS.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-border/70 rounded-xl border border-border/80 bg-card">
              {paginatedMaterials.items.map((mat) => {
                const targetUrl = mat.fileUrl || mat.externalUrl || null;
                const sizeLabel = formatBytes(mat.fileSize);
                const isDeleting = deletingMaterialId === mat.id;

                return (
                  <div
                    key={mat.id}
                    className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="outline" className="font-mono text-[10px] px-1.5 py-0">
                          {mat.materialType}
                        </Badge>
                        <span className="truncate text-sm font-semibold text-foreground">
                          {mat.title}
                        </span>
                        {sizeLabel && (
                          <span className="text-[11px] font-mono text-muted-foreground">
                            {sizeLabel}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                        <span>{mat.courseName ?? "Umum / Tanpa Topik"}</span>
                        {mat.description && (
                          <>
                            <span>·</span>
                            <span className="line-clamp-1">{mat.description}</span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                      <Link
                        href={`/app/coach?sourceType=MATERIAL&sourceId=${encodeURIComponent(mat.id)}`}
                      >
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-8 gap-1.5 text-xs cursor-pointer"
                        >
                          <MessageSquare className="h-3.5 w-3.5" />
                          <span>Tanya AI</span>
                        </Button>
                      </Link>

                      {targetUrl && (
                        <a href={targetUrl} target="_blank" rel="noopener noreferrer">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-8 gap-1.5 text-xs cursor-pointer"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            <span>Buka</span>
                          </Button>
                        </a>
                      )}

                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={isDeleting}
                        onClick={() => handleDeletePersonalMaterial(mat)}
                        className="h-8 w-8 text-muted-foreground hover:text-destructive cursor-pointer"
                        aria-label={`Hapus ${mat.title}`}
                      >
                        {isDeleting ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="h-3.5 w-3.5" />
                        )}
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <PaginationBar
            page={paginatedMaterials.page}
            totalPages={paginatedMaterials.totalPages}
            totalItems={paginatedMaterials.totalCount}
            pageSize={MATERIALS_PAGE_SIZE}
            itemLabel="materi pribadi"
            onPageChange={setMaterialsPage}
          />
        </section>
      )}

      {/* Dialog: Create Personal Topic (EXTRA Course) */}
      <Dialog open={topicDialogOpen} onOpenChange={setTopicDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold">
              Tambah Topik Belajar Mandiri
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreateTopic} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="hub-topic-name" className="text-xs font-medium">
                Nama Topik
              </Label>
              <Input
                id="hub-topic-name"
                value={topicName}
                onChange={(e) => setTopicName(e.target.value)}
                placeholder="Contoh: Persiapan Sertifikasi Cloud / Riset PKWN"
                className="h-9 text-xs"
                maxLength={120}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="hub-topic-desc" className="text-xs font-medium">
                Deskripsi Singkat (Opsional)
              </Label>
              <Textarea
                id="hub-topic-desc"
                value={topicDesc}
                onChange={(e) => setTopicDesc(e.target.value)}
                placeholder="Tujuan belajar atau cakupan materi..."
                className="min-h-[70px] text-xs"
                maxLength={500}
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setTopicDialogOpen(false)}
                disabled={isCreatingTopic}
                className="h-9 text-xs cursor-pointer"
              >
                Batal
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={isCreatingTopic}
                className="h-9 gap-1.5 text-xs cursor-pointer"
              >
                {isCreatingTopic && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Simpan Topik</span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
