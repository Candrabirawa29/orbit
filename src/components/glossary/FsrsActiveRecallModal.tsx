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
import { GlossaryTermDto } from "@/types/glossary";
import {
  FSRS_RATING_LABELS,
  FsrsRating,
  previewFsrsIntervals,
} from "@/lib/glossary/fsrs";
import { reviewGlossaryTermFsrsAction } from "@/actions/glossary";
import { Brain, CheckCircle2, Eye, FileText, Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";

interface FsrsActiveRecallModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  dueTerms: GlossaryTermDto[];
  onCompleted: () => void;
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
  onCompleted,
}: FsrsActiveRecallModalProps) {
  const [queue, setQueue] = React.useState<GlossaryTermDto[]>(dueTerms);
  const [index, setIndex] = React.useState(0);
  const [revealed, setRevealed] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [reviewedCount, setReviewedCount] = React.useState(0);

  React.useEffect(() => {
    if (open) {
      setQueue(dueTerms);
      setIndex(0);
      setRevealed(false);
      setReviewedCount(0);
    }
  }, [open, dueTerms]);

  const currentCard = queue[index] ?? null;
  const intervals = React.useMemo(
    () => (currentCard ? previewFsrsIntervals(currentCard) : null),
    [currentCard]
  );

  const handleGrade = async (rating: FsrsRating) => {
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

      // Jika user menekan Again (1), taruh kembali kartu di akhir antrean sesi ini agar diulang aktif
      if (rating === 1 && res.data) {
        setQueue((prev) => [...prev, res.data!]);
      }
      setIndex((prev) => prev + 1);
    } catch {
      toast.error("Gagal menghubungi server saat menyimpan jadwal FSRS.");
    } finally {
      setSubmitting(false);
    }
  };

  const isSessionFinished = !currentCard;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next && reviewedCount > 0) {
          onCompleted();
        }
      }}
    >
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <Brain className="h-4 w-4 text-primary" />
            Sesi Active Recall (FSRS)
          </DialogTitle>
          <DialogDescription className="text-xs">
            Uji ingatan aktif terlebih dahulu sebelum membuka definisi. Penjadwalan ulang otomatis
            menyesuaikan stabilitas memori Anda.
          </DialogDescription>
        </DialogHeader>

        {isSessionFinished ? (
          <div className="py-8 text-center space-y-4">
            <div className="mx-auto h-12 w-12 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <div className="space-y-1">
              <h3 className="text-base font-semibold">Sesi Active Recall Selesai</h3>
              <p className="text-xs text-muted-foreground">
                Anda telah meninjau <strong>{reviewedCount}</strong> kartu pada sesi ini. Jadwal
                tinjauan berikutnya sudah diperbarui dengan FSRS.
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              onClick={() => {
                onOpenChange(false);
                onCompleted();
              }}
            >
              Tutup &amp; Perbarui Penguasaan
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>
                Kartu {Math.min(index + 1, queue.length)} dari {queue.length}
              </span>
              <Badge variant="outline" className="text-[10px] font-mono">
                {currentCard.fsrsState} · Reps {currentCard.fsrsReps}
              </Badge>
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
                    Tampilkan Jawaban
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
                  Seberapa akurat ingatan Anda barusan?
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
                          <span className="text-xs font-semibold">{meta.label}</span>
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
