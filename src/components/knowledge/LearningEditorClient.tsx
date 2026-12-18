"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { EditorContent, useEditor } from "@tiptap/react";
import {
  AlertCircle,
  Archive,
  ArchiveRestore,
  ArrowLeft,
  BookOpen,
  Brain,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Copy,
  ExternalLink,
  FileText,
  FolderOpen,
  GitFork,
  Globe,
  Link2,
  Loader2,
  Lock,
  Maximize2,
  Minimize2,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  RefreshCw,
  Share2,
  Sparkles,
  Star,
  Tag,
  Trash2,
  Users,
  WifiOff,
  X,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import {
  archiveStudyDocumentAction,
  deleteStudyDocumentAction,
  linkRelatedDocumentAction,
  linkTermToDocumentAction,
  saveDocumentFolderAction,
  toggleStudyDocumentFavoriteAction,
  unlinkRelatedDocumentAction,
  unlinkTermFromDocumentAction,
  updateStudyDocumentMetadataAction,
  updateStudyDocumentSharingAction,
} from "@/actions/knowledge";
import { FsrsActiveRecallModal } from "@/components/glossary/FsrsActiveRecallModal";
import { GlossaryFormDialog } from "@/components/glossary/GlossaryFormDialog";
import { Button } from "@/components/ui/button";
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
  computeDocumentMetrics,
  DOCUMENT_TYPE_MAP,
  DOCUMENT_TYPE_OPTIONS,
  type StudyDocumentType,
} from "@/lib/knowledge/knowledge-logic";
import type {
  DocumentFolderDto,
  StudyDocumentDetailDto,
} from "@/lib/knowledge/knowledge-queries";
import { createKnowledgeEditorExtensions } from "./KnowledgeEditorExtensions";
import { EditorToolbar } from "./EditorToolbar";
import { NoteActiveRecallModal } from "./NoteActiveRecallModal";
import {
  CourseSearchCombobox,
  FolderSearchCombobox,
  KnowledgeLinkCombobox,
} from "./KnowledgeComboboxes";
import {
  filterSlashCommands,
  SlashCommandMenu,
  type SlashCommandItem,
} from "./SlashCommandMenu";

type SaveStatus = "draft" | "saved" | "saving" | "unsaved" | "error" | "offline" | "conflict";

interface LearningEditorClientProps {
  initialDoc: StudyDocumentDetailDto;
  isNewDraft?: boolean;
  autoOpenNoteRecall?: boolean;
  courses: SearchableCourse[];
  folders: DocumentFolderDto[];
  availableTerms: { id: string; term: string; shortDefinition: string | null }[];
  availableDocs: { id: string; title: string; type: StudyDocumentType }[];
  workspaces?: { id: string; name: string; slug: string }[];
  canPublishDirect?: boolean;
}

export function LearningEditorClient({
  initialDoc,
  isNewDraft = false,
  autoOpenNoteRecall = false,
  courses,
  folders: initialFolders,
  availableTerms,
  availableDocs,
  workspaces = [],
}: LearningEditorClientProps) {
  const router = useRouter();
  const [doc, setDoc] = useState<StudyDocumentDetailDto>(initialDoc);
  const [folders, setFolders] = useState<DocumentFolderDto[]>(initialFolders);
  const [title, setTitle] = useState(initialDoc.title);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>(
    isNewDraft || !initialDoc.id ? "draft" : "saved"
  );
  const [saveErrorDetail, setSaveErrorDetail] = useState<string | null>(null);
  const [distractionFree, setDistractionFree] = useState(false);
  const [panelOpen, setPanelOpen] = useState(true);
  const [imageDialogOpen, setImageDialogOpen] = useState(false);

  // Metrics
  const [wordCount, setWordCount] = useState(initialDoc.wordCount);
  const [readingTimeMinutes, setReadingTimeMinutes] = useState(
    initialDoc.wordCount > 0 ? Math.max(1, Math.ceil(initialDoc.wordCount / 200)) : 0
  );

  // Metadata panel state
  const [metaType, setMetaType] = useState<StudyDocumentType>(initialDoc.type);
  const [metaCourseId, setMetaCourseId] = useState<string>(initialDoc.courseId ?? "");
  const [metaFolderId, setMetaFolderId] = useState<string>(initialDoc.folderId ?? "");
  const [metaExcerpt, setMetaExcerpt] = useState<string>(initialDoc.excerpt ?? "");
  const [metaTags, setMetaTags] = useState<string[]>(initialDoc.tags);
  const [tagDraft, setTagDraft] = useState("");
  const [savingMeta, setSavingMeta] = useState(false);

  // Knowledge Connections & In-Note Active Recall state
  const [linkingBusy, setLinkingBusy] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [recallCardDialogOpen, setRecallCardDialogOpen] = useState(false);
  const [recallCardPrefill, setRecallCardPrefill] = useState<{
    term?: string;
    body?: string;
  }>({});
  const [recallMenuOpen, setRecallMenuOpen] = useState(false);
  const [recallModalOpen, setRecallModalOpen] = useState(false);
  const [noteRecallOpen, setNoteRecallOpen] = useState(autoOpenNoteRecall);
  const [noteRecallInitialTab, setNoteRecallInitialTab] = useState<"instant" | "ai">("instant");
  const [noteRecallSnapshot, setNoteRecallSnapshot] = useState<unknown>(initialDoc.content);

  // Sharing modal state
  const [shareOpen, setShareOpen] = useState(false);
  const [shareVisibility, setShareVisibility] = useState<"PRIVATE" | "WORKSPACE">(
    initialDoc.visibility === "WORKSPACE" ? "WORKSPACE" : "PRIVATE"
  );
  const [shareWorkspaceId, setShareWorkspaceId] = useState<string>(
    initialDoc.workspaceId ?? workspaces[0]?.id ?? ""
  );
  const [shareAllowFork, setShareAllowFork] = useState<boolean>(initialDoc.allowFork);
  const [savingShare, setSavingShare] = useState(false);
  const [copiedShareLink, setCopiedShareLink] = useState(false);

  // Slash command menu state
  const [slashState, setSlashState] = useState<{
    open: boolean;
    query: string;
    rangeFrom: number;
    selectedIndex: number;
    position: { top: number; left: number };
  }>({
    open: false,
    query: "",
    rangeFrom: 0,
    selectedIndex: 0,
    position: { top: 0, left: 0 },
  });

  const docIdRef = useRef<string>(initialDoc.id);
  const createPromiseRef = useRef<Promise<string | null> | null>(null);
  const versionRef = useRef<number>(initialDoc.version);
  const titleRef = useRef<string>(initialDoc.title);
  const contentRef = useRef<Record<string, unknown>>(
    (initialDoc.content as Record<string, unknown>) ?? { type: "doc", content: [] }
  );
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isSavingRef = useRef<boolean>(false);
  const queuedSaveRef = useRef<boolean>(false);
  const slashStateRef = useRef(slashState);

  useEffect(() => {
    slashStateRef.current = slashState;
  }, [slashState]);

  const extensions = useMemo(
    () =>
      createKnowledgeEditorExtensions(
        "Mulai menulis catatan, ringkasan, atau ketik '/' untuk menyisipkan blok..."
      ),
    []
  );

  /**
   * Membuat record StudyDocument di database hanya ketika pengguna benar-benar
   * mulai menulis atau melakukan mutasi (lazy draft).
   */
  const ensureDocumentPersisted = useCallback(async (): Promise<string | null> => {
    if (docIdRef.current) return docIdRef.current;
    if (createPromiseRef.current) return createPromiseRef.current;

    const promise = (async () => {
      const response = await fetch("/api/knowledge/documents", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: titleRef.current.trim() || DOCUMENT_TYPE_MAP[metaType].defaultTitle,
          type: metaType,
          courseId: metaCourseId || null,
          folderId: metaFolderId || null,
          content: contentRef.current,
        }),
      });

      let res: {
        success?: boolean;
        documentId?: string;
        version?: number;
        error?: string;
      } = {};
      try {
        res = (await response.json()) as typeof res;
      } catch {
        res = {};
      }

      if (!response.ok || !res.success || !res.documentId) {
        setSaveStatus("error");
        setSaveErrorDetail(
          res.error ||
            (response.status === 401
              ? "Sesi login berakhir. Silakan muat ulang atau login kembali."
              : `Gagal menyimpan draft dokumen baru (HTTP ${response.status}).`)
        );
        return null;
      }

      const newId = res.documentId;
      docIdRef.current = newId;
      versionRef.current = res.version ?? 1;
      setDoc((prev) => ({
        ...prev,
        id: newId,
        version: res.version ?? 1,
      }));
      if (typeof window !== "undefined") {
        window.history.replaceState(null, "", `/app/knowledge/${newId}`);
      }
      return newId;
    })();

    createPromiseRef.current = promise;
    try {
      return await promise;
    } finally {
      createPromiseRef.current = null;
    }
  }, [metaCourseId, metaFolderId, metaType]);

  const performAutosave = useCallback(async () => {
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setSaveStatus("offline");
      return;
    }
    if (isSavingRef.current) {
      queuedSaveRef.current = true;
      return;
    }

    isSavingRef.current = true;
    try {
      do {
        queuedSaveRef.current = false;
        setSaveStatus("saving");
        setSaveErrorDetail(null);

        // Jika masih berupa draft baru yang belum ada di DB, buat record pertamanya di sini
        if (!docIdRef.current) {
          const createdId = await ensureDocumentPersisted();
          if (!createdId) {
            return;
          }
          const metrics = computeDocumentMetrics(contentRef.current);
          setWordCount(metrics.wordCount);
          setReadingTimeMinutes(metrics.readingTimeMinutes);
          setSaveStatus("saved");
          setSaveErrorDetail(null);
          continue;
        }

        const response = await fetch(
          `/api/knowledge/documents/${encodeURIComponent(docIdRef.current)}/autosave`,
          {
            method: "PATCH",
            credentials: "same-origin",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              title: titleRef.current.trim() || "Dokumen Tanpa Judul",
              content: contentRef.current,
              expectedVersion: versionRef.current,
            }),
          }
        );

        let res: {
          success?: boolean;
          version?: number;
          wordCount?: number;
          conflict?: boolean;
          error?: string;
        } = {};
        try {
          res = (await response.json()) as typeof res;
        } catch {
          res = {};
        }

        if (!response.ok || !res.success) {
          const errMsg =
            res.error ||
            (response.status === 401
              ? "Sesi login berakhir. Silakan muat ulang atau login kembali."
              : `Gagal menyimpan (HTTP ${response.status}).`);
          if (response.status === 409 || res.conflict) {
            setSaveStatus("conflict");
            setSaveErrorDetail(errMsg);
          } else {
            setSaveStatus("error");
            setSaveErrorDetail(errMsg);
          }
          return;
        }

        if (typeof res.version === "number") {
          versionRef.current = res.version;
        }
        if (typeof res.wordCount === "number") {
          setWordCount(res.wordCount);
          setReadingTimeMinutes(
            res.wordCount > 0 ? Math.max(1, Math.ceil(res.wordCount / 200)) : 0
          );
        }
        setSaveStatus("saved");
        setSaveErrorDetail(null);
      } while (queuedSaveRef.current);
    } catch (err) {
      setSaveStatus("error");
      setSaveErrorDetail(
        err instanceof Error ? err.message : "Koneksi ke server gagal."
      );
    } finally {
      isSavingRef.current = false;
    }
  }, [ensureDocumentPersisted]);

  const scheduleAutosave = useCallback(() => {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    setSaveStatus((prev) => (prev === "conflict" ? "conflict" : "unsaved"));
    saveTimerRef.current = setTimeout(() => {
      void performAutosave();
    }, 900);
  }, [performAutosave]);

  const editor = useEditor({
    immediatelyRender: false,
    extensions,
    content: initialDoc.content as Record<string, unknown>,
    editorProps: {
      attributes: {
        class:
          "prose prose-slate dark:prose-invert max-w-none min-h-[520px] focus:outline-none px-1 py-2 prose-headings:scroll-mt-20 prose-a:text-indigo-600 dark:prose-a:text-indigo-400",
      },
      handleKeyDown: (view, event) => {
        const cur = slashStateRef.current;
        if (!cur.open) return false;

        const filtered = filterSlashCommands(cur.query);
        if (event.key === "ArrowDown") {
          event.preventDefault();
          setSlashState((prev) => ({
            ...prev,
            selectedIndex: filtered.length ? (prev.selectedIndex + 1) % filtered.length : 0,
          }));
          return true;
        }
        if (event.key === "ArrowUp") {
          event.preventDefault();
          setSlashState((prev) => ({
            ...prev,
            selectedIndex: filtered.length
              ? (prev.selectedIndex - 1 + filtered.length) % filtered.length
              : 0,
          }));
          return true;
        }
        if (event.key === "Escape") {
          event.preventDefault();
          setSlashState((prev) => ({ ...prev, open: false, query: "" }));
          return true;
        }
        if (event.key === "Enter") {
          const item = filtered[cur.selectedIndex];
          if (item) {
            event.preventDefault();
            const to = view.state.selection.from;
            const tr = view.state.tr.delete(cur.rangeFrom, to);
            view.dispatch(tr);
            setSlashState((prev) => ({ ...prev, open: false, query: "" }));
            if (editor) {
              item.run(editor, {
                openImageDialog: () => setImageDialogOpen(true),
              });
            }
            return true;
          }
        }
        return false;
      },
    },
    onUpdate: ({ editor: ed }) => {
      const json = ed.getJSON() as Record<string, unknown>;
      contentRef.current = json;
      const metrics = computeDocumentMetrics(json);
      setWordCount(metrics.wordCount);
      setReadingTimeMinutes(metrics.readingTimeMinutes);
      scheduleAutosave();

      const { from } = ed.state.selection;
      const $from = ed.state.selection.$from;
      const textBefore = $from.parent.textBetween(
        0,
        $from.parentOffset,
        undefined,
        "\ufffc"
      );
      const match = /(?:^|\s)\/([a-zA-Z0-9_-]*)$/.exec(textBefore);
      if (match) {
        const slashOffsetInParent = textBefore.lastIndexOf("/");
        const rangeFrom = from - ($from.parentOffset - slashOffsetInParent);
        const coords = ed.view.coordsAtPos(from);
        setSlashState((prev) => ({
          open: true,
          query: match[1] ?? "",
          rangeFrom,
          selectedIndex: prev.open ? prev.selectedIndex : 0,
          position: {
            top: Math.min(coords.bottom + 8, window.innerHeight - 310),
            left: Math.min(coords.left, window.innerWidth - 300),
          },
        }));
      } else if (slashStateRef.current.open) {
        setSlashState((prev) => ({ ...prev, open: false, query: "" }));
      }
    },
  });

  const handleSelectSlashItem = useCallback(
    (item: SlashCommandItem) => {
      if (!editor) return;
      const to = editor.state.selection.from;
      editor
        .chain()
        .focus()
        .deleteRange({ from: slashState.rangeFrom, to })
        .run();
      setSlashState((prev) => ({ ...prev, open: false, query: "" }));
      item.run(editor, {
        openImageDialog: () => setImageDialogOpen(true),
      });
    },
    [editor, slashState.rangeFrom]
  );

  useEffect(() => {
    const handleOnline = () => {
      if (saveStatus === "offline" || saveStatus === "error") {
        void performAutosave();
      }
    };
    const handleOffline = () => {
      setSaveStatus("offline");
    };
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [performAutosave, saveStatus]);

  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (saveStatus === "unsaved" || saveStatus === "saving") {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [saveStatus]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
        void performAutosave();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [performAutosave]);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, []);

  const handleBackToHub = async () => {
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    if (saveStatus === "unsaved") {
      await performAutosave();
    }
    router.push("/app/knowledge");
    router.refresh();
  };

  const handleTitleChange = (value: string) => {
    setTitle(value);
    titleRef.current = value;
    scheduleAutosave();
  };

  const handleToggleFavorite = async () => {
    const activeId = await ensureDocumentPersisted();
    if (!activeId) {
      toast.error("Gagal menyimpan draft dokumen terlebih dahulu.");
      return;
    }
    const nextFav = !doc.isFavorite;
    setDoc((prev) => ({ ...prev, isFavorite: nextFav }));
    const res = await toggleStudyDocumentFavoriteAction(activeId);
    if (!res.success) {
      setDoc((prev) => ({ ...prev, isFavorite: !nextFav }));
      toast.error(res.error ?? "Gagal memperbarui favorit.");
    }
  };

  const handleToggleArchive = async () => {
    const activeId = await ensureDocumentPersisted();
    if (!activeId) {
      toast.error("Gagal menyimpan draft dokumen terlebih dahulu.");
      return;
    }
    const nextArchive = doc.archivedAt === null;
    const res = await archiveStudyDocumentAction(activeId, nextArchive);
    if (res.success) {
      setDoc((prev) => ({
        ...prev,
        archivedAt: nextArchive ? new Date().toISOString() : null,
      }));
      toast.success(nextArchive ? "Dokumen diarsipkan." : "Dokumen dipulihkan.");
    } else {
      toast.error(res.error ?? "Gagal memperbarui status arsip.");
    }
  };

  const handleDelete = async () => {
    if (!docIdRef.current) {
      setConfirmDeleteOpen(false);
      router.push("/app/knowledge");
      return;
    }
    setDeleting(true);
    const res = await deleteStudyDocumentAction(docIdRef.current);
    if (res.success) {
      toast.success("Dokumen dihapus.");
      router.push("/app/knowledge");
      router.refresh();
      return;
    }
    setDeleting(false);
    setConfirmDeleteOpen(false);
    toast.error(res.error ?? "Gagal menghapus dokumen.");
  };

  const openShareModal = () => {
    setShareVisibility(doc.visibility === "WORKSPACE" ? "WORKSPACE" : "PRIVATE");
    setShareWorkspaceId(doc.workspaceId ?? workspaces[0]?.id ?? "");
    setShareAllowFork(doc.allowFork);
    setCopiedShareLink(false);
    setShareOpen(true);
  };

  const activeSharedWorkspace = workspaces.find((w) => w.id === doc.workspaceId);
  const sharePathUrl =
    doc.visibility === "PUBLIC" && doc.shareSlug
      ? `/knowledge/${doc.shareSlug}`
      : doc.visibility === "WORKSPACE" && activeSharedWorkspace
      ? `/w/${activeSharedWorkspace.slug}/knowledge/${doc.id}`
      : null;

  const handleCopyShareUrl = async () => {
    if (!sharePathUrl) return;
    try {
      const origin = typeof window !== "undefined" ? window.location.origin : "";
      await navigator.clipboard.writeText(`${origin}${sharePathUrl}`);
      setCopiedShareLink(true);
      toast.success("Tautan berbagi berhasil disalin.");
      setTimeout(() => setCopiedShareLink(false), 2000);
    } catch {
      toast.error("Gagal menyalin tautan.");
    }
  };

  const handleSaveSharing = async () => {
    if (shareVisibility === "WORKSPACE" && !shareWorkspaceId) {
      toast.error("Pilih ruang belajar tujuan terlebih dahulu.");
      return;
    }
    setSavingShare(true);
    try {
      const activeId = await ensureDocumentPersisted();
      if (!activeId) {
        toast.error("Gagal menyimpan draft dokumen terlebih dahulu.");
        return;
      }
      const res = await updateStudyDocumentSharingAction({
        id: activeId,
        visibility: shareVisibility,
        workspaceId: shareVisibility === "WORKSPACE" ? shareWorkspaceId : null,
        allowFork: shareAllowFork,
      });
      if (!res.success || !res.visibility || !res.publishStatus) {
        toast.error(res.error ?? "Gagal memperbarui pengaturan berbagi.");
        return;
      }

      setDoc((prev) => ({
        ...prev,
        visibility: res.visibility!,
        workspaceId: shareVisibility === "WORKSPACE" ? shareWorkspaceId : prev.workspaceId,
        publishStatus: res.publishStatus!,
        shareSlug: res.shareSlug ?? prev.shareSlug,
        allowFork: res.allowFork ?? shareAllowFork,
        publishedAt: res.publishedAt ?? prev.publishedAt,
        reviewNote: res.publishStatus === "REJECTED" ? prev.reviewNote : null,
      }));

      if (res.visibility === "PRIVATE") {
        toast.success("Dokumen diatur ke mode Privat.");
      } else {
        const wsName =
          workspaces.find((w) => w.id === shareWorkspaceId)?.name || "ruang belajar";
        toast.success(`Dokumen sekarang dibagikan ke ${wsName}.`);
      }
    } catch {
      toast.error("Terjadi kesalahan saat menyimpan pengaturan berbagi.");
    } finally {
      setSavingShare(false);
    }
  };

  const handleInlineCreateFolder = async (
    name: string
  ): Promise<DocumentFolderDto | null> => {
    const res = await saveDocumentFolderAction({ name });
    if (res.success && res.folder) {
      const createdFolder: DocumentFolderDto = {
        id: res.folder.id,
        name: res.folder.name,
        color: res.folder.color,
        documentCount: 0,
      };
      setFolders((prev) =>
        [...prev, createdFolder].sort((a, b) => a.name.localeCompare(b.name))
      );
      toast.success(`Folder "${res.folder.name}" dibuat.`);
      return createdFolder;
    }
    toast.error(res.error ?? "Gagal membuat folder.");
    return null;
  };

  const handleAddTag = () => {
    const clean = tagDraft.trim().toLowerCase();
    if (!clean) return;
    if (!metaTags.includes(clean) && metaTags.length < 12) {
      setMetaTags((prev) => [...prev, clean]);
    }
    setTagDraft("");
  };

  const handleSaveMetadata = async () => {
    setSavingMeta(true);
    const activeId = await ensureDocumentPersisted();
    if (!activeId) {
      setSavingMeta(false);
      toast.error("Gagal menyimpan draft dokumen terlebih dahulu.");
      return;
    }
    const res = await updateStudyDocumentMetadataAction({
      id: activeId,
      type: metaType,
      courseId: metaCourseId || null,
      folderId: metaFolderId || null,
      excerpt: metaExcerpt.trim() || null,
      tags: metaTags,
    });
    setSavingMeta(false);
    if (res.success) {
      const courseObj = courses.find((c) => c.id === metaCourseId) ?? null;
      const folderObj = folders.find((f) => f.id === metaFolderId) ?? null;
      setDoc((prev) => ({
        ...prev,
        type: metaType,
        courseId: metaCourseId || null,
        course: courseObj
          ? { id: courseObj.id, name: courseObj.name, code: courseObj.code }
          : null,
        folderId: metaFolderId || null,
        folder: folderObj
          ? { id: folderObj.id, name: folderObj.name, color: folderObj.color }
          : null,
        excerpt: metaExcerpt.trim() || null,
        tags: metaTags,
      }));
      toast.success("Metadata dokumen tersimpan.");
    } else {
      toast.error(res.error ?? "Gagal menyimpan metadata.");
    }
  };

  const handleLinkTerm = async (termId: string) => {
    setLinkingBusy(true);
    const activeId = await ensureDocumentPersisted();
    if (!activeId) {
      setLinkingBusy(false);
      toast.error("Gagal menyimpan draft dokumen terlebih dahulu.");
      return;
    }
    const res = await linkTermToDocumentAction({
      documentId: activeId,
      termId,
    });
    setLinkingBusy(false);
    if (res.success) {
      const termObj = availableTerms.find((t) => t.id === termId);
      if (termObj && !doc.linkedTerms.some((lt) => lt.id === termObj.id)) {
        setDoc((prev) => ({
          ...prev,
          linkedTerms: [...prev.linkedTerms, termObj],
        }));
      }
      toast.success("Istilah berhasil ditautkan.");
    } else {
      toast.error(res.error ?? "Gagal menautkan istilah.");
    }
  };

  const handleUnlinkTerm = async (termId: string) => {
    setLinkingBusy(true);
    const res = await unlinkTermFromDocumentAction({
      documentId: doc.id,
      termId,
    });
    setLinkingBusy(false);
    if (res.success) {
      setDoc((prev) => ({
        ...prev,
        linkedTerms: prev.linkedTerms.filter((t) => t.id !== termId),
      }));
    }
  };

  const handleLinkDoc = async (targetDocId: string) => {
    setLinkingBusy(true);
    const activeId = await ensureDocumentPersisted();
    if (!activeId) {
      setLinkingBusy(false);
      toast.error("Gagal menyimpan draft dokumen terlebih dahulu.");
      return;
    }
    const res = await linkRelatedDocumentAction({
      sourceDocId: activeId,
      targetDocId,
    });
    setLinkingBusy(false);
    if (res.success) {
      const target = availableDocs.find((d) => d.id === targetDocId);
      if (target && !doc.linkedDocuments.some((rd) => rd.id === target.id)) {
        setDoc((prev) => ({
          ...prev,
          linkedDocuments: [...prev.linkedDocuments, target],
        }));
      }
      toast.success("Dokumen terkait ditambahkan.");
    } else {
      toast.error(res.error ?? "Gagal menautkan dokumen.");
    }
  };

  const handleUnlinkDoc = async (targetDocId: string) => {
    setLinkingBusy(true);
    const res = await unlinkRelatedDocumentAction({
      sourceDocId: doc.id,
      targetDocId,
    });
    setLinkingBusy(false);
    if (res.success) {
      setDoc((prev) => ({
        ...prev,
        linkedDocuments: prev.linkedDocuments.filter((d) => d.id !== targetDocId),
      }));
    }
  };

  const handleOpenCreateRecallCard = async () => {
    const activeId = await ensureDocumentPersisted();
    if (!activeId) {
      toast.error("Mulai tulis sedikit catatan atau coba lagi sebelum menautkan kartu.");
      return;
    }
    let prefill: { term?: string; body?: string } = {};
    if (editor) {
      const { from, to, empty } = editor.state.selection;
      if (!empty) {
        const selected = editor.state.doc.textBetween(from, to, " ").trim();
        if (selected.length > 0 && selected.length <= 120) {
          prefill = { term: selected, body: "" };
        } else if (selected.length > 120) {
          prefill = { term: "", body: selected };
        }
      }
    }
    setRecallCardPrefill(prefill);
    setRecallCardDialogOpen(true);
  };

  const handleOpenNoteRecall = (tab: "instant" | "ai" = "instant") => {
    setNoteRecallSnapshot(editor ? editor.getJSON() : contentRef.current);
    setNoteRecallInitialTab(tab);
    setNoteRecallOpen(true);
  };

  const typeMeta = DOCUMENT_TYPE_MAP[doc.type];
  const unlinkedTerms = availableTerms.filter(
    (t) => !doc.linkedTerms.some((lt) => lt.id === t.id)
  );
  const unlinkedDocs = availableDocs.filter(
    (d) => d.id !== doc.id && !doc.linkedDocuments.some((rd) => rd.id === d.id)
  );

  return (
    <div
      className={
        distractionFree
          ? "fixed inset-0 z-40 overflow-y-auto bg-background px-4 py-6 sm:px-8"
          : "space-y-4 pb-12"
      }
    >
      {/* Top Bar */}
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card px-4 py-3 shadow-xs">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={() => void handleBackToHub()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition hover:bg-muted hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Ruang Pengetahuan
          </button>

          <div className="hidden items-center gap-1.5 text-xs text-muted-foreground sm:flex">
            {doc.folder?.name && (
              <>
                <FolderOpen className="h-3.5 w-3.5" />
                <span className="max-w-[140px] truncate">{doc.folder.name}</span>
                <span>/</span>
              </>
            )}
            <span
              className={`rounded-md px-2 py-0.5 font-medium ${
                doc.type === "CONCEPT"
                  ? "bg-amber-500/12 text-amber-800 dark:text-amber-300"
                  : "bg-muted text-foreground/85"
              }`}
            >
              {typeMeta.label}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Save Status Badge */}
          <div className="flex items-center gap-1.5 text-xs font-medium">
            {saveStatus === "draft" && (
              <span className="inline-flex items-center gap-1 text-muted-foreground">
                <Clock className="h-3.5 w-3.5" />
                Draft (belum disimpan)
              </span>
            )}
            {saveStatus === "saved" && (
              <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Tersimpan
              </span>
            )}
            {saveStatus === "saving" && (
              <span className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Menyimpan...
              </span>
            )}
            {saveStatus === "unsaved" && (
              <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                <Clock className="h-3.5 w-3.5" />
                Belum disimpan
              </span>
            )}
            {saveStatus === "offline" && (
              <span className="inline-flex items-center gap-1 text-muted-foreground">
                <WifiOff className="h-3.5 w-3.5" />
                Offline
              </span>
            )}
            {saveStatus === "error" && (
              <button
                type="button"
                title={saveErrorDetail ?? "Gagal menyimpan. Klik untuk coba lagi."}
                onClick={() => {
                  if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
                  void performAutosave();
                }}
                className="inline-flex items-center gap-1 rounded-md bg-destructive/10 px-2 py-1 text-destructive hover:bg-destructive/20"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Gagal menyimpan · Coba lagi
              </button>
            )}
            {saveStatus === "conflict" && (
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-1 text-amber-700 hover:bg-amber-100 dark:bg-amber-950/60 dark:text-amber-300"
              >
                <AlertCircle className="h-3.5 w-3.5" />
                Versi berubah · Muat ulang
              </button>
            )}
          </div>

          <Popover open={recallMenuOpen} onOpenChange={setRecallMenuOpen}>
            <PopoverTrigger
              render={
                <button
                  type="button"
                  title="Uji catatan, buat kartu, atau latih FSRS khusus dokumen ini"
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 text-xs font-medium text-foreground transition hover:bg-muted cursor-pointer"
                >
                  <Brain className="h-3.5 w-3.5 text-primary" />
                  <span className="hidden sm:inline">Active Recall</span>
                  {doc.linkedTerms.length > 0 && (
                    <span className="rounded-full bg-muted px-1.5 py-0.2 font-mono text-[10px] font-semibold text-foreground">
                      {doc.linkedTerms.length}
                    </span>
                  )}
                  <ChevronDown className="h-3 w-3 opacity-70" />
                </button>
              }
            />
            <PopoverContent align="end" className="w-80 p-1.5">
              <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Latih &amp; Buat Kartu dari Dokumen Ini
              </div>

              <button
                type="button"
                onClick={() => {
                  setRecallMenuOpen(false);
                  handleOpenNoteRecall("instant");
                }}
                className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition hover:bg-muted cursor-pointer"
              >
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-amber-500/12 text-amber-700 dark:text-amber-300">
                  <Zap className="h-3.5 w-3.5" />
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-foreground">
                    Uji Instan dari Teks (Tanpa AI)
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    Tes langsung dari heading, definisi, atau paragraf dokumen ini.
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setRecallMenuOpen(false);
                  handleOpenNoteRecall("ai");
                }}
                className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition hover:bg-muted cursor-pointer"
              >
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-muted text-foreground">
                  <Sparkles className="h-3.5 w-3.5" />
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-foreground">
                    Ekstrak Kartu FSRS dengan AI
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    Ubah poin penting dokumen menjadi 3–5 kartu tanya-jawab otomatis.
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setRecallMenuOpen(false);
                  void handleOpenCreateRecallCard();
                }}
                className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition hover:bg-muted cursor-pointer"
              >
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-muted text-foreground">
                  <Plus className="h-3.5 w-3.5" />
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-foreground">
                    Buat Kartu Manual
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    Tulis Depan → Belakang (otomatis tertaut ke dokumen ini).
                  </div>
                </div>
              </button>

              <div className="my-1.5 border-t border-border" />

              <button
                type="button"
                onClick={() => {
                  setRecallMenuOpen(false);
                  setRecallModalOpen(true);
                }}
                className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition hover:bg-muted cursor-pointer"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
                    <Brain className="h-3.5 w-3.5" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-foreground">
                      Latih Kartu FSRS Dokumen Ini
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      {doc.linkedTerms.length > 0
                        ? `${doc.linkedTerms.length} kartu tertaut siap ditinjau dengan FSRS.`
                        : "Belum ada kartu FSRS — buat atau ekstrak dulu di atas."}
                    </div>
                  </div>
                </div>
              </button>
            </PopoverContent>
          </Popover>

          <button
            type="button"
            onClick={openShareModal}
            title="Atur berbagi & publikasi catatan"
            className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition ${
              doc.visibility === "PUBLIC" && doc.publishStatus === "APPROVED"
                ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
                : doc.visibility === "PUBLIC" && doc.publishStatus === "PENDING"
                ? "border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300"
                : doc.visibility === "PUBLIC" && doc.publishStatus === "REJECTED"
                ? "border-destructive/40 bg-destructive/10 text-destructive hover:bg-destructive/15"
                : doc.visibility === "WORKSPACE"
                ? "border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 dark:border-indigo-900/60 dark:bg-indigo-950/40 dark:text-indigo-300"
                : "border-border text-muted-foreground hover:bg-muted hover:text-foreground"
            }`}
          >
            {doc.visibility === "PUBLIC" ? (
              <Globe className="h-3.5 w-3.5" />
            ) : doc.visibility === "WORKSPACE" ? (
              <Users className="h-3.5 w-3.5" />
            ) : (
              <Share2 className="h-3.5 w-3.5" />
            )}
            <span className="hidden sm:inline">
              {doc.visibility === "PUBLIC"
                ? doc.publishStatus === "APPROVED"
                  ? "Publik"
                  : doc.publishStatus === "PENDING"
                  ? "Menunggu ACC"
                  : "Ditolak"
                : doc.visibility === "WORKSPACE"
                ? activeSharedWorkspace?.name || "Ruang Belajar"
                : "Bagikan"}
            </span>
          </button>

          <button
            type="button"
            onClick={handleToggleFavorite}
            title={doc.isFavorite ? "Hapus dari favorit" : "Tandai favorit"}
            className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition ${
              doc.isFavorite
                ? "border-amber-200 bg-amber-50 text-amber-500 dark:border-amber-900/60 dark:bg-amber-950/40"
                : "border-border text-muted-foreground hover:bg-muted"
            }`}
          >
            <Star className={`h-4 w-4 ${doc.isFavorite ? "fill-amber-400" : ""}`} />
          </button>

          <button
            type="button"
            onClick={() => setDistractionFree((prev) => !prev)}
            title={distractionFree ? "Keluar dari mode fokus" : "Mode bebas gangguan"}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border px-2.5 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            {distractionFree ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
            <span className="hidden md:inline">
              {distractionFree ? "Normal" : "Mode Fokus"}
            </span>
          </button>

          {!distractionFree && (
            <button
              type="button"
              onClick={() => setPanelOpen((prev) => !prev)}
              title="Panel metadata & koneksi"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border px-2.5 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              {panelOpen ? (
                <PanelRightClose className="h-3.5 w-3.5" />
              ) : (
                <PanelRightOpen className="h-3.5 w-3.5" />
              )}
              <span className="hidden lg:inline">Info & Koneksi</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleToggleArchive}
            title={doc.archivedAt ? "Pulihkan dari arsip" : "Arsipkan dokumen"}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border text-muted-foreground hover:bg-muted"
          >
            {doc.archivedAt ? (
              <ArchiveRestore className="h-4 w-4" />
            ) : (
              <Archive className="h-4 w-4" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setConfirmDeleteOpen(true)}
            title="Hapus dokumen"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border text-destructive hover:bg-destructive/10"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Save Error / Conflict Detail Banner */}
      {(saveStatus === "error" || saveStatus === "conflict") && saveErrorDetail && (
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-2 text-xs text-destructive">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{saveErrorDetail}</span>
          </div>
          {saveStatus === "error" ? (
            <button
              type="button"
              onClick={() => void performAutosave()}
              className="shrink-0 rounded-md bg-destructive px-2.5 py-1 text-[11px] font-semibold text-white hover:opacity-90"
            >
              Coba Lagi
            </button>
          ) : (
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="shrink-0 rounded-md bg-amber-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:opacity-90"
            >
              Muat Ulang
            </button>
          )}
        </div>
      )}

      {/* Main Editor + Collapsible Metadata Grid */}
      <div
        className={`mx-auto grid max-w-6xl gap-6 ${
          !distractionFree && panelOpen ? "lg:grid-cols-[1fr_320px]" : "grid-cols-1"
        }`}
      >
        {/* Editor Surface */}
        <div className="space-y-3">
          <div className="sticky top-2 z-20">
            <EditorToolbar
              editor={editor}
              imageDialogOpen={imageDialogOpen}
              onImageDialogOpenChange={setImageDialogOpen}
            />
          </div>

          <div className="rounded-2xl border border-border bg-card px-6 py-8 shadow-xs sm:px-10">
            <input
              type="text"
              value={title}
              onChange={(e) => handleTitleChange(e.target.value)}
              placeholder="Judul dokumen..."
              className="mb-4 w-full border-none bg-transparent text-3xl font-bold tracking-tight text-foreground placeholder:text-muted-foreground/40 focus:outline-none"
            />

            <div className="mb-6 flex flex-wrap items-center gap-4 border-b border-border/60 pb-4 text-xs text-muted-foreground">
              <span>{wordCount} kata</span>
              <span>~{readingTimeMinutes} menit baca</span>
              {doc.course?.name && (
                <span>
                  Mata Kuliah: {doc.course.code ? `${doc.course.code} · ` : ""}
                  {doc.course.name}
                </span>
              )}
              <span className="opacity-70">Ketik `/` untuk perintah blok</span>
            </div>

            {doc.forkedFrom && (
              <div className="mb-4 inline-flex items-center gap-1.5 rounded-lg border border-border bg-muted/40 px-3 py-1.5 text-xs text-muted-foreground">
                <GitFork className="h-3.5 w-3.5 shrink-0" />
                <span>
                  Disalin dari <strong className="text-foreground">{doc.forkedFrom.title}</strong> oleh{" "}
                  {doc.forkedFrom.authorName}
                </span>
              </div>
            )}

            <EditorContent editor={editor} />
          </div>
        </div>

        {/* Metadata & Knowledge Connections Sidebar */}
        {!distractionFree && panelOpen && (
          <aside className="space-y-4">
            <div className="space-y-3 rounded-2xl border border-border bg-card p-4 shadow-xs">
              <h2 className="text-sm font-semibold text-foreground">Metadata Dokumen</h2>

              <div className="space-y-1">
                <label className="text-xs font-medium text-muted-foreground">
                  Tipe Konten
                </label>
                <Select
                  value={metaType}
                  onValueChange={(val) => {
                    if (val) setMetaType(val as StudyDocumentType);
                  }}
                >
                  <SelectTrigger className="h-9! w-full text-xs">
                    <SelectValue>{DOCUMENT_TYPE_MAP[metaType].label}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {DOCUMENT_TYPE_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value} className="text-xs">
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-muted-foreground">
                  Mata Kuliah
                </label>
                <CourseSearchCombobox
                  courses={courses}
                  value={metaCourseId}
                  onChange={setMetaCourseId}
                  emptyLabel="Umum / Tanpa Mata Kuliah"
                  className="w-full"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-muted-foreground">Folder</label>
                <FolderSearchCombobox
                  folders={folders}
                  value={metaFolderId}
                  onChange={setMetaFolderId}
                  emptyLabel="Tanpa Folder"
                  onCreateFolder={handleInlineCreateFolder}
                  className="w-full"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-muted-foreground">
                  Ringkasan Singkat
                </label>
                <textarea
                  rows={2}
                  value={metaExcerpt}
                  onChange={(e) => setMetaExcerpt(e.target.value)}
                  placeholder="Ringkasan singkat isi dokumen..."
                  className="w-full rounded-lg border border-input bg-background p-2 text-xs text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="flex items-center gap-1 text-xs font-medium text-muted-foreground">
                  <Tag className="h-3.5 w-3.5" /> Tag
                </label>
                <div className="flex flex-wrap gap-1">
                  {metaTags.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-foreground"
                    >
                      #{tag}
                      <button
                        type="button"
                        onClick={() => setMetaTags((prev) => prev.filter((t) => t !== tag))}
                        className="text-muted-foreground hover:text-destructive"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={tagDraft}
                    onChange={(e) => setTagDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddTag();
                      }
                    }}
                    placeholder="Tambah tag lalu Enter"
                    className="h-8 flex-1 rounded-lg border border-input bg-background px-2.5 text-xs text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={handleAddTag}
                    className="h-8 w-8 shrink-0"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>

              <Button
                type="button"
                disabled={savingMeta}
                onClick={handleSaveMetadata}
                className="w-full rounded-xl text-xs font-semibold"
              >
                {savingMeta ? "Menyimpan Metadata..." : "Simpan Metadata"}
              </Button>
            </div>

            {/* Linked Glossary Terms / Active Recall Cards */}
            <div className="space-y-3 rounded-2xl border border-border bg-card p-4 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                  <BookOpen className="h-4 w-4 text-indigo-500" />
                  <span>Kartu Recall ({doc.linkedTerms.length})</span>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleOpenNoteRecall("ai")}
                    className="inline-flex h-7 items-center gap-1 rounded-md border border-indigo-500/30 bg-indigo-500/10 px-2 text-[11px] font-medium text-indigo-700 transition hover:bg-indigo-500/15 dark:text-indigo-300"
                    title="Ekstrak otomatis 3-5 kartu FSRS dari isi catatan dengan AI"
                  >
                    <Sparkles className="h-3 w-3" />
                    <span>AI</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleOpenCreateRecallCard()}
                    className="inline-flex h-7 items-center gap-1 rounded-md border border-border bg-background px-2 text-[11px] font-medium text-foreground transition hover:bg-muted"
                    title="Buat kartu recall baru langsung tertaut ke catatan ini"
                  >
                    <Plus className="h-3 w-3 text-primary" />
                    <span>Buat</span>
                  </button>
                  {doc.linkedTerms.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setRecallModalOpen(true)}
                      className="inline-flex h-7 items-center gap-1 rounded-md bg-primary/10 px-2 text-[11px] font-semibold text-primary transition hover:bg-primary/20"
                    >
                      <Brain className="h-3 w-3" />
                      <span>Latih</span>
                    </button>
                  )}
                </div>
              </div>

              {doc.linkedTerms.length > 0 ? (
                <ul className="space-y-1.5">
                  {doc.linkedTerms.map((term) => (
                    <li
                      key={term.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-border bg-muted/40 px-2.5 py-1.5 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-medium text-foreground">
                          {term.term}
                        </div>
                        {term.shortDefinition && (
                          <div className="truncate text-[10px] text-muted-foreground">
                            {term.shortDefinition}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={linkingBusy}
                        onClick={() => handleUnlinkTerm(term.id)}
                        className="text-muted-foreground hover:text-destructive"
                        title="Putuskan tautan istilah"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Belum ada kartu recall di catatan ini. Blok teks penting lalu klik <strong>+ Buat</strong> untuk menjadikannya kartu FSRS.
                </p>
              )}

              <KnowledgeLinkCombobox
                options={unlinkedTerms.map((t) => ({
                  id: t.id,
                  label: t.term,
                  subLabel: t.shortDefinition,
                }))}
                triggerLabel="Cari & tautkan istilah..."
                searchPlaceholder="Cari istilah kamus..."
                emptyText={
                  availableTerms.length === 0
                    ? "Belum ada istilah di Kamus Istilah"
                    : "Semua istilah sudah ditautkan"
                }
                disabled={linkingBusy}
                onSelect={handleLinkTerm}
              />
            </div>

            {/* Related Documents */}
            <div className="space-y-3 rounded-2xl border border-border bg-card p-4 shadow-xs">
              <div className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                <Link2 className="h-4 w-4 text-emerald-500" />
                Dokumen Terkait ({doc.linkedDocuments.length})
              </div>

              {doc.linkedDocuments.length > 0 ? (
                <ul className="space-y-1.5">
                  {doc.linkedDocuments.map((rd) => (
                    <li
                      key={rd.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-border bg-muted/40 px-2.5 py-1.5 text-xs"
                    >
                      <Link
                        href={`/app/knowledge/${rd.id}`}
                        className="flex min-w-0 items-center gap-1.5 font-medium text-primary hover:underline"
                      >
                        <FileText className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{rd.title}</span>
                      </Link>
                      <button
                        type="button"
                        disabled={linkingBusy}
                        onClick={() => handleUnlinkDoc(rd.id)}
                        className="text-muted-foreground hover:text-destructive"
                        title="Putuskan tautan dokumen"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Hubungkan catatan atau ringkasan lain yang saling berkaitan.
                </p>
              )}

              <KnowledgeLinkCombobox
                options={unlinkedDocs.map((d) => ({
                  id: d.id,
                  label: d.title,
                  badge: DOCUMENT_TYPE_MAP[d.type].shortLabel,
                }))}
                triggerLabel="Cari & hubungkan dokumen..."
                searchPlaceholder="Cari judul dokumen..."
                emptyText={
                  availableDocs.length === 0
                    ? "Belum ada dokumen lain"
                    : "Semua dokumen sudah terhubung"
                }
                disabled={linkingBusy}
                onSelect={handleLinkDoc}
              />
            </div>
          </aside>
        )}
      </div>

      {/* Slash Command Floating Menu */}
      <SlashCommandMenu
        open={slashState.open}
        query={slashState.query}
        selectedIndex={slashState.selectedIndex}
        position={slashState.position}
        onSelect={handleSelectSlashItem}
        onHoverIndex={(idx) =>
          setSlashState((prev) => ({ ...prev, selectedIndex: idx }))
        }
      />

      {/* Share & Publish Dialog */}
      <Dialog open={shareOpen} onOpenChange={setShareOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Bagikan &amp; Publikasikan Catatan</DialogTitle>
            <DialogDescription>
              Pilih siapa yang dapat melihat catatan <strong>{title || "Tanpa Judul"}</strong>.
              Folder pribadi dan daftar istilah kamus tidak pernah ikut dibagikan.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            {/* Visibility options */}
            <div className="space-y-2">
              {(
                [
                  {
                    value: "PRIVATE",
                    title: "Privat (Hanya Saya)",
                    desc: "Catatan tersimpan pribadi di ruang Anda sendiri.",
                    Icon: Lock,
                    disabled: false,
                  },
                  {
                    value: "WORKSPACE",
                    title: "Ruang Belajar Saya",
                    desc:
                      workspaces.length > 0
                        ? "Bagikan ke seluruh anggota di salah satu ruang belajar yang Anda ikuti."
                        : "Anda belum bergabung ke ruang belajar mana pun.",
                    Icon: Users,
                    disabled: workspaces.length === 0,
                  },
                ] as const
              ).map(({ value, title: optTitle, desc, Icon, disabled }) => {
                const selected = shareVisibility === value;
                return (
                  <button
                    key={value}
                    type="button"
                    disabled={disabled}
                    onClick={() => setShareVisibility(value)}
                    className={`flex w-full items-start gap-3 rounded-xl border p-3 text-left transition ${
                      disabled
                        ? "cursor-not-allowed border-border/60 bg-muted/30 opacity-60"
                        : selected
                        ? "border-primary bg-primary/5 ring-1 ring-primary"
                        : "border-border hover:bg-muted/50"
                    }`}
                  >
                    <Icon
                      className={`mt-0.5 h-4 w-4 shrink-0 ${
                        selected ? "text-primary" : "text-muted-foreground"
                      }`}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-foreground">{optTitle}</div>
                      <div className="mt-0.5 text-[11px] text-muted-foreground">{desc}</div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Target workspace picker */}
            {shareVisibility === "WORKSPACE" && workspaces.length > 0 && (
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-foreground">
                  Pilih Ruang Belajar Tujuan
                </label>
                <Select
                  value={shareWorkspaceId}
                  onValueChange={(v) => {
                    if (v) setShareWorkspaceId(v);
                  }}
                >
                  <SelectTrigger className="h-9 w-full text-xs">
                    <SelectValue placeholder="Pilih ruang belajar...">
                      {workspaces.find((w) => w.id === shareWorkspaceId)?.name ||
                        "Pilih ruang belajar..."}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {workspaces.map((ws) => (
                      <SelectItem key={ws.id} value={ws.id} className="text-xs">
                        {ws.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {/* Allow Fork checkbox */}
            {shareVisibility !== "PRIVATE" && (
              <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-border bg-muted/30 px-3.5 py-2.5 text-xs">
                <div>
                  <div className="font-medium text-foreground">
                    Izinkan salin ke Ruang Pengetahuan lain
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    Pembaca dapat membuat salinan (fork) pribadi dari catatan ini.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={shareAllowFork}
                  onChange={(e) => setShareAllowFork(e.target.checked)}
                  className="h-4 w-4 rounded border-border accent-primary"
                />
              </label>
            )}

            {/* Moderation / Rejection Status */}
            {doc.visibility === "PUBLIC" && doc.publishStatus === "PENDING" && (
              <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/35 dark:text-amber-200">
                Status saat ini: <strong>Menunggu persetujuan PJ / Admin</strong>. Perubahan yang
                Anda tulis saat ini juga akan langsung terlihat saat peninjauan.
              </div>
            )}

            {doc.visibility === "PUBLIC" && doc.publishStatus === "REJECTED" && (
              <div className="rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-xs text-destructive">
                <div>
                  Pengajuan publikasi terakhir <strong>ditolak</strong>.
                </div>
                {doc.reviewNote && <div className="mt-1 opacity-90">Catatan: {doc.reviewNote}</div>}
              </div>
            )}

            {/* Live Share Link */}
            {sharePathUrl && (
              <div className="space-y-1.5 rounded-xl border border-border bg-muted/20 p-3">
                <div className="text-[11px] font-medium text-muted-foreground">
                  Tautan Catatan Bersama
                </div>
                <div className="flex items-center gap-2">
                  <code className="min-w-0 flex-1 truncate rounded-md border border-border bg-background px-2.5 py-1.5 text-[11px]">
                    {sharePathUrl}
                  </code>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleCopyShareUrl}
                    className="h-8 gap-1 px-2.5 text-xs"
                  >
                    {copiedShareLink ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    <span>{copiedShareLink ? "Disalin" : "Salin"}</span>
                  </Button>
                  <Link
                    href={sharePathUrl}
                    target="_blank"
                    className="inline-flex h-8 items-center gap-1 rounded-md border border-border bg-background px-2.5 text-xs font-medium hover:bg-muted"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            )}
          </div>

          <div className="mt-2 flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShareOpen(false)}
            >
              Tutup
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={savingShare}
              onClick={handleSaveSharing}
            >
              {savingShare ? "Menyimpan..." : "Simpan Pengaturan"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={confirmDeleteOpen} onOpenChange={setConfirmDeleteOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Hapus Dokumen Ini?</DialogTitle>
            <DialogDescription>
              Dokumen <strong>{title || "Tanpa Judul"}</strong> akan dihapus permanen.
              Istilah kamus yang pernah ditautkan tidak akan ikut terhapus.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-2 flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setConfirmDeleteOpen(false)}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={deleting}
              onClick={handleDelete}
            >
              {deleting ? "Menghapus..." : "Ya, Hapus Permanen"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* In-Note Create Active Recall Card Dialog */}
      <GlossaryFormDialog
        open={recallCardDialogOpen}
        onOpenChange={setRecallCardDialogOpen}
        courses={courses}
        defaultDocumentId={doc.id}
        defaultDocumentTitle={title || doc.title}
        defaultCourseId={metaCourseId || doc.courseId || undefined}
        defaultTerm={recallCardPrefill.term}
        defaultBody={recallCardPrefill.body}
        onSuccess={(createdTerm) => {
          setDoc((prev) => {
            if (prev.linkedTerms.some((lt) => lt.id === createdTerm.id)) {
              return prev;
            }
            return {
              ...prev,
              linkedTerms: [
                ...prev.linkedTerms,
                {
                  id: createdTerm.id,
                  term: createdTerm.term,
                  shortDefinition: createdTerm.shortDefinition,
                },
              ],
            };
          });
        }}
      />

      {/* In-Note Instant Recall + AI Extract FSRS Cards Modal */}
      <NoteActiveRecallModal
        open={noteRecallOpen}
        onOpenChange={setNoteRecallOpen}
        initialTab={noteRecallInitialTab}
        documentTitle={title || doc.title}
        documentContent={noteRecallSnapshot}
        courseId={metaCourseId || doc.courseId || null}
        existingLinkedTerms={doc.linkedTerms}
        ensureDocumentId={ensureDocumentPersisted}
        onCardsCreated={(createdTerms) => {
          setDoc((prev) => {
            const existingIds = new Set(prev.linkedTerms.map((lt) => lt.id));
            const additions = createdTerms
              .filter((t) => !existingIds.has(t.id))
              .map((t) => ({
                id: t.id,
                term: t.term,
                shortDefinition: t.shortDefinition,
              }));
            if (additions.length === 0) return prev;
            return {
              ...prev,
              linkedTerms: [...prev.linkedTerms, ...additions],
            };
          });
        }}
      />

      {/* In-Note Scoped Active Recall (FSRS) Modal */}
      <FsrsActiveRecallModal
        open={recallModalOpen}
        onOpenChange={setRecallModalOpen}
        courses={courses}
        initialDocumentId={doc.id || "all"}
        initialDocumentTitle={title || doc.title}
        initialCourseId={metaCourseId || doc.courseId || "all"}
        startInSetup={!doc.id || doc.linkedTerms.length === 0}
        onCompleted={() => router.refresh()}
      />
    </div>
  );
}
