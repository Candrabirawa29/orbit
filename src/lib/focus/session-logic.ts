import {
  MAX_SESSION_SEC,
  MAX_INACTIVITY_MS,
  AUTO_COMPLETE_GRACE_SEC,
  HEARTBEAT_TIMEOUT_SEC,
  EXTENSION_STEP_SEC,
  ActiveFocusSessionDto,
} from "@/types/focus";

export interface FocusSessionInput {
  mode: "FOCUS" | "STOPWATCH" | "FLOWTIME";
  plannedSec: number;
  initialPlannedSec?: number | null;
  startedAt: Date | string | number;
  lastResumedAt?: Date | string | number | null;
  accumulatedSec: number;
  lastSeenAt?: Date | string | number | null;
  status: "RUNNING" | "PAUSED" | "COMPLETED" | "STOPPED_EARLY" | "CANCELLED";
  updatedAt?: Date | string | number | null;
}

export interface ResolvedFocusSession {
  elapsedSec: number;
  focusSec: number;
  overdueSec: number;
  remainingSec: number;
  isTargetReached: boolean;
  isAutoCompleted: boolean;
  isAbandoned: boolean;
  isHeartbeatStale: boolean;
  effectiveEndMs: number;
  resolvedStatus: "RUNNING" | "PAUSED" | "COMPLETED" | "STOPPED_EARLY" | "CANCELLED";
  formattedDisplay: string;
  formattedOverdue: string | null;
}

export type FocusClockPhase = "RUNNING" | "PAUSED" | "TARGET_REACHED" | "COMPLETED" | "INVALID";

export interface FocusClockResult {
  focusSec: number;
  remainingSec: number;
  phase: FocusClockPhase;
}

export interface FocusClockSessionInput {
  mode?: "FOCUS" | "STOPWATCH" | "FLOWTIME" | null;
  status: "RUNNING" | "PAUSED" | "COMPLETED" | "STOPPED_EARLY" | "CANCELLED" | string;
  accumulatedSec: number;
  plannedSec?: number | null;
  lastResumedAt?: Date | string | number | null;
  startedAt?: Date | string | number | null;
}

/**
 * Konversi waktu ke milidetik secara aman (menjamin UTC/Z jika format ISO).
 */
export function toEpochMs(val: Date | string | number | null | undefined): number | null {
  if (val === null || val === undefined) return null;
  if (typeof val === "number") return isNaN(val) ? null : val;
  if (val instanceof Date) {
    const t = val.getTime();
    return isNaN(t) ? null : t;
  }
  if (typeof val === "string") {
    let clean = val.trim();
    if (!clean) return null;
    // Jika format ISO tanpa penanda zona waktu (misal "2026-10-21T11:00:00"), tambahkan "Z"
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?$/.test(clean)) {
      clean += "Z";
    }
    const parsed = new Date(clean).getTime();
    return isNaN(parsed) ? null : parsed;
  }
  return null;
}

/**
 * Satu fungsi murni getFocusClock(session, nowMs) -> { focusSec, remainingSec, phase }
 *
 * Aturan:
 * 1. focusSec = accumulatedSec + (status RUNNING ? (nowMs - lastResumedAtMs)/1000 : 0), dibatasi plannedSec untuk mode FOCUS.
 * 2. Mode STOPWATCH tidak dibatasi plannedSec, remainingSec selalu 0.
 * 3. Status PAUSED berarti tidak berjalan: waktu tidak bertambah.
 * 4. Phase:
 *    - "INVALID": jika masukan tidak valid (RUNNING tanpa lastResumedAt, NaN, session null).
 *    - "PAUSED": jika status PAUSED.
 *    - "TARGET_REACHED": jika mode FOCUS dan focusSec >= plannedSec.
 *    - "RUNNING": jika status RUNNING dan belum mencapai target.
 *    - "COMPLETED": jika status COMPLETED.
 */
export function getFocusClock(
  session: FocusClockSessionInput | null | undefined,
  now: Date | string | number = Date.now()
): FocusClockResult {
  if (!session) {
    return { focusSec: 0, remainingSec: 1500, phase: "INVALID" };
  }

  const nowMs = toEpochMs(now);
  if (nowMs === null || isNaN(nowMs)) {
    return { focusSec: 0, remainingSec: 1500, phase: "INVALID" };
  }

  const rawAccumulated = Number(session.accumulatedSec);
  const rawPlanned =
    session.plannedSec !== undefined && session.plannedSec !== null
      ? Number(session.plannedSec)
      : 1500;

  if (isNaN(rawAccumulated) || rawAccumulated < 0 || isNaN(rawPlanned) || rawPlanned < 0) {
    const safePlanned = isNaN(rawPlanned) || rawPlanned <= 0 ? 1500 : rawPlanned;
    return { focusSec: 0, remainingSec: safePlanned, phase: "INVALID" };
  }

  const accumulatedSec = rawAccumulated;
  const plannedSec = rawPlanned;

  const isFocusMode = (session.mode ?? "FOCUS") === "FOCUS";
  const isRunning = session.status === "RUNNING";
  const isPaused = session.status === "PAUSED";
  const isCompleted = session.status === "COMPLETED";

  // Masukan tidak valid jika RUNNING tanpa lastResumedAt yang valid
  const lastResumedAtMs = toEpochMs(session.lastResumedAt);
  if (isRunning && lastResumedAtMs === null) {
    const safeRemaining = isFocusMode ? Math.max(1, plannedSec - accumulatedSec) : 0;
    return {
      focusSec: Math.min(accumulatedSec, plannedSec),
      remainingSec: safeRemaining,
      phase: "INVALID",
    };
  }

  let additionalSec = 0;
  if (isRunning && lastResumedAtMs !== null) {
    additionalSec = Math.max(0, Math.floor((nowMs - lastResumedAtMs) / 1000));
  }

  let focusSec = accumulatedSec + additionalSec;
  let remainingSec = 0;

  if (isFocusMode) {
    focusSec = Math.min(focusSec, plannedSec);
    remainingSec = Math.max(0, plannedSec - focusSec);
  } else {
    // Mode STOPWATCH: tidak dibatasi plannedSec, countdown = 0
    remainingSec = 0;
  }

  let phase: FocusClockPhase;
  if (isPaused) {
    phase = "PAUSED";
  } else if (isFocusMode && focusSec >= plannedSec) {
    phase = "TARGET_REACHED";
  } else if (isRunning) {
    phase = "RUNNING";
  } else if (isCompleted) {
    phase = "COMPLETED";
  } else {
    phase = "PAUSED";
  }

  return {
    focusSec,
    remainingSec,
    phase,
  };
}

/**
 * Format detik ke string MM:SS (atau HH:MM:SS jika >= 1 jam).
 */
export function formatSecToMMSS(seconds: number): string {
  const safeSec = Math.max(0, Math.floor(seconds));
  const h = Math.floor(safeSec / 3600);
  const m = Math.floor((safeSec % 3600) / 60);
  const s = safeSec % 60;

  if (h > 0) {
    return `${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  }
  return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
}

/**
 * Format durasi lewat target menjadi string "+mm:ss lewat".
 */
export function formatOverdueText(overdueSec: number): string {
  return `+${formatSecToMMSS(overdueSec)} lewat`;
}

/**
 * Fungsi Murni: Menyelesaikan kalkulasi status, durasi, batasan capping,
 * dan auto-completion 10 menit untuk sesi fokus.
 *
 * Aturan Bisnis:
 * 1. Pada mode FOCUS, focusSec = min(durasi berjalan, plannedSec).
 *    Waktu lewat target dihitung sebagai overdueSec ("+mm:ss lewat"), tetapi tidak dihitung dalam fokus.
 * 2. Tanpa konfirmasi 10 menit (overdueSec >= 600) saat target tercapai, sesi otomatis COMPLETED
 *    dengan focusSec = plannedSec (finalisasi lazy, tanpa cron).
 * 3. Mode STOPWATCH tidak dibatasi durasinya oleh plannedSec.
 * 4. Sesi tanpa aktivitas > 4 jam atau tanpa heartbeat > 10 menit ditutup otomatis;
 *    status diturunkan murni dari durasi fokus valid (COMPLETED jika target tercapai, STOPPED_EARLY jika kurang).
 */
export function resolveFocusSessionProgress(
  session: FocusSessionInput,
  now: Date | string | number = Date.now()
): ResolvedFocusSession {
  const nowMs = toEpochMs(now) ?? Date.now();
  const startedAtMs = toEpochMs(session.startedAt) ?? nowMs;
  const lastResumedAtMs = toEpochMs(session.lastResumedAt);
  const updatedAtMs = toEpochMs(session.updatedAt) ?? startedAtMs;

  const isFocusMode = session.mode === "FOCUS";
  const isRunning = session.status === "RUNNING";
  const isPaused = session.status === "PAUSED";

  const lastActiveMs = lastResumedAtMs || updatedAtMs || startedAtMs;
  const elapsedSinceActivityMs = Math.max(0, nowMs - lastActiveMs);
  const isAbandoned = (isRunning || isPaused) && elapsedSinceActivityMs > MAX_INACTIVITY_MS;

  // 1. Cek sesi RUNNING tanpa heartbeat > 10 menit (HEARTBEAT_TIMEOUT_SEC = 600s) lebih dulu
  // agar durasi tidak pernah melampaui bukti aktivitas klien terakhir meski dicek > 4 jam kemudian.
  const lastSeenAtMs = toEpochMs(session.lastSeenAt);
  const isHeartbeatStale =
    isRunning &&
    lastSeenAtMs !== null &&
    nowMs - lastSeenAtMs > HEARTBEAT_TIMEOUT_SEC * 1000;

  if (isHeartbeatStale) {
    let staleElapsedSec = session.accumulatedSec;
    if (lastResumedAtMs && lastSeenAtMs > lastResumedAtMs) {
      staleElapsedSec += Math.floor((lastSeenAtMs - lastResumedAtMs) / 1000);
    }
    staleElapsedSec = Math.min(MAX_SESSION_SEC, staleElapsedSec);
    const staleFocusSec = isFocusMode
      ? Math.min(staleElapsedSec, session.plannedSec)
      : staleElapsedSec;
    const statusTargetSec = session.initialPlannedSec ?? session.plannedSec;
    const derived = deriveStatus(staleFocusSec, statusTargetSec, session.mode);
    const staleOverdueSec = isFocusMode ? Math.max(0, staleElapsedSec - session.plannedSec) : 0;

    return {
      elapsedSec: staleElapsedSec,
      focusSec: staleFocusSec,
      overdueSec: staleOverdueSec,
      remainingSec: 0,
      isTargetReached: isFocusMode && staleElapsedSec >= session.plannedSec,
      isAutoCompleted: isFocusMode && staleOverdueSec >= AUTO_COMPLETE_GRACE_SEC,
      isAbandoned,
      isHeartbeatStale: true,
      effectiveEndMs: lastSeenAtMs,
      resolvedStatus: derived ?? "STOPPED_EARLY",
      formattedDisplay: formatSecToMMSS(staleFocusSec),
      formattedOverdue: null,
    };
  }

  // 2. Cek sesi terlantar (abandoned): inaktivitas > 4 jam (untuk sesi PAUSED atau tanpa lastSeenAt)
  if (isAbandoned) {
    let finalAccumulated = session.accumulatedSec;
    if (isRunning && lastResumedAtMs) {
      const allowedAdditional = Math.floor(
        (lastActiveMs + MAX_INACTIVITY_MS - lastResumedAtMs) / 1000
      );
      finalAccumulated = Math.min(
        MAX_SESSION_SEC,
        session.accumulatedSec + Math.max(0, allowedAdditional)
      );
    }

    const focusSec = isFocusMode
      ? Math.min(finalAccumulated, session.plannedSec)
      : Math.min(MAX_SESSION_SEC, finalAccumulated);
    const statusTargetSec = session.initialPlannedSec ?? session.plannedSec;
    const derived = deriveStatus(focusSec, statusTargetSec, session.mode);

    return {
      elapsedSec: finalAccumulated,
      focusSec,
      overdueSec: isFocusMode ? Math.max(0, finalAccumulated - session.plannedSec) : 0,
      remainingSec: 0,
      isTargetReached: isFocusMode && finalAccumulated >= session.plannedSec,
      isAutoCompleted: false,
      isAbandoned: true,
      isHeartbeatStale: false,
      effectiveEndMs: lastActiveMs + MAX_INACTIVITY_MS,
      resolvedStatus: derived ?? "STOPPED_EARLY",
      formattedDisplay: formatSecToMMSS(focusSec),
      formattedOverdue: null,
    };
  }

  // 3. Hitung durasi berjalan aktual (elapsedSec)
  let elapsedSec = session.accumulatedSec;
  if (isRunning && lastResumedAtMs && nowMs > lastResumedAtMs) {
    const additionalRunningSec = Math.floor((nowMs - lastResumedAtMs) / 1000);
    elapsedSec += Math.max(0, additionalRunningSec);
  }

  // Batas maksimum sesi 4 jam
  elapsedSec = Math.min(MAX_SESSION_SEC, elapsedSec);

  // 4. Batas durasi: pada mode FOCUS, focusSec = min(durasi berjalan, plannedSec)
  let focusSec = elapsedSec;
  let overdueSec = 0;
  let remainingSec = 0;
  let isTargetReached = false;
  let isAutoCompleted = false;
  let resolvedStatus = session.status;
  let effectiveEndMs = nowMs;

  if (isFocusMode) {
    focusSec = Math.min(elapsedSec, session.plannedSec);
    overdueSec = Math.max(0, elapsedSec - session.plannedSec);
    remainingSec = Math.max(0, session.plannedSec - elapsedSec);
    isTargetReached = elapsedSec >= session.plannedSec;

    // Tanpa konfirmasi 10 menit (overdueSec >= 600s), sesi otomatis COMPLETED
    if (isRunning && overdueSec >= AUTO_COMPLETE_GRACE_SEC) {
      isAutoCompleted = true;
      resolvedStatus = "COMPLETED";
      focusSec = session.plannedSec; // Akumulasi dikunci di target plannedSec
      effectiveEndMs = startedAtMs + session.plannedSec * 1000;
    }
  } else {
    // Mode STOPWATCH: tidak dibatasi
    focusSec = elapsedSec;
    overdueSec = 0;
    remainingSec = 0;
    isTargetReached = false;
  }

  // 5. Formatted strings
  const formattedDisplay = isFocusMode
    ? overdueSec > 0
      ? formatOverdueText(overdueSec)
      : formatSecToMMSS(remainingSec)
    : formatSecToMMSS(elapsedSec);

  const formattedOverdue = overdueSec > 0 ? formatOverdueText(overdueSec) : null;

  return {
    elapsedSec,
    focusSec,
    overdueSec,
    remainingSec,
    isTargetReached,
    isAutoCompleted,
    isAbandoned: false,
    isHeartbeatStale: false,
    effectiveEndMs,
    resolvedStatus,
    formattedDisplay,
    formattedOverdue,
  };
}

/**
 * Fungsi Murni: Perpanjangan sesi fokus "Lanjut fokus +5 menit".
 *
 * Aturan Bisnis:
 * - Akumulasi dikunci di plannedSec lama.
 * - plannedSec bertambah (+300 detik atau sesuai step).
 * - Waktu dihitung lagi dari saat tombol ditekan (lastResumedAt = sekarang).
 * - Status diubah/dipastikan RUNNING.
 */
export function extendFocusSessionPlan(
  currentPlannedSec: number,
  now: Date | string | number = Date.now(),
  extensionSec: number = EXTENSION_STEP_SEC
): {
  newPlannedSec: number;
  newAccumulatedSec: number;
  newLastResumedAt: Date;
  newStatus: "RUNNING";
} {
  const nowMs = toEpochMs(now) ?? Date.now();
  const nowDate = new Date(nowMs);
  const newPlannedSec = Math.min(MAX_SESSION_SEC, currentPlannedSec + extensionSec);

  return {
    newPlannedSec,
    newAccumulatedSec: currentPlannedSec, // Terkunci di target lama
    newLastResumedAt: nowDate,
    newStatus: "RUNNING",
  };
}

export type FocusExtensionFailureReason =
  | "NOT_FOCUS_MODE"
  | "NOT_ACTIVE"
  | "STALE_SESSION"
  | "TARGET_NOT_REACHED"
  | "MAX_DURATION_REACHED";

export type PlanFocusExtensionResult =
  | {
      ok: true;
      newPlannedSec: number;
      newInitialPlannedSec: number;
      newAccumulatedSec: number;
      newLastResumedAt: Date;
      newStatus: "RUNNING";
    }
  | {
      ok: false;
      reason: FocusExtensionFailureReason;
      message: string;
    };

/**
 * Memvalidasi apakah sesi berhak diperpanjang (+5 menit) berdasarkan waktu belajar riil.
 * Mencegah spam klik tombol "+5 menit" menggelembungkan akumulasi tanpa fokus nyata.
 */
export function planFocusExtension(
  session: FocusSessionInput,
  now: Date | string | number = Date.now(),
  extensionSec: number = EXTENSION_STEP_SEC
): PlanFocusExtensionResult {
  if (session.mode !== "FOCUS") {
    return {
      ok: false,
      reason: "NOT_FOCUS_MODE",
      message: "Hanya mode Pomodoro (Fokus) yang dapat diperpanjang.",
    };
  }

  if (session.status !== "RUNNING" && session.status !== "PAUSED") {
    return {
      ok: false,
      reason: "NOT_ACTIVE",
      message: "Hanya sesi aktif yang dapat diperpanjang.",
    };
  }

  const evaluation = resolveFocusSessionProgress(session, now);
  if (evaluation.isAbandoned || evaluation.isHeartbeatStale || evaluation.isAutoCompleted) {
    return {
      ok: false,
      reason: "STALE_SESSION",
      message: "Sesi sudah selesai otomatis atau kedaluwarsa. Mulai sesi baru untuk lanjut belajar.",
    };
  }

  if (!evaluation.isTargetReached || evaluation.focusSec < session.plannedSec) {
    return {
      ok: false,
      reason: "TARGET_NOT_REACHED",
      message: "Target durasi sesi saat ini belum tercapai.",
    };
  }

  if (session.plannedSec >= MAX_SESSION_SEC) {
    return {
      ok: false,
      reason: "MAX_DURATION_REACHED",
      message: "Sesi telah mencapai batas maksimal 4 jam.",
    };
  }

  const safeStepSec = Math.max(60, Math.floor(extensionSec));
  const plan = extendFocusSessionPlan(session.plannedSec, now, safeStepSec);
  const verifiedAccumulatedSec = Math.min(evaluation.focusSec, session.plannedSec);

  return {
    ok: true,
    newPlannedSec: plan.newPlannedSec,
    newInitialPlannedSec: session.initialPlannedSec ?? session.plannedSec,
    newAccumulatedSec: verifiedAccumulatedSec,
    newLastResumedAt: plan.newLastResumedAt,
    newStatus: "RUNNING",
  };
}

export interface ReconcileFocusSessionInput {
  currentVersion: number;
  currentMutationSeq: number;
  incoming: ActiveFocusSessionDto | null;
  incomingVersion?: number;
  options?: {
    force?: boolean;
    mutationSeq?: number;
    backgroundStartSeq?: number;
  };
}

export type ReconcileFocusSessionOutput =
  | { accepted: true; nextSession: ActiveFocusSessionDto | null; nextVersion: number }
  | { accepted: false };

/**
 * Fungsi murni rekonsiliasi state timer klien terhadap respons mutasi dan snapshot server.
 * Mencegah snapshot lama menimpa state baru sekaligus memastikan hasil mutasi terbaru
 * tidak ditolak bila versi server berbeda instance (serverless).
 */
export function reconcileFocusSessionState({
  currentVersion,
  currentMutationSeq,
  incoming,
  incomingVersion,
  options,
}: ReconcileFocusSessionInput): ReconcileFocusSessionOutput {
  if (
    options?.backgroundStartSeq !== undefined &&
    options.backgroundStartSeq < currentMutationSeq
  ) {
    return { accepted: false };
  }

  if (options?.mutationSeq !== undefined && options.mutationSeq < currentMutationSeq) {
    return { accepted: false };
  }

  if (!incoming) {
    return {
      accepted: true,
      nextSession: null,
      nextVersion: 0,
    };
  }

  const version = incomingVersion ?? incoming.version ?? 1;
  const isLatestMutation =
    options?.mutationSeq !== undefined && options.mutationSeq === currentMutationSeq;

  if (options?.force || isLatestMutation) {
    const nextVersion = options?.force ? version : Math.max(currentVersion, version);
    return {
      accepted: true,
      nextSession: {
        ...incoming,
        version: nextVersion,
      },
      nextVersion,
    };
  }

  if (version >= currentVersion) {
    return {
      accepted: true,
      nextSession: {
        ...incoming,
        version,
      },
      nextVersion: version,
    };
  }

  return { accepted: false };
}

/**
 * Fungsi Murni: Menurunkan status sesi fokus dari angka (bukan dari tombol).
 *
 * Aturan:
 * - focusSec < 60 detik => null (tidak disimpan, terlalu singkat)
 * - mode === STOPWATCH && focusSec >= 60 => COMPLETED
 * - mode === FOCUS:
 *     focusSec >= plannedSec => COMPLETED (label: "Target tercapai")
 *     60 <= focusSec < plannedSec => STOPPED_EARLY (label: "Berhenti lebih awal")
 */
export function deriveStatus(
  focusSec: number,
  plannedSec: number,
  mode: "FOCUS" | "STOPWATCH" | "FLOWTIME",
  initialPlannedSec?: number | null
): "COMPLETED" | "STOPPED_EARLY" | null {
  if (focusSec < 60) {
    return null; // Di bawah 60 detik tidak disimpan
  }

  if (mode === "STOPWATCH" || mode === "FLOWTIME") {
    return "COMPLETED"; // Stopwatch & Flowtime bersifat fleksibel tanpa batas kaku
  }

  const targetToCheck = initialPlannedSec ?? plannedSec;
  if (focusSec >= targetToCheck) {
    return "COMPLETED"; // Target tercapai
  }

  return "STOPPED_EARLY"; // Berhenti lebih awal
}

/**
 * Label status yang ramah pengguna.
 */
export function getDerivedStatusLabel(status: "COMPLETED" | "STOPPED_EARLY" | null): string {
  if (!status) return "Terlalu singkat, tidak dicatat";
  if (status === "COMPLETED") return "Target tercapai";
  return "Berhenti lebih awal";
}

/**
 * Menghitung rasio penyelesaian sesi fokus:
 * Rasio = COMPLETED / (COMPLETED + STOPPED_EARLY) * 100%
 * (STOPWATCH tidak punya target dan tidak masuk rasio penyelesaian).
 */
export function calculateCompletionRatio(completedCount: number, stoppedEarlyCount: number): number {
  const total = completedCount + stoppedEarlyCount;
  if (total <= 0) return 100;
  return Math.round((completedCount / total) * 100);
}

export type FocusStateKind =
  | "READY"
  | "RUNNING"
  | "PAUSED"
  | "TARGET_REACHED"
  | "BREAK"
  | "BREAK_OVERDUE";

export type FocusActionType =
  | "START"
  | "PAUSE"
  | "RESUME"
  | "END"
  | "DISCARD"
  | "START_BREAK"
  | "EXTEND"
  | "SKIP_BREAK"
  | "PAUSE_BREAK"
  | "RESUME_BREAK"
  | "NEXT_CYCLE"
  | "END_WITHOUT_BREAK";

export interface FocusActionButton {
  action: FocusActionType;
  label: string;
}

export interface FocusViewStateInput {
  kind?: FocusStateKind;
  mode?: "FOCUS" | "STOPWATCH" | "FLOWTIME" | null;
  status?: "RUNNING" | "PAUSED" | "COMPLETED" | "STOPPED_EARLY" | "CANCELLED" | string;
  focusSec?: number;
  plannedSec?: number;
  remainingSec?: number;
  overdueSec?: number;
  isTargetReached?: boolean;
  isBreakActive?: boolean;
  breakStatus?: "RUNNING" | "PAUSED" | "COMPLETED" | string;
  breakRemainingSec?: number;
  hasActiveSession?: boolean;
  clockPhase?: FocusClockPhase;
}

export interface FocusViewResult {
  kind: FocusStateKind;
  pesan: string;
  teksTengah: string;
  durasiTercatat?: string;
  teksKecil: string;
  teksOverdue: string | null;
  tombolUtama: FocusActionButton;
  tombolSekunder: FocusActionButton[];
  menuLainnya: FocusActionButton[];
}

/**
 * Menyelesaikan FocusStateKind dari input state timer.
 */
export function resolveFocusStateKind(input: FocusViewStateInput): FocusStateKind {
  if (input.kind) return input.kind;

  if (input.isBreakActive) {
    const breakRemaining = input.breakRemainingSec ?? input.remainingSec ?? 0;
    if (breakRemaining <= 0 || input.breakStatus === "COMPLETED") {
      return "BREAK_OVERDUE";
    }
    return "BREAK";
  }

  const hasSession = input.hasActiveSession ?? (input.status !== undefined && input.status !== null);
  if (!hasSession) {
    return "READY";
  }

  const isOpenEnded = (input.mode ?? "FOCUS") !== "FOCUS";
  if (!isOpenEnded && (input.isTargetReached || input.clockPhase === "TARGET_REACHED")) {
    return "TARGET_REACHED";
  }

  if (input.status === "RUNNING") {
    return "RUNNING";
  }

  if (input.status === "PAUSED") {
    return "PAUSED";
  }

  return "READY";
}

/**
 * Fungsi Murni: getFocusView(state)
 * Satu-satunya sumber pemetaan keadaan ke elemen (pesan, teks tengah, teks kecil, tombol utama,
 * tombol sekunder, dan menu lainnya) yang dipakai layar utama, jendela PiP, dan widget mini.
 *
 * Pemetaan Keadaan:
 * - Siap: utama "Mulai" (konteks terakhir).
 * - Berjalan: utama "Jeda"; sekunder "Akhiri"; menu: "Buang sesi".
 * - Dijeda: utama "Lanjut"; sekunder "Akhiri"; menu: "Buang sesi".
 * - Target tercapai: utama "Mulai istirahat"; sekunder "Lanjut fokus +5 menit"; teks kecil "Selesai tanpa istirahat".
 * - Istirahat: utama "Lewati istirahat"; sekunder "Jeda" (atau "Lanjut" jika dijeda).
 * - Istirahat habis: utama "Mulai fokus berikutnya".
 */
export function getFocusView(state: FocusViewStateInput): FocusViewResult {
  const kind = resolveFocusStateKind(state);
  const isOpenEnded = (state.mode ?? "FOCUS") !== "FOCUS";
  const isFlowtime = state.mode === "FLOWTIME";
  const focusSec = Math.max(0, state.focusSec ?? 0);
  const plannedSec = Math.max(0, state.plannedSec ?? 1500);
  const remainingSec = Math.max(0, state.remainingSec ?? 0);
  const overdueSec = Math.max(0, state.overdueSec ?? 0);
  const breakRemainingSec = Math.max(0, state.breakRemainingSec ?? remainingSec);

  switch (kind) {
    case "READY":
      return {
        kind: "READY",
        pesan: "Siap untuk belajar",
        teksTengah: formatSecToMMSS(plannedSec),
        teksKecil: "",
        teksOverdue: null,
        tombolUtama: { action: "START", label: "Mulai" },
        tombolSekunder: [],
        menuLainnya: [],
      };

    case "RUNNING":
      return {
        kind: "RUNNING",
        pesan: isFlowtime
          ? "Flowtime berjalan"
          : isOpenEnded
          ? "Stopwatch berjalan"
          : "Sedang fokus belajar",
        teksTengah: isOpenEnded ? formatSecToMMSS(focusSec) : formatSecToMMSS(remainingSec),
        teksKecil: `Akumulasi: ${formatSecToMMSS(focusSec)}`,
        teksOverdue: null,
        tombolUtama: { action: "PAUSE", label: "Jeda" },
        tombolSekunder: [{ action: "END", label: "Akhiri" }],
        menuLainnya: [{ action: "DISCARD", label: "Buang sesi" }],
      };

    case "PAUSED":
      return {
        kind: "PAUSED",
        pesan: "Sesi dijeda",
        teksTengah: isOpenEnded ? formatSecToMMSS(focusSec) : formatSecToMMSS(remainingSec),
        teksKecil: `Akumulasi: ${formatSecToMMSS(focusSec)}`,
        teksOverdue: null,
        tombolUtama: { action: "RESUME", label: "Lanjut" },
        tombolSekunder: [{ action: "END", label: "Akhiri" }],
        menuLainnya: [{ action: "DISCARD", label: "Buang sesi" }],
      };

    case "TARGET_REACHED":
      return {
        kind: "TARGET_REACHED",
        pesan: "Target tercapai",
        teksTengah: "Target tercapai",
        durasiTercatat: `${formatSecToMMSS(focusSec)} tercatat`,
        teksKecil: "Selesai tanpa istirahat",
        teksOverdue:
          overdueSec > 0
            ? `+${formatSecToMMSS(overdueSec)} sejak target, tidak dihitung sebagai fokus`
            : null,
        tombolUtama: { action: "START_BREAK", label: "Mulai istirahat" },
        tombolSekunder: [{ action: "EXTEND", label: "Lanjut fokus +5 menit" }],
        menuLainnya: [{ action: "DISCARD", label: "Buang sesi" }],
      };

    case "BREAK":
      return {
        kind: "BREAK",
        pesan: state.breakStatus === "PAUSED" ? "Istirahat dijeda" : "Waktu istirahat",
        teksTengah: formatSecToMMSS(breakRemainingSec),
        teksKecil: "",
        teksOverdue: null,
        tombolUtama: { action: "SKIP_BREAK", label: "Lewati istirahat" },
        tombolSekunder:
          state.breakStatus === "PAUSED"
            ? [{ action: "RESUME_BREAK", label: "Lanjut" }]
            : [{ action: "PAUSE_BREAK", label: "Jeda" }],
        menuLainnya: [],
      };

    case "BREAK_OVERDUE":
      return {
        kind: "BREAK_OVERDUE",
        pesan: "Istirahat selesai",
        teksTengah: "00:00",
        teksKecil: "",
        teksOverdue: null,
        tombolUtama: { action: "NEXT_CYCLE", label: "Mulai fokus berikutnya" },
        tombolSekunder: [],
        menuLainnya: [],
      };
  }
}

export interface FlowtimeBreakRecommendation {
  recommendedBreakMin: number;
  recommendedBreakSec: number;
  breakType: "SHORT_BREAK" | "LONG_BREAK";
  rationale: string;
}

/**
 * Rekomendasi jeda proporsional Work-Rest (Flowtime / WB-07) berdasarkan durasi fokus aktual.
 */
export function computeFlowtimeBreakRecommendation(
  elapsedFocusSec: number
): FlowtimeBreakRecommendation {
  const focusMin = Math.max(0, Math.floor(elapsedFocusSec / 60));
  if (focusMin < 25) {
    return {
      recommendedBreakMin: 5,
      recommendedBreakSec: 5 * 60,
      breakType: "SHORT_BREAK",
      rationale: "Fokus < 25 mnt -> jeda singkat 5 menit (cocok dengan Cyclic Sighing 1–2 mnt).",
    };
  }
  if (focusMin < 50) {
    return {
      recommendedBreakMin: 8,
      recommendedBreakSec: 8 * 60,
      breakType: "SHORT_BREAK",
      rationale: "Fokus 25–49 mnt -> jeda pemulihan 8 menit untuk menjaga atensi berkelanjutan.",
    };
  }
  if (focusMin < 90) {
    return {
      recommendedBreakMin: 12,
      recommendedBreakSec: 12 * 60,
      breakType: "SHORT_BREAK",
      rationale: "Fokus 50–89 mnt -> jeda sedang 12 menit (bangun, hidrasi, & relaksasi mata).",
    };
  }
  return {
    recommendedBreakMin: 18,
    recommendedBreakSec: 18 * 60,
    breakType: "LONG_BREAK",
    rationale: "Fokus >= 90 mnt -> jeda panjang 18 menit untuk memulihkan kelelahan kognitif.",
  };
}

export interface PersistedBreakPayload {
  type: "SHORT_BREAK" | "LONG_BREAK" | "NONE";
  plannedSec: number;
  accumulatedSec: number;
  lastResumedAt: number | null;
  status: "RUNNING" | "PAUSED" | "COMPLETED";
}

/**
 * Memvalidasi & memulihkan state istirahat persisten dari localStorage secara aman
 * (menolak payload rusak dan menandai selesai bila kedaluwarsa jauh melampaui plannedSec).
 */
export function parsePersistedBreakState(
  raw: string | null | undefined,
  nowMs: number = Date.now()
): PersistedBreakPayload | null {
  if (!raw) return null;
  try {
    const obj = JSON.parse(raw) as Record<string, unknown>;
    if (!obj || typeof obj !== "object") return null;

    const type = obj.type;
    const status = obj.status;
    const plannedSec = Number(obj.plannedSec);
    const accumulatedSec = Number(obj.accumulatedSec);
    const lastResumedAt =
      obj.lastResumedAt === null || obj.lastResumedAt === undefined
        ? null
        : Number(obj.lastResumedAt);

    if (type !== "SHORT_BREAK" && type !== "LONG_BREAK") return null;
    if (status !== "RUNNING" && status !== "PAUSED") return null;
    if (!Number.isFinite(plannedSec) || plannedSec < 30 || plannedSec > 7200) return null;
    if (!Number.isFinite(accumulatedSec) || accumulatedSec < 0 || accumulatedSec > 7200) return null;
    if (status === "RUNNING" && (lastResumedAt === null || !Number.isFinite(lastResumedAt))) {
      return null;
    }

    if (status === "RUNNING" && lastResumedAt !== null) {
      const elapsedSinceResume = Math.max(0, Math.floor((nowMs - lastResumedAt) / 1000));
      if (accumulatedSec + elapsedSinceResume > plannedSec + 7200) {
        return null;
      }
    }

    return {
      type,
      plannedSec: Math.round(plannedSec),
      accumulatedSec: Math.round(accumulatedSec),
      lastResumedAt: lastResumedAt !== null ? Math.round(lastResumedAt) : null,
      status,
    };
  } catch {
    return null;
  }
}
