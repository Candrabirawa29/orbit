"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import { toggleRoutineDailyCheckAction } from "@/actions/routines";
import { minutesToTimeString } from "@/lib/date";
import { cn } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Check, Circle } from "lucide-react";

export interface HomeRoutinePreviewItem {
  id: string;
  title: string;
  startMinute: number;
  durationMin: number;
  completed: boolean;
}

interface HomeRoutineCardProps {
  routineTitle: string;
  recoveryMode: boolean;
  todayKey: string;
  initialItems: HomeRoutinePreviewItem[];
  className?: string;
}

export function HomeRoutineCard({
  routineTitle,
  recoveryMode,
  todayKey,
  initialItems,
  className,
}: HomeRoutineCardProps) {
  const [items, setItems] = React.useState<HomeRoutinePreviewItem[]>(initialItems);
  const [pendingId, setPendingId] = React.useState<string | null>(null);

  const completedCount = items.filter((item) => item.completed).length;
  const totalCount = items.length;

  const visibleItems = React.useMemo(() => {
    const unchecked = items.filter((i) => !i.completed);
    const checked = items.filter((i) => i.completed);
    return [...unchecked, ...checked].slice(0, 4);
  }, [items]);

  const handleToggle = async (item: HomeRoutinePreviewItem) => {
    if (pendingId) return;
    const nextCompleted = !item.completed;

    setPendingId(item.id);
    setItems((prev) =>
      prev.map((row) => (row.id === item.id ? { ...row, completed: nextCompleted } : row))
    );

    try {
      const res = await toggleRoutineDailyCheckAction({
        routineItemId: item.id,
        dayKey: todayKey,
      });
      if (!res.success) {
        setItems((prev) =>
          prev.map((row) => (row.id === item.id ? { ...row, completed: item.completed } : row))
        );
        toast.error(res.error || "Gagal memperbarui checklist rutinitas.");
        return;
      }
      if (typeof res.completed === "boolean") {
        setItems((prev) =>
          prev.map((row) => (row.id === item.id ? { ...row, completed: res.completed! } : row))
        );
      }
    } catch {
      setItems((prev) =>
        prev.map((row) => (row.id === item.id ? { ...row, completed: item.completed } : row))
      );
      toast.error("Gagal menghubungi server.");
    } finally {
      setPendingId(null);
    }
  };

  return (
    <Card className={cn("border-border/80 shadow-xs flex flex-col", className)}>
      <CardHeader className="p-4 pb-2.5 border-b border-border/60 flex flex-row items-center justify-between gap-2 space-y-0">
        <div className="min-w-0">
          <CardTitle className="text-xs font-semibold text-foreground flex items-center gap-2">
            <span className="truncate">Life Systems</span>
            {recoveryMode && (
              <span className="text-[10px] font-medium px-1.5 py-0.5 rounded border border-border text-muted-foreground shrink-0">
                Pemulihan
              </span>
            )}
          </CardTitle>
          <p className="text-[11px] text-muted-foreground truncate mt-0.5">
            {routineTitle} ·{" "}
            <span className="font-mono tabular-nums">
              {completedCount}/{totalCount}
            </span>{" "}
            selesai
          </p>
        </div>
        <Link
          href="/app/routines"
          className="text-[11px] text-muted-foreground hover:text-foreground transition-colors shrink-0"
        >
          Buka →
        </Link>
      </CardHeader>

      <CardContent className="p-4 pt-2.5 flex-1 space-y-1">
        {completedCount === totalCount && totalCount > 0 ? (
          <div className="rounded-lg border border-border/70 bg-muted/30 px-3 py-2.5 text-xs text-muted-foreground flex items-center gap-2">
            <Check className="h-3.5 w-3.5 text-foreground shrink-0" />
            <span>Seluruh rutinitas hari ini selesai.</span>
          </div>
        ) : (
          visibleItems.map((item) => (
            <button
              key={item.id}
              type="button"
              disabled={pendingId === item.id}
              onClick={() => void handleToggle(item)}
              className="w-full flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-xs transition-colors hover:bg-muted/60 disabled:opacity-60 cursor-pointer"
            >
              {item.completed ? (
                <span className="h-4 w-4 rounded-full bg-foreground text-background flex items-center justify-center shrink-0">
                  <Check className="h-2.5 w-2.5" />
                </span>
              ) : (
                <Circle className="h-4 w-4 text-muted-foreground/70 shrink-0" />
              )}
              <span
                className={`flex-1 truncate ${
                  item.completed ? "line-through text-muted-foreground" : "text-foreground"
                }`}
              >
                {item.title}
              </span>
              <span className="text-[10px] font-mono tabular-nums text-muted-foreground shrink-0">
                {minutesToTimeString(item.startMinute)}
              </span>
            </button>
          ))
        )}
      </CardContent>
    </Card>
  );
}
