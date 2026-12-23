"use client";

import * as React from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { SafeMarkdown } from "@/components/glossary/SafeMarkdown";
import { AiMemoryDialog } from "@/components/analytics/AiMemoryDialog";
import { AiSourcePickerDialog } from "@/components/analytics/AiSourcePickerDialog";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  ArrowUp,
  BarChart3,
  BookOpen,
  Brain,
  Check,
  Copy,
  FileText,
  GraduationCap,
  Layers,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Paperclip,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import { updateStudyPreferencesAction } from "@/actions/focus";
import { StudyPreferenceDto } from "@/types/focus";
import type {
  AiChatMessageDto,
  AiChatThreadDto,
  AiQuotaStatusDto,
  AiResolvedSourceItem,
  AiSelectableSourceCatalog,
  AiThreadSourceRef,
} from "@/types/analytics";
import { AiPersonaModeType } from "@/lib/analytics/ai-persona";
import { AiUserMemory, hasAiMemoryContent, normalizeAiMemory } from "@/lib/analytics/ai-memory";
import { toast } from "sonner";

interface StudyCoachChatProps {
  userName?: string | null;
  preferences: StudyPreferenceDto;
  initialHistory: {
    coach: AiChatMessageDto[];
  };
  initialQuota: AiQuotaStatusDto;
  initialThreads?: AiChatThreadDto[];
  initialActiveThreadId?: string | null;
  initialDraftSources?: AiResolvedSourceItem[];
  initialSources?: AiSelectableSourceCatalog;
  onPreferencesUpdated?: () => void;
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
}

const EMPTY_SOURCES: AiSelectableSourceCatalog = {
  materials: [],
  courses: [],
  documents: [],
};

const SAMPLE_PROMPTS_GENERAL = [
  {
    label: "Evaluasi mingguan",
    prompt: "Bagaimana tren konsistensi belajarku minggu ini dan apa yang perlu diperbaiki?",
  },
  {
    label: "Pola waktu fokus",
    prompt: "Kapan jam dan hari paling produktifku berdasarkan sesi fokus terakhir?",
  },
  {
    label: "Bedah strategi tugas",
    prompt: "Beri rekomendasi pembagian sesi fokus untuk menyelesaikan tugas terdekat.",
  },
  {
    label: "Uji pemahaman catatan",
    prompt: "Berdasarkan catatan terbaruku, ajukan 3 pertanyaan untuk menguji pemahamanku.",
  },
];

function buildGroundedPrompts(sources: AiResolvedSourceItem[]) {
  if (sources.length > 1) {
    return [
      {
        label: "Hubungkan konsep",
        prompt: `Hubungkan dan rangkum keterkaitan konsep inti dari ${sources.length} sumber yang sedang aktif ini.`,
        socratic: false,
      },
      {
        label: "Bandingkan & petakan rumus",
        prompt: "Bandingkan definisi, rumus utama (dengan LaTeX), serta perbedaan penerapan di antara materi-materi ini.",
        socratic: false,
      },
      {
        label: "Uji pemahaman (Sokratik)",
        prompt: "Bimbing aku memahami gabungan materi ini secara bertahap lewat pertanyaan pemantik sebelum memberi jawaban.",
        socratic: true,
      },
      {
        label: "Latihan soal terpadu",
        prompt: "Buatkan 3 contoh soal latihan yang menggabungkan konsep dari beberapa sumber aktif ini beserta jebakan umumnya.",
        socratic: false,
      },
    ];
  }

  const name = sources[0]?.label || "materi ini";
  return [
    {
      label: "Pahami konsep inti",
      prompt: `Jelaskan konsep inti dan rumus penting dari "${name}" secara bertahap dengan bahasa sederhana dan contoh nyata.`,
      socratic: false,
    },
    {
      label: "Brainstorming & aplikasi",
      prompt: `Mari brainstorming penerapan nyata, analogi, dan kaitan konsep di "${name}" dengan topik kuliah lain.`,
      socratic: false,
    },
    {
      label: "Uji pemahaman (Sokratik)",
      prompt: `Bimbing aku memahami "${name}" secara bertahap lewat pertanyaan pemantik sebelum memberi jawaban.`,
      socratic: true,
    },
    {
      label: "Latihan soal & jebakan ujian",
      prompt: `Buatkan 3 contoh soal latihan beserta jebakan konsep umum dari "${name}" untuk melatih pemahamanku.`,
      socratic: false,
    },
  ];
}

function generateClientUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function formatMessageTime(isoDate?: string): string {
  const date = isoDate ? new Date(isoDate) : new Date();
  if (Number.isNaN(date.getTime())) {
    return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function mapHistoryToMessages(items: AiChatMessageDto[]): ChatMessage[] {
  return items.map((item) => ({
    id: item.id,
    role: item.role,
    content: item.content,
    timestamp: formatMessageTime(item.createdAt),
  }));
}

function sourceTypeShortLabel(sourceType: string): string {
  if (sourceType === "MATERIAL") return "Materi";
  if (sourceType === "COURSE") return "Mata Kuliah";
  if (sourceType === "DOCUMENT") return "Catatan";
  if (sourceType === "MULTI") return "Multi Sumber";
  return "Umum";
}

function toSourceRefs(items: AiResolvedSourceItem[]): AiThreadSourceRef[] {
  return items.map((s) => ({ type: s.type, id: s.id }));
}

function SourceIcon({ sourceType, className }: { sourceType: string; className?: string }) {
  if (sourceType === "MATERIAL") return <FileText className={className} />;
  if (sourceType === "COURSE") return <GraduationCap className={className} />;
  if (sourceType === "DOCUMENT") return <BookOpen className={className} />;
  if (sourceType === "MULTI") return <Layers className={className} />;
  return <MessageSquare className={className} />;
}

interface MessageEditBoxProps {
  initialText: string;
  isLoading: boolean;
  onCancel: () => void;
  onSubmit: (text: string) => void;
}

function MessageEditBox({
  initialText,
  isLoading,
  onCancel,
  onSubmit,
}: MessageEditBoxProps) {
  const [editDraft, setEditDraft] = React.useState(initialText);

  const handleSubmit = () => {
    const cleaned = editDraft.trim();
    if (!cleaned || isLoading) return;
    onSubmit(cleaned);
  };

  return (
    <div className="w-full max-w-[88%] sm:max-w-[80%] rounded-2xl border border-border bg-card p-3.5 space-y-2.5 shadow-xs">
      <Textarea
        value={editDraft}
        onChange={(e) => setEditDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            handleSubmit();
          } else if (e.key === "Escape") {
            onCancel();
          }
        }}
        rows={2}
        className="text-sm min-h-[60px] max-h-40 resize-y"
        autoFocus
      />
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] text-muted-foreground">
          Jawaban setelah pesan ini akan dibuat ulang
        </span>
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onCancel}
            className="h-7 px-2.5 text-xs gap-1"
          >
            <X className="h-3 w-3" />
            Batal
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={!editDraft.trim() || isLoading}
            onClick={handleSubmit}
            className="h-7 px-2.5 text-xs gap-1"
          >
            <Check className="h-3 w-3" />
            Simpan &amp; Kirim
          </Button>
        </div>
      </div>
    </div>
  );
}

interface ChatMessageItemProps {
  message: ChatMessage;
  isEditing: boolean;
  canRetry: boolean;
  isCopied: boolean;
  isLoading: boolean;
  onStartEdit: (msg: ChatMessage) => void;
  onCancelEdit: () => void;
  onSubmitEdit: (msgId: string, text: string) => void;
  onRetry: (msgId: string) => void;
  onCopy: (msg: ChatMessage) => void;
}

const ChatMessageItem = React.memo(function ChatMessageItem({
  message: m,
  isEditing,
  canRetry,
  isCopied,
  isLoading,
  onStartEdit,
  onCancelEdit,
  onSubmitEdit,
  onRetry,
  onCopy,
}: ChatMessageItemProps) {
  if (m.role === "user") {
    return (
      <div className="group flex justify-end">
        {isEditing ? (
          <MessageEditBox
            initialText={m.content}
            isLoading={isLoading}
            onCancel={onCancelEdit}
            onSubmit={(cleaned) => onSubmitEdit(m.id, cleaned)}
          />
        ) : (
          <div className="max-w-[86%] sm:max-w-[78%] space-y-1">
            <div className="rounded-2xl bg-muted px-4 py-2.5 text-sm leading-relaxed text-foreground whitespace-pre-wrap break-words">
              {m.content}
            </div>
            <div className="flex items-center justify-end gap-2.5 px-1 text-[11px] text-muted-foreground">
              <button
                type="button"
                disabled={isLoading}
                onClick={() => onStartEdit(m)}
                className="inline-flex items-center gap-1 opacity-80 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 hover:text-foreground disabled:opacity-40 cursor-pointer transition"
                title="Edit pesan dan buat ulang jawaban"
              >
                <Pencil className="h-3 w-3" />
                <span>Edit</span>
              </button>
              <span className="font-mono text-[10px]">{m.timestamp}</span>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="group space-y-1.5">
      <div className="text-[11px] font-medium text-muted-foreground">
        Orbit Coach
      </div>
      <div className="text-sm leading-relaxed text-foreground">
        {m.content ? (
          <SafeMarkdown
            content={m.content}
            className="text-sm leading-relaxed text-foreground space-y-2.5"
          />
        ) : (
          <span className="inline-flex items-center gap-2 text-xs text-muted-foreground">
            <span className="inline-flex gap-1">
              <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground/70 animate-bounce [animation-delay:-0.2s]" />
              <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground/70 animate-bounce [animation-delay:-0.1s]" />
              <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground/70 animate-bounce" />
            </span>
            <span>Menyusun respons...</span>
          </span>
        )}
      </div>

      {m.content && (
        <div className="flex items-center gap-3 pt-1 text-[11px] text-muted-foreground">
          <button
            type="button"
            onClick={() => onCopy(m)}
            className="inline-flex items-center gap-1 hover:text-foreground cursor-pointer transition-colors"
            title="Salin jawaban"
          >
            {isCopied ? (
              <>
                <Check className="h-3 w-3" />
                <span>Tersalin</span>
              </>
            ) : (
              <>
                <Copy className="h-3 w-3" />
                <span>Salin</span>
              </>
            )}
          </button>

          {canRetry && (
            <button
              type="button"
              disabled={isLoading}
              onClick={() => onRetry(m.id)}
              className="inline-flex items-center gap-1 hover:text-foreground disabled:opacity-40 cursor-pointer transition-colors"
              title="Minta AI menjawab ulang (Retry)"
            >
              <RefreshCw className="h-3 w-3" />
              <span>Coba lagi</span>
            </button>
          )}

          <span className="font-mono text-[10px] ml-auto">{m.timestamp}</span>
        </div>
      )}
    </div>
  );
});

interface StudyCoachComposerProps {
  isLoading: boolean;
  socraticMode: boolean;
  includeNotes: boolean;
  activeSources: AiResolvedSourceItem[];
  onToggleSocratic: () => void;
  onToggleNotes: () => void;
  onOpenSourcePicker: () => void;
  onSend: (text: string) => Promise<void> | void;
}

const StudyCoachComposer = React.memo(function StudyCoachComposer({
  isLoading,
  socraticMode,
  includeNotes,
  activeSources,
  onToggleSocratic,
  onToggleNotes,
  onOpenSourcePicker,
  onSend,
}: StudyCoachComposerProps) {
  const [input, setInput] = React.useState("");

  const hasBoundSources = activeSources.length > 0;
  const onlyDocs =
    hasBoundSources && activeSources.every((s) => s.type === "DOCUMENT");
  const placeholder =
    activeSources.length > 1
      ? `Tanyakan atau bandingkan ${activeSources.length} sumber yang dipilih...`
      : activeSources.length === 1
        ? `Tanyakan atau brainstorming seputar "${activeSources[0].label}"...`
        : "Tanyakan materi, evaluasi belajar, atau bedah catatan...";

  const handleSubmit = () => {
    const trimmed = input.trim();
    if (!trimmed || isLoading) return;
    setInput("");
    void onSend(trimmed);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  return (
    <div className="pt-2 shrink-0 max-w-3xl mx-auto w-full">
      <div className="rounded-2xl border border-border bg-card p-3 shadow-xs focus-within:border-foreground/35 transition-colors">
        <Textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          disabled={isLoading}
          className="min-h-[44px] max-h-36 resize-none border-0 bg-transparent p-1 text-sm shadow-none focus-visible:ring-0 placeholder:text-muted-foreground"
          rows={1}
        />

        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/60">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={onOpenSourcePicker}
              className={`inline-flex h-7 items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-medium transition cursor-pointer max-w-[200px] ${
                hasBoundSources
                  ? "border-foreground bg-foreground text-background"
                  : "border-border bg-transparent text-muted-foreground hover:text-foreground hover:bg-muted/50"
              }`}
              title="Pilih hingga 6 materi, mata kuliah, atau catatan sebagai sumber obrolan"
            >
              <Paperclip className="h-3 w-3 shrink-0" />
              <span className="truncate">
                {hasBoundSources ? `Sumber (${activeSources.length})` : "Sumber"}
              </span>
            </button>

            <button
              type="button"
              aria-pressed={socraticMode}
              onClick={onToggleSocratic}
              className={`inline-flex h-7 items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-medium transition cursor-pointer ${
                socraticMode
                  ? "border-foreground bg-foreground text-background"
                  : "border-border bg-transparent text-muted-foreground hover:text-foreground hover:bg-muted/50"
              }`}
              title="Bimbing bertahap lewat pertanyaan tanpa langsung memberi jawaban akhir"
            >
              <GraduationCap className="h-3.5 w-3.5" />
              <span>Mode Sokratik</span>
            </button>

            {!onlyDocs && (
              <button
                type="button"
                aria-pressed={includeNotes}
                onClick={onToggleNotes}
                className={`inline-flex h-7 items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-medium transition cursor-pointer ${
                  includeNotes
                    ? "border-foreground bg-foreground text-background"
                    : "border-border bg-transparent text-muted-foreground hover:text-foreground hover:bg-muted/50"
                }`}
                title="Izinkan AI membaca catatan & konsep Ruang Pengetahuan Anda untuk pesan ini"
              >
                <BookOpen className="h-3.5 w-3.5" />
                <span>Pakai Catatan</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <span className="hidden sm:inline text-[10px] text-muted-foreground">
              Shift + Enter baris baru
            </span>
            <Button
              type="button"
              onClick={handleSubmit}
              disabled={!input.trim() || isLoading}
              size="icon"
              className="h-8 w-8 rounded-full shrink-0"
              aria-label="Kirim pesan"
            >
              <ArrowUp className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
});

interface ThreadSidebarContentProps {
  threads: AiChatThreadDto[];
  activeThreadId: string | null;
  isLoadingThread: boolean;
  isBusy: boolean;
  onNewChat: () => void;
  onSelectThread: (threadId: string) => void;
  onRenameThread: (threadId: string, nextTitle: string) => Promise<void>;
  onDeleteThread: (threadId: string) => Promise<void>;
  onCollapse?: () => void;
}

function ThreadSidebarContent({
  threads,
  activeThreadId,
  isLoadingThread,
  isBusy,
  onNewChat,
  onSelectThread,
  onRenameThread,
  onDeleteThread,
  onCollapse,
}: ThreadSidebarContentProps) {
  const [search, setSearch] = React.useState("");
  const [renamingId, setRenamingId] = React.useState<string | null>(null);
  const [renameDraft, setRenameDraft] = React.useState("");

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return threads;
    return threads.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        (t.sourceLabel || "").toLowerCase().includes(q) ||
        (t.sourceSubLabel || "").toLowerCase().includes(q) ||
        (t.sources || []).some((s) => s.label.toLowerCase().includes(q))
    );
  }, [threads, search]);

  const startRename = (thread: AiChatThreadDto, e: React.MouseEvent) => {
    e.stopPropagation();
    setRenamingId(thread.id);
    setRenameDraft(thread.title);
  };

  const commitRename = async (threadId: string) => {
    const clean = renameDraft.trim();
    setRenamingId(null);
    if (!clean) return;
    await onRenameThread(threadId, clean);
  };

  return (
    <div className="flex flex-col h-full min-h-0 gap-3">
      <div className="flex items-center gap-1.5 shrink-0">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={isBusy}
          onClick={onNewChat}
          className="flex-1 h-9 justify-start gap-2 text-xs font-medium rounded-lg min-w-0"
        >
          <Plus className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">Obrolan Baru</span>
        </Button>

        {onCollapse && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onCollapse}
            className="h-9 w-9 shrink-0 rounded-lg text-muted-foreground hover:text-foreground"
            aria-label="Sembunyikan daftar obrolan"
            title="Sembunyikan daftar obrolan"
          >
            <PanelLeftClose className="h-4 w-4" />
          </Button>
        )}
      </div>

      {threads.length > 5 && (
        <div className="relative shrink-0">
          <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari obrolan..."
            className="pl-8 h-8 text-xs"
          />
        </div>
      )}

      <div className="flex-1 overflow-y-auto space-y-1 pr-1 min-h-0">
        {filtered.length === 0 ? (
          <p className="px-2 py-6 text-center text-[11px] text-muted-foreground">
            {threads.length === 0
              ? "Belum ada riwayat obrolan."
              : "Obrolan tidak ditemukan."}
          </p>
        ) : (
          filtered.map((thread) => {
            const isActive = thread.id === activeThreadId;
            const isRenaming = renamingId === thread.id;
            const srcCount = thread.sources?.length ?? 0;
            const subText =
              srcCount > 1
                ? `${srcCount} sumber · ${thread.sources.map((s) => s.label).slice(0, 2).join(", ")}`
                : thread.sourceType !== "GENERAL"
                  ? `${sourceTypeShortLabel(thread.sourceType)}${thread.sourceSubLabel ? ` · ${thread.sourceSubLabel}` : ""}`
                  : "Umum";

            if (isRenaming) {
              return (
                <div key={thread.id} className="p-1.5 rounded-lg border border-border bg-card space-y-1.5">
                  <Input
                    value={renameDraft}
                    onChange={(e) => setRenameDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        void commitRename(thread.id);
                      } else if (e.key === "Escape") {
                        setRenamingId(null);
                      }
                    }}
                    className="h-7 text-xs px-2"
                    autoFocus
                  />
                  <div className="flex items-center justify-end gap-1">
                    <button
                      type="button"
                      onClick={() => setRenamingId(null)}
                      className="text-[10px] text-muted-foreground hover:text-foreground px-1.5 py-0.5 cursor-pointer"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      onClick={() => void commitRename(thread.id)}
                      className="text-[10px] font-medium text-foreground hover:underline px-1.5 py-0.5 cursor-pointer"
                    >
                      Simpan
                    </button>
                  </div>
                </div>
              );
            }

            return (
              <div
                key={thread.id}
                onClick={() => {
                  if (!isLoadingThread && !isBusy) onSelectThread(thread.id);
                }}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if ((e.key === "Enter" || e.key === " ") && !isLoadingThread && !isBusy) {
                    e.preventDefault();
                    onSelectThread(thread.id);
                  }
                }}
                className={`group flex items-start justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition cursor-pointer ${
                  isActive
                    ? "bg-muted text-foreground"
                    : "text-muted-foreground hover:bg-muted/50 hover:text-foreground"
                }`}
              >
                <div className="flex items-start gap-2 min-w-0 flex-1">
                  <SourceIcon
                    sourceType={srcCount > 1 ? "MULTI" : thread.sourceType}
                    className={`h-3.5 w-3.5 shrink-0 mt-0.5 ${
                      isActive ? "text-foreground" : "text-muted-foreground"
                    }`}
                  />
                  <div className="min-w-0 flex-1">
                    <div
                      className={`text-xs truncate ${
                        isActive ? "font-semibold text-foreground" : "font-medium"
                      }`}
                    >
                      {thread.title}
                    </div>
                    <div className="text-[10px] text-muted-foreground truncate mt-0.5">
                      {subText}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-0.5 opacity-80 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100 shrink-0 pt-0.5">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={(e) => startRename(thread, e)}
                    className="p-1 rounded hover:bg-background text-muted-foreground hover:text-foreground cursor-pointer"
                    title="Ganti nama obrolan"
                    aria-label="Ganti nama obrolan"
                  >
                    <Pencil className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={(e) => {
                      e.stopPropagation();
                      void onDeleteThread(thread.id);
                    }}
                    className="p-1 rounded hover:bg-background text-muted-foreground hover:text-destructive cursor-pointer"
                    title="Hapus obrolan"
                    aria-label="Hapus obrolan"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

export function StudyCoachChat({
  userName,
  preferences,
  initialHistory,
  initialQuota,
  initialThreads = [],
  initialActiveThreadId = null,
  initialDraftSources = [],
  initialSources,
  onPreferencesUpdated,
}: StudyCoachChatProps) {
  const activeMode: AiPersonaModeType = "COACH";
  const [aiConsent, setAiConsent] = React.useState<boolean>(preferences.aiConsent);
  const [threads, setThreads] = React.useState<AiChatThreadDto[]>(initialThreads);
  const [activeThreadId, setActiveThreadId] = React.useState<string | null>(initialActiveThreadId);
  const [sources, setSources] = React.useState<AiSelectableSourceCatalog>(
    initialSources ?? EMPTY_SOURCES
  );
  const [draftSources, setDraftSources] = React.useState<AiResolvedSourceItem[]>(
    initialDraftSources
  );
  const [sourceStatusNote, setSourceStatusNote] = React.useState<string | null>(null);
  const [isReextracting, setIsReextracting] = React.useState(false);
  const [histories, setHistories] = React.useState<{
    COACH: ChatMessage[];
  }>(() => ({
    COACH: mapHistoryToMessages(initialHistory.coach),
  }));
  const [quota, setQuota] = React.useState<AiQuotaStatusDto>(initialQuota);
  const [isLoading, setIsLoading] = React.useState(false);
  const [isLoadingThread, setIsLoadingThread] = React.useState(false);
  const [includeNotes, setIncludeNotes] = React.useState(false);
  const [socraticMode, setSocraticMode] = React.useState(false);
  const [isConsentUpdating, setIsConsentUpdating] = React.useState(false);
  const [isMemoryOpen, setIsMemoryOpen] = React.useState(false);
  const [isSourcePickerOpen, setIsSourcePickerOpen] = React.useState(false);
  const [isMobileThreadsOpen, setIsMobileThreadsOpen] = React.useState(false);
  const [isDesktopSidebarCollapsed, setIsDesktopSidebarCollapsed] = React.useState(false);
  const [editingMessageId, setEditingMessageId] = React.useState<string | null>(null);
  const [copiedId, setCopiedId] = React.useState<string | null>(null);
  const [memoryEnabled, setMemoryEnabled] = React.useState<boolean>(
    preferences.aiMemoryEnabled ?? false
  );
  const [userMemory, setUserMemory] = React.useState<AiUserMemory>(() =>
    normalizeAiMemory(preferences.aiMemory)
  );

  React.useEffect(() => {
    try {
      setIsDesktopSidebarCollapsed(
        window.localStorage.getItem("orbit_coach_threads_collapsed") === "1"
      );
    } catch {
      // Abaikan jika localStorage tidak tersedia
    }
  }, []);

  const toggleDesktopSidebar = React.useCallback(() => {
    setIsDesktopSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem("orbit_coach_threads_collapsed", next ? "1" : "0");
      } catch {
        // Abaikan jika localStorage tidak tersedia
      }
      return next;
    });
  }, []);

  const historiesRef = React.useRef(histories);
  const isLoadingRef = React.useRef(isLoading);
  const activeThreadIdRef = React.useRef(activeThreadId);
  const draftSourcesRef = React.useRef(draftSources);

  React.useEffect(() => {
    historiesRef.current = histories;
  }, [histories]);
  React.useEffect(() => {
    isLoadingRef.current = isLoading;
  }, [isLoading]);
  React.useEffect(() => {
    activeThreadIdRef.current = activeThreadId;
  }, [activeThreadId]);
  React.useEffect(() => {
    draftSourcesRef.current = draftSources;
  }, [draftSources]);

  const messagesContainerRef = React.useRef<HTMLDivElement>(null);
  const isAtBottomRef = React.useRef<boolean>(true);

  const firstName = React.useMemo(() => {
    const cleaned = (userName || "").trim();
    if (!cleaned) return null;
    return cleaned.split(/\s+/)[0];
  }, [userName]);

  const activeThread = React.useMemo(
    () => (activeThreadId ? threads.find((t) => t.id === activeThreadId) ?? null : null),
    [threads, activeThreadId]
  );

  const activeSources: AiResolvedSourceItem[] = React.useMemo(() => {
    if (activeThread) {
      if (activeThread.sources && activeThread.sources.length > 0) {
        return activeThread.sources;
      }
      if (activeThread.sourceType === "MATERIAL" && activeThread.materialId) {
        return [
          {
            type: "MATERIAL",
            id: activeThread.materialId,
            label: activeThread.sourceLabel || "Materi",
            subLabel: activeThread.sourceSubLabel,
          },
        ];
      }
      if (activeThread.sourceType === "COURSE" && activeThread.courseId) {
        return [
          {
            type: "COURSE",
            id: activeThread.courseId,
            label: activeThread.sourceLabel || "Mata Kuliah",
            subLabel: activeThread.sourceSubLabel,
          },
        ];
      }
      if (activeThread.sourceType === "DOCUMENT" && activeThread.documentId) {
        return [
          {
            type: "DOCUMENT",
            id: activeThread.documentId,
            label: activeThread.sourceLabel || "Catatan",
            subLabel: activeThread.sourceSubLabel,
          },
        ];
      }
      return [];
    }
    return draftSources;
  }, [activeThread, draftSources]);

  const attachedMaterialIds = React.useMemo(
    () => activeSources.filter((s) => s.type === "MATERIAL").map((s) => s.id),
    [activeSources]
  );

  const matchingExistingThread = React.useMemo(() => {
    if (activeThreadId || draftSources.length !== 1) return null;
    const target = draftSources[0];
    return (
      threads.find((t) =>
        (t.sources || []).some((s) => s.type === target.type && s.id === target.id)
      ) ?? null
    );
  }, [activeThreadId, draftSources, threads]);

  const scrollMessagesContainerToBottom = React.useCallback((behavior: ScrollBehavior = "auto") => {
    const container = messagesContainerRef.current;
    if (!container) return;
    container.scrollTo({
      top: container.scrollHeight,
      behavior,
    });
  }, []);

  const handleContainerScroll = React.useCallback(() => {
    const container = messagesContainerRef.current;
    if (!container) return;
    const distanceFromBottom =
      container.scrollHeight - container.scrollTop - container.clientHeight;
    isAtBottomRef.current = distanceFromBottom < 80;
  }, []);

  const updateUrlThreadParam = React.useCallback((threadId: string | null) => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    url.searchParams.delete("materialId");
    url.searchParams.delete("courseId");
    url.searchParams.delete("documentId");
    if (threadId) {
      url.searchParams.set("threadId", threadId);
    } else {
      url.searchParams.delete("threadId");
    }
    window.history.replaceState({}, "", url.pathname + url.search);
  }, []);

  React.useEffect(() => {
    setAiConsent(preferences.aiConsent);
  }, [preferences.aiConsent]);

  React.useEffect(() => {
    setMemoryEnabled(preferences.aiMemoryEnabled ?? false);
    setUserMemory(normalizeAiMemory(preferences.aiMemory));
  }, [preferences.aiMemoryEnabled, preferences.aiMemory]);

  React.useEffect(() => {
    setQuota(initialQuota);
  }, [initialQuota]);

  const currentMessages = histories[activeMode];

  React.useEffect(() => {
    isAtBottomRef.current = true;
    scrollMessagesContainerToBottom("auto");
  }, [activeThreadId, scrollMessagesContainerToBottom]);

  React.useEffect(() => {
    if (isAtBottomRef.current) {
      scrollMessagesContainerToBottom("auto");
    }
  }, [currentMessages, isLoading, scrollMessagesContainerToBottom]);

  const refreshThreadsFromServer = React.useCallback(async () => {
    try {
      const res = await fetch("/api/study-coach", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.threads)) setThreads(data.threads);
      if (data.sources) setSources(data.sources);
      if (data.quota) setQuota(data.quota);
    } catch {
      // Abaikan jika refresh latar gagal
    }
  }, []);

  const handleEnableConsent = async () => {
    setIsConsentUpdating(true);
    try {
      const res = await updateStudyPreferencesAction({
        aiConsent: true,
      });
      if (res.success) {
        setAiConsent(true);
        toast.success("AI Study Coach aktif.");
        onPreferencesUpdated?.();
        void refreshThreadsFromServer();
      }
    } catch {
      toast.error("Terjadi kesalahan saat memperbarui preferensi.");
    } finally {
      setIsConsentUpdating(false);
    }
  };

  const handleNewChat = React.useCallback(() => {
    if (isLoadingRef.current) return;
    setActiveThreadId(null);
    setDraftSources([]);
    setSourceStatusNote(null);
    setEditingMessageId(null);
    setHistories({ COACH: [] });
    setIsMobileThreadsOpen(false);
    updateUrlThreadParam(null);
  }, [updateUrlThreadParam]);

  const handleSelectThread = React.useCallback(
    async (threadId: string) => {
      if (isLoadingRef.current || threadId === activeThreadIdRef.current) {
        setIsMobileThreadsOpen(false);
        return;
      }
      setIsLoadingThread(true);
      setEditingMessageId(null);
      setSourceStatusNote(null);
      setDraftSources([]);
      setIsMobileThreadsOpen(false);
      try {
        const res = await fetch(`/api/study-coach?threadId=${encodeURIComponent(threadId)}`, {
          cache: "no-store",
        });
        if (!res.ok) {
          throw new Error("Gagal memuat riwayat obrolan.");
        }
        const data = await res.json();
        setActiveThreadId(threadId);
        if (Array.isArray(data.threads)) setThreads(data.threads);
        if (data.sources) setSources(data.sources);
        setHistories({
          COACH: mapHistoryToMessages(Array.isArray(data.messages) ? data.messages : []),
        });
        updateUrlThreadParam(threadId);
      } catch (err: unknown) {
        toast.error(err instanceof Error ? err.message : "Gagal membuka obrolan.");
      } finally {
        setIsLoadingThread(false);
      }
    },
    [updateUrlThreadParam]
  );

  const handleApplySources = React.useCallback(async (selected: AiResolvedSourceItem[]) => {
    setSourceStatusNote(null);

    if (!activeThreadIdRef.current) {
      setDraftSources(selected);
      return;
    }

    const currentId = activeThreadIdRef.current;
    try {
      const res = await fetch(`/api/study-coach/threads/${encodeURIComponent(currentId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sources: toSourceRefs(selected),
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Gagal memperbarui sumber obrolan.");
      }
      const data = await res.json();
      if (data.thread) {
        setThreads((prev) => prev.map((t) => (t.id === currentId ? data.thread : t)));
      }
      toast.success(
        selected.length > 0
          ? `${selected.length} sumber diterapkan.`
          : "Semua sumber dilepas (mode umum)."
      );
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Gagal memperbarui sumber.");
    }
  }, []);

  const handleRemoveSingleSource = React.useCallback(
    async (target: AiResolvedSourceItem) => {
      const next = activeSources.filter(
        (s) => !(s.type === target.type && s.id === target.id)
      );
      await handleApplySources(next);
    },
    [activeSources, handleApplySources]
  );

  const handleReextractMaterials = React.useCallback(async () => {
    if (attachedMaterialIds.length === 0 || isReextracting) return;
    setIsReextracting(true);
    setSourceStatusNote(null);
    try {
      const res = await fetch("/api/study-coach/sources/reextract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ materialIds: attachedMaterialIds }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Gagal membaca ulang materi.");
      }
      const results = Array.isArray(data.results) ? data.results : [];
      const extractedCount = results.filter((r: { status?: string }) => r.status === "extracted").length;
      if (extractedCount > 0) {
        toast.success(
          `${extractedCount} materi berhasil dibaca ulang (termasuk gambar & rumus).`
        );
        setSourceStatusNote(null);
      } else {
        const firstNote = results.find((r: { note?: string | null }) => r.note)?.note;
        setSourceStatusNote(
          firstNote ||
            "Sebagian berkas belum menghasilkan teks (pastikan API key Gemini/Groq/OpenRouter aktif)."
        );
        toast.info("Pembacaan ulang selesai, namun belum ada teks baru yang terbaca.");
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Gagal membaca ulang materi.");
    } finally {
      setIsReextracting(false);
    }
  }, [attachedMaterialIds, isReextracting]);

  const handleRenameThread = React.useCallback(async (threadId: string, nextTitle: string) => {
    try {
      const res = await fetch(`/api/study-coach/threads/${encodeURIComponent(threadId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: nextTitle }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Gagal mengganti nama obrolan.");
      }
      const data = await res.json();
      if (data.thread) {
        setThreads((prev) => prev.map((t) => (t.id === threadId ? data.thread : t)));
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Gagal mengganti nama obrolan.");
    }
  }, []);

  const handleDeleteThread = React.useCallback(
    async (threadId: string) => {
      if (!confirm("Hapus obrolan ini beserta seluruh pesannya secara permanen?")) {
        return;
      }
      try {
        const res = await fetch(`/api/study-coach?threadId=${encodeURIComponent(threadId)}`, {
          method: "DELETE",
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data.error || "Gagal menghapus obrolan.");
        }
        setThreads((prev) => prev.filter((t) => t.id !== threadId));
        if (activeThreadIdRef.current === threadId) {
          setActiveThreadId(null);
          setDraftSources([]);
          setSourceStatusNote(null);
          setEditingMessageId(null);
          setHistories({ COACH: [] });
          updateUrlThreadParam(null);
        }
        toast.success("Obrolan dihapus.");
      } catch (err: unknown) {
        toast.error(err instanceof Error ? err.message : "Gagal menghapus obrolan.");
      }
    },
    [updateUrlThreadParam]
  );

  const runAiTurn = React.useCallback(
    async (params: {
      sendMode: AiPersonaModeType;
      action: "send" | "edit" | "retry";
      nextHistoryBeforeBot: ChatMessage[];
      targetMessageId?: string;
      userMessageId?: string;
      forceIncludeNotes?: boolean;
      forceSocratic?: boolean;
    }) => {
      const {
        sendMode,
        action,
        nextHistoryBeforeBot,
        targetMessageId,
        userMessageId,
        forceIncludeNotes,
        forceSocratic,
      } = params;
      const previousHistory = historiesRef.current[sendMode];
      const botMsgId = generateClientUuid();
      const nowTime = formatMessageTime();
      const currentThreadId = activeThreadIdRef.current;
      const currentDraftSources = draftSourcesRef.current;

      isAtBottomRef.current = true;
      setHistories((prev) => ({
        ...prev,
        [sendMode]: [
          ...nextHistoryBeforeBot,
          {
            id: botMsgId,
            role: "assistant",
            content: "",
            timestamp: nowTime,
          },
        ],
      }));
      setIsLoading(true);

      const updateAssistantMessage = (content: string) => {
        setHistories((prev) => ({
          ...prev,
          [sendMode]: prev[sendMode].map((m) =>
            m.id === botMsgId ? { ...m, content } : m
          ),
        }));
      };

      try {
        const response = await fetch("/api/study-coach", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action,
            threadId: currentThreadId ?? undefined,
            sources: currentThreadId ? undefined : toSourceRefs(currentDraftSources),
            targetMessageId,
            userMessageId,
            assistantMessageId: botMsgId,
            messages: nextHistoryBeforeBot.map((m) => ({
              role: m.role === "user" ? "user" : "assistant",
              content: m.content,
            })),
            includeNotes: forceIncludeNotes ?? includeNotes,
            socraticMode: forceSocratic ?? socraticMode,
            mode: sendMode,
          }),
        });

        const headerUnlimited = response.headers.get("X-Ai-Quota-Unlimited");
        const headerRemaining = response.headers.get("X-Ai-Quota-Remaining");
        const headerUsed = response.headers.get("X-Ai-Quota-Used");
        if (headerUnlimited !== null) {
          const isUnlimited = headerUnlimited === "true";
          setQuota((prev) => ({
            isUnlimited,
            limit: isUnlimited ? null : prev.limit ?? 15,
            used: headerUsed ? Number(headerUsed) : prev.used + 1,
            remaining: isUnlimited
              ? null
              : headerRemaining !== null && headerRemaining !== "unlimited"
              ? Number(headerRemaining)
              : prev.remaining,
          }));
        }

        const headerThreadId = response.headers.get("X-Ai-Thread-Id");
        const headerThreadTitle = response.headers.get("X-Ai-Thread-Title");
        const headerSourceStatus = response.headers.get("X-Ai-Source-Status");

        if (headerSourceStatus === "metadata_only") {
          setSourceStatusNote(
            "Isi teks berkas tidak dapat diekstrak otomatis (mungkin .ppt/.doc lama atau tautan eksternal); AI menjawab dari judul, deskripsi, dan catatan terkait."
          );
        } else if (headerSourceStatus === "partial") {
          setSourceStatusNote(
            "Sebagian sumber terbaca penuh (termasuk gambar & rumus), sementara sebagian lain hanya memakai metadata."
          );
        } else if (headerSourceStatus === "extracted") {
          setSourceStatusNote(null);
        }

        if (headerThreadId && response.ok) {
          const decodedTitle = headerThreadTitle
            ? decodeURIComponent(headerThreadTitle)
            : "Obrolan Baru";
          const nowIso = new Date().toISOString();

          if (!currentThreadId) {
            const single = currentDraftSources.length === 1 ? currentDraftSources[0] : null;
            const newThreadDto: AiChatThreadDto = {
              id: headerThreadId,
              title: decodedTitle,
              sourceType:
                currentDraftSources.length === 0
                  ? "GENERAL"
                  : currentDraftSources.length > 1
                    ? "MULTI"
                    : currentDraftSources[0].type,
              materialId: single?.type === "MATERIAL" ? single.id : null,
              courseId: single?.type === "COURSE" ? single.id : null,
              documentId: single?.type === "DOCUMENT" ? single.id : null,
              sourceLabel: single
                ? single.label
                : currentDraftSources.length > 1
                  ? `${currentDraftSources[0].label} + ${currentDraftSources.length - 1} sumber`
                  : null,
              sourceSubLabel: single
                ? single.subLabel
                : currentDraftSources.length > 1
                  ? `${currentDraftSources.length} sumber`
                  : null,
              sources: currentDraftSources,
              messageCount: 1,
              createdAt: nowIso,
              updatedAt: nowIso,
            };
            setActiveThreadId(headerThreadId);
            setDraftSources([]);
            setThreads((prev) => [newThreadDto, ...prev.filter((t) => t.id !== headerThreadId)]);
            updateUrlThreadParam(headerThreadId);
          } else {
            setThreads((prev) => {
              const updated = prev.map((t) =>
                t.id === headerThreadId ? { ...t, title: decodedTitle, updatedAt: nowIso } : t
              );
              const target = updated.find((t) => t.id === headerThreadId);
              if (!target) return updated;
              return [target, ...updated.filter((t) => t.id !== headerThreadId)];
            });
          }
        }

        if (!response.ok) {
          const errorData = await response.json().catch(() => ({}));
          if (response.status === 429) {
            toast.error("Batas pesan harian telah tercapai.");
            setQuota((prev) => ({ ...prev, remaining: 0 }));
            if (action !== "send") {
              setHistories((prev) => ({ ...prev, [sendMode]: previousHistory }));
              return;
            }
            updateAssistantMessage(
              "Batas kuota pesan harian untuk AI Study Coach telah tercapai. Kuota Anda akan direset otomatis besok (WIB)."
            );
            return;
          }

          if (errorData.consentRequired) {
            toast.error("Persetujuan AI diperlukan.");
            if (action !== "send") {
              setHistories((prev) => ({ ...prev, [sendMode]: previousHistory }));
              return;
            }
            updateAssistantMessage("Silakan aktifkan persetujuan AI terlebih dahulu.");
            return;
          }

          throw new Error(errorData.error || `HTTP error ${response.status}`);
        }

        const reader = response.body?.getReader();
        if (!reader) throw new Error("Tidak dapat membaca stream dari server.");

        const decoder = new TextDecoder("utf-8");
        let accumulatedText = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          const chunk = decoder.decode(value, { stream: true });
          accumulatedText += chunk;
          updateAssistantMessage(accumulatedText);
        }
      } catch (err: unknown) {
        const errMsg = err instanceof Error ? err.message : "Gagal memproses obrolan.";
        if (action !== "send") {
          setHistories((prev) => ({ ...prev, [sendMode]: previousHistory }));
          toast.error(errMsg);
        } else {
          updateAssistantMessage(
            `Maaf, terjadi kendala teknis saat menghubungkan ke AI: ${errMsg}`
          );
        }
      } finally {
        setIsLoading(false);
      }
    },
    [includeNotes, socraticMode, updateUrlThreadParam]
  );

  const handleToggleSocratic = React.useCallback(() => {
    setSocraticMode((prev) => !prev);
  }, []);

  const handleToggleNotes = React.useCallback(() => {
    setIncludeNotes((prev) => !prev);
  }, []);

  const handleOpenSourcePicker = React.useCallback(() => {
    setIsSourcePickerOpen(true);
  }, []);

  const handleSendMessage = React.useCallback(
    async (
      textToSend: string,
      opts?: { forceIncludeNotes?: boolean; forceSocratic?: boolean }
    ) => {
      const text = textToSend.trim();
      if (!text || isLoadingRef.current) return;

      const sendMode = activeMode;
      const userMsgId = generateClientUuid();
      const userMsg: ChatMessage = {
        id: userMsgId,
        role: "user",
        content: text,
        timestamp: formatMessageTime(),
      };

      const existingMessages = historiesRef.current[sendMode];
      setEditingMessageId(null);

      await runAiTurn({
        sendMode,
        action: "send",
        nextHistoryBeforeBot: [...existingMessages, userMsg],
        userMessageId: userMsgId,
        forceIncludeNotes: opts?.forceIncludeNotes,
        forceSocratic: opts?.forceSocratic,
      });
    },
    [activeMode, runAiTurn]
  );

  const handleStartEdit = React.useCallback((msg: ChatMessage) => {
    if (isLoadingRef.current || msg.role !== "user") return;
    setEditingMessageId(msg.id);
  }, []);

  const handleCancelEdit = React.useCallback(() => {
    setEditingMessageId(null);
  }, []);

  const handleSubmitEdit = React.useCallback(
    async (targetId: string, rawText: string) => {
      if (!targetId || isLoadingRef.current) return;
      const cleaned = rawText.trim();
      if (!cleaned) {
        toast.error("Pesan yang diedit tidak boleh kosong.");
        return;
      }

      const sendMode = activeMode;
      const list = historiesRef.current[sendMode];
      const idx = list.findIndex((m) => m.id === targetId);
      if (idx === -1) {
        setEditingMessageId(null);
        return;
      }

      const editedUserMsg: ChatMessage = {
        ...list[idx],
        content: cleaned,
        timestamp: formatMessageTime(),
      };
      const nextHistoryBeforeBot = [...list.slice(0, idx), editedUserMsg];

      setEditingMessageId(null);

      await runAiTurn({
        sendMode,
        action: "edit",
        targetMessageId: targetId,
        nextHistoryBeforeBot,
      });
    },
    [activeMode, runAiTurn]
  );

  const handleRetryAnswer = React.useCallback(
    async (assistantMsgId: string) => {
      if (isLoadingRef.current) return;
      const sendMode = activeMode;
      const list = historiesRef.current[sendMode];
      const idx = list.findIndex((m) => m.id === assistantMsgId);
      if (idx <= 0 || list[idx]?.role !== "assistant" || list[idx - 1]?.role !== "user") {
        toast.error("Pesan sebelumnya tidak ditemukan untuk diulang.");
        return;
      }

      setEditingMessageId(null);

      await runAiTurn({
        sendMode,
        action: "retry",
        targetMessageId: assistantMsgId,
        nextHistoryBeforeBot: list.slice(0, idx),
      });
    },
    [activeMode, runAiTurn]
  );

  const handleCopyMessage = React.useCallback(async (msg: ChatMessage) => {
    try {
      await navigator.clipboard.writeText(msg.content);
      setCopiedId(msg.id);
      setTimeout(() => setCopiedId((prev) => (prev === msg.id ? null : prev)), 1500);
    } catch {
      toast.error("Gagal menyalin teks.");
    }
  }, []);

  if (!aiConsent) {
    return (
      <div className="max-w-xl mx-auto py-10 px-2">
        <div className="rounded-2xl border border-border bg-card p-6 sm:p-8 space-y-6 shadow-xs">
          <div className="space-y-2">
            <h1 className="text-xl font-bold tracking-tight text-foreground">
              AI Study Coach
            </h1>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Buat obrolan terpisah untuk evaluasi belajar umum maupun membedah satu atau beberapa
              materi kuliah (PDF, DOCX, PPTX, gambar &amp; rumus) lewat bimbingan Sokratik.
            </p>
          </div>

          <div className="rounded-xl border border-border/80 bg-muted/30 p-4 space-y-2.5 text-xs">
            <div className="font-semibold flex items-center gap-2 text-foreground">
              <ShieldCheck className="h-4 w-4 text-muted-foreground" />
              <span>Batasan Privasi &amp; Kontrol Data</span>
            </div>
            <ul className="space-y-1.5 text-muted-foreground leading-relaxed pl-1">
              <li>• Percakapan bersifat pribadi dan tidak dapat diakses teman maupun pengelola ruang.</li>
              <li>• Hanya ringkasan statistik belajar (tanpa nama/email) yang dipakai pada obrolan umum.</li>
              <li>• Isi materi atau catatan hanya dibaca saat Anda memilihnya sebagai sumber obrolan.</li>
              <li>• Anda dapat menghapus obrolan tertentu atau mematikan izin kapan saja.</li>
            </ul>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <Link
              href="/app/analytics"
              className="text-xs text-muted-foreground hover:text-foreground underline underline-offset-2"
            >
              Kembali ke Analitik Belajar
            </Link>
            <Button
              onClick={handleEnableConsent}
              disabled={isConsentUpdating}
              className="h-9 px-4 text-xs font-semibold"
            >
              {isConsentUpdating ? "Mengaktifkan..." : "Aktifkan AI Study Coach"}
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const groundedPrompts =
    activeSources.length > 0 ? buildGroundedPrompts(activeSources) : null;

  return (
    <>
      <div className="flex flex-col h-[calc(100dvh-7.5rem)] md:h-[calc(100dvh-7.5rem)] min-h-[540px]">
        {/* Unified Single-Row Page Header */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-border/70 pb-4 shrink-0">
          <div className="min-w-0">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              AI Study Coach
            </h1>
            <p className="text-sm text-muted-foreground mt-0.5 font-mono tabular-nums">
              {quota.isUnlimited
                ? `${threads.length} obrolan tersimpan`
                : `Sisa ${quota.remaining ?? 15}/${quota.limit ?? 15} pesan hari ini · ${threads.length} obrolan`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsMobileThreadsOpen(true)}
              className="h-9 rounded-lg px-3 text-xs gap-1.5 lg:hidden"
            >
              <MessageSquare className="h-3.5 w-3.5" />
              <span>Obrolan</span>
            </Button>

            {isDesktopSidebarCollapsed && (
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={toggleDesktopSidebar}
                  className="hidden lg:inline-flex h-9 rounded-lg px-3 text-xs gap-1.5"
                  title="Tampilkan daftar obrolan"
                >
                  <PanelLeftOpen className="h-3.5 w-3.5" />
                  <span>Obrolan</span>
                </Button>

                <Button
                  type="button"
                  size="sm"
                  disabled={isLoading}
                  onClick={handleNewChat}
                  className="hidden lg:inline-flex h-9 rounded-lg px-3 text-xs gap-1.5"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Obrolan Baru</span>
                </Button>
              </>
            )}

            <Link href="/app/analytics">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-9 rounded-lg px-3 text-xs gap-1.5"
              >
                <BarChart3 className="h-3.5 w-3.5" />
                <span>Analitik</span>
              </Button>
            </Link>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsMemoryOpen(true)}
              className="h-9 rounded-lg px-3 text-xs gap-1.5"
              title="Lihat atau atur memori belajar lintas obrolan"
            >
              <Brain className="h-3.5 w-3.5 text-muted-foreground" />
              <span>Memori</span>
              {hasAiMemoryContent(userMemory) && memoryEnabled && (
                <span className="h-1.5 w-1.5 rounded-full bg-foreground" />
              )}
            </Button>
          </div>
        </div>

        {/* Two-Pane Editorial Chat Body */}
        <div
          className={`flex-1 flex min-h-0 pt-4 transition-all duration-200 ${
            isDesktopSidebarCollapsed ? "gap-0" : "lg:gap-5"
          }`}
        >
          {/* Desktop Thread List Sidebar */}
          <aside
            aria-hidden={isDesktopSidebarCollapsed || undefined}
            className={`hidden lg:flex shrink-0 flex-col min-h-0 overflow-hidden transition-all duration-200 ease-out ${
              isDesktopSidebarCollapsed
                ? "w-0 border-r-0 pr-0 opacity-0 pointer-events-none"
                : "w-64 border-r border-border/70 pr-4 opacity-100"
            }`}
          >
            <ThreadSidebarContent
              threads={threads}
              activeThreadId={activeThreadId}
              isLoadingThread={isLoadingThread}
              isBusy={isLoading}
              onNewChat={handleNewChat}
              onSelectThread={handleSelectThread}
              onRenameThread={handleRenameThread}
              onDeleteThread={handleDeleteThread}
              onCollapse={toggleDesktopSidebar}
            />
          </aside>

          {/* Main Conversation Column */}
          <div className="flex-1 min-w-0 flex flex-col min-h-0">
            {/* Multi-Source Strip */}
            {activeSources.length > 0 && (
              <div className="max-w-3xl mx-auto w-full pb-2 shrink-0 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/80 bg-muted/30 px-3 py-2">
                  <div className="flex flex-wrap items-center gap-1.5 min-w-0 flex-1">
                    {activeSources.map((src) => (
                      <span
                        key={`${src.type}:${src.id}`}
                        className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-2 py-1 text-[11px] font-medium text-foreground max-w-[220px]"
                        title={`${sourceTypeShortLabel(src.type)}: ${src.label}${src.subLabel ? ` (${src.subLabel})` : ""}`}
                      >
                        <SourceIcon sourceType={src.type} className="h-3 w-3 text-muted-foreground shrink-0" />
                        <span className="truncate">{src.label}</span>
                        <button
                          type="button"
                          onClick={() => void handleRemoveSingleSource(src)}
                          className="text-muted-foreground hover:text-foreground cursor-pointer shrink-0"
                          aria-label={`Lepas ${src.label}`}
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {attachedMaterialIds.length > 0 && (
                      <button
                        type="button"
                        disabled={isReextracting || isLoading}
                        onClick={() => void handleReextractMaterials()}
                        className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground disabled:opacity-50 px-2 py-1 rounded hover:bg-background cursor-pointer transition"
                        title="Baca ulang isi materi menggunakan Vision OCR untuk menangkap tulisan gambar & rumus"
                      >
                        <RefreshCw
                          className={`h-3 w-3 ${isReextracting ? "animate-spin" : ""}`}
                        />
                        <span>{isReextracting ? "Membaca..." : "Baca Ulang OCR"}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setIsSourcePickerOpen(true)}
                      className="text-[11px] font-medium text-foreground px-2 py-1 rounded hover:bg-background cursor-pointer transition"
                    >
                      + Kelola
                    </button>
                  </div>
                </div>
                {sourceStatusNote && (
                  <p className="text-[11px] text-muted-foreground px-1">
                    {sourceStatusNote}
                  </p>
                )}
              </div>
            )}

            {/* Open Editorial Conversation Canvas */}
            <div
              ref={messagesContainerRef}
              onScroll={handleContainerScroll}
              className="flex-1 overflow-y-auto py-4 pr-1 min-h-0"
            >
              <div className="max-w-3xl mx-auto w-full space-y-6 min-h-full flex flex-col">
                {isLoadingThread ? (
                  <div className="flex-1 flex items-center justify-center text-xs text-muted-foreground">
                    Memuat obrolan...
                  </div>
                ) : currentMessages.length === 0 ? (
                  <div className="flex-1 flex flex-col justify-center py-6 space-y-6">
                    <div className="space-y-1.5">
                      <h2 className="text-2xl font-semibold tracking-tight text-foreground">
                        {activeSources.length > 1
                          ? `Siap membedah ${activeSources.length} sumber sekaligus`
                          : activeSources.length === 1
                            ? `Siap membedah "${activeSources[0].label}"`
                            : firstName
                              ? `Ada yang ingin dipelajari hari ini, ${firstName}?`
                              : "Ada yang ingin dipelajari atau dievaluasi hari ini?"}
                      </h2>
                      <p className="text-sm text-muted-foreground leading-relaxed">
                        {activeSources.length > 0
                          ? "Obrolan ini fokus pada sumber yang dipilih—mendukung penjelasan rumus (LaTeX), gambar/slide bergambar, brainstorming, dan latihan soal."
                          : "Pilih satu atau beberapa materi/mata kuliah untuk obrolan terfokus, atau langsung diskusi umum seputar belajar Anda."}
                      </p>
                      {matchingExistingThread && (
                        <div className="pt-1">
                          <button
                            type="button"
                            onClick={() => void handleSelectThread(matchingExistingThread.id)}
                            className="text-xs font-medium text-foreground underline underline-offset-4 hover:opacity-80 cursor-pointer"
                          >
                            Lanjutkan obrolan sebelumnya untuk sumber ini &rarr;
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {groundedPrompts
                        ? groundedPrompts.map((item, i) => (
                            <button
                              key={i}
                              type="button"
                              onClick={() => {
                                if (item.socratic) setSocraticMode(true);
                                void handleSendMessage(item.prompt, {
                                  forceSocratic: item.socratic,
                                });
                              }}
                              className="group rounded-xl border border-border bg-card p-3.5 text-left transition hover:border-foreground/30 hover:bg-muted/35 cursor-pointer space-y-1"
                            >
                              <div className="text-[11px] font-medium text-muted-foreground">
                                {item.label}
                              </div>
                              <div className="text-xs font-medium text-foreground leading-relaxed">
                                {item.prompt}
                              </div>
                            </button>
                          ))
                        : SAMPLE_PROMPTS_GENERAL.map((item, i) => (
                            <button
                              key={i}
                              type="button"
                              onClick={() =>
                                void handleSendMessage(item.prompt, {
                                  forceIncludeNotes: item.label === "Uji pemahaman catatan",
                                })
                              }
                              className="group rounded-xl border border-border bg-card p-3.5 text-left transition hover:border-foreground/30 hover:bg-muted/35 cursor-pointer space-y-1"
                            >
                              <div className="text-[11px] font-medium text-muted-foreground">
                                {item.label}
                              </div>
                              <div className="text-xs font-medium text-foreground leading-relaxed">
                                {item.prompt}
                              </div>
                            </button>
                          ))}
                    </div>
                  </div>
                ) : (
                  currentMessages.map((m, index) => (
                    <ChatMessageItem
                      key={m.id}
                      message={m}
                      isEditing={m.role === "user" && editingMessageId === m.id}
                      canRetry={
                        m.role === "assistant" &&
                        Boolean(m.content) &&
                        index > 0 &&
                        currentMessages[index - 1]?.role === "user"
                      }
                      isCopied={copiedId === m.id}
                      isLoading={isLoading}
                      onStartEdit={handleStartEdit}
                      onCancelEdit={handleCancelEdit}
                      onSubmitEdit={handleSubmitEdit}
                      onRetry={handleRetryAnswer}
                      onCopy={handleCopyMessage}
                    />
                  ))
                )}
              </div>
            </div>

            {/* Integrated Composer */}
            <StudyCoachComposer
              isLoading={isLoading}
              socraticMode={socraticMode}
              includeNotes={includeNotes}
              activeSources={activeSources}
              onToggleSocratic={handleToggleSocratic}
              onToggleNotes={handleToggleNotes}
              onOpenSourcePicker={handleOpenSourcePicker}
              onSend={handleSendMessage}
            />
          </div>
        </div>
      </div>

      {/* Mobile Thread Drawer */}
      <Sheet open={isMobileThreadsOpen} onOpenChange={setIsMobileThreadsOpen}>
        <SheetContent side="left" className="w-[290px] sm:w-[320px] flex flex-col p-4">
          <SheetHeader className="pb-2 border-b border-border/70">
            <SheetTitle className="text-sm font-semibold">Daftar Obrolan</SheetTitle>
          </SheetHeader>
          <div className="flex-1 min-h-0 pt-3">
            <ThreadSidebarContent
              threads={threads}
              activeThreadId={activeThreadId}
              isLoadingThread={isLoadingThread}
              isBusy={isLoading}
              onNewChat={handleNewChat}
              onSelectThread={handleSelectThread}
              onRenameThread={handleRenameThread}
              onDeleteThread={handleDeleteThread}
            />
          </div>
        </SheetContent>
      </Sheet>

      <AiSourcePickerDialog
        open={isSourcePickerOpen}
        onOpenChange={setIsSourcePickerOpen}
        sources={sources}
        currentSources={activeSources}
        onApply={(next) => void handleApplySources(next)}
      />

      <AiMemoryDialog
        open={isMemoryOpen}
        onOpenChange={setIsMemoryOpen}
        initialEnabled={memoryEnabled}
        initialMemory={userMemory}
        hasChatHistory={histories.COACH.length > 0}
        onSaved={({ aiMemoryEnabled: nextEnabled, aiMemory: nextMemory }) => {
          setMemoryEnabled(nextEnabled);
          setUserMemory(nextMemory);
          onPreferencesUpdated?.();
        }}
      />
    </>
  );
}
