"use client";

import * as React from "react";
import {
  getActiveFocusSessionAction,
  startFocusSessionAction,
  pauseFocusSessionAction,
  resumeFocusSessionAction,
  endFocusSessionAction,
  discardFocusSessionAction,
  extendFocusSessionAction,
  heartbeatFocusSessionAction,
  getTodayCompletedCyclesAction,
  getStudyPreferencesAction,
  updateStudyPreferencesAction,
  updateActiveSessionContextAction,
  updateSessionNoteAction,
} from "@/actions/focus";
import {
  ActiveFocusSessionDto,
  StudyPreferenceDto,
  FloatMode,
  AlertIntensity,
  HEARTBEAT_INTERVAL_MS,
} from "@/types/focus";
import { FocusMode, FocusSessionStatus } from "@prisma/client";
import {
  soundEffects,
  startRepeatingAlarm,
  stopRepeatingAlarm,
  playAlarmSample,
  startAmbientSound,
  setAmbientSoundVolume,
  stopAmbientSound,
} from "@/lib/focus/sounds";
import type { AmbientSoundKind } from "@/lib/focus/ambient-presets";
import {
  resolveFocusSessionProgress,
  getFocusClock,
  FocusClockPhase,
  formatSecToMMSS,
  reconcileFocusSessionState,
  parsePersistedBreakState,
} from "@/lib/focus/session-logic";
import { sanitizeClientErrorMessage } from "@/lib/error-handling";
import { toast } from "sonner";

function reportFocusClientError(source: string, err: unknown) {
  if (typeof window === "undefined") return;
  const message =
    err instanceof Error ? err.message : typeof err === "string" ? err : "Unknown focus error";
  const stack = err instanceof Error ? err.stack : undefined;
  void fetch("/api/audit/client-error", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      source,
      message: message.slice(0, 400),
      stack: stack ? stack.slice(0, 600) : undefined,
      url: window.location.pathname,
    }),
  }).catch(() => {});
}

export type BreakType = "SHORT_BREAK" | "LONG_BREAK" | "NONE";

/**
 * Fase 0 boundary note (persisted in Fase 1): `ClientBreakState` saat ini bersifat ephemeral di
 * React state. Pada Fase 1, state ini akan diserialisasikan dengan schema tervalidasi ke
 * `localStorage` (`orbit:break-state:v1`) dan disinkronkan saat recovery lintas tab.
 */
export interface ClientBreakState {
  type: BreakType;
  plannedSec: number;
  accumulatedSec: number;
  lastResumedAt: number | null; // ms timestamp
  status: "RUNNING" | "PAUSED" | "COMPLETED";
}

export interface FocusSummaryData {
  id: string;
  status: FocusSessionStatus;
  focusSec: number;
  plannedSec: number;
  mode: FocusMode;
  note: string | null;
  course?: { id: string; name: string; code: string | null } | null;
  task?: { id: string; title: string } | null;
}

interface FocusTimerContextType {
  activeSession: ActiveFocusSessionDto | null;
  breakState: ClientBreakState;
  preferences: StudyPreferenceDto | null;
  completedCycles: number;
  isLoading: boolean;

  // Selected context (Course, Task, Mode)
  selectedCourseId: string | null;
  selectedTaskId: string | null;
  selectedMode: FocusMode;
  changeContext: (data: {
    courseId?: string | null;
    taskId?: string | null;
    mode?: FocusMode;
  }) => Promise<void>;

  // Action states & version
  isActionPending: boolean;
  clockPhase: FocusClockPhase;

  // Computed live times (updated via wall-clock timestamp delta)
  elapsedSec: number;
  focusSec: number;
  remainingSec: number;
  overdueSec: number;
  isOverdue: boolean;
  isTargetReached: boolean;
  progressPercent: number;
  isBreakActive: boolean;

  // Alarm & Alert state
  isAlarmActive: boolean;
  stopAlarm: () => void;
  playTestAlarm: (intensity?: AlertIntensity, volume?: number) => void;

  // Summary state after session ends
  summarySession: FocusSummaryData | null;
  dismissSummary: () => void;
  saveSummaryNote: (note: string) => Promise<boolean>;

  // Session Actions
  startFocus: (overrides?: {
    mode?: FocusMode;
    plannedSec?: number;
    courseId?: string | null;
    taskId?: string | null;
  }) => Promise<boolean>;
  pause: () => Promise<void>;
  resume: () => Promise<void>;
  endSession: (note?: string) => Promise<{ action: "SAVED" | "DISCARDED"; status?: FocusSessionStatus | null }>;
  discardSession: () => Promise<void>;
  extendFocus: () => Promise<void>;

  // Backward compatibility aliases
  complete: (note?: string) => Promise<void>;
  stopEarly: (note?: string) => Promise<void>;
  cancel: () => Promise<void>;

  // Break actions
  startBreak: (type: "SHORT_BREAK" | "LONG_BREAK", customPlannedSec?: number) => void;
  pauseBreak: () => void;
  resumeBreak: () => void;
  skipBreak: () => void;

  // Notifications & Sound
  soundEnabled: boolean;
  setSoundEnabled: (enabled: boolean) => void;
  ambientSound: AmbientSoundKind;
  setAmbientSound: (kind: AmbientSoundKind) => void;
  ambientVolume: number;
  setAmbientVolume: (volume: number) => void;
  soundVolume: number;
  setSoundVolume: (volume: number) => void;
  alertIntensity: AlertIntensity;
  setAlertIntensity: (intensity: AlertIntensity) => void;
  floatMode: FloatMode;
  setFloatMode: (mode: FloatMode) => void;
  notificationsEnabled: boolean;
  requestNotificationPermission: () => Promise<boolean>;

  // Picture-in-Picture
  isPipSupported: boolean;
  isPipActive: boolean;
  pipWindow: Window | null;
  requestPip: () => Promise<boolean>;
  closePip: () => void;

  refreshActiveSession: () => Promise<void>;
  refreshPreferences: () => Promise<void>;
}

const FocusTimerContext = React.createContext<FocusTimerContextType | null>(null);

const STORAGE_KEY_BREAK = "orbit_focus_break_state";
const STORAGE_KEY_SOUND = "orbit_focus_sound_enabled";
const STORAGE_KEY_NOTIF = "orbit_focus_notif_enabled";
const STORAGE_KEY_AMBIENT_VOL = "orbit_focus_ambient_volume";

// Polyfill type for Document Picture-in-Picture
interface DocumentPictureInPictureOptions {
  width?: number;
  height?: number;
  disallowReturnToOpener?: boolean;
}

interface DocumentPictureInPicture {
  requestWindow(options?: DocumentPictureInPictureOptions): Promise<Window>;
  window: Window | null;
  onenter: ((event: Event) => void) | null;
}

declare global {
  interface Window {
    documentPictureInPicture?: DocumentPictureInPicture;
  }
}

export function FocusTimerProvider({ children }: { children: React.ReactNode }) {
  const [activeSession, setActiveSession] = React.useState<ActiveFocusSessionDto | null>(null);
  const [preferences, setPreferences] = React.useState<StudyPreferenceDto | null>(null);
  const [completedCycles, setCompletedCycles] = React.useState<number>(0);
  const [isLoading, setIsLoading] = React.useState<boolean>(true);
  const [isActionPending, setIsActionPending] = React.useState<boolean>(false);

  // State version tracking: Klien hanya menerima snapshot dengan version >= yang dimilikinya
  const sessionVersionRef = React.useRef<number>(0);
  const mutationSeqRef = React.useRef<number>(0);

  const reconcileSession = React.useCallback(
    (
      incoming: ActiveFocusSessionDto | null,
      incomingVersion?: number,
      options?: { force?: boolean; mutationSeq?: number; backgroundStartSeq?: number }
    ) => {
      const outcome = reconcileFocusSessionState({
        currentVersion: sessionVersionRef.current,
        currentMutationSeq: mutationSeqRef.current,
        incoming,
        incomingVersion,
        options,
      });

      if (outcome.accepted) {
        sessionVersionRef.current = outcome.nextVersion;
        setActiveSession(outcome.nextSession);
      } else {
        console.warn(
          `[FocusTimer] Menolak snapshot basi (v${incomingVersion ?? incoming?.version} vs v${sessionVersionRef.current})`
        );
      }
    },
    []
  );

  const refreshActiveSession = React.useCallback(async () => {
    const bgSeq = mutationSeqRef.current;
    try {
      const active = await getActiveFocusSessionAction();
      reconcileSession(active, undefined, { backgroundStartSeq: bgSeq });
    } catch {
      // ignore
    }
  }, [reconcileSession]);

  // Selected context (Course / Task / Mode)
  const [selectedCourseId, setSelectedCourseId] = React.useState<string | null>(null);
  const [selectedTaskId, setSelectedTaskId] = React.useState<string | null>(null);
  const [selectedMode, setSelectedMode] = React.useState<FocusMode>(FocusMode.FOCUS);

  // Summary state after session ends
  const [summarySession, setSummarySession] = React.useState<FocusSummaryData | null>(null);

  // Sound & Notification Preferences
  const [soundEnabled, setSoundEnabledState] = React.useState<boolean>(true);
  const [ambientSound, setAmbientSoundState] = React.useState<AmbientSoundKind>("NONE");
  const [ambientVolume, setAmbientVolumeState] = React.useState<number>(60);
  const ambientVolumeRef = React.useRef<number>(60);
  const [notificationsEnabled, setNotificationsEnabledState] = React.useState<boolean>(false);
  const [isAlarmActive, setIsAlarmActive] = React.useState<boolean>(false);

  React.useEffect(() => {
    ambientVolumeRef.current = ambientVolume;
  }, [ambientVolume]);

  // Document Picture-in-Picture state
  const [pipWindow, setPipWindow] = React.useState<Window | null>(null);
  const [isPipSupported, setIsPipSupported] = React.useState<boolean>(false);

  // Client-side Break State
  const [breakState, setBreakState] = React.useState<ClientBreakState>({
    type: "NONE",
    plannedSec: 300,
    accumulatedSec: 0,
    lastResumedAt: null,
    status: "COMPLETED",
  });

  // Current tick timestamp for real-time reactive calculations
  const [nowMs, setNowMs] = React.useState<number>(0);

  // Track if completion alarm was already fired for this specific session
  const alarmTriggeredSessionIdRef = React.useRef<string | null>(null);
  const notifiedBreakRef = React.useRef<boolean>(false);

  // Forward ref for startFocus to allow safe calling before lexical declaration
  const startFocusRef = React.useRef<
    (overrides?: {
      mode?: FocusMode;
      plannedSec?: number;
      courseId?: string | null;
      taskId?: string | null;
    }) => Promise<boolean>
  >(async () => false);

  // 1. Initial Load: active session, preferences, today's cycles from DB
  React.useEffect(() => {
    setNowMs(Date.now());
    let mounted = true;

    if (typeof window !== "undefined") {
      setIsPipSupported("documentPictureInPicture" in window);

      const savedSound = localStorage.getItem(STORAGE_KEY_SOUND);
      if (savedSound !== null) setSoundEnabledState(savedSound === "true");

      const savedNotif = localStorage.getItem(STORAGE_KEY_NOTIF);
      if (savedNotif !== null) setNotificationsEnabledState(savedNotif === "true");

      const savedAmbientVol = localStorage.getItem(STORAGE_KEY_AMBIENT_VOL);
      if (savedAmbientVol !== null) {
        const parsedVol = Number(savedAmbientVol);
        if (Number.isFinite(parsedVol) && parsedVol >= 5 && parsedVol <= 100) {
          setAmbientVolumeState(parsedVol);
          ambientVolumeRef.current = parsedVol;
        }
      }

      const restoredBreak = parsePersistedBreakState(localStorage.getItem(STORAGE_KEY_BREAK));
      if (restoredBreak) {
        setBreakState(restoredBreak);
      }
    }

    async function init() {
      try {
        const [active, pref, cyclesToday] = await Promise.all([
          getActiveFocusSessionAction(),
          getStudyPreferencesAction(),
          getTodayCompletedCyclesAction(),
        ]);
        if (mounted) {
          reconcileSession(active);
          setPreferences(pref);
          setCompletedCycles(cyclesToday);

          if (active) {
            setSelectedCourseId(active.courseId);
            setSelectedTaskId(active.taskId);
            setSelectedMode(active.mode);
          } else if (pref) {
            setSelectedCourseId(pref.lastCourseId ?? null);
            setSelectedTaskId(pref.lastTaskId ?? null);
            setSelectedMode(pref.lastMode ?? FocusMode.FOCUS);
          }
        }
      } catch (err) {
        console.error("Gagal memuat sesi fokus aktif:", err);
      } finally {
        if (mounted) setIsLoading(false);
      }
    }

    init();

    return () => {
      mounted = false;
    };
  }, [reconcileSession]);

  // Save break state to localStorage
  React.useEffect(() => {
    if (typeof window !== "undefined") {
      localStorage.setItem(STORAGE_KEY_BREAK, JSON.stringify(breakState));
    }
  }, [breakState]);

  const setSoundEnabled = (enabled: boolean) => {
    setSoundEnabledState(enabled);
    if (typeof window !== "undefined") {
      localStorage.setItem(STORAGE_KEY_SOUND, String(enabled));
    }
  };

  const setAmbientSound = React.useCallback((kind: AmbientSoundKind) => {
    setAmbientSoundState(kind);
    startAmbientSound(kind, ambientVolumeRef.current);
  }, []);

  const setAmbientVolume = React.useCallback((volume: number) => {
    const clamped = Math.max(5, Math.min(100, Math.round(volume)));
    setAmbientVolumeState(clamped);
    ambientVolumeRef.current = clamped;
    setAmbientSoundVolume(clamped);
    if (typeof window !== "undefined") {
      localStorage.setItem(STORAGE_KEY_AMBIENT_VOL, String(clamped));
    }
  }, []);

  // Hentikan ambient bila provider benar-benar unmount (mis. logout dari /home)
  React.useEffect(() => {
    return () => {
      stopAmbientSound();
    };
  }, []);

  const setSoundVolume = (volume: number) => {
    setPreferences((prev) => (prev ? { ...prev, soundVolume: volume } : null));
  };

  const setAlertIntensity = (intensity: AlertIntensity) => {
    setPreferences((prev) => (prev ? { ...prev, alertIntensity: intensity } : null));
  };

  const setFloatMode = (mode: FloatMode) => {
    setPreferences((prev) => (prev ? { ...prev, floatMode: mode } : null));
  };

  // Clock tick & Visibility/Focus listeners
  React.useEffect(() => {
    const updateTick = () => {
      setNowMs(Date.now());
    };

    const interval = setInterval(updateTick, 500);

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        updateTick();
      }
    };
    const onWindowFocus = () => {
      updateTick();
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("focus", onWindowFocus);

    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("focus", onWindowFocus);
    };
  }, []);

  // Heartbeat sender: every 150 seconds (LIMITS.FOCUS_HEARTBEAT_INTERVAL_MS) while session is RUNNING
  const activeSessionId = activeSession?.id;
  const activeSessionStatus = activeSession?.status;
  React.useEffect(() => {
    if (!activeSessionId || activeSessionStatus !== FocusSessionStatus.RUNNING) {
      return;
    }

    const interval = setInterval(() => {
      heartbeatFocusSessionAction(activeSessionId).catch(() => {});
    }, HEARTBEAT_INTERVAL_MS);

    return () => clearInterval(interval);
  }, [activeSessionId, activeSessionStatus]);

  // Fire desktop notification helper (with requireInteraction)
  const triggerDesktopNotification = React.useCallback(
    (title: string, body: string) => {
      if (!notificationsEnabled) return;
      if (typeof window !== "undefined" && "Notification" in window) {
        if (Notification.permission === "granted") {
          try {
            new Notification(title, {
              body,
              icon: "/icon-192.png",
              requireInteraction: true,
            });
          } catch {
            // ignore
          }
        }
      }
    },
    [notificationsEnabled]
  );

  // Accurate Wall-clock calculations via pure getFocusClock
  const isBreakActive = breakState.type !== "NONE" && breakState.status !== "COMPLETED";

  let elapsedSec = 0;
  let focusSec = 0;
  let remainingSec = 0;
  let overdueSec = 0;
  let isOverdue = false;
  let isTargetReached = false;
  let progressPercent = 0;
  let clockPhase: FocusClockPhase = "PAUSED";

  if (isBreakActive) {
    let currentBreakSec = breakState.accumulatedSec;
    if (breakState.status === "RUNNING" && breakState.lastResumedAt && nowMs > 0) {
      currentBreakSec += Math.max(0, Math.floor((nowMs - breakState.lastResumedAt) / 1000));
    }
    elapsedSec = currentBreakSec;
    focusSec = currentBreakSec;
    remainingSec = Math.max(0, breakState.plannedSec - currentBreakSec);
    progressPercent =
      breakState.plannedSec > 0
        ? Math.min(100, Math.round((currentBreakSec / breakState.plannedSec) * 100))
        : 100;
    clockPhase = breakState.status === "RUNNING" ? "RUNNING" : "PAUSED";
  } else if (activeSession) {
    const clock = getFocusClock(activeSession, nowMs);
    clockPhase = clock.phase;
    focusSec = clock.focusSec;
    remainingSec = clock.remainingSec;
    isTargetReached = clock.phase === "TARGET_REACHED";

    // Hitung overdueSec dan auto-completion 10 menit
    const evaluation = resolveFocusSessionProgress(
      {
        mode: activeSession.mode,
        plannedSec: activeSession.plannedSec,
        startedAt: activeSession.startedAt,
        lastResumedAt: activeSession.lastResumedAt,
        accumulatedSec: activeSession.accumulatedSec,
        lastSeenAt: activeSession.lastSeenAt,
        status: activeSession.status,
      },
      nowMs
    );

    elapsedSec = evaluation.elapsedSec;
    overdueSec = evaluation.overdueSec;
    isOverdue = evaluation.overdueSec > 0;

    if (activeSession.mode === FocusMode.STOPWATCH || activeSession.mode === FocusMode.FLOWTIME) {
      remainingSec = 0;
      progressPercent = 100;
    } else {
      progressPercent =
        activeSession.plannedSec > 0
          ? Math.min(100, Math.round((focusSec / activeSession.plannedSec) * 100))
          : 100;
    }
  }

  // Lazy client status sync if auto-completed (>10m overdue)
  const isAutoCompletedSession = Boolean(
    activeSession &&
      activeSession.mode === FocusMode.FOCUS &&
      overdueSec >= 600 &&
      activeSession.status === FocusSessionStatus.RUNNING
  );
  const plannedSecForSync = activeSession?.plannedSec;
  React.useEffect(() => {
    if (isAutoCompletedSession) {
      const autoCompletedVersion = sessionVersionRef.current + 1;
      sessionVersionRef.current = autoCompletedVersion;
      setActiveSession((prev) =>
        prev
          ? {
              ...prev,
              status: FocusSessionStatus.COMPLETED,
              accumulatedSec: plannedSecForSync ?? prev.plannedSec,
              version: autoCompletedVersion,
            }
          : null
      );
    }
  }, [isAutoCompletedSession, plannedSecForSync]);

  // Masukan tidak valid: muat ulang satu kali dari server dan catat console.error
  const invalidReloadTriggeredRef = React.useRef(false);
  React.useEffect(() => {
    if (clockPhase === "INVALID" && activeSession) {
      console.error(
        "[FocusTimer] Masukan timer tidak valid (RUNNING tanpa lastResumedAt atau NaN):",
        activeSession
      );
      if (!invalidReloadTriggeredRef.current) {
        invalidReloadTriggeredRef.current = true;
        refreshActiveSession().finally(() => {
          setTimeout(() => {
            invalidReloadTriggeredRef.current = false;
          }, 3000);
        });
      }
    } else {
      invalidReloadTriggeredRef.current = false;
    }
  }, [clockPhase, activeSession, refreshActiveSession]);

  // Alarm sound & Flashing Tab Title
  const stopAlarm = React.useCallback(() => {
    setIsAlarmActive(false);
    stopRepeatingAlarm();
  }, []);

  const playTestAlarm = React.useCallback(
    (intensity?: AlertIntensity, volume?: number) => {
      const effIntensity = intensity || preferences?.alertIntensity || AlertIntensity.NORMAL;
      const effVolume = volume !== undefined ? volume : (preferences?.soundVolume ?? 80);
      playAlarmSample(effIntensity, effVolume);
    },
    [preferences?.alertIntensity, preferences?.soundVolume]
  );

  // Dynamic Tab Title: Menampilkan waktu fokus/istirahat secara real-time pada tab browser
  const originalTitleRef = React.useRef<string>("");

  React.useEffect(() => {
    if (typeof document === "undefined") return;

    // Simpan judul asli saat pertama kali atau saat judul tidak sedang menampilkan timer
    if (
      !originalTitleRef.current ||
      (!document.title.startsWith("(") && !document.title.startsWith("🔔"))
    ) {
      originalTitleRef.current = document.title || "Orbit";
    }

    const baseTitle = originalTitleRef.current || "Orbit";

    // 1. Jika alarm aktif: kedipkan notifikasi alarm
    if (isAlarmActive) {
      let flag = false;
      const interval = setInterval(() => {
        document.title = flag ? "🔔 Fokus Selesai!" : `(Target Tercapai) ${baseTitle}`;
        flag = !flag;
      }, 1000);

      return () => {
        clearInterval(interval);
        document.title = baseTitle;
      };
    }

    // 2. Jika target tercapai (fokus selesai, sebelum atau sesudah alarm di-mute)
    if (activeSession && activeSession.mode === FocusMode.FOCUS && isTargetReached) {
      document.title = `(Target Tercapai) ${baseTitle}`;
      return () => {
        document.title = baseTitle;
      };
    }

    // 3. Sesi Fokus Aktif (Pomodoro, Flowtime, atau Stopwatch)
    if (activeSession && !isBreakActive) {
      const isRunning = activeSession.status === FocusSessionStatus.RUNNING;
      const isOpenEnded =
        activeSession.mode === FocusMode.STOPWATCH || activeSession.mode === FocusMode.FLOWTIME;
      const timeText = isOpenEnded ? formatSecToMMSS(focusSec) : formatSecToMMSS(remainingSec);
      const modeLabel =
        activeSession.mode === FocusMode.FLOWTIME
          ? "Flowtime"
          : activeSession.mode === FocusMode.STOPWATCH
          ? "Stopwatch"
          : "Fokus";

      if (isRunning) {
        document.title = `(${timeText}) ${modeLabel} | ${baseTitle}`;
      } else {
        document.title = `(⏸️ ${timeText}) ${modeLabel} | ${baseTitle}`;
      }

      return () => {
        document.title = baseTitle;
      };
    }

    // 4. Sesi Istirahat Aktif
    if (isBreakActive) {
      const isRunning = breakState.status === "RUNNING";
      const timeText = formatSecToMMSS(remainingSec);

      if (isRunning) {
        document.title = `(${timeText}) Istirahat | ${baseTitle}`;
      } else {
        document.title = `(⏸️ ${timeText}) Istirahat | ${baseTitle}`;
      }

      return () => {
        document.title = baseTitle;
      };
    }

    // 5. Tidak ada sesi aktif -> Kembalikan judul asli
    document.title = baseTitle;
  }, [
    activeSession,
    isBreakActive,
    breakState.status,
    remainingSec,
    focusSec,
    isTargetReached,
    isAlarmActive,
  ]);

  // Trigger completion alarm when target reached in FOCUS mode
  React.useEffect(() => {
    if (
      activeSession &&
      activeSession.mode === FocusMode.FOCUS &&
      isTargetReached &&
      alarmTriggeredSessionIdRef.current !== activeSession.id
    ) {
      alarmTriggeredSessionIdRef.current = activeSession.id;

      if (soundEnabled) {
        setIsAlarmActive(true);
        startRepeatingAlarm(
          preferences?.alertIntensity || AlertIntensity.NORMAL,
          preferences?.soundVolume ?? 80,
          () => {
            setIsAlarmActive(false);
          }
        );
      }

      triggerDesktopNotification(
        "Sesi Fokus Selesai! 🎉",
        `Target fokus ${Math.round(activeSession.plannedSec / 60)} menit telah tercapai.`
      );
    }
  }, [
    activeSession,
    isTargetReached,
    soundEnabled,
    preferences?.alertIntensity,
    preferences?.soundVolume,
    triggerDesktopNotification,
  ]);

  // Trigger break completion notification
  React.useEffect(() => {
    if (
      isBreakActive &&
      remainingSec === 0 &&
      breakState.status === "RUNNING" &&
      !notifiedBreakRef.current
    ) {
      notifiedBreakRef.current = true;
      if (soundEnabled) soundEffects.playSessionComplete(preferences?.soundVolume ?? 80);
      triggerDesktopNotification(
        "Waktu Istirahat Selesai! ☕",
        "Siap untuk memulai siklus fokus berikutnya?"
      );

      // Selesaikan istirahat
      setBreakState((prev) => ({
        ...prev,
        status: "COMPLETED",
        accumulatedSec: prev.plannedSec,
      }));
    }
  }, [
    isBreakActive,
    remainingSec,
    breakState.status,
    soundEnabled,
    preferences?.soundVolume,
    triggerDesktopNotification,
  ]);

  // Request Notification permission
  const requestNotificationPermission = async (): Promise<boolean> => {
    if (typeof window !== "undefined" && "Notification" in window) {
      const permission = await Notification.requestPermission();
      const granted = permission === "granted";
      setNotificationsEnabledState(granted);
      localStorage.setItem(STORAGE_KEY_NOTIF, String(granted));
      return granted;
    }
    return false;
  };

  // Picture-in-Picture window management
  const requestPip = async (): Promise<boolean> => {
    if (typeof window === "undefined" || !("documentPictureInPicture" in window)) {
      toast.error("Browser tidak mendukung Document Picture-in-Picture");
      return false;
    }

    try {
      if (pipWindow && !pipWindow.closed) {
        pipWindow.focus();
        return true;
      }

      const win = await window.documentPictureInPicture!.requestWindow({
        width: 320,
        height: 180,
      });

      // 1. Salin atribut class, style, dan data-* dari <html>
      Array.from(document.documentElement.attributes).forEach((attr) => {
        if (attr.name === "class" || attr.name === "style" || attr.name.startsWith("data-")) {
          try {
            win.document.documentElement.setAttribute(attr.name, attr.value);
          } catch {
            // Abaikan error pada atribut tertentu
          }
        }
      });

      // 2. Salin atribut class, style, dan data-* dari <body>
      Array.from(document.body.attributes).forEach((attr) => {
        if (attr.name === "class" || attr.name === "style" || attr.name.startsWith("data-")) {
          try {
            win.document.body.setAttribute(attr.name, attr.value);
          } catch {
            // Abaikan error pada atribut tertentu
          }
        }
      });

      // 3. Salin styleSheets: setiap styleSheet dibungkus try/catch sendiri
      Array.from(document.styleSheets).forEach((sheet) => {
        try {
          if (sheet.cssRules) {
            const cssRules = Array.from(sheet.cssRules)
              .map((rule) => rule.cssText)
              .join("\n");
            const styleEl = win.document.createElement("style");
            styleEl.textContent = cssRules;
            win.document.head.appendChild(styleEl);
            return;
          }
        } catch {
          // Cross-origin atau security error saat membaca sheet.cssRules
        }

        if (sheet.href) {
          try {
            const linkEl = win.document.createElement("link");
            linkEl.rel = "stylesheet";
            if (sheet.type) linkEl.type = sheet.type;
            if (sheet.media?.mediaText) linkEl.media = sheet.media.mediaText;
            linkEl.href = sheet.href;
            win.document.head.appendChild(linkEl);
          } catch (err) {
            console.warn("Gagal menyalin link stylesheet ke PiP:", sheet.href, err);
          }
        }
      });

      // 4. Salin semua <style> di head (mode dev menyisipkan gaya sebagai tag style)
      Array.from(document.head.querySelectorAll("style")).forEach((styleEl) => {
        try {
          if (styleEl.textContent && styleEl.textContent.trim().length > 0) {
            const clone = styleEl.cloneNode(true) as HTMLStyleElement;
            win.document.head.appendChild(clone);
          }
        } catch (err) {
          console.warn("Gagal menyalin tag style ke PiP:", err);
        }
      });

      // 5. Salin adoptedStyleSheets bila didukung
      if ("adoptedStyleSheets" in document && "adoptedStyleSheets" in win.document) {
        try {
          win.document.adoptedStyleSheets = [...document.adoptedStyleSheets];
        } catch (err) {
          console.warn("Gagal menyalin adoptedStyleSheets ke PiP:", err);
        }
      }

      // 6. Style inline minimal pada body PiP dari computed style body utama
      try {
        const bodyComputed = window.getComputedStyle(document.body);
        const htmlComputed = window.getComputedStyle(document.documentElement);
        const isDark = document.documentElement.classList.contains("dark");

        const bgColor =
          bodyComputed.backgroundColor && bodyComputed.backgroundColor !== "rgba(0, 0, 0, 0)"
            ? bodyComputed.backgroundColor
            : htmlComputed.backgroundColor && htmlComputed.backgroundColor !== "rgba(0, 0, 0, 0)"
            ? htmlComputed.backgroundColor
            : isDark
            ? "#09090b"
            : "#ffffff";

        const textColor =
          bodyComputed.color || (isDark ? "#f4f4f5" : "#09090b");
        const fontFamily = bodyComputed.fontFamily || "system-ui, -apple-system, sans-serif";

        win.document.body.style.margin = "0";
        win.document.body.style.padding = "0";
        win.document.body.style.backgroundColor = bgColor;
        win.document.body.style.color = textColor;
        win.document.body.style.fontFamily = fontFamily;
        win.document.body.style.width = "100vw";
        win.document.body.style.height = "100vh";
        win.document.body.style.overflow = "hidden";
      } catch (err) {
        console.warn("Gagal mengatur inline style body PiP:", err);
      }

      // 7. Buat container dengan pipWindow.document.createElement dan pasang ke body PiP sebelum merender
      let container = win.document.getElementById("pip-root");
      if (!container) {
        container = win.document.createElement("div");
        container.id = "pip-root";
        container.style.width = "100%";
        container.style.height = "100%";
        container.style.display = "flex";
        container.style.flexDirection = "column";
        win.document.body.appendChild(container);
      }

      // 8. Event listener pembersihan pada pagehide
      const handlePageHide = () => {
        setPipWindow(null);
      };
      win.addEventListener("pagehide", handlePageHide);

      // Tutup PiP jika tab utama ditutup
      const handleMainUnload = () => {
        try {
          if (!win.closed) win.close();
        } catch {
          // Abaikan
        }
      };
      window.addEventListener("pagehide", handleMainUnload, { once: true });

      setPipWindow(win);
      return true;
    } catch (err) {
      console.error("Gagal membuka Document PiP:", err);
      toast.error("Gagal membuka jendela Picture-in-Picture");
      return false;
    }
  };

  const closePip = () => {
    if (pipWindow) {
      pipWindow.close();
      setPipWindow(null);
    }
  };

  // Action: Change Context (Course, Task, Mode)
  const changeContext = async (data: {
    courseId?: string | null;
    taskId?: string | null;
    mode?: FocusMode;
  }) => {
    if (data.courseId !== undefined) setSelectedCourseId(data.courseId);
    if (data.taskId !== undefined) setSelectedTaskId(data.taskId);
    if (data.mode !== undefined) setSelectedMode(data.mode);

    if (activeSession) {
      try {
        const res = await updateActiveSessionContextAction(activeSession.id, data);
        if (res.success && res.session) {
          reconcileSession(res.session, res.version, { force: true });
        } else if (!res.success) {
          toast.error(res.error);
          if (res.code === "SESSION_INACTIVE") {
            await refreshActiveSession();
          }
        }
      } catch (err: unknown) {
        reportFocusClientError("FocusClient:changeContext", err);
        toast.error(sanitizeClientErrorMessage(err, "Gagal memperbarui konteks sesi"));
        await refreshActiveSession();
      }
    } else {
      // Simpan ke preferensi bila belum ada sesi aktif
      try {
        await updateStudyPreferencesAction({
          lastCourseId: data.courseId,
          lastTaskId: data.taskId,
          lastMode: data.mode,
        });
      } catch {
        // ignore
      }
    }
  };

  // Sinkronisasi state istirahat lintas tab secara aman (Fase 1)
  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const handleStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY_BREAK) return;
      const synced = parsePersistedBreakState(e.newValue);
      if (synced) {
        setBreakState(synced);
      } else {
        setBreakState({
          type: "NONE",
          plannedSec: 300,
          accumulatedSec: 0,
          lastResumedAt: null,
          status: "COMPLETED",
        });
      }
    };
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  // Action: Start Break helper (mendukung durasi proporsional Flowtime)
  const startBreak = (type: "SHORT_BREAK" | "LONG_BREAK", customPlannedSec?: number) => {
    stopAlarm();
    if (soundEnabled) soundEffects.playClick();
    const defaultPlanned =
      type === "LONG_BREAK"
        ? preferences?.longBreakDuration || 900
        : preferences?.shortBreakDuration || 300;
    const plannedSec =
      customPlannedSec && Number.isFinite(customPlannedSec) && customPlannedSec >= 60
        ? Math.round(customPlannedSec)
        : defaultPlanned;

    notifiedBreakRef.current = false;
    setBreakState({
      type,
      plannedSec,
      accumulatedSec: 0,
      lastResumedAt: Date.now(),
      status: "RUNNING",
    });
  };

  // Action: Start Focus
  const startFocus = async (overrides?: {
    mode?: FocusMode;
    plannedSec?: number;
    courseId?: string | null;
    taskId?: string | null;
  }): Promise<boolean> => {
    if (isActionPending) return false;
    setIsActionPending(true);
    try {
      stopAlarm();
      if (soundEnabled) soundEffects.playClick();

      setBreakState({
        type: "NONE",
        plannedSec: 300,
        accumulatedSec: 0,
        lastResumedAt: null,
        status: "COMPLETED",
      });

      const mode = overrides?.mode ?? selectedMode ?? preferences?.lastMode ?? FocusMode.FOCUS;
      const plannedSec = overrides?.plannedSec ?? preferences?.focusDuration ?? 1500;
      const courseId =
        overrides?.courseId !== undefined
          ? overrides.courseId
          : selectedCourseId ?? preferences?.lastCourseId ?? null;
      const taskId =
        overrides?.taskId !== undefined
          ? overrides.taskId
          : selectedTaskId ?? preferences?.lastTaskId ?? null;

      const clientSessionId = `fs_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
      const seq = ++mutationSeqRef.current;
      const res = await startFocusSessionAction({
        clientSessionId,
        mode,
        plannedSec,
        courseId,
        taskId,
      });

      if (res.success && res.session) {
        reconcileSession(res.session, res.version, { mutationSeq: seq, force: true });
        setSummarySession(null);
        alarmTriggeredSessionIdRef.current = null;
        return true;
      }
      if (!res.success) {
        toast.error(res.error);
        if (res.code === "ALREADY_ACTIVE" || res.code === "SESSION_INACTIVE") {
          await refreshActiveSession();
        }
      }
      return false;
    } catch (err: unknown) {
      reportFocusClientError("FocusClient:startFocus", err);
      toast.error(sanitizeClientErrorMessage(err, "Gagal memulai sesi fokus"));
      await refreshActiveSession();
      return false;
    } finally {
      setIsActionPending(false);
    }
  };

  React.useEffect(() => {
    startFocusRef.current = startFocus;
  });

  // Action: Pause Focus
  const pause = async () => {
    if (!activeSession || isActionPending) return;
    setIsActionPending(true);
    const seq = ++mutationSeqRef.current;
    try {
      stopAlarm();
      if (soundEnabled) soundEffects.playClick();

      // Optimistic update: version naik 1, freeze durasi berjalan di getFocusClock
      const optimisticVersion = sessionVersionRef.current + 1;
      sessionVersionRef.current = optimisticVersion;
      const currentClock = getFocusClock(activeSession, Date.now());

      setActiveSession((prev) =>
        prev
          ? {
              ...prev,
              accumulatedSec: currentClock.focusSec,
              lastResumedAt: null,
              status: FocusSessionStatus.PAUSED,
              version: optimisticVersion,
            }
          : null
      );

      const res = await pauseFocusSessionAction(activeSession.id);
      if (res.success && res.session) {
        reconcileSession(res.session, res.version, { mutationSeq: seq, force: true });
      } else if (!res.success) {
        toast.error(res.error);
        await refreshActiveSession();
      }
    } catch (err: unknown) {
      reportFocusClientError("FocusClient:pause", err);
      toast.error(sanitizeClientErrorMessage(err, "Gagal menjeda sesi"));
      await refreshActiveSession();
    } finally {
      setIsActionPending(false);
    }
  };

  // Action: Resume Focus
  const resume = async () => {
    if (!activeSession || isActionPending) return;
    setIsActionPending(true);
    const seq = ++mutationSeqRef.current;
    try {
      stopAlarm();
      if (soundEnabled) soundEffects.playClick();

      // Optimistic update: version naik 1, set lastResumedAt ISO dengan 'Z'
      const optimisticVersion = sessionVersionRef.current + 1;
      sessionVersionRef.current = optimisticVersion;
      const nowIso = new Date().toISOString();

      setActiveSession((prev) =>
        prev
          ? {
              ...prev,
              lastResumedAt: nowIso,
              status: FocusSessionStatus.RUNNING,
              version: optimisticVersion,
            }
          : null
      );

      const res = await resumeFocusSessionAction(activeSession.id);
      if (res.success && res.session) {
        reconcileSession(res.session, res.version, { mutationSeq: seq, force: true });
      } else if (!res.success) {
        toast.error(res.error);
        await refreshActiveSession();
      }
    } catch (err: unknown) {
      reportFocusClientError("FocusClient:resume", err);
      toast.error(sanitizeClientErrorMessage(err, "Gagal melanjutkan sesi"));
      await refreshActiveSession();
    } finally {
      setIsActionPending(false);
    }
  };

  // Action: Extend Focus (+5 menit)
  const extendFocus = async () => {
    if (!activeSession || isActionPending) return;
    setIsActionPending(true);
    const seq = ++mutationSeqRef.current;
    try {
      stopAlarm();
      if (soundEnabled) soundEffects.playClick();

      // Optimistic update: langsung pindahkan UI dari "Target tercapai / 25:00 selesai"
      // ke target baru (+300 detik), status RUNNING, waktu dihitung lagi dari sekarang
      const optimisticTarget = activeSession.plannedSec + 300;
      const optimisticAccumulated = activeSession.plannedSec;
      const nowIso = new Date().toISOString();
      const optimisticVersion = sessionVersionRef.current + 1;
      sessionVersionRef.current = optimisticVersion;

      setActiveSession((prev) =>
        prev
          ? {
              ...prev,
              plannedSec: optimisticTarget,
              initialPlannedSec: prev.initialPlannedSec ?? prev.plannedSec,
              accumulatedSec: optimisticAccumulated,
              lastResumedAt: nowIso,
              status: FocusSessionStatus.RUNNING,
              version: optimisticVersion,
            }
          : null
      );

      const res = await extendFocusSessionAction(activeSession.id);
      if (res.success && res.session) {
        reconcileSession(res.session, res.version, { mutationSeq: seq, force: true });
        alarmTriggeredSessionIdRef.current = null;
      } else if (!res.success) {
        toast.error(res.error);
        await refreshActiveSession();
      }
    } catch (err: unknown) {
      reportFocusClientError("FocusClient:extendFocus", err);
      toast.error(sanitizeClientErrorMessage(err, "Gagal memperpanjang sesi"));
      await refreshActiveSession();
    } finally {
      setIsActionPending(false);
    }
  };

  // Action: End Session (Single "Akhiri" button)
  const endSession = async (
    note?: string
  ): Promise<{ action: "SAVED" | "DISCARDED"; status?: FocusSessionStatus | null }> => {
    if (!activeSession || isActionPending) return { action: "DISCARDED" };
    setIsActionPending(true);
    try {
      stopAlarm();
      const res = await endFocusSessionAction(activeSession.id, note);

      if (!res.success) {
        toast.error(res.error);
        if (res.code === "SESSION_INACTIVE") {
          await refreshActiveSession();
          const todayCycles = await getTodayCompletedCyclesAction().catch(() => completedCycles);
          setCompletedCycles(todayCycles);
        }
        return { action: "DISCARDED" };
      }

      if (res.action === "DISCARDED") {
        reconcileSession(null);
        alarmTriggeredSessionIdRef.current = null;
        return { action: "DISCARDED" };
      }

      // Sesi tersimpan
      if (soundEnabled) soundEffects.playSessionComplete(preferences?.soundVolume ?? 80);
      reconcileSession(null);
      alarmTriggeredSessionIdRef.current = null;

      // Update summary session untuk layar ringkasan
      if (res.session) {
        setSummarySession({
          id: res.session.id,
          status: res.status,
          focusSec: res.accumulatedSec,
          plannedSec: res.session.plannedSec,
          mode: res.session.mode,
          note: res.session.note,
          course: res.session.course,
          task: res.session.task,
        });
      }

      // Refresh siklus hari ini dari server
      const todayCycles = await getTodayCompletedCyclesAction();
      setCompletedCycles(todayCycles);

      // "Akhiri" menyelesaikan sesi dan kembali ke Siap tanpa istirahat otomatis
      return { action: "SAVED", status: res.status };
    } catch (err: unknown) {
      reportFocusClientError("FocusClient:endSession", err);
      toast.error(sanitizeClientErrorMessage(err, "Gagal mengakhiri sesi"));
      await refreshActiveSession();
      return { action: "DISCARDED" };
    } finally {
      setIsActionPending(false);
    }
  };

  // Action: Discard Session ("Buang sesi")
  const discardSession = async () => {
    if (!activeSession || isActionPending) return;
    setIsActionPending(true);
    try {
      stopAlarm();
      const res = await discardFocusSessionAction(activeSession.id);
      if (!res.success) {
        toast.error(res.error);
        if (res.code === "SESSION_INACTIVE") {
          await refreshActiveSession();
        }
        return;
      }
      reconcileSession(null);
      setSummarySession(null);
      alarmTriggeredSessionIdRef.current = null;
    } catch (err: unknown) {
      reportFocusClientError("FocusClient:discardSession", err);
      toast.error(sanitizeClientErrorMessage(err, "Gagal membuang sesi"));
      await refreshActiveSession();
    } finally {
      setIsActionPending(false);
    }
  };

  // Backward compatibility aliases
  const complete = async (note?: string) => {
    await endSession(note);
  };
  const stopEarly = async (note?: string) => {
    await endSession(note);
  };
  const cancel = async () => {
    await discardSession();
  };

  // Action: Break actions
  const pauseBreak = () => {
    if (!isBreakActive || breakState.status !== "RUNNING") return;
    if (soundEnabled) soundEffects.playClick();
    let current = breakState.accumulatedSec;
    if (breakState.lastResumedAt) {
      current += Math.max(0, Math.floor((Date.now() - breakState.lastResumedAt) / 1000));
    }
    setBreakState((prev) => ({
      ...prev,
      accumulatedSec: current,
      lastResumedAt: null,
      status: "PAUSED",
    }));
  };

  const resumeBreak = () => {
    if (!isBreakActive || breakState.status !== "PAUSED") return;
    if (soundEnabled) soundEffects.playClick();
    setBreakState((prev) => ({
      ...prev,
      lastResumedAt: Date.now(),
      status: "RUNNING",
    }));
  };

  const skipBreak = () => {
    if (!isBreakActive) return;
    if (soundEnabled) soundEffects.playClick();
    setBreakState({
      type: "NONE",
      plannedSec: 300,
      accumulatedSec: 0,
      lastResumedAt: null,
      status: "COMPLETED",
    });
  };

  // Action: Save Summary Note (Auto-save tanpa menaikkan sessionVersion atau toast)
  const saveSummaryNote = async (note: string): Promise<boolean> => {
    if (!summarySession) return false;
    try {
      const res = await updateSessionNoteAction(summarySession.id, note);
      if (res && res.success) {
        setSummarySession((prev) => (prev ? { ...prev, note } : null));
        return true;
      }
      return false;
    } catch {
      return false;
    }
  };

  const dismissSummary = () => {
    setSummarySession(null);
  };

  const refreshPreferences = async () => {
    try {
      const pref = await getStudyPreferencesAction();
      setPreferences(pref);
    } catch {
      // ignore
    }
  };

  return (
    <FocusTimerContext.Provider
      value={{
        activeSession,
        breakState,
        preferences,
        completedCycles,
        isLoading,
        isActionPending,
        clockPhase,

        selectedCourseId,
        selectedTaskId,
        selectedMode,
        changeContext,

        elapsedSec,
        focusSec,
        remainingSec,
        overdueSec,
        isOverdue,
        isTargetReached,
        progressPercent,
        isBreakActive,

        isAlarmActive,
        stopAlarm,
        playTestAlarm,

        summarySession,
        dismissSummary,
        saveSummaryNote,

        startFocus,
        pause,
        resume,
        endSession,
        discardSession,
        extendFocus,

        complete,
        stopEarly,
        cancel,

        startBreak,
        pauseBreak,
        resumeBreak,
        skipBreak,

        soundEnabled,
        setSoundEnabled,
        ambientSound,
        setAmbientSound,
        ambientVolume,
        setAmbientVolume,
        soundVolume: preferences?.soundVolume ?? 80,
        setSoundVolume,
        alertIntensity: preferences?.alertIntensity || AlertIntensity.NORMAL,
        setAlertIntensity,
        floatMode: preferences?.floatMode || FloatMode.IN_APP,
        setFloatMode,
        notificationsEnabled,
        requestNotificationPermission,

        isPipSupported,
        isPipActive: Boolean(pipWindow),
        pipWindow,
        requestPip,
        closePip,

        refreshActiveSession,
        refreshPreferences,
      }}
    >
      {children}
    </FocusTimerContext.Provider>
  );
}

export function useFocusTimer() {
  const context = React.useContext(FocusTimerContext);
  if (!context) {
    throw new Error("useFocusTimer harus digunakan di dalam FocusTimerProvider");
  }
  return context;
}

export function useOptionalFocusTimer() {
  return React.useContext(FocusTimerContext);
}
