"use client";

import * as React from "react";
import Link from "next/link";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { GlossaryTermDto } from "@/types/glossary";
import {
  FSRS_RATING_LABELS,
  FsrsRating,
  KnowledgeMasterySummary,
  previewFsrsIntervals,
} from "@/lib/glossary/fsrs";
import {
  getDueGlossaryReviewQueueAction,
  reviewGlossaryTermFsrsAction,
} from "@/actions/glossary";
import {
  Brain,
  CheckCircle2,
  Eye,
  FileText,
  Filter,
  Loader2,
  Play,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";

export interface ActiveRecallCourseOption {
  id: string;
  name: string;
  code?: string | null;
}

interface FsrsActiveRecallModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  dueTerms?: GlossaryTermDto[];
  courses?: ActiveRecallCourseOption[];
  initialCourseId?: string;
  initialDocumentId?: string;
  initialDocumentTitle?: string;
  startInSetup?: boolean;
  onCompleted?: () => void;
}

const RATING_STYLES: Record<FsrsRating, string> = {
  1: "border-red-500/40 bg-red-500/10 hover:bg-red-500/20 text-red-700 dark:text-red-300",
  2: "border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300",
  3: "border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300",
  4: "border-sky-500/40 bg-sky-500/10 hover:bg-sky-500/20 text-sky-700 dark:text-sky-300",
};

export function FsrsActiveRecallModal({
  open,
  onOpenChange,
  dueTerms,
  courses = [],
  initialCourseId = "all",
  initialDocumentId = "all",
  initialDocumentTitle,
  startInSetup = false,
  onCompleted,
}: FsrsActiveRecallModalProps) {
  const [stage, setStage] = React.useState<"setup" | "review">(
    startInSetup ? "setup" : "review"
  );
  const [selectedCourseId, setSelectedCourseId] = React.useState<string>(initialCourseId);
  const [selectedDocumentId, setSelectedDocumentId] = React.useState<string>(initialDocumentId);
  const [practiceAll, setPracticeAll] = React.useState<boolean>(false);

  const [availableDocs, setAvailableDocs] = React.useState<
    { id: string; title: string; type?: string; cardCount: number }[]
  >([]);
  const [mastery, setMastery] = React.useState<KnowledgeMasterySummary | null>(null);
  const [totalInScope, setTotalInScope] = React.useState<number>(0);
  const [loadingQueue, setLoadingQueue] = React.useState<boolean>(false);

  const [queue, setQueue] = React.useState<GlossaryTermDto[]>(dueTerms ?? []);
  const [index, setIndex] = React.useState(0);
  const [revealed, setRevealed] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [reviewedCount, setReviewedCount] = React.useState(0);

  const fetchScopedQueue = React.useCallback(
    async (opts: { courseId: string; documentId: string; practiceAll: boolean }) => {
      setLoadingQueue(true);
      try {
        const res = await getDueGlossaryReviewQueueAction({
          limit: 30,
          courseId: opts.courseId === "all" ? undefined : opts.courseId,
          documentId: opts.documentId === "all" ? undefined : opts.documentId,
          practiceAll: opts.practiceAll,
        });
        setQueue(res.dueTerms);
        setMastery(res.mastery);
        setTotalInScope(res.totalInScope);
        setAvailableDocs(res.availableDocuments);
        setIndex(0);
        setRevealed(false);
      } catch {
        toast.error("Gagal memuat antrean Active Recall.");
      } finally {
        setLoadingQueue(false);
      }
    },
    []
  );

  React.useEffect(() => {
    if (!open) return;
    setSelectedCourseId(initialCourseId);
    setSelectedDocumentId(initialDocumentId);
    setPracticeAll(false);
    setReviewedCount(0);
    setIndex(0);
    setRevealed(false);

    if (startInSetup || !dueTerms) {
      setStage(startInSetup ? "setup" : "review");
      void fetchScopedQueue({
        courseId: initialCourseId,
        documentId: initialDocumentId,
        practiceAll: false,
      });
    } else {
      setStage("review");
      setQueue(dueTerms);
      setTotalInScope(dueTerms.length);
    }
  }, [open, initialCourseId, initialDocumentId, startInSetup, dueTerms, fetchScopedQueue]);

  // Refetch live preview saat scope diubah di layar Setup
  React.useEffect(() => {
    if (!open || stage !== "setup") return;
    void fetchScopedQueue({
      courseId: selectedCourseId,
      documentId: selectedDocumentId,
      practiceAll,
    });
  }, [open, stage, selectedCourseId, selectedDocumentId, practiceAll, fetchScopedQueue]);

  const currentCard = queue[index] ?? null;
  const intervals = React.useMemo(
    () => (currentCard ? previewFsrsIntervals(currentCard) : null),
    [currentCard]
  );

  const handleGrade = React.useCallback(
    async (rating: FsrsRating) => {
      if (!currentCard || submitting) return;
      setSubmitting(true);
      try {
        const res = await reviewGlossaryTermFsrsAction({
          termId: currentCard.id,
          rating,
        });
        if (!res.success) {
          toast.error(res.error || "Gagal menyimpan hasil recall.");
          return;
        }

        setReviewedCount((prev) => prev + 1);
        setRevealed(false);

        if (rating === 1 && res.data) {
          setQueue((prev) => [...prev, res.data!]);
        }
        setIndex((prev) => prev + 1);
      } catch {
        toast.error("Gagal menghubungi server saat menyimpan jadwal FSRS.");
      } finally {
        setSubmitting(false);
      }
    },
    [currentCard, submitting]
  );

  // Keyboard shortcuts (Space = reveal, 1..4 = grade)
  React.useEffect(() => {
    if (!open || stage !== "review" || !currentCard) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (!revealed && e.code === "Space") {
        e.preventDefault();
        setRevealed(true);
      } else if (revealed && ["1", "2", "3", "4"].includes(e.key)) {
        e.preventDefault();
        void handleGrade(Number(e.key) as FsrsRating);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, stage, currentCard, revealed, handleGrade]);

  const isSessionFinished = stage === "review" && !loadingQueue && !currentCard;

  const selectedCourseLabel =
    selectedCourseId === "all"
      ? "Semua Mata Kuliah"
      : courses.find((c) => c.id === selectedCourseId)?.name || "Mata Kuliah Terpilih";

  const selectedDocLabel =
    selectedDocumentId === "all"
      ? "Semua Catatan & Konsep"
      : availableDocs.find((d) => d.id === selectedDocumentId)?.title ||
        initialDocumentTitle ||
        "Dokumen Terpilih";

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next && reviewedCount > 0) {
          onCompleted?.();
        }
      }}
    >
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <div className="flex items-center justify-between gap-2 pr-6">
            <DialogTitle className="flex items-center gap-2 text-base">
              <Brain className="h-4 w-4 text-primary" />
              Active Recall (FSRS)
            </DialogTitle>
            {stage === "review" && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setStage("setup")}
                className="h-7 gap-1 text-[11px] text-muted-foreground hover:text-foreground"
              >
                <SlidersHorizontal className="h-3 w-3" />
                Pilih Scope
              </Button>
            )}
          </div>
          <DialogDescription className="text-xs">
            {stage === "setup"
              ? "Pilih mata kuliah atau catatan tertentu yang ingin Anda latih dengan penjadwalan FSRS."
              : "Uji ingatan aktif terlebih dahulu (Space = buka jawaban, tombol 1–4 = nilai FSRS)."}
          </DialogDescription>
        </DialogHeader>

        {stage === "setup" ? (
          <div className="space-y-4">
            <div className="space-y-3 rounded-xl border bg-muted/20 p-4 text-xs">
              <div className="flex items-center gap-1.5 font-semibold text-foreground">
                <Filter className="h-3.5 w-3.5 text-primary" />
                Ruang Lingkup Latihan
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-muted-foreground">
                    Mata Kuliah
                  </label>
                  <Select
                    value={selectedCourseId}
                    onValueChange={(v) => setSelectedCourseId(v || "all")}
                  >
                    <SelectTrigger className="h-9 text-xs bg-background">
                      <SelectValue>{selectedCourseLabel}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all" className="text-xs">
                        Semua Mata Kuliah
                      </SelectItem>
                      {courses.map((c) => (
                        <SelectItem key={c.id} value={c.id} className="text-xs">
                          {c.code ? `${c.code} — ${c.name}` : c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-muted-foreground">
                    Catatan / Konsep
                  </label>
                  <Select
                    value={selectedDocumentId}
                    onValueChange={(v) => setSelectedDocumentId(v || "all")}
                  >
                    <SelectTrigger className="h-9 text-xs bg-background">
                      <SelectValue>{selectedDocLabel}</SelectValue>
                    </SelectTrigger>
                    <SelectContent className="max-h-64">
                      <SelectItem value="all" className="text-xs">
                        Semua Catatan &amp; Konsep
                      </SelectItem>
                      {initialDocumentId !== "all" &&
                        !availableDocs.some((d) => d.id === initialDocumentId) && (
                          <SelectItem value={initialDocumentId} className="text-xs">
                            {initialDocumentTitle || "Dokumen Ini"}
                          </SelectItem>
                        )}
                      {availableDocs.map((d) => (
                        <SelectItem key={d.id} value={d.id} className="text-xs">
                          {d.title}{" "}
                          {d.cardCount > 0
                            ? `(${d.cardCount} kartu)`
                            : `· ${d.type === "CONCEPT" ? "Konsep" : "Catatan"} (belum ada kartu)`}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <label className="flex items-center gap-2 pt-1 cursor-pointer text-[11px] text-muted-foreground hover:text-foreground">
                <input
                  type="checkbox"
                  checked={practiceAll}
                  onChange={(e) => setPracticeAll(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-input text-primary"
                />
                <span>
                  Mode Latihan Bebas / Pra-Ujian (sertakan semua kartu di scope meski belum jatuh
                  tempo)
                </span>
              </label>
            </div>

            {/* Ringkasan Scope */}
            <div className="flex items-center justify-between rounded-xl border bg-card p-3.5 text-xs">
              {loadingQueue ? (
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Menghitung kartu pada scope...
                </div>
              ) : (
                <div className="space-y-0.5">
                  <p className="font-semibold text-foreground">
                    {queue.length} kartu siap dilatih{" "}
                    <span className="font-normal text-muted-foreground">
                      (dari {totalInScope} kartu di scope ini)
                    </span>
                  </p>
                  {mastery && (
                    <p className="text-[11px] text-muted-foreground">
                      Retensi rata-rata: <strong>{mastery.avgRetrievabilityPercent}%</strong> ·
                      Dikuasai stabil: <strong>{mastery.masteredCount}/{mastery.totalCards}</strong>
                    </p>
                  )}
                </div>
              )}

              <Button
                type="button"
                size="sm"
                disabled={loadingQueue || queue.length === 0}
                onClick={() => {
                  setIndex(0);
                  setRevealed(false);
                  setStage("review");
                }}
                className="gap-1.5 text-xs shrink-0"
              >
                <Play className="h-3.5 w-3.5" />
                Mulai Sesi
              </Button>
            </div>

            {!loadingQueue && queue.length === 0 && totalInScope > 0 && !practiceAll && (
              <p className="text-[11px] text-center text-muted-foreground">
                Semua {totalInScope} kartu di scope ini belum jatuh tempo. Centang{" "}
                <strong>Mode Latihan Bebas</strong> di atas bila ingin tetap berlatih sekarang.
              </p>
            )}

            {!loadingQueue && selectedDocumentId !== "all" && totalInScope === 0 && (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/8 p-3.5 text-xs space-y-2.5">
                <p className="text-foreground leading-relaxed">
                  Dokumen ini belum memiliki kartu FSRS tersimpan. Kamu bisa langsung{" "}
                  <strong>uji instan (cloze)</strong> atau <strong>ekstrak kartu otomatis dengan AI</strong>{" "}
                  dari isi dokumen ini.
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={`/app/knowledge/${selectedDocumentId}?recall=1`}
                    onClick={() => onOpenChange(false)}
                  >
                    <Button type="button" size="sm" className="h-8 gap-1.5 text-xs">
                      <Sparkles className="h-3.5 w-3.5" />
                      Uji Instan / Ekstrak Kartu AI →
                    </Button>
                  </Link>
                </div>
              </div>
            )}
          </div>
        ) : loadingQueue ? (
          <div className="py-12 flex flex-col items-center justify-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
            Memuat kartu Active Recall...
          </div>
        ) : isSessionFinished ? (
          <div className="py-8 text-center space-y-4">
            <div className="mx-auto h-12 w-12 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <div className="space-y-1">
              <h3 className="text-base font-semibold">
                {reviewedCount > 0 ? "Sesi Active Recall Selesai" : "Belum Ada Kartu Siap Dilatih"}
              </h3>
              <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                {reviewedCount > 0
                  ? `Anda telah meninjau ${reviewedCount} kartu pada sesi ini. Jadwal FSRS berikutnya sudah diperbarui.`
                  : "Coba ubah scope mata kuliah/catatan atau aktifkan Mode Latihan Bebas."}
              </p>
            </div>
            <div className="flex items-center justify-center gap-2">
              <Button type="button" size="sm" variant="outline" onClick={() => setStage("setup")}>
                Pilih Scope Lain
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  onOpenChange(false);
                  if (reviewedCount > 0) onCompleted?.();
                }}
              >
                Selesai
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Progress Header */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>
                  Kartu {Math.min(index + 1, queue.length)} dari {queue.length}
                </span>
                <Badge variant="outline" className="text-[10px] font-mono">
                  {currentCard.fsrsState} · Reps {currentCard.fsrsReps}
                </Badge>
              </div>
              <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                <div
                  className="h-full bg-primary transition-all duration-300"
                  style={{
                    width: `${Math.min(100, Math.round(((index + (revealed ? 0.5 : 0)) / Math.max(1, queue.length)) * 100))}%`,
                  }}
                />
              </div>
            </div>

            {/* Prompt Card */}
            <div className="rounded-xl border bg-muted/20 p-5 space-y-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {currentCard.course && (
                  <Badge variant="secondary" className="text-[10px]">
                    {currentCard.course.code || currentCard.course.name}
                  </Badge>
                )}
                {currentCard.tags.slice(0, 3).map((tag) => (
                  <Badge key={tag} variant="outline" className="text-[10px]">
                    #{tag}
                  </Badge>
                ))}
              </div>

              <h3 className="text-xl font-bold tracking-tight text-foreground">
                {currentCard.term}
              </h3>

              {!revealed ? (
                <div className="pt-4 space-y-3 border-t border-dashed">
                  <p className="text-xs text-muted-foreground italic">
                    Coba jelaskan ulang definisi, contoh, atau kaitannya di kepala Anda dulu sebelum
                    membuka jawaban.
                  </p>
                  <Button
                    type="button"
                    className="w-full gap-2"
                    onClick={() => setRevealed(true)}
                  >
                    <Eye className="h-4 w-4" />
                    Tampilkan Jawaban (Space)
                  </Button>
                </div>
              ) : (
                <div className="pt-4 space-y-3 border-t">
                  {currentCard.shortDefinition && (
                    <p className="text-sm font-medium text-foreground leading-relaxed">
                      {currentCard.shortDefinition}
                    </p>
                  )}
                  <div className="text-xs text-muted-foreground whitespace-pre-wrap max-h-48 overflow-y-auto rounded-lg bg-background/80 border p-3 leading-relaxed">
                    {currentCard.body}
                  </div>

                  {currentCard.linkedDocuments && currentCard.linkedDocuments.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <span className="text-[10px] text-muted-foreground flex items-center gap-1">
                        <FileText className="h-3 w-3" /> Catatan terkait:
                      </span>
                      {currentCard.linkedDocuments.map((doc) => (
                        <Link
                          key={doc.id}
                          href={`/app/knowledge/${doc.id}`}
                          className="text-[11px] underline underline-offset-2 text-primary hover:opacity-80"
                        >
                          {doc.title}
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {revealed && intervals && (
              <div className="space-y-2">
                <p className="text-[11px] text-center text-muted-foreground flex items-center justify-center gap-1">
                  <Sparkles className="h-3 w-3 text-primary" />
                  Seberapa akurat ingatan Anda barusan? (Shortcut: 1–4)
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {([1, 2, 3, 4] as FsrsRating[]).map((rating) => {
                    const meta = FSRS_RATING_LABELS[rating];
                    return (
                      <button
                        key={rating}
                        type="button"
                        disabled={submitting}
                        onClick={() => handleGrade(rating)}
                        className={`rounded-lg border p-2.5 text-left transition-colors cursor-pointer disabled:opacity-50 ${RATING_STYLES[rating]}`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold">
                            {rating}. {meta.label}
                          </span>
                          {submitting && <Loader2 className="h-3 w-3 animate-spin" />}
                        </div>
                        <div className="text-[10px] font-mono opacity-85 mt-0.5">
                          {intervals[rating]}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
