"use client";

import * as React from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { SafeMarkdown } from "@/components/glossary/SafeMarkdown";
import { AiMemoryDialog } from "@/components/analytics/AiMemoryDialog";
import {
  ArrowUp,
  BarChart3,
  BookOpen,
  Brain,
  Check,
  Copy,
  GraduationCap,
  Pencil,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  X,
} from "lucide-react";
import { updateStudyPreferencesAction } from "@/actions/focus";
import { StudyPreferenceDto } from "@/types/focus";
import { AiChatMessageDto, AiQuotaStatusDto } from "@/types/analytics";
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
  onPreferencesUpdated?: () => void;
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
}

const SAMPLE_PROMPTS_COACH = [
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

  // Assistant message — unboxed Claude / ChatGPT editorial prose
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
  onToggleSocratic: () => void;
  onToggleNotes: () => void;
  onSend: (text: string) => Promise<void> | void;
}

const StudyCoachComposer = React.memo(function StudyCoachComposer({
  isLoading,
  socraticMode,
  includeNotes,
  onToggleSocratic,
  onToggleNotes,
  onSend,
}: StudyCoachComposerProps) {
  const [input, setInput] = React.useState("");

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
          placeholder="Tanyakan materi, evaluasi belajar, atau bedah catatan..."
          disabled={isLoading}
          className="min-h-[44px] max-h-36 resize-none border-0 bg-transparent p-1 text-sm shadow-none focus-visible:ring-0 placeholder:text-muted-foreground"
          rows={1}
        />

        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/60">
          <div className="flex flex-wrap items-center gap-1.5">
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

export function StudyCoachChat({
  userName,
  preferences,
  initialHistory,
  initialQuota,
  onPreferencesUpdated,
}: StudyCoachChatProps) {
  const activeMode: AiPersonaModeType = "COACH";
  const [aiConsent, setAiConsent] = React.useState<boolean>(preferences.aiConsent);
  const [histories, setHistories] = React.useState<{
    COACH: ChatMessage[];
  }>(() => ({
    COACH: mapHistoryToMessages(initialHistory.coach),
  }));
  const [quota, setQuota] = React.useState<AiQuotaStatusDto>(initialQuota);
  const [isLoading, setIsLoading] = React.useState(false);
  const [isResetting, setIsResetting] = React.useState(false);
  const [includeNotes, setIncludeNotes] = React.useState(false);
  const [socraticMode, setSocraticMode] = React.useState(false);
  const [isConsentUpdating, setIsConsentUpdating] = React.useState(false);
  const [isMemoryOpen, setIsMemoryOpen] = React.useState(false);
  const [editingMessageId, setEditingMessageId] = React.useState<string | null>(null);
  const [copiedId, setCopiedId] = React.useState<string | null>(null);
  const [memoryEnabled, setMemoryEnabled] = React.useState<boolean>(
    preferences.aiMemoryEnabled ?? false
  );
  const [userMemory, setUserMemory] = React.useState<AiUserMemory>(() =>
    normalizeAiMemory(preferences.aiMemory)
  );

  const historiesRef = React.useRef(histories);
  const isLoadingRef = React.useRef(isLoading);
  React.useEffect(() => {
    historiesRef.current = histories;
  }, [histories]);
  React.useEffect(() => {
    isLoadingRef.current = isLoading;
  }, [isLoading]);

  const messagesContainerRef = React.useRef<HTMLDivElement>(null);
  const isAtBottomRef = React.useRef<boolean>(true);

  const firstName = React.useMemo(() => {
    const cleaned = (userName || "").trim();
    if (!cleaned) return null;
    return cleaned.split(/\s+/)[0];
  }, [userName]);

  const scrollMessagesContainerToBottom = React.useCallback((behavior: ScrollBehavior = "auto") => {
    const container = messagesContainerRef.current;
    if (!container) return;
    // Scroll HANYA kontainer chat internal agar viewport halaman utama (window) tidak ikut turun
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

  React.useEffect(() => {
    if (!aiConsent) return;
    let cancelled = false;
    fetch("/api/study-coach", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        if (Array.isArray(data.coach)) {
          setHistories({
            COACH: mapHistoryToMessages(data.coach),
          });
        }
        if (data.quota) {
          setQuota(data.quota);
        }
        if (data.memory) {
          setMemoryEnabled(Boolean(data.memory.enabled));
          setUserMemory(normalizeAiMemory(data.memory.data));
        }
      })
      .catch(() => {
        // Biarkan state SSR awal jika gagal fetch latar
      });
    return () => {
      cancelled = true;
    };
  }, [aiConsent]);

  const currentMessages = histories[activeMode];

  React.useEffect(() => {
    isAtBottomRef.current = true;
    scrollMessagesContainerToBottom("auto");
  }, [activeMode, scrollMessagesContainerToBottom]);

  React.useEffect(() => {
    if (isAtBottomRef.current) {
      scrollMessagesContainerToBottom("auto");
    }
  }, [currentMessages, isLoading, scrollMessagesContainerToBottom]);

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
      }
    } catch {
      toast.error("Terjadi kesalahan saat memperbarui preferensi.");
    } finally {
      setIsConsentUpdating(false);
    }
  };

  const runAiTurn = React.useCallback(
    async (params: {
      sendMode: AiPersonaModeType;
      action: "send" | "edit" | "retry";
      nextHistoryBeforeBot: ChatMessage[];
      targetMessageId?: string;
      userMessageId?: string;
      forceIncludeNotes?: boolean;
    }) => {
      const {
        sendMode,
        action,
        nextHistoryBeforeBot,
        targetMessageId,
        userMessageId,
        forceIncludeNotes,
      } = params;
      const previousHistory = historiesRef.current[sendMode];
      const botMsgId = generateClientUuid();
      const nowTime = formatMessageTime();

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
            targetMessageId,
            userMessageId,
            assistantMessageId: botMsgId,
            messages: nextHistoryBeforeBot.map((m) => ({
              role: m.role === "user" ? "user" : "assistant",
              content: m.content,
            })),
            includeNotes: forceIncludeNotes ?? includeNotes,
            socraticMode,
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
    [includeNotes, socraticMode]
  );

  const handleToggleSocratic = React.useCallback(() => {
    setSocraticMode((prev) => !prev);
  }, []);

  const handleToggleNotes = React.useCallback(() => {
    setIncludeNotes((prev) => !prev);
  }, []);

  const handleSendMessage = React.useCallback(
    async (textToSend: string, opts?: { forceIncludeNotes?: boolean }) => {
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

  const handleClearHistory = async () => {
    if (!confirm("Mulai obrolan baru dan hapus riwayat percakapan saat ini dari akun Anda?")) {
      return;
    }

    setIsResetting(true);
    try {
      const res = await fetch(`/api/study-coach?mode=${activeMode}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Gagal menghapus riwayat percakapan.");
      }
      setEditingMessageId(null);
      setHistories((prev) => ({
        ...prev,
        [activeMode]: [],
      }));
      toast.success("Percakapan dibersihkan.");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Gagal menghapus riwayat.");
    } finally {
      setIsResetting(false);
    }
  };

  // Opt-in Consent Screen (bersih, editorial, tanpa AI slop)
  if (!aiConsent) {
    return (
      <div className="max-w-xl mx-auto py-10 px-2">
        <div className="rounded-2xl border border-border bg-card p-6 sm:p-8 space-y-6 shadow-xs">
          <div className="space-y-2">
            <h1 className="text-xl font-bold tracking-tight text-foreground">
              AI Study Coach
            </h1>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Ruang diskusi belajar pribadi untuk mengevaluasi pola fokus, membedah materi lewat
              bimbingan Sokratik, dan meninjau catatan Anda secara terkontrol.
            </p>
          </div>

          <div className="rounded-xl border border-border/80 bg-muted/30 p-4 space-y-2.5 text-xs">
            <div className="font-semibold flex items-center gap-2 text-foreground">
              <ShieldCheck className="h-4 w-4 text-muted-foreground" />
              <span>Batasan Privasi &amp; Kontrol Data</span>
            </div>
            <ul className="space-y-1.5 text-muted-foreground leading-relaxed pl-1">
              <li>• Percakapan bersifat pribadi dan tidak dapat diakses teman maupun pengelola ruang.</li>
              <li>• Hanya ringkasan statistik belajar (tanpa nama/email) yang dipakai untuk analisis.</li>
              <li>• Catatan Ruang Pengetahuan hanya dibaca bila Anda mengaktifkan tombol Pakai Catatan.</li>
              <li>• Anda dapat menghapus riwayat obrolan atau mematikan izin kapan saja.</li>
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

  return (
    <>
      <div className="flex flex-col h-[calc(100dvh-7.5rem)] md:h-[calc(100dvh-7.5rem)] min-h-[540px]">
        {/* Unified Single-Row Page Header (sejajar penuh dengan semua halaman) */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-border/70 pb-4 shrink-0">
          <div className="min-w-0">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              AI Study Coach
            </h1>
            <p className="text-sm text-muted-foreground mt-0.5 font-mono tabular-nums">
              {quota.isUnlimited
                ? "Riwayat tersimpan"
                : `Sisa ${quota.remaining ?? 15}/${quota.limit ?? 15} pesan hari ini · Riwayat tersimpan`}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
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

            {currentMessages.length > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={isResetting || isLoading}
                onClick={handleClearHistory}
                className="h-9 rounded-lg px-2.5 text-xs text-muted-foreground hover:text-foreground gap-1.5"
                title="Mulai obrolan baru dan hapus riwayat"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Baru</span>
              </Button>
            )}
          </div>
        </div>

        {/* Open Editorial Conversation Canvas (max-w-3xl nyaman dibaca di tengah) */}
        <div
          ref={messagesContainerRef}
          onScroll={handleContainerScroll}
          className="flex-1 overflow-y-auto py-6 pr-1"
        >
          <div className="max-w-3xl mx-auto w-full space-y-6 min-h-full flex flex-col">
          {currentMessages.length === 0 ? (
            <div className="flex-1 flex flex-col justify-center py-8 space-y-6">
              <div className="space-y-1.5">
                <h2 className="text-2xl font-semibold tracking-tight text-foreground">
                  {firstName
                    ? `Ada yang ingin dipelajari hari ini, ${firstName}?`
                    : "Ada yang ingin dipelajari atau dievaluasi hari ini?"}
                </h2>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Diskusikan materi kuliah, uji pemahaman lewat Mode Sokratik, atau evaluasi pola
                  fokus Anda berdasarkan data belajar nyata.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {SAMPLE_PROMPTS_COACH.map((item, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() =>
                      handleSendMessage(item.prompt, {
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

        {/* Claude-Style Integrated Composer */}
        <StudyCoachComposer
          isLoading={isLoading}
          socraticMode={socraticMode}
          includeNotes={includeNotes}
          onToggleSocratic={handleToggleSocratic}
          onToggleNotes={handleToggleNotes}
          onSend={handleSendMessage}
        />
      </div>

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
