"use client";

import * as React from "react";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { SafeMarkdown } from "@/components/glossary/SafeMarkdown";
import { AiMemoryDialog } from "@/components/analytics/AiMemoryDialog";
import {
  Sparkles,
  Send,
  RotateCcw,
  Bot,
  User,
  ShieldCheck,
  Infinity as InfinityIcon,
  Brain,
  Pencil,
  RefreshCw,
  Check,
  X,
} from "lucide-react";
import { updateStudyPreferencesAction } from "@/actions/focus";
import { StudyPreferenceDto } from "@/types/focus";
import { AiChatMessageDto, AiQuotaStatusDto } from "@/types/analytics";
import { AiPersonaModeType } from "@/lib/analytics/ai-persona";
import { AiUserMemory, hasAiMemoryContent, normalizeAiMemory } from "@/lib/analytics/ai-memory";
import { toast } from "sonner";

interface StudyCoachChatProps {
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
  "Bagaimana tren konsistensi belajarku minggu ini?",
  "Topik apa yang paling banyak menghabiskan waktu fokusku?",
  "Kapan jam dan hari paling produktifku?",
  "Beri rekomendasi pembagian sesi Pomodoro untuk tugas mendatang",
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

export function StudyCoachChat({
  preferences,
  initialHistory,
  initialQuota,
  onPreferencesUpdated,
}: StudyCoachChatProps) {
  const activeMode: AiPersonaModeType = "COACH";
  const [histories, setHistories] = React.useState<{
    COACH: ChatMessage[];
  }>(() => ({
    COACH: mapHistoryToMessages(initialHistory.coach),
  }));
  const [quota, setQuota] = React.useState<AiQuotaStatusDto>(initialQuota);
  const [input, setInput] = React.useState("");
  const [isLoading, setIsLoading] = React.useState(false);
  const [isResetting, setIsResetting] = React.useState(false);
  const [includeNotes, setIncludeNotes] = React.useState(false);
  const [socraticMode, setSocraticMode] = React.useState(false);
  const [isConsentUpdating, setIsConsentUpdating] = React.useState(false);
  const [isMemoryOpen, setIsMemoryOpen] = React.useState(false);
  const [editingMessageId, setEditingMessageId] = React.useState<string | null>(null);
  const [editingText, setEditingText] = React.useState("");
  const [memoryEnabled, setMemoryEnabled] = React.useState<boolean>(
    preferences.aiMemoryEnabled ?? false
  );
  const [userMemory, setUserMemory] = React.useState<AiUserMemory>(() =>
    normalizeAiMemory(preferences.aiMemory)
  );

  const messagesContainerRef = React.useRef<HTMLDivElement>(null);
  const isAtBottomRef = React.useRef<boolean>(true);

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
    setMemoryEnabled(preferences.aiMemoryEnabled ?? false);
    setUserMemory(normalizeAiMemory(preferences.aiMemory));
  }, [preferences.aiMemoryEnabled, preferences.aiMemory]);

  React.useEffect(() => {
    setQuota(initialQuota);
  }, [initialQuota]);

  // Sinkronkan riwayat terbaru dari server saat komponen mount kembali (mis. setelah pindah tab Dashboard <-> AI)
  React.useEffect(() => {
    if (!preferences.aiConsent) return;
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
  }, [preferences.aiConsent]);

  const currentMessages = histories[activeMode];

  // Ketika mode berganti, posisikan ulang ke pesan terbaru di dalam kotak chat saja
  React.useEffect(() => {
    isAtBottomRef.current = true;
    scrollMessagesContainerToBottom("auto");
  }, [activeMode, scrollMessagesContainerToBottom]);

  // Saat pesan baru masuk / streaming, ikuti ke bawah HANYA jika user memang di bawah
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
        toast.success("Persetujuan AI berhasil diaktifkan!");
        onPreferencesUpdated?.();
      }
    } catch {
      toast.error("Terjadi kesalahan saat memperbarui preferensi");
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
    }) => {
      const { sendMode, action, nextHistoryBeforeBot, targetMessageId, userMessageId } = params;
      const previousHistory = histories[sendMode];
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
            includeNotes,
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
            limit: isUnlimited ? null : prev.limit ?? 20,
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
            toast.error("Batas 20 pesan per hari telah tercapai.");
            setQuota((prev) => ({ ...prev, remaining: 0 }));
            if (action !== "send") {
              setHistories((prev) => ({ ...prev, [sendMode]: previousHistory }));
              return;
            }
            updateAssistantMessage(
              "Batas kuota 20 pesan harian untuk AI Study Analyst telah tercapai. Kuota Anda akan direset otomatis besok (WIB)."
            );
            return;
          }

          if (errorData.consentRequired) {
            toast.error("Persetujuan AI diperlukan.");
            if (action !== "send") {
              setHistories((prev) => ({ ...prev, [sendMode]: previousHistory }));
              return;
            }
            updateAssistantMessage("Silakan aktifkan persetujuan AI pada menu **Target & AI**.");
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
    [histories, includeNotes, socraticMode]
  );

  const handleSendMessage = React.useCallback(
    async (textToSend?: string) => {
      const text = (textToSend || input).trim();
      if (!text || isLoading) return;

      const sendMode = activeMode;
      const userMsgId = generateClientUuid();
      const userMsg: ChatMessage = {
        id: userMsgId,
        role: "user",
        content: text,
        timestamp: formatMessageTime(),
      };

      const existingMessages = histories[sendMode];
      setInput("");
      setEditingMessageId(null);
      setEditingText("");

      await runAiTurn({
        sendMode,
        action: "send",
        nextHistoryBeforeBot: [...existingMessages, userMsg],
        userMessageId: userMsgId,
      });
    },
    [input, isLoading, activeMode, histories, runAiTurn]
  );

  const handleStartEdit = (msg: ChatMessage) => {
    if (isLoading || msg.role !== "user") return;
    setEditingMessageId(msg.id);
    setEditingText(msg.content);
  };

  const handleCancelEdit = () => {
    setEditingMessageId(null);
    setEditingText("");
  };

  const handleSubmitEdit = React.useCallback(async () => {
    if (!editingMessageId || isLoading) return;
    const cleaned = editingText.trim();
    if (!cleaned) {
      toast.error("Pesan yang diedit tidak boleh kosong.");
      return;
    }

    const sendMode = activeMode;
    const list = histories[sendMode];
    const idx = list.findIndex((m) => m.id === editingMessageId);
    if (idx === -1) {
      setEditingMessageId(null);
      return;
    }

    const targetId = editingMessageId;
    const editedUserMsg: ChatMessage = {
      ...list[idx],
      content: cleaned,
      timestamp: formatMessageTime(),
    };
    const nextHistoryBeforeBot = [...list.slice(0, idx), editedUserMsg];

    setEditingMessageId(null);
    setEditingText("");

    await runAiTurn({
      sendMode,
      action: "edit",
      targetMessageId: targetId,
      nextHistoryBeforeBot,
    });
  }, [editingMessageId, editingText, isLoading, activeMode, histories, runAiTurn]);

  const handleRetryAnswer = React.useCallback(
    async (assistantMsgId: string) => {
      if (isLoading) return;
      const sendMode = activeMode;
      const list = histories[sendMode];
      const idx = list.findIndex((m) => m.id === assistantMsgId);
      if (idx <= 0 || list[idx]?.role !== "assistant" || list[idx - 1]?.role !== "user") {
        toast.error("Pesan sebelumnya tidak ditemukan untuk diulang.");
        return;
      }

      setEditingMessageId(null);
      setEditingText("");

      await runAiTurn({
        sendMode,
        action: "retry",
        targetMessageId: assistantMsgId,
        nextHistoryBeforeBot: list.slice(0, idx),
      });
    },
    [isLoading, activeMode, histories, runAiTurn]
  );

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const handleClearHistory = async () => {
    if (!confirm("Hapus seluruh riwayat obrolan AI Study Analyst dari akun Anda?")) {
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
      setEditingText("");
      setHistories((prev) => ({
        ...prev,
        [activeMode]: [],
      }));
      toast.success("Riwayat AI Study Analyst berhasil dihapus.");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Gagal menghapus riwayat.");
    } finally {
      setIsResetting(false);
    }
  };

  // Jika user belum menyetujui AI consent
  if (!preferences.aiConsent) {
    return (
      <Card className="border shadow-xs border-primary/20 bg-card/60 backdrop-blur-xs">
        <CardHeader className="text-center pb-2">
          <div className="mx-auto w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center mb-2">
            <Sparkles className="h-6 w-6 text-primary" />
          </div>
          <CardTitle className="text-lg font-bold">AI Study Analyst (Pribadi & Terkontrol)</CardTitle>
          <CardDescription className="max-w-md mx-auto text-xs leading-relaxed text-muted-foreground">
            Dapatkan wawasan mendalam mengenai tren konsistensi, jam produktif, dan rekomendasi alokasi waktu Pomodoro untuk jadwal belajar Anda.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 max-w-lg mx-auto py-2">
          <div className="p-3.5 rounded-lg border bg-muted/30 text-xs space-y-2">
            <div className="font-semibold flex items-center gap-2 text-foreground">
              <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              Privasi & Keamanan Data Terjamin:
            </div>
            <ul className="list-disc list-inside space-y-1 text-muted-foreground pl-1">
              <li>Data Anda tidak terlihat oleh teman, PJ, atau Admin kelas.</li>
              <li>Hanya ringkasan angka durasi dan target (tanpa nama/email) yang dikirim ke model.</li>
              <li>Catatan pribadi tidak pernah dikirim kecuali Anda mencentang izin analisis catatan.</li>
              <li>Riwayat chat tersimpan aman di akun Anda dan hanya dapat dibaca oleh Anda sendiri.</li>
            </ul>
          </div>
          <div className="text-center">
            <Button
              onClick={handleEnableConsent}
              disabled={isConsentUpdating}
              className="w-full sm:w-auto"
            >
              {isConsentUpdating ? "Memproses..." : "Aktifkan AI Study Analyst"}
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  const samplePrompts = SAMPLE_PROMPTS_COACH;

  return (
    <>
      <Card className="border shadow-xs flex flex-col h-[620px]">
        <CardHeader className="p-4 pb-3 border-b flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 bg-primary/10 text-primary">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <div className="text-sm font-semibold flex flex-wrap items-center gap-2">
                <span>AI Study Analyst</span>
                <Badge
                  variant="outline"
                  className="text-[10px] px-1.5 py-0 h-4 border-emerald-500 text-emerald-600 dark:text-emerald-400"
                >
                  Aktif
                </Badge>
                {quota.isUnlimited && (
                  <Badge
                    variant="secondary"
                    className="text-[10px] px-1.5 py-0 h-4 gap-1 bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30"
                  >
                    <InfinityIcon className="h-3 w-3" />
                    Unlimited Admin
                  </Badge>
                )}
              </div>
              <div className="text-[11px] text-muted-foreground">
                {quota.isUnlimited
                  ? "Tanpa batas pesan harian • Tersimpan di akun"
                  : `Sisa ${quota.remaining ?? 15}/${quota.limit ?? 15} pesan hari ini • Tersimpan di akun`}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {/* Tombol Memori Jangka Panjang Lintas Chat */}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsMemoryOpen(true)}
              className="h-8 text-xs gap-1.5"
              title="Lihat, edit, atau perbarui memori pribadi AI"
            >
              <Brain className="h-3.5 w-3.5 text-primary" />
              <span>Memori AI</span>
              {hasAiMemoryContent(userMemory) && (
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    memoryEnabled ? "bg-emerald-500" : "bg-muted-foreground"
                  }`}
                />
              )}
            </Button>

            {currentMessages.length > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={isResetting || isLoading}
                onClick={handleClearHistory}
                className="h-8 text-xs text-muted-foreground hover:text-foreground"
                title="Hapus riwayat obrolan dari database"
              >
                <RotateCcw className="h-3.5 w-3.5 mr-1" />
                Reset
              </Button>
            )}
          </div>
        </CardHeader>

        {/* Messages area */}
        <CardContent
          ref={messagesContainerRef}
          onScroll={handleContainerScroll}
          className="flex-1 overflow-y-auto p-4 space-y-4"
        >
          {currentMessages.length === 0 ? (
            <div className="h-full flex flex-col justify-center items-center text-center p-4">
              <div className="w-12 h-12 rounded-full flex items-center justify-center mb-3 bg-primary/10 text-primary">
                <Sparkles className="h-6 w-6" />
              </div>
              <h4 className="text-sm font-semibold mb-1">
                Halo! Ada yang ingin dianalisis hari ini?
              </h4>
              <p className="text-xs text-muted-foreground max-w-md mb-4">
                Saya siap membantu meninjau tren konsistensi belajar, mengevaluasi target mingguan, atau menyusun rekomendasi alokasi sesi Pomodoro untuk tugas Anda.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 w-full max-w-lg text-left">
                {samplePrompts.map((prompt, i) => (
                  <button
                    key={i}
                    onClick={() => handleSendMessage(prompt)}
                    className="p-2.5 rounded-lg border bg-muted/20 hover:bg-muted/50 text-xs transition-colors text-foreground flex items-start gap-2 group cursor-pointer"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-primary shrink-0 mt-0.5 group-hover:scale-110 transition-transform" />
                    <span>{prompt}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            currentMessages.map((m, index) => {
              const isEditingThis = m.role === "user" && editingMessageId === m.id;
              const canRetry =
                m.role === "assistant" &&
                Boolean(m.content) &&
                index > 0 &&
                currentMessages[index - 1]?.role === "user";

              return (
                <div
                  key={m.id}
                  className={`group flex gap-3 ${m.role === "user" ? "justify-end" : "justify-start"}`}
                >
                  {m.role === "assistant" && (
                    <div className="w-7 h-7 rounded-full flex items-center justify-center shrink-0 mt-0.5 bg-primary/10 text-primary">
                      <Bot className="h-4 w-4" />
                    </div>
                  )}

                  {isEditingThis ? (
                    <div className="w-full max-w-[85%] sm:max-w-[78%] rounded-2xl border bg-background p-3 space-y-2 shadow-xs">
                      <Textarea
                        value={editingText}
                        onChange={(e) => setEditingText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && !e.shiftKey) {
                            e.preventDefault();
                            handleSubmitEdit();
                          } else if (e.key === "Escape") {
                            handleCancelEdit();
                          }
                        }}
                        rows={2}
                        className="text-xs min-h-[56px] max-h-36 resize-y"
                        autoFocus
                      />
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] text-muted-foreground">
                          Pesan setelah titik ini akan dibuat ulang
                        </span>
                        <div className="flex items-center gap-1.5">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={handleCancelEdit}
                            className="h-7 px-2.5 text-[11px] gap-1"
                          >
                            <X className="h-3 w-3" />
                            Batal
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            disabled={!editingText.trim() || isLoading}
                            onClick={handleSubmitEdit}
                            className="h-7 px-2.5 text-[11px] gap-1"
                          >
                            <Check className="h-3 w-3" />
                            Simpan & Kirim
                          </Button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div
                      className={`max-w-[85%] sm:max-w-[78%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                        m.role === "user"
                          ? "bg-primary text-primary-foreground rounded-br-xs whitespace-pre-wrap break-words"
                          : "bg-muted/50 border rounded-bl-xs text-foreground"
                      }`}
                    >
                      {m.content ? (
                        m.role === "assistant" ? (
                          <SafeMarkdown
                            content={m.content}
                            className="text-xs text-foreground space-y-1.5"
                          />
                        ) : (
                          m.content
                        )
                      ) : (
                        <span className="flex items-center gap-1.5 text-muted-foreground animate-pulse">
                          <Sparkles className="h-3 w-3 animate-spin" />
                          Sedang menganalisis data riwayat belajar...
                        </span>
                      )}

                      <div
                        className={`mt-1.5 flex items-center gap-2 ${
                          m.role === "user"
                            ? "justify-end text-primary-foreground/75"
                            : "justify-between text-muted-foreground"
                        }`}
                      >
                        {m.role === "user" ? (
                          <>
                            <button
                              type="button"
                              disabled={isLoading}
                              onClick={() => handleStartEdit(m)}
                              className="inline-flex items-center gap-1 text-[10px] opacity-80 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 hover:underline disabled:opacity-40 cursor-pointer transition-opacity"
                              title="Edit pesan dan buat ulang jawaban"
                            >
                              <Pencil className="h-2.5 w-2.5" />
                              Edit
                            </button>
                            <span className="text-[9px]">{m.timestamp}</span>
                          </>
                        ) : (
                          <>
                            {canRetry ? (
                              <button
                                type="button"
                                disabled={isLoading}
                                onClick={() => handleRetryAnswer(m.id)}
                                className="inline-flex items-center gap-1 text-[10px] text-muted-foreground hover:text-foreground disabled:opacity-40 cursor-pointer transition-colors"
                                title="Minta AI menjawab ulang (Retry)"
                              >
                                <RefreshCw className="h-3 w-3" />
                                Coba lagi
                              </button>
                            ) : (
                              <span />
                            )}
                            <span className="text-[9px]">{m.timestamp}</span>
                          </>
                        )}
                      </div>
                    </div>
                  )}

                  {m.role === "user" && (
                    <div className="w-7 h-7 rounded-full bg-primary flex items-center justify-center shrink-0 mt-0.5 text-primary-foreground">
                      <User className="h-4 w-4" />
                    </div>
                  )}
                </div>
              );
            })
          )}
        </CardContent>

        {/* Input area */}
        <CardFooter className="p-3 border-t bg-card/80 flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2 w-full text-[11px] text-muted-foreground px-1">
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-1.5 cursor-pointer hover:text-foreground transition-colors">
                <input
                  type="checkbox"
                  checked={includeNotes}
                  onChange={(e) => setIncludeNotes(e.target.checked)}
                  className="rounded border-input text-primary focus:ring-primary h-3.5 w-3.5"
                />
                <span>Sertakan catatan &amp; Knowledge Space</span>
              </label>
              <label
                className={`flex items-center gap-1.5 cursor-pointer transition-colors ${
                  socraticMode ? "text-primary font-medium" : "hover:text-foreground"
                }`}
              >
                <input
                  type="checkbox"
                  checked={socraticMode}
                  onChange={(e) => setSocraticMode(e.target.checked)}
                  className="rounded border-input text-primary focus:ring-primary h-3.5 w-3.5"
                />
                <span>Mode Socratic (Bimbingan Bertahap)</span>
              </label>
            </div>
            <span className="text-[10px]">Shift + Enter untuk baris baru</span>
          </div>

          <div className="flex items-center gap-2 w-full">
            <Textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Tanyakan pola belajar, tren konsistensi, atau saran waktu Pomodoro..."
              disabled={isLoading}
              className="min-h-[44px] max-h-24 resize-none text-xs py-2 px-3"
              rows={1}
            />
            <Button
              onClick={() => handleSendMessage()}
              disabled={!input.trim() || isLoading}
              size="sm"
              className="h-10 px-3.5 shrink-0"
            >
              <Send className="h-4 w-4" />
            </Button>
          </div>
        </CardFooter>
      </Card>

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
