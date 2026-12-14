"use client";

import * as React from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  deleteWorkspaceWeeklyCheckInAction,
  upsertWorkspaceWeeklyCheckInAction,
} from "@/actions/workspace-checkins";
import {
  GoalCheckInStatusValue,
  SafeWorkspaceGoalCheckInDto,
} from "@/lib/social/goal-checkin-logic";
import { CheckCircle2, Compass, Loader2, Trash2, Users } from "lucide-react";
import { toast } from "sonner";

interface WorkspaceGoalCheckInCardProps {
  workspaceId: string;
  weekStartKey: string;
  initialItems: SafeWorkspaceGoalCheckInDto[];
}

const STATUS_META: Record<GoalCheckInStatusValue, { label: string; className: string }> = {
  PLANNED: {
    label: "Direncanakan",
    className: "border-zinc-300 text-zinc-700 dark:border-zinc-700 dark:text-zinc-300",
  },
  IN_PROGRESS: {
    label: "Berjalan",
    className: "border-sky-400/50 text-sky-700 dark:text-sky-300 bg-sky-500/10",
  },
  COMPLETED: {
    label: "Tercapai",
    className: "border-emerald-500/40 text-emerald-700 dark:text-emerald-300 bg-emerald-500/10",
  },
};

export function WorkspaceGoalCheckInCard({
  workspaceId,
  weekStartKey,
  initialItems,
}: WorkspaceGoalCheckInCardProps) {
  const [items, setItems] = React.useState<SafeWorkspaceGoalCheckInDto[]>(initialItems);
  const myExisting = items.find((i) => i.isMine) ?? null;

  const [goalText, setGoalText] = React.useState(myExisting?.goalText ?? "");
  const [status, setStatus] = React.useState<GoalCheckInStatusValue>(
    myExisting?.status ?? "PLANNED"
  );
  const [isSaving, setIsSaving] = React.useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (goalText.trim().length < 5) {
      toast.error("Tuliskan target belajar mingguan minimal 5 karakter.");
      return;
    }

    setIsSaving(true);
    try {
      const res = await upsertWorkspaceWeeklyCheckInAction({
        workspaceId,
        weekStartKey,
        goalText,
        status,
      });
      if (!res.success || !res.item) {
        toast.error(res.error || "Gagal menyimpan check-in.");
        return;
      }
      setItems((prev) => [res.item!, ...prev.filter((p) => !p.isMine)]);
      toast.success("Check-in target mingguan diperbarui.");
    } catch {
      toast.error("Gagal menghubungi server.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteMine = async () => {
    setIsSaving(true);
    try {
      await deleteWorkspaceWeeklyCheckInAction(workspaceId, weekStartKey);
      setItems((prev) => prev.filter((p) => !p.isMine));
      setGoalText("");
      setStatus("PLANNED");
      toast.success("Check-in Anda dihapus dari ruang ini.");
    } catch {
      toast.error("Gagal menghapus check-in.");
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
              <Users className="h-4 w-4" />
            </div>
            <div>
              <CardTitle className="text-sm font-semibold">
                Check-In Target Mingguan Opt-In ({weekStartKey})
              </CardTitle>
              <CardDescription className="text-xs">
                Akuntabilitas rekan belajar tanpa leaderboard jam duduk — hanya komitmen yang Anda
                pilih untuk dibagikan.
              </CardDescription>
            </div>
          </div>
          <Badge variant="outline" className="text-[10px]">
            {items.length} peserta minggu ini
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-4 text-xs">
        <form onSubmit={handleSubmit} className="space-y-2.5 rounded-xl border bg-muted/20 p-3">
          <div className="flex flex-col sm:flex-row gap-2">
            <Input
              value={goalText}
              onChange={(e) => setGoalText(e.target.value)}
              placeholder="Contoh: Selesaikan 3 bab ringkasan & 20 kartu FSRS minggu ini..."
              className="h-8 text-xs flex-1"
              maxLength={300}
            />
            <div className="flex items-center gap-1 shrink-0">
              {(["PLANNED", "IN_PROGRESS", "COMPLETED"] as GoalCheckInStatusValue[]).map((st) => (
                <Button
                  key={st}
                  type="button"
                  size="sm"
                  variant={status === st ? "default" : "outline"}
                  className="h-8 text-[11px] px-2"
                  onClick={() => setStatus(st)}
                >
                  {STATUS_META[st].label}
                </Button>
              ))}
            </div>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] text-muted-foreground">
              Opt-in penuh: tidak membuka catatan fokus maupun durasi belajar pribadi Anda.
            </span>
            <div className="flex items-center gap-1.5">
              {myExisting && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={isSaving}
                  onClick={handleDeleteMine}
                  className="h-7 text-[11px] text-muted-foreground hover:text-destructive gap-1"
                >
                  <Trash2 className="h-3 w-3" />
                  Hapus
                </Button>
              )}
              <Button type="submit" size="sm" disabled={isSaving} className="h-7 text-[11px] gap-1">
                {isSaving ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Compass className="h-3 w-3" />
                )}
                {myExisting ? "Perbarui Target" : "Bagikan Target"}
              </Button>
            </div>
          </div>
        </form>

        {items.length === 0 ? (
          <p className="text-center text-muted-foreground py-3">
            Belum ada anggota yang membagikan target minggu ini. Jadilah yang pertama!
          </p>
        ) : (
          <div className="space-y-2">
            {items.map((item) => {
              const meta = STATUS_META[item.status];
              return (
                <div
                  key={item.id}
                  className="rounded-lg border p-2.5 flex items-start justify-between gap-3 bg-background/70"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-semibold text-foreground">{item.memberName}</span>
                      {item.isMine && (
                        <Badge variant="secondary" className="text-[9px] h-4 px-1">
                          Anda
                        </Badge>
                      )}
                    </div>
                    <p className="text-muted-foreground leading-relaxed">{item.goalText}</p>
                  </div>
                  <Badge variant="outline" className={`text-[10px] shrink-0 gap-1 ${meta.className}`}>
                    {item.status === "COMPLETED" && <CheckCircle2 className="h-3 w-3" />}
                    {meta.label}
                  </Badge>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
