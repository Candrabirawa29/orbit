"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Brain,
  Check,
  CheckCircle2,
  Eye,
  Loader2,
  Plus,
  RotateCcw,
  Sparkles,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { createGlossaryTerm } from "@/actions/glossary";
import { extractRecallCardsFromNoteAction } from "@/actions/knowledge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  extractInstantRecallItemsFromDoc,
  type ExtractedRecallCardDraft,
  type InstantNoteRecallItem,
} from "@/lib/knowledge/note-recall";
import { extractPlainTextFromProseMirror } from "@/lib/knowledge/knowledge-logic";
import type { GlossaryTermDto } from "@/types/glossary";

interface NoteActiveRecallModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialTab?: "instant" | "ai";
  documentTitle: string;
  documentContent: unknown;
  courseId?: string | null;
  existingLinkedTerms: { id: string; term: string; shortDefinition: string | null }[];
  ensureDocumentId: () => Promise<string | null>;
  onCardsCreated: (created: GlossaryTermDto[]) => void;
}

const CUE_TYPE_LABEL: Record<InstantNoteRecallItem["cueType"], string> = {
  heading: "Sub-bab",
  definition: "Konsep",
  paragraph: "Poin Catatan",
};

interface SelectableAiCard extends ExtractedRecallCardDraft {
  selected: boolean;
}

export function NoteActiveRecallModal({
  open,
  onOpenChange,
  initialTab = "instant",
  documentTitle,
  documentContent,
  courseId,
  existingLinkedTerms,
  ensureDocumentId,
  onCardsCreated,
}: NoteActiveRecallModalProps) {
  const [activeTab, setActiveTab] = useState<"instant" | "ai">(initialTab);

  // Instant Recall state
  const allInstantItems = useMemo(
    () => extractInstantRecallItemsFromDoc(documentContent, documentTitle),
    [documentContent, documentTitle]
  );
  const [instantQueue, setInstantQueue] = useState<InstantNoteRecallItem[]>([]);
  const [instantIdx, setInstantIdx] = useState(0);
  const [isRevealed, setIsRevealed] = useState(false);
  const [knownIds, setKnownIds] = useState<string[]>([]);
  const [missedIds, setMissedIds] = useState<string[]>([]);
  const [savingInstantId, setSavingInstantId] = useState<string | null>(null);
  const [savedInstantIds, setSavedInstantIds] = useState<Record<string, boolean>>({});

  // AI Extract state
  const [extracting, setExtracting] = useState(false);
  const [extractError, setExtractError] = useState<string | null>(null);
  const [aiCards, setAiCards] = useState<SelectableAiCard[]>([]);
  const [savingAiCards, setSavingAiCards] = useState(false);

  useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
      setInstantQueue(allInstantItems);
      setInstantIdx(0);
      setIsRevealed(false);
      setKnownIds([]);
      setMissedIds([]);
      setSavedInstantIds({});
      setExtractError(null);
    }
  }, [open, initialTab, allInstantItems]);

  const currentInstant = instantQueue[instantIdx] ?? null;
  const instantFinished =
    instantQueue.length > 0 && instantIdx >= instantQueue.length;

  const handleMarkInstant = useCallback(
    (remembered: boolean) => {
      if (!currentInstant) return;
      if (remembered) {
        setKnownIds((prev) =>
          prev.includes(currentInstant.id) ? prev : [...prev, currentInstant.id]
        );
      } else {
        setMissedIds((prev) =>
          prev.includes(currentInstant.id) ? prev : [...prev, currentInstant.id]
        );
      }
      setInstantIdx((prev) => prev + 1);
      setIsRevealed(false);
    },
    [currentInstant]
  );

  // Keyboard shortcuts for Instant Recall (Space = reveal, 1 = Perlu Ulang, 2 = Sudah Paham)
  useEffect(() => {
    if (!open || activeTab !== "instant" || !currentInstant) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (!isRevealed && (e.code === "Space" || e.key === "Enter")) {
        e.preventDefault();
        setIsRevealed(true);
      } else if (isRevealed) {
        if (e.key === "1") {
          e.preventDefault();
          handleMarkInstant(false);
        } else if (e.key === "2") {
          e.preventDefault();
          handleMarkInstant(true);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, activeTab, currentInstant, isRevealed, handleMarkInstant]);

  const handleSaveInstantCardToFsrs = async (item: InstantNoteRecallItem) => {
    setSavingInstantId(item.id);
    try {
      const docId = await ensureDocumentId();
      if (!docId) {
        toast.error("Gagal menyimpan draft catatan terlebih dahulu.");
        return;
      }

      const res = await createGlossaryTerm({
        term: item.prompt.slice(0, 120),
        shortDefinition: item.summary.slice(0, 300),
        body: item.answer.slice(0, 19000),
        courseId: courseId || null,
        documentId: docId,
        source: `Catatan: ${documentTitle || "Tanpa Judul"}`.slice(0, 120),
        tags: [],
      });

      if (res.success && res.data) {
        setSavedInstantIds((prev) => ({ ...prev, [item.id]: true }));
        onCardsCreated([res.data]);
        toast.success(`"${item.prompt.slice(0, 40)}" disimpan ke jadwal FSRS.`);
      } else {
        toast.error(res.error || "Kartu mungkin sudah ada atau gagal disimpan.");
      }
    } catch {
      toast.error("Terjadi kesalahan saat menyimpan kartu ke FSRS.");
    } finally {
      setSavingInstantId(null);
    }
  };

  const handleRunAiExtract = async () => {
    const plainText = extractPlainTextFromProseMirror(documentContent);
    if (plainText.trim().length < 30) {
      setExtractError(
        "Catatan masih terlalu singkat (minimal 30 karakter) untuk diekstrak dengan AI."
      );
      return;
    }

    setExtracting(true);
    setExtractError(null);
    try {
      const res = await extractRecallCardsFromNoteAction({
        title: documentTitle || "Catatan Belajar",
        plainText,
        existingTerms: existingLinkedTerms.map((t) => t.term),
        maxCards: 5,
      });

      if (!res.success || !res.cards) {
        setExtractError(res.error || "Gagal mengekstrak kartu dari catatan.");
        return;
      }

      setAiCards(res.cards.map((c) => ({ ...c, selected: true })));
    } catch {
      setExtractError("Gagal menghubungi layanan AI.");
    } finally {
      setExtracting(false);
    }
  };

  const handleSaveSelectedAiCards = async () => {
    const selectedCards = aiCards.filter((c) => c.selected && c.term.trim() && c.body.trim());
    if (selectedCards.length === 0) {
      toast.error("Pilih minimal 1 kartu untuk disimpan ke FSRS.");
      return;
    }

    setSavingAiCards(true);
    try {
      const docId = await ensureDocumentId();
      if (!docId) {
        toast.error("Gagal menyimpan draft catatan terlebih dahulu.");
        return;
      }

      const created: GlossaryTermDto[] = [];
      let skipped = 0;

      for (const card of selectedCards) {
        const res = await createGlossaryTerm({
          term: card.term.trim().slice(0, 120),
          shortDefinition: card.shortDefinition.trim().slice(0, 300) || null,
          body: card.body.trim().slice(0, 19000),
          courseId: courseId || null,
          documentId: docId,
          source: `Catatan: ${documentTitle || "Tanpa Judul"}`.slice(0, 120),
          tags: card.tags.slice(0, 4),
        });
        if (res.success && res.data) {
          created.push(res.data);
        } else {
          skipped += 1;
        }
      }

      if (created.length > 0) {
        onCardsCreated(created);
        toast.success(
          skipped > 0
            ? `${created.length} kartu disimpan ke FSRS (${skipped} dilewati karena duplikat).`
            : `${created.length} kartu berhasil disimpan ke jadwal FSRS & tertaut ke catatan ini.`
        );
        setAiCards([]);
        onOpenChange(false);
      } else {
        toast.error("Semua kartu yang dipilih sudah ada di Kamus/FSRS Anda.");
      }
    } catch {
      toast.error("Terjadi kesalahan saat menyimpan kartu ke FSRS.");
    } finally {
      setSavingAiCards(false);
    }
  };

  const selectedAiCount = aiCards.filter((c) => c.selected).length;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl max-h-[88vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <Brain className="h-4 w-4 text-primary" />
            <span>Active Recall dari Catatan</span>
          </DialogTitle>
          <DialogDescription className="text-xs">
            Latih langsung isi catatan{" "}
            <strong className="text-foreground">{documentTitle || "Tanpa Judul"}</strong>{" "}
            secara instan tanpa AI, atau ekstrak otomatis jadi kartu FSRS terjadwal.
          </DialogDescription>
        </DialogHeader>

        {/* Segmented Mode Switcher */}
        <div className="inline-flex w-full rounded-xl border border-border bg-muted/40 p-1">
          <button
            type="button"
            onClick={() => setActiveTab("instant")}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition ${
              activeTab === "instant"
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Zap className="h-3.5 w-3.5 text-amber-500" />
            <span>Uji Instan ({allInstantItems.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("ai")}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition ${
              activeTab === "ai"
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Sparkles className="h-3.5 w-3.5 text-indigo-500" />
            <span>AI Ekstrak Kartu FSRS</span>
          </button>
        </div>

        {/* TAB 1: INSTANT RECALL (TANPA AI) */}
        {activeTab === "instant" ? (
          allInstantItems.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-muted/20 px-5 py-10 text-center space-y-2">
              <Zap className="mx-auto h-8 w-8 text-muted-foreground/50" />
              <p className="text-sm font-semibold text-foreground">
                Catatan masih terlalu kosong untuk diuji
              </p>
              <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                Tulis beberapa paragraf, poin dengan format{" "}
                <code className="rounded bg-muted px-1">Konsep: penjelasan</code>, atau
                tambahkan sub-bab Heading (H2/H3) agar otomatis bisa diuji langsung.
              </p>
            </div>
          ) : instantFinished ? (
            <div className="rounded-xl border border-border bg-muted/20 p-6 text-center space-y-4">
              <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-500" />
              <div className="space-y-1">
                <h3 className="text-base font-bold text-foreground">
                  Sesi Uji Ingatan Selesai
                </h3>
                <p className="text-xs text-muted-foreground">
                  Sudah paham{" "}
                  <strong className="text-emerald-600 dark:text-emerald-400">
                    {knownIds.length}
                  </strong>{" "}
                  dari <strong>{instantQueue.length}</strong> bagian
                  {missedIds.length > 0 && (
                    <>
                      {" "}
                      ·{" "}
                      <strong className="text-amber-600 dark:text-amber-400">
                        {missedIds.length} perlu diulang
                      </strong>
                    </>
                  )}
                  .
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2">
                {missedIds.length > 0 && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      const missedSet = new Set(missedIds);
                      const nextQueue = instantQueue.filter((item) =>
                        missedSet.has(item.id)
                      );
                      setInstantQueue(nextQueue);
                      setInstantIdx(0);
                      setIsRevealed(false);
                      setKnownIds([]);
                      setMissedIds([]);
                    }}
                    className="gap-1.5 text-xs"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Ulangi {missedIds.length} yang Belum Paham
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setInstantQueue(allInstantItems);
                    setInstantIdx(0);
                    setIsRevealed(false);
                    setKnownIds([]);
                    setMissedIds([]);
                  }}
                  className="text-xs"
                >
                  Ulangi Semua
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setActiveTab("ai")}
                  className="gap-1.5 text-xs text-primary"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Jadikan Kartu FSRS via AI
                </Button>
              </div>
            </div>
          ) : currentInstant ? (
            <div className="space-y-4">
              {/* Progress */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="rounded-md bg-muted px-2 py-0.5 font-semibold text-foreground">
                      {CUE_TYPE_LABEL[currentInstant.cueType]}
                    </span>
                    <span>
                      Bagian {instantIdx + 1} dari {instantQueue.length}
                    </span>
                  </span>
                  <span className="font-mono tabular-nums">
                    {knownIds.length} paham · {missedIds.length} ulang
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full bg-primary transition-all"
                    style={{
                      width: `${Math.round(((instantIdx + 1) / instantQueue.length) * 100)}%`,
                    }}
                  />
                </div>
              </div>

              {/* Prompt Card */}
              <div className="rounded-xl border border-border bg-card p-5 space-y-3">
                <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  Coba ingat isi bagian ini sebelum membuka jawaban
                </p>
                <h3 className="text-base font-bold text-foreground leading-snug">
                  {currentInstant.prompt}
                </h3>

                {!isRevealed ? (
                  <div className="pt-2">
                    <Button
                      type="button"
                      onClick={() => setIsRevealed(true)}
                      className="w-full gap-2 text-xs font-semibold"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Tampilkan Isi Catatan (Space)
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-3 border-t border-border pt-3">
                    <div className="max-h-56 overflow-y-auto whitespace-pre-wrap rounded-lg bg-muted/40 p-3.5 text-xs leading-relaxed text-foreground">
                      {currentInstant.answer}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={
                          savingInstantId === currentInstant.id ||
                          Boolean(savedInstantIds[currentInstant.id])
                        }
                        onClick={() => void handleSaveInstantCardToFsrs(currentInstant)}
                        className="h-8 gap-1.5 px-2.5 text-[11px] text-primary"
                      >
                        {savingInstantId === currentInstant.id ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : savedInstantIds[currentInstant.id] ? (
                          <Check className="h-3 w-3 text-emerald-600" />
                        ) : (
                          <Plus className="h-3 w-3" />
                        )}
                        <span>
                          {savedInstantIds[currentInstant.id]
                            ? "Tersimpan di FSRS"
                            : "Simpan Bagian Ini ke FSRS"}
                        </span>
                      </Button>

                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => handleMarkInstant(false)}
                          className="h-8 border-amber-500/40 text-xs text-amber-700 hover:bg-amber-500/10 dark:text-amber-300"
                        >
                          Perlu Ulang (1)
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => handleMarkInstant(true)}
                          className="h-8 bg-emerald-600 text-xs text-white hover:bg-emerald-700"
                        >
                          Sudah Paham (2)
                        </Button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : null
        ) : (
          /* TAB 2: AI EXTRACT FSRS CARDS */
          <div className="space-y-4">
            {extractError && (
              <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-xs text-destructive">
                {extractError}
              </div>
            )}

            {aiCards.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border bg-muted/20 px-5 py-8 text-center space-y-3">
                <Sparkles className="mx-auto h-8 w-8 text-indigo-500" />
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-foreground">
                    Ekstrak 3–5 Kartu FSRS Otomatis dari Catatan Ini
                  </p>
                  <p className="text-xs text-muted-foreground max-w-md mx-auto">
                    AI membaca isi catatanmu, menyusun pertanyaan/konsep inti beserta
                    jawabannya, lalu kamu bisa memilih &amp; mengedit kartu mana yang mau
                    dimasukkan ke jadwal FSRS.
                  </p>
                </div>
                <Button
                  type="button"
                  disabled={extracting}
                  onClick={() => void handleRunAiExtract()}
                  className="gap-2 text-xs font-semibold"
                >
                  {extracting ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Menganalisis Catatan...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-3.5 w-3.5" />
                      Ekstrak Kartu dengan AI
                    </>
                  )}
                </Button>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">
                    Centang kartu yang ingin disimpan ({selectedAiCount}/{aiCards.length} dipilih)
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={extracting}
                    onClick={() => void handleRunAiExtract()}
                    className="h-7 gap-1 px-2 text-[11px]"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Buat Ulang
                  </Button>
                </div>

                <div className="space-y-2.5 max-h-[45vh] overflow-y-auto pr-1">
                  {aiCards.map((card, idx) => (
                    <div
                      key={`${card.term}-${idx}`}
                      className={`rounded-xl border p-3 space-y-2 transition ${
                        card.selected
                          ? "border-primary/40 bg-card"
                          : "border-border bg-muted/20 opacity-65"
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <input
                          type="checkbox"
                          checked={card.selected}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setAiCards((prev) =>
                              prev.map((c, i) =>
                                i === idx ? { ...c, selected: checked } : c
                              )
                            );
                          }}
                          className="mt-1 h-4 w-4 rounded border-input accent-primary"
                        />
                        <div className="flex-1 space-y-1.5 min-w-0">
                          <input
                            type="text"
                            value={card.term}
                            onChange={(e) => {
                              const val = e.target.value;
                              setAiCards((prev) =>
                                prev.map((c, i) => (i === idx ? { ...c, term: val } : c))
                              );
                            }}
                            placeholder="Istilah atau pertanyaan pemicu..."
                            className="h-8 w-full rounded-md border border-input bg-background px-2.5 text-xs font-semibold text-foreground focus:border-ring focus:outline-none"
                          />
                          <textarea
                            rows={2}
                            value={card.body}
                            onChange={(e) => {
                              const val = e.target.value;
                              setAiCards((prev) =>
                                prev.map((c, i) => (i === idx ? { ...c, body: val } : c))
                              );
                            }}
                            placeholder="Jawaban / penjelasan kartu..."
                            className="w-full rounded-md border border-input bg-background px-2.5 py-1.5 text-xs text-foreground focus:border-ring focus:outline-none"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex items-center justify-end gap-2 border-t border-border pt-3">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => onOpenChange(false)}
                    disabled={savingAiCards}
                    className="text-xs"
                  >
                    Batal
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={savingAiCards || selectedAiCount === 0}
                    onClick={() => void handleSaveSelectedAiCards()}
                    className="gap-1.5 text-xs font-semibold"
                  >
                    {savingAiCards ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Menyimpan...
                      </>
                    ) : (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        Simpan {selectedAiCount} Kartu ke FSRS
                      </>
                    )}
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
