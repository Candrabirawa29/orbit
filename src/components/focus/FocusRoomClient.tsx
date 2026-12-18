"use client";

import * as React from "react";
import { FocusTimerDisplay } from "@/components/focus/FocusTimerDisplay";
import { FocusPreferenceDialog } from "@/components/focus/FocusPreferenceDialog";
import { FocusHistoryTable } from "@/components/focus/FocusHistoryTable";
import { BoxBreathingStudio } from "@/components/focus/BoxBreathingStudio";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Settings2, BarChart2, Wind } from "lucide-react";
import Link from "next/link";

interface CourseOption {
  id: string;
  name: string;
  code: string | null;
  kind?: "REGULAR" | "EXTRA";
}

interface TaskOption {
  id: string;
  title: string;
  courseId: string | null;
}

interface FocusRoomClientProps {
  courses: CourseOption[];
  tasks: TaskOption[];
}

export function FocusRoomClient({ courses, tasks }: FocusRoomClientProps) {
  const [prefOpen, setPrefOpen] = React.useState<boolean>(false);
  const [breathingOpen, setBreathingOpen] = React.useState<boolean>(false);

  return (
    <div className="space-y-6">
      {/* Unified Single-Row Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-border/70 pb-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Ruang Fokus Belajar
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Kelola sesi fokus Pomodoro &amp; Flowtime tanpa distraksi dengan jeda terukur.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setBreathingOpen(true)}
            className="h-9 rounded-lg text-xs gap-1.5 cursor-pointer"
            title="Pemanasan ketenangan 1 menit sebelum mulai fokus"
          >
            <Wind className="h-3.5 w-3.5 text-sky-500" />
            <span>Napas Tenang</span>
          </Button>

          <Link href="/app/analytics">
            <Button
              variant="outline"
              size="sm"
              className="h-9 rounded-lg text-xs gap-1.5 cursor-pointer"
            >
              <BarChart2 className="h-3.5 w-3.5" />
              <span>Analitik</span>
            </Button>
          </Link>

          <Button
            variant="outline"
            size="sm"
            onClick={() => setPrefOpen(true)}
            className="h-9 rounded-lg text-xs gap-1.5 cursor-pointer"
          >
            <Settings2 className="h-3.5 w-3.5" />
            <span>Target</span>
          </Button>
        </div>
      </div>

      {/* Main Focus Timer Display with interactive context chips */}
      <FocusTimerDisplay courses={courses} tasks={tasks} />

      {/* History Table */}
      <FocusHistoryTable courses={courses} tasks={tasks} />

      {/* Preferences Dialog */}
      <FocusPreferenceDialog
        open={prefOpen}
        onOpenChange={setPrefOpen}
      />

      {/* Pre-Focus Box Breathing Dialog */}
      <Dialog open={breathingOpen} onOpenChange={setBreathingOpen}>
        <DialogContent className="sm:max-w-lg max-h-[92vh] overflow-y-auto">
          <DialogHeader>
            <div className="flex items-center justify-between gap-2 pr-6">
              <DialogTitle className="text-base font-semibold flex items-center gap-2">
                <Wind className="h-4 w-4 text-sky-500" />
                Reset Napas Sebelum Fokus
              </DialogTitle>
              <Link
                href="/app/breathing"
                onClick={() => setBreathingOpen(false)}
                className="text-[11px] text-primary hover:underline font-medium"
              >
                Buka Studio Penuh
              </Link>
            </div>
            <DialogDescription className="text-xs">
              Tenangkan pikiran 1 menit dengan Box Breathing sebelum menekan Mulai Fokus.
            </DialogDescription>
          </DialogHeader>

          <BoxBreathingStudio
            compact
            source="PRE_FOCUS"
            defaultPattern="RESET_4242"
            defaultTargetMinutes={1}
            onFinishClose={() => setBreathingOpen(false)}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}
