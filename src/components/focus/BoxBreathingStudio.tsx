"use client";

import * as React from "react";
import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Wind,
  Play,
  Pause,
  RotateCcw,
  Maximize2,
  Minimize2,
  CheckCircle2,
  SlidersHorizontal,
  ArrowRight,
  Save,
  Sparkles,
} from "lucide-react";
import {
  BREATHING_PRESETS,
  BREATHING_PRESET_MAP,
  BREATHING_SAFETY_NOTICE,
  BREATHING_TARGET_MINUTES_OPTIONS,
  BREATHING_MOODS,
  BreathingMoodKey,
  BreathingPatternKey,
  BreathingSessionRecordDto,
  BreathingSource,
  BreathPhase,
  computeBreathingFrame,
  getCycleDurationSec,
  normalizeBreathingTiming,
  getPatternSummaryLabel,
} from "@/lib/focus/breathing-logic";
import type { AmbientSoundKind } from "@/lib/focus/ambient-presets";
import {
  playBreathPhaseCue,
  setAmbientSoundVolume,
  soundEffects,
  startAmbientSound,
  stopAmbientSound,
} from "@/lib/focus/sounds";
import { AmbientSoundPopover } from "@/components/focus/AmbientSoundPopover";
import { AmbientZenBackdrop } from "@/components/focus/AmbientZenBackdrop";
import { useOptionalFocusTimer } from "@/components/focus/FocusTimerContext";
import { formatSecToMMSS } from "@/lib/focus/session-logic";
import { recordBreathingSessionAction } from "@/actions/breathing";
import { toast } from "sonner";

interface BoxBreathingStudioProps {
  initialVolume?: number;
  source?: BreathingSource;
  defaultPattern?: BreathingPatternKey;
  defaultTargetMinutes?: number;
  compact?: boolean;
  onSessionSaved?: (saved: BreathingSessionRecordDto) => void;
  onFinishClose?: () => void;
}

const PHASE_VISUALS: Record<
  BreathPhase,
  {
    stroke: string;
    orbFill: string;
    coreClass: string;
    badgeClass: string;
  }
> = {
  INHALE: {
    stroke: "#0ea5e9",
    orbFill: "#38bdf8",
    coreClass: "bg-sky-500/18 border-sky-400/50 shadow-[0_0_45px_rgba(14,165,233,0.22)]",
    badgeClass: "bg-sky-500/15 text-sky-600 dark:text-sky-300 border-sky-500/30",
  },
  HOLD_IN: {
    stroke: "#8b5cf6",
    orbFill: "#a78bfa",
    coreClass: "bg-violet-500/18 border-violet-400/50 shadow-[0_0_45px_rgba(139,92,246,0.22)]",
    badgeClass: "bg-violet-500/15 text-violet-600 dark:text-violet-300 border-violet-500/30",
  },
  EXHALE: {
    stroke: "#10b981",
    orbFill: "#34d399",
    coreClass: "bg-emerald-500/18 border-emerald-400/50 shadow-[0_0_45px_rgba(16,185,129,0.22)]",
    badgeClass: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/30",
  },
  HOLD_OUT: {
    stroke: "#f59e0b",
    orbFill: "#fbbf24",
    coreClass: "bg-amber-500/15 border-amber-400/45 shadow-[0_0_38px_rgba(245,158,11,0.18)]",
    badgeClass: "bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/30",
  },
};

export function BoxBreathingStudio({
  initialVolume = 80,
  source = "STANDALONE",
  defaultPattern = "CYCLIC_SIGHING",
  defaultTargetMinutes = 2,
  compact = false,
  onSessionSaved,
  onFinishClose,
}: BoxBreathingStudioProps) {
  const [patternKey, setPatternKey] = React.useState<BreathingPatternKey>(defaultPattern);
  const [customTiming, setCustomTiming] = React.useState({
    inhaleSec: 5,
    holdInSec: 5,
    exhaleSec: 5,
    holdOutSec: 5,
  });
  const [targetMinutes, setTargetMinutes] = React.useState<number>(defaultTargetMinutes);

  const focusTimer = useOptionalFocusTimer();

  const [soundCuesEnabled, setSoundCuesEnabled] = React.useState<boolean>(true);
  const [ambientKind, setAmbientKind] = React.useState<AmbientSoundKind>("NONE");
  const [hapticEnabled, setHapticEnabled] = React.useState<boolean>(false);
  const [volume, setVolume] = React.useState<number>(() =>
    Math.max(5, Math.min(100, initialVolume || 65))
  );

  const [moodBefore, setMoodBefore] = React.useState<BreathingMoodKey | null>(null);
  const [moodAfter, setMoodAfter] = React.useState<BreathingMoodKey | null>(null);

  const [status, setStatus] = React.useState<"IDLE" | "RUNNING" | "PAUSED" | "COMPLETED">("IDLE");
  const [isZenMode, setIsZenMode] = React.useState<boolean>(false);
  const [isSaving, setIsSaving] = React.useState<boolean>(false);
  const [savedSession, setSavedSession] = React.useState<BreathingSessionRecordDto | null>(null);

  const activeTiming = React.useMemo(() => {
    if (patternKey === "CUSTOM") {
      return normalizeBreathingTiming(customTiming);
    }
    const preset = BREATHING_PRESET_MAP[patternKey];
    return {
      inhaleSec: preset.inhaleSec,
      holdInSec: preset.holdInSec,
      exhaleSec: preset.exhaleSec,
      holdOutSec: preset.holdOutSec,
    };
  }, [patternKey, customTiming]);

  const targetTotalSec = targetMinutes > 0 ? targetMinutes * 60 : 0;
  const cycleSec = getCycleDurationSec(activeTiming);

  const [elapsedMs, setElapsedMs] = React.useState<number>(0);
  const [supportsVibrate, setSupportsVibrate] = React.useState<boolean>(false);

  const accumulatedMsRef = React.useRef<number>(0);
  const latestElapsedMsRef = React.useRef<number>(0);
  const startedAtPerfRef = React.useRef<number | null>(null);
  const lastPhaseRef = React.useRef<BreathPhase | null>(null);
  const rafIdRef = React.useRef<number | null>(null);
  const ownedAmbientRef = React.useRef<boolean>(false);
  const pomodoroAmbientRef = React.useRef<AmbientSoundKind>(focusTimer?.ambientSound ?? "NONE");
  const pomodoroAmbientVolRef = React.useRef<number>(focusTimer?.ambientVolume ?? 60);

  React.useEffect(() => {
    setSupportsVibrate(
      typeof navigator !== "undefined" && typeof navigator.vibrate === "function"
    );
  }, []);

  React.useEffect(() => {
    pomodoroAmbientRef.current = focusTimer?.ambientSound ?? "NONE";
    pomodoroAmbientVolRef.current = focusTimer?.ambientVolume ?? 60;
  }, [focusTimer?.ambientSound, focusTimer?.ambientVolume]);

  const soundCuesRef = React.useRef(soundCuesEnabled);
  const ambientKindRef = React.useRef(ambientKind);
  const hapticRef = React.useRef(hapticEnabled);
  const volumeRef = React.useRef(volume);

  React.useEffect(() => {
    soundCuesRef.current = soundCuesEnabled;
  }, [soundCuesEnabled]);

  React.useEffect(() => {
    ambientKindRef.current = ambientKind;
  }, [ambientKind]);

  React.useEffect(() => {
    hapticRef.current = hapticEnabled;
  }, [hapticEnabled]);

  React.useEffect(() => {
    volumeRef.current = volume;
    if (ownedAmbientRef.current && ambientKindRef.current !== "NONE") {
      setAmbientSoundVolume(volume);
    }
  }, [volume]);

  const restoreOrStopStudioAudio = React.useCallback(() => {
    if (!ownedAmbientRef.current) return;
    ownedAmbientRef.current = false;
    const pomoSound = pomodoroAmbientRef.current;
    if (pomoSound && pomoSound !== "NONE") {
      startAmbientSound(pomoSound, pomodoroAmbientVolRef.current);
    } else {
      stopAmbientSound();
    }
  }, []);

  const handleSelectAmbient = (nextKind: AmbientSoundKind) => {
    setAmbientKind(nextKind);
    if (nextKind === "NONE") {
      restoreOrStopStudioAudio();
      return;
    }
    ownedAmbientRef.current = true;
    startAmbientSound(nextKind, volumeRef.current);
  };

  const handleVolumeChange = (nextVol: number) => {
    const clamped = Math.max(5, Math.min(100, Math.round(nextVol)));
    setVolume(clamped);
    volumeRef.current = clamped;
    if (ownedAmbientRef.current && ambientKindRef.current !== "NONE") {
      setAmbientSoundVolume(clamped);
    }
  };

  const frame = React.useMemo(
    () =>
      computeBreathingFrame({
        timing: activeTiming,
        elapsedMs,
        targetTotalSec,
      }),
    [activeTiming, elapsedMs, targetTotalSec]
  );

  // Tutup Zen Mode lewat Escape
  React.useEffect(() => {
    if (!isZenMode) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsZenMode(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isZenMode]);

  // Bersihkan animasi & pulihkan audio Pomodoro saat komponen unmount
  React.useEffect(() => {
    return () => {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
      }
      restoreOrStopStudioAudio();
    };
  }, [restoreOrStopStudioAudio]);

  // Loop presisi 60fps menggunakan performance.now()
  React.useEffect(() => {
    if (status !== "RUNNING") {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      return;
    }

    startedAtPerfRef.current = performance.now();

    const tick = () => {
      if (startedAtPerfRef.current === null) return;
      const now = performance.now();
      const totalMs = accumulatedMsRef.current + (now - startedAtPerfRef.current);
      const nextFrame = computeBreathingFrame({
        timing: activeTiming,
        elapsedMs: totalMs,
        targetTotalSec,
      });

      if (nextFrame.phase !== lastPhaseRef.current && !nextFrame.isTargetCompleted) {
        lastPhaseRef.current = nextFrame.phase;
        if (soundCuesRef.current) {
          playBreathPhaseCue(nextFrame.phase, volumeRef.current);
        }
        if (
          hapticRef.current &&
          typeof navigator !== "undefined" &&
          typeof navigator.vibrate === "function"
        ) {
          navigator.vibrate(
            nextFrame.phase === "INHALE" || nextFrame.phase === "EXHALE" ? 45 : 22
          );
        }
      }

      latestElapsedMsRef.current = totalMs;
      setElapsedMs(totalMs);

      if (nextFrame.isTargetCompleted) {
        const doneMs = targetTotalSec * 1000;
        accumulatedMsRef.current = doneMs;
        latestElapsedMsRef.current = doneMs;
        startedAtPerfRef.current = null;
        setStatus("COMPLETED");
        setIsZenMode(false);
        restoreOrStopStudioAudio();
        if (soundCuesRef.current) {
          soundEffects.playBreakComplete(volumeRef.current);
        }
        return;
      }

      rafIdRef.current = requestAnimationFrame(tick);
    };

    rafIdRef.current = requestAnimationFrame(tick);

    return () => {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      if (startedAtPerfRef.current !== null) {
        accumulatedMsRef.current += performance.now() - startedAtPerfRef.current;
        latestElapsedMsRef.current = accumulatedMsRef.current;
        startedAtPerfRef.current = null;
      }
    };
  }, [status, activeTiming, targetTotalSec, restoreOrStopStudioAudio]);

  const handleStart = () => {
    if (status === "COMPLETED") {
      accumulatedMsRef.current = 0;
      latestElapsedMsRef.current = 0;
      setElapsedMs(0);
      setSavedSession(null);
      setMoodAfter(null);
    }

    if (status === "IDLE" || status === "COMPLETED") {
      lastPhaseRef.current = "INHALE";
      if (soundCuesEnabled) {
        playBreathPhaseCue("INHALE", volume);
      }
      if (ambientKind !== "NONE") {
        ownedAmbientRef.current = true;
        startAmbientSound(ambientKind, volume);
      }
      if (
        hapticEnabled &&
        typeof navigator !== "undefined" &&
        typeof navigator.vibrate === "function"
      ) {
        navigator.vibrate(45);
      }
    }

    setStatus("RUNNING");
  };

  const handlePause = () => {
    if (status !== "RUNNING") return;
    accumulatedMsRef.current = latestElapsedMsRef.current;
    setElapsedMs(latestElapsedMsRef.current);
    setStatus("PAUSED");
  };

  const handleFinishEarly = () => {
    const snappedMs = latestElapsedMsRef.current;
    accumulatedMsRef.current = snappedMs;
    setElapsedMs(snappedMs);
    restoreOrStopStudioAudio();
    setIsZenMode(false);

    if (snappedMs < 10_000) {
      handleReset();
      toast.info("Sesi direset (minimal 10 detik untuk menyimpan ke riwayat).");
      return;
    }

    setStatus("COMPLETED");
    if (soundCuesEnabled) {
      soundEffects.playBreakComplete(volume);
    }
  };

  const handleReset = () => {
    accumulatedMsRef.current = 0;
    latestElapsedMsRef.current = 0;
    startedAtPerfRef.current = null;
    lastPhaseRef.current = null;
    setElapsedMs(0);
    setStatus("IDLE");
    setSavedSession(null);
    setMoodAfter(null);
    restoreOrStopStudioAudio();
  };

  const handleSaveSession = async (overrideMoodAfter?: BreathingMoodKey | null) => {
    const chosenMoodAfter = overrideMoodAfter !== undefined ? overrideMoodAfter : moodAfter;
    const durationSec = Math.max(10, Math.round(elapsedMs / 1000));
    const cycles = Math.max(1, frame.completedCycles);

    setIsSaving(true);
    try {
      const res = await recordBreathingSessionAction({
        patternKey,
        inhaleSec: activeTiming.inhaleSec,
        holdInSec: activeTiming.holdInSec,
        exhaleSec: activeTiming.exhaleSec,
        holdOutSec: activeTiming.holdOutSec,
        cycles,
        durationSec,
        moodBefore,
        moodAfter: chosenMoodAfter,
        source,
      });

      if (!res.success || !res.session) {
        toast.error(res.error || "Gagal menyimpan sesi pernapasan.");
        return;
      }

      setSavedSession(res.session);
      onSessionSaved?.(res.session);
      toast.success("Sesi Box Breathing tersimpan ke analitik pemulihan!");
    } catch {
      toast.error("Terjadi kesalahan saat menyimpan sesi.");
    } finally {
      setIsSaving(false);
    }
  };

  const visual = PHASE_VISUALS[frame.phase];
  const canSwitchPattern = status === "IDLE";
  const boxSizeClass = isZenMode ? "w-72 h-72" : compact ? "w-52 h-52" : "w-64 h-64";

  const renderSoundControl = (darkSurface: boolean) => (
    <AmbientSoundPopover
      ambientKind={ambientKind}
      onSelectAmbient={handleSelectAmbient}
      ambientVolume={volume}
      onVolumeChange={handleVolumeChange}
      showGuidanceToggle
      soundCuesEnabled={soundCuesEnabled}
      onToggleSoundCues={() => setSoundCuesEnabled((v) => !v)}
      showHapticToggle={supportsVibrate}
      hapticEnabled={hapticEnabled}
      onToggleHaptic={() => setHapticEnabled((v) => !v)}
      darkSurface={darkSurface}
      align={darkSurface ? "end" : "center"}
    />
  );

  const pacerNode = (
    <div
      className={
        isZenMode
          ? "fixed inset-0 z-50 text-zinc-50 flex flex-col items-center justify-center p-6 animate-in fade-in duration-200"
          : "flex flex-col items-center justify-center"
      }
    >
      {isZenMode && <AmbientZenBackdrop ambientKind={ambientKind} />}

      {isZenMode && (
        <div className="absolute top-5 right-5 z-20 flex items-center gap-2">
          {renderSoundControl(true)}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setIsZenMode(false)}
            className="h-8 text-xs bg-slate-900/85 border-slate-700/80 text-slate-100 hover:bg-slate-800 hover:text-white gap-1.5 cursor-pointer"
          >
            <Minimize2 className="h-3.5 w-3.5" />
            Keluar Zen (Esc)
          </Button>
        </div>
      )}

      <div className={isZenMode ? "relative z-10 flex flex-col items-center justify-center" : "flex flex-col items-center justify-center w-full"}>
      {/* Status Header */}
      <div className="flex items-center gap-2 mb-3">
        <Badge
          variant="outline"
          className={`text-[11px] font-medium px-2.5 py-0.5 transition-colors ${
            status === "IDLE"
              ? isZenMode
                ? "text-slate-200 border-slate-700 bg-slate-900/60"
                : "text-muted-foreground"
              : visual.badgeClass
          }`}
        >
          {status === "IDLE"
            ? getPatternSummaryLabel(patternKey, activeTiming)
            : status === "COMPLETED"
            ? "Sesi Selesai"
            : `${frame.phaseLabel} · Siklus ${frame.currentCycleNumber}`}
        </Badge>
        {frame.remainingTotalSec !== null && status !== "IDLE" && status !== "COMPLETED" && (
          <span className="text-xs font-mono text-muted-foreground tabular-nums">
            Sisa {formatSecToMMSS(frame.remainingTotalSec)}
          </span>
        )}
      </div>

      {/* Kotak SVG Pacer 60fps + Inti Mengembang */}
      <div className={`relative flex items-center justify-center my-2 select-none ${boxSizeClass}`}>
        <svg viewBox="-10 -10 120 120" className="w-full h-full overflow-visible">
          {/* Jejak dasar kotak */}
          <path
            d="M 0 0 L 100 0 L 100 100 L 0 100 Z"
            fill="none"
            stroke="currentColor"
            className={isZenMode ? "text-zinc-800" : "text-muted-foreground/20"}
            strokeWidth={3.2}
            strokeLinejoin="round"
          />

          {/* Garis progres aktif menyusuri 4 sisi kotak */}
          <path
            d="M 0 0 L 100 0 L 100 100 L 0 100 Z"
            fill="none"
            stroke={status === "IDLE" ? "currentColor" : visual.stroke}
            className={status === "IDLE" ? "text-primary/40" : "transition-colors duration-300"}
            strokeWidth={3.6}
            strokeLinejoin="round"
            strokeLinecap="round"
            strokeDasharray="400"
            strokeDashoffset={status === "IDLE" ? 400 : 400 * (1 - frame.perimeterProgress)}
          />

          {/* Label sisi kotak (Atas, Kanan, Bawah, Kiri) */}
          <text
            x="50"
            y="-4.5"
            textAnchor="middle"
            className={`text-[4.5px] font-medium ${isZenMode ? "fill-zinc-400" : "fill-muted-foreground"}`}
          >
            Tarik ({activeTiming.inhaleSec}d)
          </text>
          {activeTiming.holdInSec > 0 && (
            <text
              x="104.5"
              y="50"
              textAnchor="middle"
              transform="rotate(90 104.5 50)"
              className={`text-[4.5px] font-medium ${isZenMode ? "fill-zinc-400" : "fill-muted-foreground"}`}
            >
              Tahan ({activeTiming.holdInSec}d)
            </text>
          )}
          <text
            x="50"
            y="107"
            textAnchor="middle"
            className={`text-[4.5px] font-medium ${isZenMode ? "fill-zinc-400" : "fill-muted-foreground"}`}
          >
            Hembus ({activeTiming.exhaleSec}d)
          </text>
          {activeTiming.holdOutSec > 0 && (
            <text
              x="-4.5"
              y="50"
              textAnchor="middle"
              transform="rotate(-90 -4.5 50)"
              className={`text-[4.5px] font-medium ${isZenMode ? "fill-zinc-400" : "fill-muted-foreground"}`}
            >
              Tahan ({activeTiming.holdOutSec}d)
            </text>
          )}

          {/* Bola cahaya pemandu napas */}
          <circle
            cx={status === "IDLE" ? 0 : frame.dotPosition.x}
            cy={status === "IDLE" ? 0 : frame.dotPosition.y}
            r={3.8}
            fill={status === "IDLE" ? "#64748b" : visual.orbFill}
            className="transition-colors duration-200"
          />
          {status === "RUNNING" && (
            <circle
              cx={frame.dotPosition.x}
              cy={frame.dotPosition.y}
              r={6.8}
              fill={visual.orbFill}
              opacity={0.28}
            />
          )}
        </svg>

        {/* Inti kotak mengembang/mengecil mengikuti napas */}
        <div
          style={{
            transform: `scale(${status === "IDLE" ? 0.78 : frame.boxScale * 0.74})`,
          }}
          className={`absolute inset-4 rounded-2xl border transition-colors duration-300 pointer-events-none ${
            status === "IDLE"
              ? "bg-muted/35 border-border/60"
              : visual.coreClass
          }`}
        />

        {/* Teks tengah */}
        <div className="absolute inset-6 flex flex-col items-center justify-center text-center pointer-events-none px-3">
          {status === "IDLE" ? (
            <>
              <Wind className="h-6 w-6 text-primary mb-1.5 opacity-80" />
              <span className="text-sm font-bold tracking-tight">Siap Bernapas</span>
              <span className="text-[11px] text-muted-foreground mt-0.5">
                {cycleSec} detik / siklus
              </span>
            </>
          ) : status === "COMPLETED" ? (
            <>
              <CheckCircle2 className="h-7 w-7 text-emerald-500 mb-1" />
              <span className="text-sm font-bold">Selesai</span>
              <span className="text-[11px] text-muted-foreground font-mono mt-0.5">
                {formatSecToMMSS(Math.max(10, Math.round(elapsedMs / 1000)))} · {Math.max(1, frame.completedCycles)} siklus
              </span>
            </>
          ) : (
            <>
              <span className="text-3xl sm:text-4xl font-mono font-black tabular-nums leading-none">
                {frame.phaseRemainingSec}
              </span>
              <span className="text-xs sm:text-sm font-semibold mt-1.5">
                {frame.phaseLabel}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Kalimat panduan tenang */}
      <p
        className={`text-xs text-center max-w-sm mt-2 min-h-[18px] ${
          isZenMode ? "text-zinc-300" : "text-muted-foreground"
        }`}
      >
        {status === "IDLE"
          ? BREATHING_PRESET_MAP[patternKey].description
          : status === "COMPLETED"
          ? "Napas terasa lebih stabil? Catat kondisi terakhirmu di bawah."
          : frame.phaseCueText}
      </p>

      {/* Kontrol Utama Putar / Jeda / Selesai */}
      <div className="flex flex-wrap items-center justify-center gap-2 mt-4">
        {status === "IDLE" || status === "PAUSED" ? (
          <Button
            type="button"
            size={compact ? "default" : "lg"}
            onClick={handleStart}
            className="rounded-full px-6 gap-2 cursor-pointer font-semibold"
          >
            <Play className="h-4 w-4 fill-current" />
            <span>{status === "PAUSED" ? "Lanjutkan" : "Mulai Napas"}</span>
          </Button>
        ) : status === "RUNNING" ? (
          <Button
            type="button"
            size={compact ? "default" : "lg"}
            variant="secondary"
            onClick={handlePause}
            className="rounded-full px-6 gap-2 cursor-pointer font-semibold"
          >
            <Pause className="h-4 w-4" />
            <span>Jeda</span>
          </Button>
        ) : (
          <Button
            type="button"
            size={compact ? "default" : "lg"}
            variant="outline"
            onClick={handleStart}
            className="rounded-full px-6 gap-2 cursor-pointer font-semibold"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Ulangi Sesi</span>
          </Button>
        )}

        {(status === "RUNNING" || status === "PAUSED") && (
          <Button
            type="button"
            variant="outline"
            onClick={handleFinishEarly}
            className={`rounded-full px-4 gap-1.5 text-xs cursor-pointer ${
              isZenMode
                ? "bg-slate-900/80 border-slate-700 text-slate-100 hover:bg-slate-800 hover:text-white"
                : ""
            }`}
          >
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
            <span>Selesai</span>
          </Button>
        )}

        {status === "PAUSED" && (
          <Button
            type="button"
            variant="ghost"
            onClick={handleReset}
            className={`rounded-full px-3 gap-1.5 text-xs cursor-pointer ${
              isZenMode ? "text-slate-300 hover:bg-slate-800 hover:text-white" : "text-muted-foreground"
            }`}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset</span>
          </Button>
        )}

        {!isZenMode && !compact && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setIsZenMode(true)}
            className="rounded-full px-3 gap-1.5 text-xs text-muted-foreground cursor-pointer"
            title="Tampilan penuh tanpa distraksi"
          >
            <Maximize2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Mode Zen</span>
          </Button>
        )}
      </div>
      </div>
    </div>
  );

  return (
    <div className={compact ? "space-y-4" : "space-y-5"}>
      {/* Panel Atas: Preset Pola, Durasi Target, Audio */}
      {status !== "COMPLETED" && (
        <div className="space-y-3">
          {/* Preset Pola Napas */}
          <div className="flex flex-wrap items-center justify-center gap-1.5">
            {BREATHING_PRESETS.map((preset) => {
              const active = patternKey === preset.key;
              return (
                <button
                  key={preset.key}
                  type="button"
                  disabled={!canSwitchPattern}
                  onClick={() => setPatternKey(preset.key)}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed ${
                    active
                      ? "bg-primary text-primary-foreground border-primary shadow-xs"
                      : "bg-muted/30 text-muted-foreground border-border hover:bg-muted/60 hover:text-foreground"
                  }`}
                >
                  {preset.shortLabel}
                </button>
              );
            })}
          </div>

          <p className="text-[11px] text-center text-muted-foreground max-w-xl mx-auto rounded-lg border border-border/60 bg-muted/20 px-3 py-1.5 leading-relaxed">
            {BREATHING_SAFETY_NOTICE}
          </p>

          {/* Kustomisasi detik bila pola CUSTOM aktif */}
          {patternKey === "CUSTOM" && canSwitchPattern && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 max-w-lg mx-auto p-3 rounded-xl border bg-muted/20 text-xs">
              {(
                [
                  { key: "inhaleSec", label: "Tarik (dtk)", min: 2, max: 12 },
                  { key: "holdInSec", label: "Tahan (dtk)", min: 0, max: 12 },
                  { key: "exhaleSec", label: "Hembus (dtk)", min: 2, max: 15 },
                  { key: "holdOutSec", label: "Kosong (dtk)", min: 0, max: 12 },
                ] as const
              ).map((field) => (
                <div key={field.key} className="space-y-1">
                  <label className="text-[11px] font-medium text-muted-foreground flex items-center gap-1">
                    <SlidersHorizontal className="h-3 w-3" />
                    {field.label}
                  </label>
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 w-7 p-0"
                      onClick={() =>
                        setCustomTiming((prev) => ({
                          ...prev,
                          [field.key]: Math.max(field.min, prev[field.key] - 1),
                        }))
                      }
                    >
                      -
                    </Button>
                    <span className="flex-1 text-center font-mono font-semibold">
                      {customTiming[field.key]}
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 w-7 p-0"
                      onClick={() =>
                        setCustomTiming((prev) => ({
                          ...prev,
                          [field.key]: Math.min(field.max, prev[field.key] + 1),
                        }))
                      }
                    >
                      +
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Durasi Target + Satu Tombol Pengaturan Suara */}
          <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
            <div className="inline-flex items-center rounded-lg border bg-muted/25 p-0.5">
              {BREATHING_TARGET_MINUTES_OPTIONS.map((opt) => (
                <button
                  key={opt.minutes}
                  type="button"
                  disabled={!canSwitchPattern}
                  onClick={() => setTargetMinutes(opt.minutes)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-55 ${
                    targetMinutes === opt.minutes
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {renderSoundControl(false)}
          </div>

          {/* Check-in Mood Awal saat IDLE */}
          {status === "IDLE" && (
            <div className="flex flex-wrap items-center justify-center gap-1.5 text-[11px]">
              <span className="text-muted-foreground mr-1">Kondisi saat ini (opsional):</span>
              {BREATHING_MOODS.slice(0, 4).map((m) => (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => setMoodBefore((prev) => (prev === m.key ? null : m.key))}
                  className={`px-2.5 py-1 rounded-full border transition-colors cursor-pointer ${
                    moodBefore === m.key
                      ? "bg-primary/15 border-primary/40 text-foreground font-medium"
                      : "bg-background border-border text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Pacer Box Tengah */}
      <Card className="border bg-card/80 shadow-xs">
        <CardContent className={compact ? "p-4" : "p-6 sm:p-8"}>{pacerNode}</CardContent>
      </Card>

      {/* Post-Session Check-in & Simpan ke Database */}
      {status === "COMPLETED" && (
        <Card className="border-emerald-500/30 bg-emerald-500/5">
          <CardContent className="p-4 sm:p-5 space-y-3">
            {!savedSession ? (
              <>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                      <Sparkles className="h-4 w-4 text-emerald-500" />
                      Bagaimana perasaanmu setelah bernapas?
                    </h4>
                    <p className="text-xs text-muted-foreground">
                      Simpan catatan ini agar progres pemulihanmu terekam di Analitik Belajar.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {BREATHING_MOODS.map((m) => (
                    <button
                      key={m.key}
                      type="button"
                      onClick={() => setMoodAfter(m.key)}
                      className={`px-3 py-1.5 rounded-full text-xs border transition-colors cursor-pointer ${
                        moodAfter === m.key
                          ? "bg-emerald-600 text-white border-emerald-600 font-medium"
                          : "bg-background border-border text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <Button
                    type="button"
                    size="sm"
                    disabled={isSaving}
                    onClick={() => handleSaveSession()}
                    className="gap-1.5 cursor-pointer"
                  >
                    <Save className="h-3.5 w-3.5" />
                    {isSaving ? "Menyimpan..." : "Simpan ke Riwayat & Analitik"}
                  </Button>
                  {onFinishClose && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={onFinishClose}
                      className="cursor-pointer"
                    >
                      Tutup Tanpa Simpan
                    </Button>
                  )}
                </div>
              </>
            ) : (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <CheckCircle2 className="h-5 w-5 text-emerald-500 shrink-0" />
                  <div>
                    <p className="text-sm font-semibold text-foreground">
                      Sesi tersimpan ({formatSecToMMSS(savedSession.durationSec)} · {savedSession.cycles} siklus)
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Tercatat di halaman Analitik Belajar dan konteks AI Coach.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {onFinishClose ? (
                    <Button type="button" size="sm" onClick={onFinishClose} className="cursor-pointer gap-1.5">
                      Lanjut Belajar
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  ) : (
                    <Link href="/app/focus">
                      <Button type="button" size="sm" className="cursor-pointer gap-1.5">
                        Mulai Fokus Belajar
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Button>
                    </Link>
                  )}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
