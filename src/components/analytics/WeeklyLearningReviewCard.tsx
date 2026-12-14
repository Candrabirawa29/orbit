"use client";

import * as React from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { saveWeeklyLearningReviewAction } from "@/actions/analytics";
import { WeeklyLearningReviewDto } from "@/types/analytics";
import { BookOpenCheck, CheckCircle2, Loader2, Save } from "lucide-react";
import { toast } from "sonner";

interface WeeklyLearningReviewCardProps {
  weekStartKey: string;
  initialReview: WeeklyLearningReviewDto | null;
  weeklySnapshot: {
    thisWeekMinutes: number;
    taskCompletionRatePercent: number | null;
    avgRetrievabilityPercent: number;
  };
}

export function WeeklyLearningReviewCard({
  weekStartKey,
  initialReview,
  weeklySnapshot,
}: WeeklyLearningReviewCardProps) {
  const [winsText, setWinsText] = React.useState(initialReview?.winsText ?? "");
  const [blockersText, setBlockersText] = React.useState(initialReview?.blockersText ?? "");
  const [nextWeekFocus, setNextWeekFocus] = React.useState(initialReview?.nextWeekFocus ?? "");
  const [confidenceScore, setConfidenceScore] = React.useState<number>(
    initialReview?.confidenceScore ?? 3
  );
  const [savedAt, setSavedAt] = React.useState<string | null>(initialReview?.updatedAt ?? null);
  const [isSaving, setIsSaving] = React.useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (winsText.trim().length < 5) {
      toast.error("Tuliskan minimal 5 karakter capaian atau hal yang Anda pahami minggu ini.");
      return;
    }

    setIsSaving(true);
    try {
      const res = await saveWeeklyLearningReviewAction({
        weekStartKey,
        winsText,
        blockersText: blockersText || null,
        nextWeekFocus: nextWeekFocus || null,
        confidenceScore,
        snapshot: weeklySnapshot,
      });
      if (!res.success || !res.review) {
        toast.error(res.error || "Gagal menyimpan refleksi mingguan.");
        return;
      }
      setSavedAt(res.review.updatedAt);
      toast.success("Weekly Learning Review tersimpan.");
    } catch {
      toast.error("Gagal menghubungi server.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Card className="border bg-card/95 shadow-xs">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-primary/10 text-primary">
              <BookOpenCheck className="h-4 w-4" />
            </div>
            <div>
              <CardTitle className="text-sm font-semibold">
                Weekly Learning Review &amp; Refleksi ({weekStartKey})
              </CardTitle>
              <CardDescription className="text-xs">
                Evaluasi metakognitif berbasis bukti minggu ini: fokus{" "}
                <strong>{weeklySnapshot.thisWeekMinutes} mnt</strong> · retensi FSRS{" "}
                <strong>{weeklySnapshot.avgRetrievabilityPercent}%</strong>
                {weeklySnapshot.taskCompletionRatePercent !== null
                  ? ` · penyelesaian tugas ${weeklySnapshot.taskCompletionRatePercent}%`
                  : ""}
                .
              </CardDescription>
            </div>
          </div>
          {savedAt && (
            <Badge
              variant="outline"
              className="text-[10px] gap-1 border-emerald-500/40 text-emerald-700 dark:text-emerald-300"
            >
              <CheckCircle2 className="h-3 w-3" />
              Tersimpan
            </Badge>
          )}
        </div>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSave} className="space-y-3 text-xs">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="font-medium text-foreground">
                1. Konsep / Tugas apa yang benar-benar dikuasai minggu ini?
              </label>
              <Textarea
                value={winsText}
                onChange={(e) => setWinsText(e.target.value)}
                rows={3}
                placeholder="Contoh: Berhasil menjelaskan ulang algoritma FSRS tanpa catatan dan menyelesaikan 3 tugas prioritas..."
                className="text-xs"
              />
            </div>

            <div className="space-y-1">
              <label className="font-medium text-foreground">
                2. Hambatan terbesar atau distraksi yang perlu diperbaiki?
              </label>
              <Textarea
                value={blockersText}
                onChange={(e) => setBlockersText(e.target.value)}
                rows={3}
                placeholder="Contoh: Sering mulai belajar terlalu malam; perlu mulai 1 blok Flowtime pagi..."
                className="text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
            <div className="md:col-span-2 space-y-1">
              <label className="font-medium text-foreground">
                3. Satu fokus terpenting minggu depan (Implementation Intention)
              </label>
              <Textarea
                value={nextWeekFocus}
                onChange={(e) => setNextWeekFocus(e.target.value)}
                rows={2}
                placeholder="Jika pukul 09.00 WIB, maka saya akan meninjau 10 kartu FSRS sebelum membuka tugas..."
                className="text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <label className="font-medium text-foreground block">
                Skor Kesiapan Penguasaan (1–5)
              </label>
              <div className="flex items-center gap-1.5">
                {[1, 2, 3, 4, 5].map((score) => (
                  <Button
                    key={score}
                    type="button"
                    size="sm"
                    variant={confidenceScore === score ? "default" : "outline"}
                    className="h-8 w-8 p-0 text-xs font-mono"
                    onClick={() => setConfidenceScore(score)}
                  >
                    {score}
                  </Button>
                ))}
              </div>
              <Button
                type="submit"
                size="sm"
                disabled={isSaving}
                className="w-full h-8 text-xs gap-1.5 mt-1"
              >
                {isSaving ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Save className="h-3.5 w-3.5" />
                )}
                Simpan Refleksi Mingguan
              </Button>
            </div>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
