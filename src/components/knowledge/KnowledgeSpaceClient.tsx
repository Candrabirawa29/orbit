"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Archive,
  ArchiveRestore,
  BookOpen,
  Brain,
  ChevronDown,
  Compass,
  Copy,
  ExternalLink,
  Eye,
  FileText,
  FolderOpen,
  FolderPlus,
  GitFork,
  Globe,
  Lightbulb,
  Loader2,
  Plus,
  RotateCcw,
  Search,
  Star,
  Tag,
  Trash2,
  User,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  archiveStudyDocumentAction,
  deleteDocumentFolderAction,
  deleteStudyDocumentAction,
  fetchKnowledgeWorkspaceAction,
  fetchSharedKnowledgeWorkspaceAction,
  forkStudyDocumentAction,
  saveDocumentFolderAction,
  toggleStudyDocumentFavoriteAction,
} from "@/actions/knowledge";
import { listGlossaryTerms } from "@/actions/glossary";
import { FsrsActiveRecallModal } from "@/components/glossary/FsrsActiveRecallModal";
import { GlossaryFormDialog } from "@/components/glossary/GlossaryFormDialog";
import { GlossaryPageClient } from "@/components/glossary/GlossaryPageClient";
import { Button } from "@/components/ui/button";
import { PaginationBar } from "@/components/ui/pagination-bar";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { SearchableCourse } from "@/lib/focus/context-search";
import {
  DOCUMENT_TYPE_MAP,
  DOCUMENT_TYPE_OPTIONS,
  NOTE_DOCUMENT_TYPE_OPTIONS,
  type StudyDocumentType,
} from "@/lib/knowledge/knowledge-logic";
import type {
  DocumentFolderDto,
  DocumentTagDto,
  KnowledgeOverviewStatsDto,
  StudyDocumentCardDto,
} from "@/lib/knowledge/knowledge-queries";
import type { GlossaryTermDto } from "@/types/glossary";
import {
  CourseSearchCombobox,
  FolderSearchCombobox,
  TagSearchCombobox,
} from "./KnowledgeComboboxes";

type TopView = "DOCS" | "CONCEPTS" | "CARDS" | "EXPLORE";
type DocStatusScope = "ACTIVE" | "FAVORITES" | "ARCHIVED";

interface KnowledgeSpaceClientProps {
  courses: SearchableCourse[];
  initialStats: KnowledgeOverviewStatsDto;
  initialFolders: DocumentFolderDto[];
  initialTags: DocumentTagDto[];
  initialRecentDocs: StudyDocumentCardDto[];
  initialDocs: StudyDocumentCardDto[];
  initialDocsTotal?: number;
  initialDocsTotalPages?: number;
  initialConcepts?: StudyDocumentCardDto[];
  initialConceptsTotal?: number;
  initialConceptsTotalPages?: number;
  workspaces?: { id: string; name: string; slug: string }[];
}

const DOCS_PAGE_SIZE = 12;

const SORT_LABELS: Record<"updated_desc" | "created_desc" | "title_asc", string> = {
  updated_desc: "Terbaru Diubah",
  created_desc: "Terbaru Dibuat",
  title_asc: "Judul A–Z",
};

export function KnowledgeSpaceClient({
  courses,
  initialStats,
  initialFolders,
  initialTags,
  initialDocs,
  initialDocsTotal = initialDocs.length,
  initialDocsTotalPages = 1,
  initialConcepts = [],
  initialConceptsTotal = initialConcepts.length,
  initialConceptsTotalPages = 1,
  workspaces = [],
}: KnowledgeSpaceClientProps) {
  const router = useRouter();
  const [activeView, setActiveView] = useState<TopView>("DOCS");
  const [docTypeFilter, setDocTypeFilter] = useState<"ALL" | StudyDocumentType>("ALL");
  const [docStatus, setDocStatus] = useState<DocStatusScope>("ACTIVE");
  const [stats, setStats] = useState<KnowledgeOverviewStatsDto>(initialStats);
  const [folders, setFolders] = useState<DocumentFolderDto[]>(initialFolders);
  const [tags, setTags] = useState<DocumentTagDto[]>(initialTags);
  const [docs, setDocs] = useState<StudyDocumentCardDto[]>(initialDocs);
  const [docsPage, setDocsPage] = useState(1);
  const [docsTotal, setDocsTotal] = useState(initialDocsTotal);
  const [docsTotalPages, setDocsTotalPages] = useState(initialDocsTotalPages);
  const [matchingTerms, setMatchingTerms] = useState<GlossaryTermDto[]>([]);
  const cachedNotesRef = useRef<{
    items: StudyDocumentCardDto[];
    total: number;
    totalPages: number;
  }>({
    items: initialDocs,
    total: initialDocsTotal,
    totalPages: initialDocsTotalPages,
  });
  const cachedConceptsRef = useRef<{
    items: StudyDocumentCardDto[];
    total: number;
    totalPages: number;
  }>({
    items: initialConcepts,
    total: initialConceptsTotal,
    totalPages: initialConceptsTotalPages,
  });

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [courseFilter, setCourseFilter] = useState("");
  const [folderFilter, setFolderFilter] = useState("");
  const [tagFilter, setTagFilter] = useState("");
  const [sortBy, setSortBy] = useState<"updated_desc" | "created_desc" | "title_asc">("updated_desc");
  const [loadingDocs, setLoadingDocs] = useState(false);
  const hasMountedDocsEffectRef = useRef(false);
  const pendingFavoriteIdsRef = useRef<Set<string>>(new Set());
  const pendingArchiveIdsRef = useRef<Set<string>>(new Set());

  const [createMenuOpen, setCreateMenuOpen] = useState(false);
  const [creatingType, setCreatingType] = useState<StudyDocumentType | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Create Glossary / Active Recall Card dialog & Scoped FSRS Modal
  const [glossaryDialogOpen, setGlossaryDialogOpen] = useState(false);
  const [glossaryRefreshKey, setGlossaryRefreshKey] = useState(0);
  const [recallModalOpen, setRecallModalOpen] = useState(false);
  const [recallScopeConfig, setRecallScopeConfig] = useState<{
    documentId: string;
    documentTitle?: string;
    courseId: string;
    startInSetup: boolean;
  }>({
    documentId: "all",
    courseId: "all",
    startInSetup: true,
  });

  // Folder manager modal
  const [folderModalOpen, setFolderModalOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [folderBusy, setFolderBusy] = useState(false);

  // Delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState<StudyDocumentCardDto | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Explore (Jelajah Kelas & Publik) state
  const [exploreDocs, setExploreDocs] = useState<StudyDocumentCardDto[]>([]);
  const [explorePage, setExplorePage] = useState(1);
  const [exploreTotal, setExploreTotal] = useState(0);
  const [exploreTotalPages, setExploreTotalPages] = useState(1);
  const [loadingExplore, setLoadingExplore] = useState(false);
  const [exploreSearch, setExploreSearch] = useState("");
  const [exploreScope, setExploreScope] = useState<"ALL" | "WORKSPACE" | "PUBLIC">("ALL");
  const [exploreType, setExploreType] = useState<"ALL" | StudyDocumentType>("ALL");
  const [exploreCourseId, setExploreCourseId] = useState("");
  const [exploreSort, setExploreSort] = useState<"recent" | "popular" | "most_copied">("recent");
  const [forkingId, setForkingId] = useState<string | null>(null);

  const getExploreDocHref = (doc: StudyDocumentCardDto) => {
    if (doc.visibility === "PUBLIC" && doc.shareSlug) {
      return `/knowledge/${doc.shareSlug}`;
    }
    const ws = workspaces.find((w) => w.id === doc.workspaceId);
    if (ws) {
      return `/w/${ws.slug}/knowledge/${doc.id}`;
    }
    return `/app/knowledge/${doc.id}`;
  };

  const getExploreWorkspaceLabel = (doc: StudyDocumentCardDto) => {
    const ws = workspaces.find((w) => w.id === doc.workspaceId);
    return ws?.name || "Ruang Belajar";
  };

  const isConceptView = activeView === "CONCEPTS";

  const hasActiveFilter = Boolean(
    search.trim() ||
      (!isConceptView && docTypeFilter !== "ALL") ||
      docStatus !== "ACTIVE" ||
      courseFilter ||
      folderFilter ||
      tagFilter ||
      sortBy !== "updated_desc"
  );

  const handleSwitchTopView = (nextView: TopView) => {
    if (nextView === activeView) return;
    setDocsPage(1);
    setExplorePage(1);
    if (nextView === "CONCEPTS") {
      setDocTypeFilter("ALL");
      if (!search.trim() && docStatus === "ACTIVE" && !courseFilter && !folderFilter && !tagFilter) {
        setDocs(cachedConceptsRef.current.items);
        setDocsTotal(cachedConceptsRef.current.total);
        setDocsTotalPages(cachedConceptsRef.current.totalPages);
      }
    } else if (nextView === "DOCS") {
      if (docTypeFilter === "CONCEPT") setDocTypeFilter("ALL");
      if (!search.trim() && docStatus === "ACTIVE" && !courseFilter && !folderFilter && !tagFilter) {
        setDocs(cachedNotesRef.current.items);
        setDocsTotal(cachedNotesRef.current.total);
        setDocsTotalPages(cachedNotesRef.current.totalPages);
      }
    }
    setActiveView(nextView);
  };

  const resetFilters = () => {
    setSearch("");
    setDocTypeFilter("ALL");
    setDocStatus("ACTIVE");
    setCourseFilter("");
    setFolderFilter("");
    setTagFilter("");
    setSortBy("updated_desc");
    setDocsPage(1);
  };

  const openRecallSetup = (opts?: {
    documentId?: string;
    documentTitle?: string;
    courseId?: string;
    startInSetup?: boolean;
  }) => {
    setRecallScopeConfig({
      documentId: opts?.documentId || "all",
      documentTitle: opts?.documentTitle,
      courseId: opts?.courseId || courseFilter || "all",
      startInSetup: opts?.startInSetup ?? true,
    });
    setRecallModalOpen(true);
  };

  const refreshWorkspace = useCallback(
    async (opts?: { silent?: boolean }) => {
      if (activeView !== "DOCS" && activeView !== "CONCEPTS") return;

      if (!opts?.silent) {
        setLoadingDocs(true);
      }
      try {
        const isConceptTab = activeView === "CONCEPTS";
        const effectiveType: StudyDocumentType | "ALL" = isConceptTab
          ? "CONCEPT"
          : docTypeFilter === "CONCEPT"
          ? "ALL"
          : docTypeFilter;

        const workspace = await fetchKnowledgeWorkspaceAction({
          type: effectiveType,
          excludeType: !isConceptTab && effectiveType === "ALL" ? "CONCEPT" : undefined,
          favoriteOnly: docStatus === "FAVORITES",
          archived: docStatus === "ARCHIVED",
          search: debouncedSearch.trim() || undefined,
          courseId: courseFilter || undefined,
          folderId: folderFilter || undefined,
          tag: tagFilter || undefined,
          sortBy,
          page: docsPage,
          limit: DOCS_PAGE_SIZE,
        });

        setStats(workspace.stats);
        setFolders(workspace.folders);
        setTags(workspace.tags);
        setDocs(workspace.documents.items);
        setDocsTotal(workspace.documents.total);
        setDocsTotalPages(workspace.documents.totalPages);

        const isUnfilteredActive =
          docsPage === 1 &&
          docStatus === "ACTIVE" &&
          !debouncedSearch.trim() &&
          !courseFilter &&
          !folderFilter &&
          !tagFilter &&
          sortBy === "updated_desc";
        if (isUnfilteredActive) {
          const snapshot = {
            items: workspace.documents.items,
            total: workspace.documents.total,
            totalPages: workspace.documents.totalPages,
          };
          if (isConceptTab) {
            cachedConceptsRef.current = snapshot;
          } else if (effectiveType === "ALL") {
            cachedNotesRef.current = snapshot;
          }
        }

        if (
          (isConceptTab || effectiveType === "ALL") &&
          docStatus === "ACTIVE" &&
          debouncedSearch.trim().length >= 2
        ) {
          const termRes = await listGlossaryTerms({
            search: debouncedSearch.trim(),
            courseId: courseFilter || undefined,
            limit: 4,
            page: 1,
          });
          setMatchingTerms(termRes.items);
        } else {
          setMatchingTerms([]);
        }
      } finally {
        if (!opts?.silent) {
          setLoadingDocs(false);
        }
      }
    },
    [activeView, courseFilter, debouncedSearch, docStatus, docTypeFilter, docsPage, folderFilter, sortBy, tagFilter]
  );

  const refreshExplore = useCallback(async () => {
    setLoadingExplore(true);
    try {
      const res = await fetchSharedKnowledgeWorkspaceAction({
        scope: exploreScope,
        search: exploreSearch.trim() || undefined,
        type: exploreType,
        courseId: exploreCourseId || undefined,
        sortBy: exploreSort,
        page: explorePage,
        limit: DOCS_PAGE_SIZE,
      });
      setExploreDocs(res.items);
      setExploreTotal(res.total);
      setExploreTotalPages(res.totalPages);
    } catch {
      toast.error("Gagal memuat direktori Jelajah.");
    } finally {
      setLoadingExplore(false);
    }
  }, [exploreCourseId, explorePage, exploreScope, exploreSearch, exploreSort, exploreType]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
    }, 220);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    setDocsPage(1);
  }, [docTypeFilter, docStatus, debouncedSearch, courseFilter, folderFilter, tagFilter, sortBy]);

  useEffect(() => {
    setExplorePage(1);
  }, [exploreScope, exploreSearch, exploreType, exploreCourseId, exploreSort]);

  useEffect(() => {
    if (activeView !== "DOCS" && activeView !== "CONCEPTS") return;
    // SSR sudah memuat initialDocs; jangan flash loading ulang saat mount pertama
    if (!hasMountedDocsEffectRef.current) {
      hasMountedDocsEffectRef.current = true;
      return;
    }
    void refreshWorkspace();
  }, [activeView, docTypeFilter, docStatus, debouncedSearch, courseFilter, folderFilter, tagFilter, sortBy, docsPage, refreshWorkspace]);

  useEffect(() => {
    if (activeView !== "EXPLORE") return;
    const timer = setTimeout(() => {
      void refreshExplore();
    }, 240);
    return () => clearTimeout(timer);
  }, [activeView, refreshExplore]);

  const handleForkFromExplore = async (doc: StudyDocumentCardDto) => {
    setForkingId(doc.id);
    try {
      const res = await forkStudyDocumentAction(doc.id);
      if (!res.success || !res.documentId) {
        toast.error(res.error || "Gagal menyalin catatan.");
        return;
      }
      toast.success("Berhasil disalin ke Ruang Pengetahuanku.");
      router.push(`/app/knowledge/${res.documentId}`);
    } catch {
      toast.error("Terjadi kesalahan saat menyalin catatan.");
    } finally {
      setForkingId(null);
    }
  };

  const handleCreateDocument = (type: StudyDocumentType) => {
    setActionError(null);
    setCreatingType(type);
    setCreateMenuOpen(false);

    const qs = new URLSearchParams({ type });
    if (courseFilter) qs.set("courseId", courseFilter);
    if (folderFilter) qs.set("folderId", folderFilter);
    router.push(`/app/knowledge/new?${qs.toString()}`);
  };

  const handleToggleFavorite = async (doc: StudyDocumentCardDto) => {
    if (pendingFavoriteIdsRef.current.has(doc.id)) return;
    pendingFavoriteIdsRef.current.add(doc.id);

    const nextFav = !doc.isFavorite;
    const prevDocsSnapshot = docs;

    // Optimistic UI: langsung ubah status bintang tanpa reload daftar dokumen
    if (docStatus === "FAVORITES" && !nextFav) {
      setDocs((prev) => prev.filter((d) => d.id !== doc.id));
    } else {
      setDocs((prev) =>
        prev.map((d) => (d.id === doc.id ? { ...d, isFavorite: nextFav } : d))
      );
    }

    try {
      const res = await toggleStudyDocumentFavoriteAction(doc.id);
      if (!res.success) {
        setDocs(prevDocsSnapshot);
        toast.error(res.error || "Gagal mengubah status favorit.");
      }
    } catch {
      setDocs(prevDocsSnapshot);
      toast.error("Gagal mengubah status favorit.");
    } finally {
      pendingFavoriteIdsRef.current.delete(doc.id);
    }
  };

  const handleToggleArchive = async (doc: StudyDocumentCardDto) => {
    if (pendingArchiveIdsRef.current.has(doc.id)) return;
    pendingArchiveIdsRef.current.add(doc.id);

    const archiving = doc.archivedAt === null;
    const prevDocsSnapshot = docs;
    const prevStatsSnapshot = stats;

    // Optimistic UI: keluarkan langsung dari tab aktif/arsip tanpa spinner penuh
    setDocs((prev) => prev.filter((d) => d.id !== doc.id));
    const delta = archiving ? -1 : 1;
    setStats((prev) => ({
      ...prev,
      totalDocuments: Math.max(0, prev.totalDocuments + delta),
      totalConcepts:
        doc.type === "CONCEPT" ? Math.max(0, prev.totalConcepts + delta) : prev.totalConcepts,
      totalStudyNotes:
        doc.type !== "CONCEPT" ? Math.max(0, prev.totalStudyNotes + delta) : prev.totalStudyNotes,
    }));

    try {
      const res = await archiveStudyDocumentAction(doc.id, archiving);
      if (res.success) {
        toast.success(archiving ? "Dokumen diarsipkan." : "Dokumen dipulihkan.");
      } else {
        setDocs(prevDocsSnapshot);
        setStats(prevStatsSnapshot);
        toast.error(res.error || "Gagal memperbarui arsip.");
      }
    } catch {
      setDocs(prevDocsSnapshot);
      setStats(prevStatsSnapshot);
      toast.error("Gagal memperbarui arsip.");
    } finally {
      pendingArchiveIdsRef.current.delete(doc.id);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleting(true);
    const res = await deleteStudyDocumentAction(target.id);
    setDeleting(false);
    if (res.success) {
      setDocs((prev) => prev.filter((d) => d.id !== target.id));
      if (!target.archivedAt) {
        setStats((prev) => ({
          ...prev,
          totalDocuments: Math.max(0, prev.totalDocuments - 1),
          totalConcepts:
            target.type === "CONCEPT" ? Math.max(0, prev.totalConcepts - 1) : prev.totalConcepts,
          totalStudyNotes:
            target.type !== "CONCEPT"
              ? Math.max(0, prev.totalStudyNotes - 1)
              : prev.totalStudyNotes,
        }));
      }
      toast.success("Dokumen dihapus permanen.");
      setDeleteTarget(null);
    } else {
      toast.error(res.error || "Gagal menghapus dokumen.");
    }
  };

  const handleInlineCreateFolder = async (
    name: string
  ): Promise<DocumentFolderDto | null> => {
    const res = await saveDocumentFolderAction({ name });
    if (res.success && res.folder) {
      const newFolder: DocumentFolderDto = {
        id: res.folder.id,
        name: res.folder.name,
        color: res.folder.color,
        documentCount: 0,
      };
      setFolders((prev) => [...prev, newFolder].sort((a, b) => a.name.localeCompare(b.name)));
      toast.success(`Folder "${res.folder.name}" dibuat.`);
      return newFolder;
    }
    toast.error(res.error || "Gagal membuat folder.");
    return null;
  };

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    setFolderBusy(true);
    const created = await handleInlineCreateFolder(newFolderName.trim());
    setFolderBusy(false);
    if (created) {
      setNewFolderName("");
      void refreshWorkspace({ silent: true });
    }
  };

  const handleDeleteFolder = async (id: string) => {
    setFolderBusy(true);
    const res = await deleteDocumentFolderAction(id);
    setFolderBusy(false);
    if (res.success) {
      if (folderFilter === id) setFolderFilter("");
      setFolders((prev) => prev.filter((f) => f.id !== id));
      toast.success("Folder dihapus; dokumen di dalamnya tetap tersimpan.");
      void refreshWorkspace({ silent: true });
    } else {
      toast.error(res.error || "Gagal menghapus folder.");
    }
  };

  return (
    <div className="space-y-5 pb-12">
      {/* Clean Single-Row Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Ruang Pengetahuan
          </h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Catatan materi, konsep pengetahuan lintas disiplin, dan kartu Active Recall (FSRS).
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => openRecallSetup({ startInSetup: true })}
            className="h-9 shrink-0 gap-1.5 rounded-lg px-3.5 text-xs font-semibold"
          >
            <Brain className="h-3.5 w-3.5 text-primary" />
            <span>Latih Recall</span>
            {stats.totalGlossaryTerms > 0 && (
              <span className="rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                {stats.totalGlossaryTerms}
              </span>
            )}
          </Button>

          <Popover open={createMenuOpen} onOpenChange={setCreateMenuOpen}>
            <PopoverTrigger
              render={
                <Button
                  type="button"
                  className="h-9 shrink-0 gap-1.5 rounded-lg px-3.5 text-xs font-semibold"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Buat Baru</span>
                  <ChevronDown className="h-3.5 w-3.5 opacity-75" />
                </Button>
              }
            />
            <PopoverContent align="end" className="w-80 p-1.5">
              {/* Section 1: Konsep Pengetahuan (Full Word Editor) */}
              <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Konsep Pengetahuan (Editor Penuh)
              </div>
              <button
                type="button"
                disabled={creatingType !== null}
                onClick={() => handleCreateDocument("CONCEPT")}
                className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition hover:bg-muted"
              >
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-amber-500/12 text-amber-700 dark:text-amber-300">
                  <Lightbulb className="h-3.5 w-3.5" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-foreground">
                    Konsep Pengetahuan Baru
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    Hukum, istilah ilmiah, teori, mekanisme psikologis/biologis, &amp; konsep.
                  </div>
                </div>
                {creatingType === "CONCEPT" && (
                  <Loader2 className="mt-1 h-3.5 w-3.5 shrink-0 animate-spin text-primary" />
                )}
              </button>

              <div className="my-1.5 border-t border-border" />

              {/* Section 2: Catatan & Materi */}
              <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Catatan &amp; Materi Belajar
              </div>
              <div className="space-y-0.5">
                {NOTE_DOCUMENT_TYPE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={creatingType !== null}
                    onClick={() => handleCreateDocument(opt.value)}
                    className="flex w-full items-start justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left transition hover:bg-muted"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-foreground">
                        {opt.label}
                      </div>
                      <div className="text-[11px] text-muted-foreground line-clamp-1">
                        {opt.description}
                      </div>
                    </div>
                    {creatingType === opt.value && (
                      <Loader2 className="mt-0.5 h-3.5 w-3.5 shrink-0 animate-spin text-primary" />
                    )}
                  </button>
                ))}
              </div>

              <div className="my-1.5 border-t border-border" />

              {/* Section 3: Active Recall FSRS Flashcard */}
              <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Active Recall (FSRS)
              </div>
              <button
                type="button"
                onClick={() => {
                  setCreateMenuOpen(false);
                  setGlossaryDialogOpen(true);
                }}
                className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition hover:bg-muted"
              >
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                  <Brain className="h-3.5 w-3.5" />
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-foreground">
                    Kartu Recall Cepat
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    Buat kartu tanya-jawab / definisi berjadwal FSRS lintas catatan &amp; konsep.
                  </div>
                </div>
              </button>
            </PopoverContent>
          </Popover>
        </div>
      </div>

      {/* Error Notice */}
      {actionError && (
        <div className="flex items-center justify-between rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-2.5 text-xs font-medium text-destructive">
          <span>{actionError}</span>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="rounded p-0.5 hover:bg-destructive/10"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Level-1 Top Navigation Bar (4 Distinct Knowledge Modes) */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
        <div
          role="tablist"
          aria-label="Navigasi Ruang Pengetahuan"
          className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-border/80 bg-muted/40 p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeView === "DOCS"}
            onClick={() => handleSwitchTopView("DOCS")}
            className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition ${
              activeView === "DOCS"
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            <span>Catatan</span>
            <span className="rounded-full bg-muted px-1.5 py-0.2 text-[10px] font-medium text-muted-foreground">
              {stats.totalStudyNotes}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeView === "CONCEPTS"}
            onClick={() => handleSwitchTopView("CONCEPTS")}
            className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition ${
              activeView === "CONCEPTS"
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Lightbulb className="h-3.5 w-3.5" />
            <span>Konsep Pengetahuan</span>
            <span className="rounded-full bg-muted px-1.5 py-0.2 text-[10px] font-medium text-muted-foreground">
              {stats.totalConcepts}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeView === "CARDS"}
            onClick={() => handleSwitchTopView("CARDS")}
            className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition ${
              activeView === "CARDS"
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>Kartu Recall</span>
            <span className="rounded-full bg-muted px-1.5 py-0.2 text-[10px] font-medium text-muted-foreground">
              {stats.totalGlossaryTerms}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeView === "EXPLORE"}
            onClick={() => handleSwitchTopView("EXPLORE")}
            className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition ${
              activeView === "EXPLORE"
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Compass className="h-3.5 w-3.5" />
            <span>Jelajah Ruang</span>
          </button>
        </div>
      </div>

      {/* View Switcher */}
      {activeView === "CARDS" ? (
        <GlossaryPageClient key={glossaryRefreshKey} courses={courses} embedded />
      ) : activeView === "EXPLORE" ? (
        <div className="space-y-5">
          {/* Explore Filter Bar */}
          <div className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 sm:flex-row sm:flex-wrap sm:items-center">
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                value={exploreSearch}
                onChange={(e) => setExploreSearch(e.target.value)}
                placeholder="Cari catatan kelas & publik, judul, atau penulis..."
                className="h-9 w-full rounded-lg border border-input bg-background pr-8 pl-9 text-xs text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none"
              />
              {exploreSearch && (
                <button
                  type="button"
                  onClick={() => setExploreSearch("")}
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <Select
              value={exploreScope}
              onValueChange={(v) => {
                if (v === "ALL" || v === "WORKSPACE" || v === "PUBLIC") setExploreScope(v);
              }}
            >
              <SelectTrigger className="h-9! w-full text-xs sm:w-40">
                <SelectValue>
                  {exploreScope === "ALL"
                    ? "Semua Ruang & Publik"
                    : exploreScope === "WORKSPACE"
                    ? "Khusus Ruang Belajar Saya"
                    : "Khusus Publik Web"}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL" className="text-xs">
                  Semua Ruang &amp; Publik
                </SelectItem>
                <SelectItem value="WORKSPACE" className="text-xs">
                  Khusus Ruang Belajar Saya
                </SelectItem>
                <SelectItem value="PUBLIC" className="text-xs">
                  Khusus Publik Web
                </SelectItem>
              </SelectContent>
            </Select>

            <Select
              value={exploreType}
              onValueChange={(v) => setExploreType((v as StudyDocumentType | "ALL") || "ALL")}
            >
              <SelectTrigger className="h-9! w-full text-xs sm:w-40">
                <SelectValue>
                  {exploreType === "ALL" ? "Semua Tipe" : DOCUMENT_TYPE_MAP[exploreType].label}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL" className="text-xs">
                  Semua Tipe
                </SelectItem>
                {DOCUMENT_TYPE_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value} className="text-xs">
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <CourseSearchCombobox
              courses={courses}
              value={exploreCourseId}
              onChange={setExploreCourseId}
              emptyLabel="Semua Mata Kuliah"
            />

            <Select
              value={exploreSort}
              onValueChange={(v) => {
                if (v === "recent" || v === "popular" || v === "most_copied") setExploreSort(v);
              }}
            >
              <SelectTrigger className="h-9! w-full text-xs sm:w-40">
                <SelectValue>
                  {exploreSort === "recent"
                    ? "Terbaru"
                    : exploreSort === "popular"
                    ? "Banyak Dilihat"
                    : "Banyak Disalin"}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="recent" className="text-xs">
                  Terbaru
                </SelectItem>
                <SelectItem value="popular" className="text-xs">
                  Banyak Dilihat
                </SelectItem>
                <SelectItem value="most_copied" className="text-xs">
                  Banyak Disalin
                </SelectItem>
              </SelectContent>
            </Select>

            <Link
              href="/knowledge"
              target="_blank"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-medium text-foreground transition hover:bg-muted"
            >
              <Globe className="h-3.5 w-3.5 text-emerald-600" />
              <span>Direktori Web</span>
              <ExternalLink className="h-3 w-3 opacity-70" />
            </Link>
          </div>

          {/* Explore Results */}
          {loadingExplore ? (
            <div className="flex items-center justify-center rounded-2xl border border-border bg-card py-16">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
              <span className="ml-2 text-sm text-muted-foreground">Memuat catatan bersama...</span>
            </div>
          ) : exploreDocs.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-card px-6 py-14 text-center">
              <Compass className="mx-auto h-10 w-10 text-muted-foreground/60" />
              <h3 className="mt-3 text-base font-semibold text-foreground">
                Belum ada catatan bersama yang ditemukan
              </h3>
              <p className="mt-1 text-xs text-muted-foreground">
                Bagikan catatan Anda ke salah satu ruang belajar Anda dari halaman editor.
              </p>
            </div>
          ) : (
            <div
              className={`grid gap-4 transition-opacity duration-150 sm:grid-cols-2 lg:grid-cols-3 ${
                loadingDocs ? "opacity-60" : "opacity-100"
              }`}
            >
              {exploreDocs.map((doc) => {
                const typeMeta = DOCUMENT_TYPE_MAP[doc.type];
                return (
                  <div
                    key={doc.id}
                    className="flex flex-col justify-between rounded-2xl border border-border bg-card p-5 transition hover:border-indigo-300 hover:shadow-xs"
                  >
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="rounded-lg bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                          {typeMeta.label}
                        </span>
                        {doc.visibility === "PUBLIC" ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                            <Globe className="h-2.5 w-2.5" />
                            Publik
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-700 dark:bg-sky-950/50 dark:text-sky-300">
                            <Users className="h-2.5 w-2.5" />
                            {getExploreWorkspaceLabel(doc)}
                          </span>
                        )}
                      </div>

                      <Link
                        href={getExploreDocHref(doc)}
                        className="mt-3 block text-base font-bold text-foreground hover:text-primary"
                      >
                        {doc.title}
                      </Link>

                      <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                        {doc.excerpt || "Belum ada ringkasan isi."}
                      </p>

                      {doc.forkedFrom && (
                        <div className="mt-2 inline-flex items-center gap-1 text-[10px] text-muted-foreground">
                          <GitFork className="h-2.5 w-2.5 shrink-0" />
                          <span className="truncate">
                            Dari {doc.forkedFrom.authorName}: {doc.forkedFrom.title}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="mt-4 space-y-3 border-t border-border/60 pt-3">
                      <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                        <span className="inline-flex items-center gap-1 truncate font-medium text-foreground/85">
                          <User className="h-3 w-3 shrink-0" />
                          <span className="truncate">{doc.owner.name}</span>
                        </span>
                        <div className="flex shrink-0 items-center gap-2">
                          <span className="inline-flex items-center gap-0.5">
                            <Eye className="h-3 w-3" />
                            {doc.viewCount}
                          </span>
                          <span className="inline-flex items-center gap-0.5">
                            <Copy className="h-3 w-3" />
                            {doc.copyCount}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <Link
                          href={getExploreDocHref(doc)}
                          className="inline-flex h-8 flex-1 items-center justify-center rounded-lg border border-border bg-background px-3 text-xs font-medium text-foreground transition hover:bg-muted"
                        >
                          Baca
                        </Link>
                        {doc.allowFork && (
                          <Button
                            type="button"
                            size="sm"
                            disabled={forkingId === doc.id}
                            onClick={() => handleForkFromExplore(doc)}
                            className="h-8 gap-1 px-3 text-xs"
                          >
                            {forkingId === doc.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                            <span>Salin</span>
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <PaginationBar
            page={explorePage}
            totalPages={exploreTotalPages}
            totalItems={exploreTotal}
            pageSize={DOCS_PAGE_SIZE}
            itemLabel="dokumen bersama"
            disabled={loadingExplore}
            onPageChange={(nextPage) => {
              setExplorePage(nextPage);
              if (typeof window !== "undefined") {
                window.scrollTo({ top: 0, behavior: "smooth" });
              }
            }}
          />
        </div>
      ) : (
        <div className="space-y-5">
          {/* Clean Faceted Filter Toolbar (1-row facets on desktop + status utility row) */}
          <div className="space-y-2.5 rounded-xl border border-border bg-card p-3">
            {/* Row 1: Search + Facet Dropdowns aligned on 1 row */}
            <div
              className={`grid grid-cols-1 gap-2 sm:grid-cols-2 ${
                isConceptView
                  ? "lg:grid-cols-[minmax(220px,1.7fr)_repeat(3,minmax(0,1fr))]"
                  : "lg:grid-cols-[minmax(180px,1.5fr)_repeat(4,minmax(0,1fr))]"
              }`}
            >
              <div className="relative min-w-0 sm:col-span-2 lg:col-span-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={
                    isConceptView
                      ? "Cari konsep, hukum, istilah ilmiah, atau penjelasan..."
                      : "Cari judul, isi catatan, atau kartu..."
                  }
                  className="h-9 w-full rounded-lg border border-input bg-background pl-8 pr-8 text-xs text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch("")}
                    title="Bersihkan pencarian"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {!isConceptView && (
                <Select
                  value={docTypeFilter}
                  onValueChange={(val) =>
                    setDocTypeFilter((val as "ALL" | StudyDocumentType) || "ALL")
                  }
                >
                  <SelectTrigger className="h-9! w-full text-xs">
                    <SelectValue>
                      {docTypeFilter === "ALL"
                        ? "Semua Tipe"
                        : DOCUMENT_TYPE_MAP[docTypeFilter].label}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL" className="text-xs">
                      Semua Tipe
                    </SelectItem>
                    {NOTE_DOCUMENT_TYPE_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value} className="text-xs">
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}

              <CourseSearchCombobox
                courses={courses}
                value={courseFilter}
                onChange={setCourseFilter}
                emptyLabel="Semua Matkul"
                className="w-full"
              />

              <FolderSearchCombobox
                folders={folders}
                value={folderFilter}
                onChange={setFolderFilter}
                emptyLabel="Semua Folder"
                onCreateFolder={handleInlineCreateFolder}
                className="w-full"
              />

              <TagSearchCombobox
                tags={tags}
                value={tagFilter}
                onChange={setTagFilter}
                className="w-full"
              />
            </div>

            {/* Row 2: Status Segmented Toggle + Sort + Folder Manager */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2.5">
              <div className="inline-flex items-center gap-0.5 rounded-lg bg-muted/60 p-0.5">
                {(
                  [
                    { id: "ACTIVE", label: "Aktif" },
                    { id: "FAVORITES", label: "Favorit" },
                    { id: "ARCHIVED", label: "Diarsipkan" },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setDocStatus(item.id)}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition ${
                      docStatus === item.id
                        ? "bg-background text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Select
                  value={sortBy}
                  onValueChange={(val) => {
                    if (val === "updated_desc" || val === "created_desc" || val === "title_asc") {
                      setSortBy(val);
                    }
                  }}
                >
                  <SelectTrigger className="h-8! w-36 text-xs">
                    <SelectValue>{SORT_LABELS[sortBy]}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="updated_desc" className="text-xs">
                      Terbaru Diubah
                    </SelectItem>
                    <SelectItem value="created_desc" className="text-xs">
                      Terbaru Dibuat
                    </SelectItem>
                    <SelectItem value="title_asc" className="text-xs">
                      Judul A–Z
                    </SelectItem>
                  </SelectContent>
                </Select>

                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setFolderModalOpen(true)}
                  className="h-8 gap-1.5 px-2.5 text-xs font-medium text-muted-foreground hover:text-foreground"
                >
                  <FolderPlus className="h-3.5 w-3.5" />
                  <span>Folder</span>
                </Button>

                {hasActiveFilter && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={resetFilters}
                    className="h-8 gap-1 px-2.5 text-xs text-muted-foreground hover:text-foreground"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Reset</span>
                  </Button>
                )}
              </div>
            </div>
          </div>

          {/* Universal Search Match Preview for Recall Cards */}
          {matchingTerms.length > 0 && (
            <div className="rounded-xl border border-border bg-muted/40 p-3.5">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold text-foreground">
                  Kartu Recall yang Cocok ({matchingTerms.length})
                </span>
                <button
                  type="button"
                  onClick={() => handleSwitchTopView("CARDS")}
                  className="text-xs font-semibold text-foreground underline-offset-2 hover:underline"
                >
                  Buka di Kartu Recall →
                </button>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {matchingTerms.map((term) => (
                  <div
                    key={term.id}
                    className="rounded-xl border border-border bg-card px-3 py-2 text-xs"
                  >
                    <div className="font-semibold text-foreground">{term.term}</div>
                    <div className="mt-0.5 line-clamp-1 text-muted-foreground">
                      {term.shortDefinition || term.body || "Kartu recall"}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Document Grid — tetap tampilkan kartu lama saat refetch filter agar tidak kedip */}
          {loadingDocs && docs.length === 0 ? (
            <div className="flex items-center justify-center rounded-2xl border border-border bg-card py-16">
              <Loader2 className="h-5 w-5 animate-spin text-primary" />
              <span className="ml-2 text-sm text-muted-foreground">
                {isConceptView ? "Memuat konsep pengetahuan..." : "Memuat dokumen..."}
              </span>
            </div>
          ) : docs.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card px-6 py-14 text-center">
              <Lightbulb className="h-10 w-10 text-muted-foreground" />
              <h3 className="mt-3 text-base font-semibold text-foreground">
                {hasActiveFilter
                  ? isConceptView
                    ? "Tidak ada konsep yang cocok"
                    : "Tidak ada dokumen yang cocok"
                  : isConceptView
                  ? "Bangun Bank Konsep Pengetahuanmu"
                  : "Mulai Bangun Ruang Pengetahuanmu"}
              </h3>
              <p className="mt-1 max-w-md text-xs text-muted-foreground">
                {hasActiveFilter
                  ? "Coba ubah kata kunci pencarian atau reset filter yang aktif."
                  : isConceptView
                  ? "Simpan hukum, istilah ilmiah, bias kognitif, hingga mekanisme biologis atau psikologis dengan Word Editor penuh — lalu ubah jadi kartu Active Recall kapan saja."
                  : "Buat catatan kuliah, ringkasan materi, cheat sheet rumus, atau panduan belajar pertamamu di sini (tautan matkul bersifat opsional)."}
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {hasActiveFilter ? (
                  <Button type="button" variant="outline" size="sm" onClick={resetFilters}>
                    Reset Filter
                  </Button>
                ) : isConceptView ? (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => handleCreateDocument("CONCEPT")}
                    className="gap-1.5 text-xs font-semibold"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Buat Konsep Pengetahuan
                  </Button>
                ) : (
                  <>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => handleCreateDocument("NOTE")}
                      className="gap-1.5 text-xs font-semibold"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Buat Catatan Baru
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleCreateDocument("CONCEPT")}
                      className="text-xs font-semibold"
                    >
                      Buat Konsep Pengetahuan
                    </Button>
                  </>
                )}
              </div>
            </div>
          ) : (
            <div
              className={`grid gap-4 transition-opacity duration-150 sm:grid-cols-2 lg:grid-cols-3 ${
                loadingDocs ? "opacity-60" : "opacity-100"
              }`}
            >
              {docs.map((doc) => {
                const typeMeta = DOCUMENT_TYPE_MAP[doc.type];
                const readingMin =
                  doc.wordCount > 0 ? Math.max(1, Math.ceil(doc.wordCount / 200)) : 0;
                return (
                  <div
                    key={doc.id}
                    className="group flex flex-col justify-between rounded-2xl border border-border bg-card p-5 transition hover:border-primary/40 hover:shadow-xs"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                              doc.type === "CONCEPT"
                                ? "bg-amber-500/12 text-amber-800 dark:text-amber-300"
                                : "bg-muted text-foreground/85"
                            }`}
                          >
                            {typeMeta.label}
                          </span>
                          {doc.visibility === "WORKSPACE" && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-sky-50 px-2 py-0.5 text-[10px] font-medium text-sky-700 dark:bg-sky-950/50 dark:text-sky-300">
                              <Users className="h-2.5 w-2.5" />
                              Ruang Belajar
                            </span>
                          )}
                          {doc.visibility === "PUBLIC" && (
                            <span
                              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-medium ${
                                doc.publishStatus === "APPROVED"
                                  ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
                                  : doc.publishStatus === "PENDING"
                                  ? "bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300"
                                  : "bg-destructive/10 text-destructive"
                              }`}
                            >
                              <Globe className="h-2.5 w-2.5" />
                              {doc.publishStatus === "APPROVED"
                                ? "Publik"
                                : doc.publishStatus === "PENDING"
                                ? "Menunggu ACC"
                                : "Ditolak"}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void handleToggleFavorite(doc)}
                            title={doc.isFavorite ? "Hapus favorit" : "Favoritkan"}
                            className="rounded-lg p-1.5 text-muted-foreground transition-transform hover:bg-muted active:scale-90"
                          >
                            <Star
                              className={`h-4 w-4 transition-colors ${
                                doc.isFavorite ? "fill-amber-400 text-amber-400" : ""
                              }`}
                            />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleArchive(doc)}
                            title={doc.archivedAt ? "Pulihkan" : "Arsipkan"}
                            className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted"
                          >
                            {doc.archivedAt ? (
                              <ArchiveRestore className="h-4 w-4" />
                            ) : (
                              <Archive className="h-4 w-4" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(doc)}
                            title="Hapus dokumen"
                            className="rounded-lg p-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>

                      <Link
                        href={`/app/knowledge/${doc.id}`}
                        className="mt-3 block text-base font-bold text-foreground group-hover:text-primary"
                      >
                        {doc.title}
                      </Link>

                      <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                        {doc.excerpt || "Belum ada ringkasan isi."}
                      </p>
                    </div>

                    <div className="mt-4 space-y-2.5 border-t border-border/60 pt-3">
                      {(doc.course || doc.folder || doc.tags.length > 0) && (
                        <div className="flex flex-wrap gap-1.5">
                          {doc.course && (
                            <span className="rounded-md bg-muted px-2 py-0.5 text-[10px] font-medium text-foreground">
                              {doc.course.code || doc.course.name}
                            </span>
                          )}
                          {doc.folder && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-0.5 text-[10px] font-medium text-foreground">
                              <FolderOpen className="h-2.5 w-2.5" />
                              {doc.folder.name}
                            </span>
                          )}
                          {doc.tags.slice(0, 3).map((t) => (
                            <span
                              key={t}
                              className="inline-flex items-center gap-0.5 rounded-md bg-muted px-2 py-0.5 text-[10px] text-muted-foreground"
                            >
                              <Tag className="h-2.5 w-2.5" />
                              {t}
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                        <span>
                          {doc.wordCount} kata · {readingMin} mnt baca
                        </span>
                        {doc.linkedTermsCount > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              openRecallSetup({
                                documentId: doc.id,
                                documentTitle: doc.title,
                                courseId: doc.course?.id || "all",
                                startInSetup: false,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-md bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary transition hover:bg-primary/20"
                          >
                            <Brain className="h-3 w-3" />
                            <span>{doc.linkedTermsCount} kartu · Latih</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <PaginationBar
            page={docsPage}
            totalPages={docsTotalPages}
            totalItems={docsTotal}
            pageSize={DOCS_PAGE_SIZE}
            itemLabel={isConceptView ? "konsep" : "catatan"}
            disabled={loadingDocs}
            onPageChange={(nextPage) => {
              setDocsPage(nextPage);
              if (typeof window !== "undefined") {
                window.scrollTo({ top: 0, behavior: "smooth" });
              }
            }}
          />
        </div>
      )}

      {/* Folder Manager Dialog */}
      <Dialog open={folderModalOpen} onOpenChange={setFolderModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Kelola Folder Pengetahuan</DialogTitle>
            <DialogDescription>
              Kelompokkan dokumen berdasarkan mata kuliah atau topik. Menghapus folder tidak
              akan menghapus dokumen di dalamnya.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateFolder} className="flex gap-2">
            <input
              type="text"
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder="Nama folder baru..."
              className="h-9 flex-1 rounded-lg border border-input bg-background px-3 text-xs text-foreground focus:border-ring focus:outline-none"
            />
            <Button
              type="submit"
              size="sm"
              disabled={folderBusy || !newFolderName.trim()}
              className="h-9 text-xs font-semibold"
            >
              Tambah
            </Button>
          </form>

          <div className="max-h-60 space-y-1.5 overflow-y-auto">
            {folders.length === 0 ? (
              <p className="py-4 text-center text-xs text-muted-foreground">
                Belum ada folder yang dibuat.
              </p>
            ) : (
              folders.map((f) => (
                <div
                  key={f.id}
                  className="flex items-center justify-between rounded-xl border border-border bg-muted/40 px-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-2">
                    <FolderOpen className="h-3.5 w-3.5 text-primary" />
                    <span className="font-medium text-foreground">{f.name}</span>
                    <span className="text-[11px] text-muted-foreground">
                      ({f.documentCount})
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={folderBusy}
                    onClick={() => handleDeleteFolder(f.id)}
                    title="Hapus folder (dokumen tetap aman)"
                    className="text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Hapus Dokumen?</DialogTitle>
            <DialogDescription>
              Dokumen <strong>{deleteTarget?.title}</strong> akan dihapus permanen.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-2 flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setDeleteTarget(null)}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={deleting}
              onClick={handleConfirmDelete}
            >
              {deleting ? "Menghapus..." : "Ya, Hapus"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Create Active Recall Card / Glossary Term Dialog */}
      <GlossaryFormDialog
        open={glossaryDialogOpen}
        onOpenChange={setGlossaryDialogOpen}
        courses={courses}
        defaultCourseId={courseFilter || undefined}
        onSuccess={() => {
          setStats((prev) => ({
            ...prev,
            totalGlossaryTerms: prev.totalGlossaryTerms + 1,
          }));
          setGlossaryRefreshKey((k) => k + 1);
          void refreshWorkspace({ silent: true });
        }}
      />

      {/* Scoped Active Recall (FSRS) Modal */}
      <FsrsActiveRecallModal
        open={recallModalOpen}
        onOpenChange={setRecallModalOpen}
        courses={courses}
        initialDocumentId={recallScopeConfig.documentId}
        initialDocumentTitle={recallScopeConfig.documentTitle}
        initialCourseId={recallScopeConfig.courseId}
        startInSetup={recallScopeConfig.startInSetup}
        onCompleted={() => {
          setGlossaryRefreshKey((k) => k + 1);
          void refreshWorkspace({ silent: true });
        }}
      />
    </div>
  );
}
