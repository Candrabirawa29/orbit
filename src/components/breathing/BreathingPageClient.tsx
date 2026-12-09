"use client";

import * as React from "react";
import Link from "next/link";
import { BoxBreathingStudio } from "@/components/focus/BoxBreathingStudio";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  BREATHING_MOOD_LABEL_MAP,
  BreathingSessionRecordDto,
  BreathingSummaryDto,
  getPatternSummaryLabel,
  isMoodImproved,
  summarizeBreathingSessions,
} from "@/lib/focus/breathing-logic";
import { formatSecToMMSS } from "@/lib/focus/session-logic";
import { formatWib } from "@/lib/datetime";
import { deleteBreathingSessionAction } from "@/actions/breathing";
import { toast } from "sonner";
import { Clock, HeartHandshake, Sparkles, Timer, Trash2, Wind } from "lucide-react";

interface BreathingPageClientProps {
  initialVolume: number;
  initialOverview: {
    recentSessions: BreathingSessionRecordDto[];
    last7DaysSummary: BreathingSummaryDto;
    todayMinutes: number;
  };
}

const SOURCE_LABELS: Record<string, string> = {
  STANDALONE: "Ruang Napas",
  POMODORO_BREAK: "Jeda Pomodoro",
  PRE_FOCUS: "Pra-Fokus",
  AI_COACH: "Saran AI",
};

export function BreathingPageClient({
  initialVolume,
  initialOverview,
}: BreathingPageClientProps) {
  const [recentSessions, setRecentSessions] = React.useState<BreathingSessionRecordDto[]>(
    initialOverview.recentSessions
  );
  const [last7Summary, setLast7Summary] = React.useState<BreathingSummaryDto>(
    initialOverview.last7DaysSummary
  );
  const [todayMinutes, setTodayMinutes] = React.useState<number>(initialOverview.todayMinutes);
  const [deletingId, setDeletingId] = React.useState<string | null>(null);

  const handleSessionSaved = (saved: BreathingSessionRecordDto) => {
    const nextList = [saved, ...recentSessions].slice(0, 12);
    setRecentSessions(nextList);
    setTodayMinutes((prev) => prev + Math.max(1, Math.round(saved.durationSec / 60)));
    setLast7Summary((prev) => ({
      totalSessions: prev.totalSessions + 1,
      totalSec: prev.totalSec + saved.durationSec,
      totalMinutes: Math.round((prev.totalSec + saved.durationSec) / 60),
      totalCycles: prev.totalCycles + saved.cycles,
      moodImprovedCount:
        prev.moodImprovedCount + (isMoodImproved(saved.moodBefore, saved.moodAfter) ? 1 : 0),
      favoritePatternKey: prev.favoritePatternKey ?? saved.patternKey,
      lastMoodAfter: saved.moodAfter ?? prev.lastMoodAfter,
    }));
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    try {
      const res = await deleteBreathingSessionAction(id);
      if (!res.success) {
        toast.error(res.error || "Gagal menghapus riwayat.");
        return;
      }
      const remaining = recentSessions.filter((s) => s.id !== id);
      setRecentSessions(remaining);
      const recalculated = summarizeBreathingSessions(remaining);
      setLast7Summary(recalculated);
      toast.success("Riwayat sesi dihapus.");
    } catch {
      toast.error("Gagal menghubungi server.");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI Pemulihan Napas Ringkas */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <Card className="border bg-card/90 shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-medium text-muted-foreground">Hari Ini</p>
              <p className="text-xl font-bold tabular-nums mt-0.5">{todayMinutes} menit</p>
              <p className="text-[11px] text-muted-foreground mt-0.5">Waktu jeda sadar</p>
            </div>
            <div className="p-2.5 rounded-xl bg-sky-500/10 text-sky-500">
              <Wind className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border bg-card/90 shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-medium text-muted-foreground">7 Hari Terakhir</p>
              <p className="text-xl font-bold tabular-nums mt-0.5">
                {last7Summary.totalSessions} sesi · {last7Summary.totalMinutes} mnt
              </p>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                {last7Summary.totalCycles} total siklus napas
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-500">
              <Clock className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border bg-card/90 shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-medium text-muted-foreground">Efek Ketenangan</p>
              <p className="text-xl font-bold tabular-nums mt-0.5">
                {last7Summary.moodImprovedCount} sesi membaik
              </p>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                {last7Summary.favoritePatternKey
                  ? `Favorit: ${getPatternSummaryLabel(last7Summary.favoritePatternKey)}`
                  : "Mulai sesi pertamamu"}
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-violet-500/10 text-violet-500">
              <HeartHandshake className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Studio Box Breathing Utama */}
      <BoxBreathingStudio
        initialVolume={initialVolume}
        source="STANDALONE"
        onSessionSaved={handleSessionSaved}
      />

      {/* Aksi Lintas Fitur */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-muted/20 p-4 text-xs">
        <div className="flex items-center gap-2.5">
          <Sparkles className="h-4 w-4 text-primary shrink-0" />
          <span>
            Pikiran sudah lebih tenang? Lanjutkan ke <strong>Ruang Fokus</strong> atau pantau progresmu di{" "}
            <strong>Analitik Belajar</strong>.
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/app/focus">
            <Button variant="outline" size="sm" className="h-8 text-xs gap-1.5 cursor-pointer">
              <Timer className="h-3.5 w-3.5" />
              Buka Ruang Fokus
            </Button>
          </Link>
        </div>
      </div>

      {/* Riwayat Sesi Pernapasan */}
      <Card className="border">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold">Riwayat Sesi Napas Terbaru</CardTitle>
        </CardHeader>
        <CardContent>
          {recentSessions.length === 0 ? (
            <p className="text-xs text-muted-foreground py-6 text-center">
              Belum ada sesi Box Breathing yang tercatat. Jalankan minimal 10 detik lalu simpan setelah selesai.
            </p>
          ) : (
            <div className="divide-y">
              {recentSessions.map((item) => {
                const improved = isMoodImproved(item.moodBefore, item.moodAfter);
                return (
                  <div
                    key={item.id}
                    className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-foreground">
                          {getPatternSummaryLabel(item.patternKey, item)}
                        </span>
                        <Badge variant="outline" className="text-[10px]">
                          {SOURCE_LABELS[item.source] ?? item.source}
                        </Badge>
                        {improved && (
                          <Badge
                            variant="outline"
                            className="text-[10px] border-emerald-500/40 text-emerald-600 dark:text-emerald-400"
                          >
                            Lebih Tenang
                          </Badge>
                        )}
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        {formatWib(item.completedAt, "datetime-short")} ·{" "}
                        {formatSecToMMSS(item.durationSec)} · {item.cycles} siklus
                        {item.moodBefore || item.moodAfter
                          ? ` · Mood: ${
                              item.moodBefore ? BREATHING_MOOD_LABEL_MAP[item.moodBefore] ?? item.moodBefore : "-"
                            } -> ${
                              item.moodAfter ? BREATHING_MOOD_LABEL_MAP[item.moodAfter] ?? item.moodAfter : "-"
                            }`
                          : ""}
                      </p>
                    </div>

                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={deletingId === item.id}
                      onClick={() => handleDelete(item.id)}
                      className="h-7 px-2 text-muted-foreground hover:text-destructive self-end sm:self-center cursor-pointer"
                      title="Hapus catatan sesi"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
