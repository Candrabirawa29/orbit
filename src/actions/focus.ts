"use server";

import { prisma } from "@/lib/prisma";
import { requireUser, assertCanMutate, type CurrentUserSession } from "@/lib/auth/session";
import { visibleCoursesWhere } from "@/lib/courses/course-filter";
import { FocusMode, FocusSessionStatus, Prisma, StudyPreference, AiPersonaMode } from "@prisma/client";
import { createEmptyAiMemory, normalizeAiMemory } from "@/lib/analytics/ai-memory";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import {
  MAX_SESSION_SEC,
  EXTENSION_STEP_SEC,
  ActiveFocusSessionDto,
  StudyPreferenceDto,
  FloatMode,
  AlertIntensity,
} from "@/types/focus";
import {
  resolveFocusSessionProgress,
  planFocusExtension,
  deriveStatus,
} from "@/lib/focus/session-logic";
import { wibDayKey } from "@/lib/datetime";
import { wibLocal } from "@/lib/analytics/study-queries";
import { logSystemError } from "@/lib/activity";
import {
  formatFriendlyServerError,
  isNextRedirectOrNotFoundError,
  isTransientDatabaseError,
} from "@/lib/error-handling";

export type FocusMutationErrorCode =
  | "SESSION_INACTIVE"
  | "ALREADY_ACTIVE"
  | "DB_UNAVAILABLE"
  | "VALIDATION"
  | "ACTION_ERROR";

function safeRevalidateFocusPaths(includeAnalytics = false) {
  try {
    revalidatePath("/home/focus");
    if (includeAnalytics) {
      revalidatePath("/home/study-analytics");
    }
  } catch {
    // Ignore cache revalidation failure outside request lifecycle
  }
}

class FocusBusinessError extends Error {
  code: FocusMutationErrorCode;
  constructor(message: string, code: FocusMutationErrorCode = "ACTION_ERROR") {
    super(message);
    this.name = "FocusBusinessError";
    this.code = code;
  }
}

/**
 * Memvalidasi apakah courseId dan taskId benar-benar dapat diakses oleh user saat ini
 * (baik course pribadi `0`-workspace maupun course/task milik ruang tempat user bergabung),
 * sekaligus menurunkan `workspaceId` secara deterministik dari entitas tersebut.
 */
async function resolveFocusTargetContext(
  session: CurrentUserSession,
  rawCourseId?: string | null,
  rawTaskId?: string | null
): Promise<{
  courseId: string | null;
  taskId: string | null;
  workspaceId: string | null;
}> {
  const userWorkspaceIds = session.workspaces.map((w) => w.id);
  const resolvedTaskId = rawTaskId || null;
  let resolvedCourseId = rawCourseId || null;
  let workspaceId: string | null = null;

  if (resolvedTaskId) {
    const userId = session.user?.id || session.profile?.id;
    const task = await prisma.task.findFirst({
      where: {
        id: resolvedTaskId,
        deletedAt: null,
        OR: [
          ...(userId ? [{ workspaceId: null, createdById: userId }] : []),
          ...(userWorkspaceIds.length > 0 ? [{ workspaceId: { in: userWorkspaceIds } }] : []),
        ],
      },
      select: { id: true, workspaceId: true, courseId: true },
    });
    if (!task) {
      throw new FocusBusinessError(
        "Tugas tidak ditemukan atau bukan milik ruang belajar maupun akun Anda.",
        "VALIDATION"
      );
    }
    workspaceId = task.workspaceId;
    if (!resolvedCourseId && task.courseId) {
      resolvedCourseId = task.courseId;
    }
  }

  if (resolvedCourseId) {
    const course = await prisma.course.findFirst({
      where: {
        id: resolvedCourseId,
        ...visibleCoursesWhere(session, { includeArchived: true }),
      },
      select: { id: true, workspaceId: true },
    });
    if (!course) {
      throw new FocusBusinessError(
        "Mata kuliah atau topik belajar tidak ditemukan atau tidak memiliki izin akses.",
        "VALIDATION"
      );
    }
    if (workspaceId && course.workspaceId && course.workspaceId !== workspaceId) {
      throw new FocusBusinessError(
        "Mata kuliah tidak cocok dengan ruang belajar pada tugas yang dipilih.",
        "VALIDATION"
      );
    }
    if (!workspaceId) {
      workspaceId = course.workspaceId ?? null;
    }
  }

  return {
    courseId: resolvedCourseId,
    taskId: resolvedTaskId,
    workspaceId,
  };
}

/**
 * Menjalankan mutasi Server Action Ruang Fokus secara aman:
 * - Menangkap error DB/validasi/state agar tidak disanitasi Next.js menjadi `Minified React error #441`
 * - Mencatat kegagalan ke ActivityLog (`SYSTEM_ERROR`) untuk dipantau Admin
 */
async function runSafeFocusMutation<T extends Record<string, unknown>>(
  source: string,
  fallbackError: string,
  entityId: string | null,
  fn: (userId: string, session: CurrentUserSession) => Promise<T>
): Promise<({ success: true } & T) | { success: false; error: string; code: FocusMutationErrorCode }> {
  let actorId: string | null = null;
  try {
    const session = await requireUser();
    actorId = session.user!.id;
    assertCanMutate(session);
    const data = await fn(actorId, session);
    return { success: true, ...data };
  } catch (err: unknown) {
    if (isNextRedirectOrNotFoundError(err)) {
      throw err;
    }

    const code: FocusMutationErrorCode =
      err instanceof FocusBusinessError
        ? err.code
        : err instanceof z.ZodError
          ? "VALIDATION"
          : isTransientDatabaseError(err)
            ? "DB_UNAVAILABLE"
            : "ACTION_ERROR";

    const friendly =
      err instanceof z.ZodError
        ? err.issues[0]?.message || fallbackError
        : formatFriendlyServerError(err, fallbackError);

    await logSystemError({
      actorId,
      source,
      message: friendly,
      error: err,
      entityId,
      metadata: { code },
    });

    return { success: false, error: friendly, code };
  }
}

function getSessionVersion(session: { updatedAt: Date }): number {
  return session.updatedAt.getTime();
}

function serializeActiveSession(
  session: {
    id: string;
    clientSessionId: string;
    mode: FocusMode;
    plannedSec: number;
    initialPlannedSec?: number | null;
    startedAt: Date;
    lastResumedAt: Date | null;
    accumulatedSec: number;
    lastSeenAt?: Date | null;
    isCorrected?: boolean;
    status: FocusSessionStatus;
    note: string | null;
    courseId: string | null;
    taskId: string | null;
    course?: { id: string; name: string; code: string | null } | null;
    task?: { id: string; title: string } | null;
  },
  version: number
): ActiveFocusSessionDto {
  return {
    id: session.id,
    clientSessionId: session.clientSessionId,
    mode: session.mode,
    plannedSec: session.plannedSec,
    initialPlannedSec: session.initialPlannedSec ?? null,
    startedAt: session.startedAt.toISOString(),
    lastResumedAt: session.lastResumedAt ? session.lastResumedAt.toISOString() : null,
    accumulatedSec: session.accumulatedSec,
    lastSeenAt: session.lastSeenAt ? session.lastSeenAt.toISOString() : null,
    isCorrected: session.isCorrected,
    status: session.status,
    note: session.note,
    courseId: session.courseId,
    taskId: session.taskId,
    course: session.course,
    task: session.task,
    version,
  };
}

/**
 * Helper internal: Menutup otomatis sesi yang terlantar > 4 jam tanpa aktivitas,
 * sesi RUNNING tanpa heartbeat > 10 menit (difinalkan pada lastSeenAt),
 * atau sesi FOCUS yang telah mencapai target dan dibiarkan > 10 menit tanpa konfirmasi (auto-complete).
 */
async function autoCleanupStaleSession(userId: string) {
  const active = await prisma.focusSession.findFirst({
    where: {
      userId,
      status: { in: [FocusSessionStatus.RUNNING, FocusSessionStatus.PAUSED] },
    },
  });

  if (!active) return null;

  const now = new Date();
  const evaluation = resolveFocusSessionProgress(
    {
      mode: active.mode,
      plannedSec: active.plannedSec,
      initialPlannedSec: active.initialPlannedSec,
      startedAt: active.startedAt,
      lastResumedAt: active.lastResumedAt,
      accumulatedSec: active.accumulatedSec,
      lastSeenAt: active.lastSeenAt,
      status: active.status,
      updatedAt: active.updatedAt,
    },
    now
  );

  // 1. Sesi RUNNING tanpa heartbeat > 10 menit: finalkan pada lastSeenAt
  if (evaluation.isHeartbeatStale) {
    const derived = deriveStatus(
      evaluation.focusSec,
      active.plannedSec,
      active.mode,
      active.initialPlannedSec
    );
    if (!derived) {
      // Di bawah 60 detik tidak disimpan (dihapus)
      await prisma.focusSession.delete({ where: { id: active.id } });
    } else {
      await prisma.focusSession.update({
        where: { id: active.id },
        data: {
          status: derived,
          accumulatedSec: evaluation.focusSec,
          lastResumedAt: null,
          endedAt: new Date(evaluation.effectiveEndMs),
        },
      });
    }
    return null;
  }

  // 2. Sesi terlantar > 4 jam: pengaman ekstrim (status tetap diturunkan via deriveStatus)
  if (evaluation.isAbandoned) {
    const derived = deriveStatus(
      evaluation.focusSec,
      active.plannedSec,
      active.mode,
      active.initialPlannedSec
    );
    if (!derived || evaluation.focusSec < 60) {
      await prisma.focusSession.delete({ where: { id: active.id } });
    } else {
      await prisma.focusSession.update({
        where: { id: active.id },
        data: {
          status: derived,
          accumulatedSec: evaluation.focusSec,
          lastResumedAt: null,
          endedAt: new Date(evaluation.effectiveEndMs),
        },
      });
    }
    return null;
  }

  // 3. Target FOCUS tercapai dan dibiarkan > 10 menit: otomatis COMPLETED (lazy finalization)
  if (evaluation.isAutoCompleted) {
    await prisma.focusSession.update({
      where: { id: active.id },
      data: {
        status: FocusSessionStatus.COMPLETED,
        accumulatedSec: active.plannedSec, // Akumulasi dikunci di plannedSec
        lastResumedAt: null,
        endedAt: new Date(evaluation.effectiveEndMs),
      },
    });
    return null;
  }

  return active;
}

/**
 * Mengambil sesi fokus aktif user saat ini (RUNNING atau PAUSED).
 */
export async function getActiveFocusSessionAction(): Promise<ActiveFocusSessionDto | null> {
  const session = await requireUser();
  const userId = session.user!.id;

  const active = await autoCleanupStaleSession(userId);
  if (!active) return null;

  // Fetch with course and task details
  const fullSession = await prisma.focusSession.findUnique({
    where: { id: active.id },
    include: {
      course: { select: { id: true, name: true, code: true } },
      task: { select: { id: true, title: true } },
    },
  });

  if (!fullSession) return null;

  const version = getSessionVersion(fullSession);
  return serializeActiveSession(fullSession, version);
}

/**
 * Heartbeat klien tiap 150 detik saat sesi RUNNING (1 query updateMany ringan).
 */
export async function heartbeatFocusSessionAction(sessionId: string) {
  try {
    const session = await requireUser();
    const userId = session.user!.id;

    const updated = await prisma.focusSession.updateMany({
      where: {
        id: sessionId,
        userId,
        status: FocusSessionStatus.RUNNING,
      },
      data: { lastSeenAt: new Date() },
    });

    return { success: updated.count > 0 };
  } catch (err: unknown) {
    if (isNextRedirectOrNotFoundError(err)) throw err;
    return { success: false };
  }
}

const StartFocusSchema = z.object({
  clientSessionId: z.string().min(1, "clientSessionId wajib diisi"),
  mode: z.nativeEnum(FocusMode).default(FocusMode.FOCUS),
  plannedSec: z.number().int().min(0).max(MAX_SESSION_SEC, "Durasi sesi maksimal 4 jam (14.400 detik)"),
  courseId: z.string().nullable().optional(),
  taskId: z.string().nullable().optional(),
  note: z.string().max(500, "Catatan maksimal 500 karakter").nullable().optional(),
});

/**
 * Memulai sesi fokus baru (Pomodoro atau Stopwatch).
 * Anti-duplikat via clientSessionId unik per user.
 * Menyimpan konteks terakhir ke StudyPreference.
 */
export async function startFocusSessionAction(rawInput: z.infer<typeof StartFocusSchema>) {
  return runSafeFocusMutation(
    "Focus:startSession",
    "Gagal memulai sesi fokus.",
    null,
    async (userId, session) => {
      const input = StartFocusSchema.parse(rawInput);

      // 1. Cek idempotensi: jika clientSessionId sudah ada untuk user ini, kembalikan sesi tersebut
      const existing = await prisma.focusSession.findUnique({
        where: {
          userId_clientSessionId: {
            userId,
            clientSessionId: input.clientSessionId,
          },
        },
        include: {
          course: { select: { id: true, name: true, code: true } },
          task: { select: { id: true, title: true } },
        },
      });

      if (existing) {
        const version = getSessionVersion(existing);
        return {
          version,
          session: serializeActiveSession(existing, version),
        };
      }

      // 2. Validasi akses course/task & turunkan workspaceId (mendukung 0 ruang untuk mode pribadi)
      const targetCtx = await resolveFocusTargetContext(
        session,
        input.courseId,
        input.taskId
      );

      // 3. Jalankan cleanup sesi lama yang mungkin menggantung
      const currentActive = await autoCleanupStaleSession(userId);
      if (currentActive) {
        throw new FocusBusinessError(
          "Anda masih memiliki sesi fokus aktif. Menyinkronkan sesi aktif...",
          "ALREADY_ACTIVE"
        );
      }

      // 4. Buat sesi baru
      const now = new Date();
      const created = await prisma.focusSession.create({
        data: {
          userId,
          workspaceId: targetCtx.workspaceId,
          clientSessionId: input.clientSessionId,
          mode: input.mode,
          plannedSec: input.plannedSec,
          initialPlannedSec: input.plannedSec,
          startedAt: now,
          lastResumedAt: now,
          lastSeenAt: now,
          accumulatedSec: 0,
          status: FocusSessionStatus.RUNNING,
          courseId: targetCtx.courseId,
          taskId: targetCtx.taskId,
          note: input.note?.trim() || null,
        },
        include: {
          course: { select: { id: true, name: true, code: true } },
          task: { select: { id: true, title: true } },
        },
      });

      // Simpan konteks terakhir ke StudyPreference
      await prisma.studyPreference.upsert({
        where: { userId },
        create: {
          userId,
          lastCourseId: targetCtx.courseId,
          lastTaskId: targetCtx.taskId,
          lastMode: input.mode,
        },
        update: {
          lastCourseId: targetCtx.courseId,
          lastTaskId: targetCtx.taskId,
          lastMode: input.mode,
        },
      });

      safeRevalidateFocusPaths(true);

      const version = getSessionVersion(created);
      return {
        version,
        session: serializeActiveSession(created, version),
      };
    }
  );
}

/**
 * Menjeda sesi fokus (PAUSE).
 * Menghitung akumulasi detik dan mengosongkan lastResumedAt agar jeda tidak dihitung.
 */
export async function pauseFocusSessionAction(sessionId: string) {
  return runSafeFocusMutation(
    "Focus:pauseSession",
    "Gagal menjeda sesi fokus.",
    sessionId,
    async (userId) => {
      const target = await prisma.focusSession.findUnique({
        where: { id: sessionId },
      });

      if (!target || target.userId !== userId) {
        throw new FocusBusinessError(
          "Sesi tidak ditemukan atau sudah berakhir.",
          "SESSION_INACTIVE"
        );
      }

      if (target.status !== FocusSessionStatus.RUNNING) {
        throw new FocusBusinessError(
          "Sesi sudah tidak berjalan.",
          "SESSION_INACTIVE"
        );
      }

      const now = new Date();
      const evaluation = resolveFocusSessionProgress(
        {
          mode: target.mode,
          plannedSec: target.plannedSec,
          startedAt: target.startedAt,
          lastResumedAt: target.lastResumedAt,
          accumulatedSec: target.accumulatedSec,
          lastSeenAt: target.lastSeenAt,
          status: target.status,
          updatedAt: target.updatedAt,
        },
        now
      );

      const updated = await prisma.focusSession.update({
        where: { id: sessionId },
        data: {
          accumulatedSec: evaluation.focusSec,
          lastResumedAt: null,
          lastSeenAt: now,
          status: FocusSessionStatus.PAUSED,
        },
        include: {
          course: { select: { id: true, name: true, code: true } },
          task: { select: { id: true, title: true } },
        },
      });

      const version = getSessionVersion(updated);
      safeRevalidateFocusPaths(false);
      return {
        version,
        accumulatedSec: updated.accumulatedSec,
        session: serializeActiveSession(updated, version),
      };
    }
  );
}

/**
 * Melanjutkan sesi fokus yang dijeda (RESUME).
 */
export async function resumeFocusSessionAction(sessionId: string) {
  return runSafeFocusMutation(
    "Focus:resumeSession",
    "Gagal melanjutkan sesi fokus.",
    sessionId,
    async (userId) => {
      const target = await prisma.focusSession.findUnique({
        where: { id: sessionId },
      });

      if (!target || target.userId !== userId) {
        throw new FocusBusinessError(
          "Sesi tidak ditemukan atau sudah berakhir.",
          "SESSION_INACTIVE"
        );
      }

      if (target.status !== FocusSessionStatus.PAUSED) {
        throw new FocusBusinessError(
          "Sesi tidak dalam status jeda.",
          "SESSION_INACTIVE"
        );
      }

      if (target.accumulatedSec >= MAX_SESSION_SEC) {
        throw new FocusBusinessError(
          "Sesi telah mencapai batas maksimum 4 jam.",
          "ACTION_ERROR"
        );
      }

      const now = new Date();
      const updated = await prisma.focusSession.update({
        where: { id: sessionId },
        data: {
          lastResumedAt: now,
          lastSeenAt: now,
          status: FocusSessionStatus.RUNNING,
        },
        include: {
          course: { select: { id: true, name: true, code: true } },
          task: { select: { id: true, title: true } },
        },
      });

      const version = getSessionVersion(updated);
      safeRevalidateFocusPaths(false);
      return {
        version,
        session: serializeActiveSession(updated, version),
      };
    }
  );
}

/**
 * Mengakhiri sesi fokus (tombol tunggal "Akhiri").
 * Status diturunkan dari angka via deriveStatus:
 * - focusSec >= plannedSec = COMPLETED
 * - 60 <= focusSec < plannedSec = STOPPED_EARLY
 * - focusSec < 60 = Dihapus (tidak disimpan, return DISCARDED)
 */
export async function endFocusSessionAction(sessionId: string, note?: string | null) {
  return runSafeFocusMutation(
    "Focus:endSession",
    "Gagal mengakhiri sesi fokus.",
    sessionId,
    async (userId) => {
      const target = await prisma.focusSession.findUnique({
        where: { id: sessionId },
      });

      if (!target || target.userId !== userId) {
        throw new FocusBusinessError(
          "Sesi tidak ditemukan atau sudah berakhir.",
          "SESSION_INACTIVE"
        );
      }

      if (
        target.status !== FocusSessionStatus.RUNNING &&
        target.status !== FocusSessionStatus.PAUSED
      ) {
        throw new FocusBusinessError(
          "Sesi sudah tercatat selesai sebelumnya.",
          "SESSION_INACTIVE"
        );
      }

      const now = new Date();
      const evaluation = resolveFocusSessionProgress(
        {
          mode: target.mode,
          plannedSec: target.plannedSec,
          initialPlannedSec: target.initialPlannedSec,
          startedAt: target.startedAt,
          lastResumedAt: target.lastResumedAt,
          accumulatedSec: target.accumulatedSec,
          lastSeenAt: target.lastSeenAt,
          status: target.status,
          updatedAt: target.updatedAt,
        },
        now
      );

      const focusSec = evaluation.focusSec;
      const status = deriveStatus(focusSec, target.plannedSec, target.mode, target.initialPlannedSec);

      if (!status) {
        // Kurang dari 60 detik: tidak disimpan (dihapus dari DB)
        await prisma.focusSession.delete({ where: { id: sessionId } });
        safeRevalidateFocusPaths(true);
        return {
          action: "DISCARDED" as const,
          message: "Terlalu singkat, tidak dicatat",
          focusSec,
          status: null,
        };
      }

      const updated = await prisma.focusSession.update({
        where: { id: sessionId },
        data: {
          accumulatedSec: focusSec,
          lastResumedAt: null,
          lastSeenAt: now,
          endedAt: now,
          status,
          note: note !== undefined ? note?.slice(0, 500) : target.note,
        },
        include: {
          course: { select: { id: true, name: true, code: true } },
          task: { select: { id: true, title: true } },
        },
      });

      const version = getSessionVersion(updated);
      safeRevalidateFocusPaths(true);

      return {
        version,
        action: "SAVED" as const,
        status,
        accumulatedSec: updated.accumulatedSec,
        session: serializeActiveSession(updated, version),
      };
    }
  );
}

/**
 * Backward compatibility wrappers.
 */
export async function completeFocusSessionAction(sessionId: string, note?: string | null) {
  return endFocusSessionAction(sessionId, note);
}

export async function stopEarlyFocusSessionAction(sessionId: string, note?: string | null) {
  return endFocusSessionAction(sessionId, note);
}

/**
 * "Buang sesi": Menghapus baris dari database, tidak masuk statistik.
 */
export async function discardFocusSessionAction(sessionId: string) {
  return runSafeFocusMutation(
    "Focus:discardSession",
    "Gagal membuang sesi fokus.",
    sessionId,
    async (userId) => {
      const target = await prisma.focusSession.findUnique({
        where: { id: sessionId },
      });

      if (!target || target.userId !== userId) {
        throw new FocusBusinessError(
          "Sesi tidak ditemukan atau sudah dihapus.",
          "SESSION_INACTIVE"
        );
      }

      await prisma.focusSession.delete({
        where: { id: sessionId },
      });

      safeRevalidateFocusPaths(true);
      return { action: "DISCARDED" as const };
    }
  );
}

/**
 * Mengubah konteks (mata kuliah, tugas, mode) saat sesi aktif atau sebelum sesi.
 * Berlaku untuk seluruh sesi aktif.
 */
export async function updateActiveSessionContextAction(
  sessionId: string,
  data: {
    courseId?: string | null;
    taskId?: string | null;
    mode?: FocusMode;
  }
) {
  return runSafeFocusMutation(
    "Focus:updateContext",
    "Gagal memperbarui konteks sesi.",
    sessionId,
    async (userId, session) => {
      const target = await prisma.focusSession.findUnique({
        where: { id: sessionId },
      });

      if (!target || target.userId !== userId) {
        throw new FocusBusinessError(
          "Sesi tidak ditemukan atau sudah berakhir.",
          "SESSION_INACTIVE"
        );
      }

      const updateData: {
        courseId?: string | null;
        taskId?: string | null;
        workspaceId?: string | null;
        mode?: FocusMode;
      } = {};

      if (data.courseId !== undefined || data.taskId !== undefined) {
        const nextCourseId = data.courseId !== undefined ? data.courseId : target.courseId;
        const nextTaskId = data.taskId !== undefined ? data.taskId : target.taskId;
        const resolved = await resolveFocusTargetContext(session, nextCourseId, nextTaskId);
        updateData.courseId = resolved.courseId;
        updateData.taskId = resolved.taskId;
        updateData.workspaceId = resolved.workspaceId;
      }
      if (data.mode !== undefined) updateData.mode = data.mode;

      const updated = await prisma.focusSession.update({
        where: { id: sessionId },
        data: updateData,
        include: {
          course: { select: { id: true, name: true, code: true } },
          task: { select: { id: true, title: true } },
        },
      });

      // Simpan juga ke preferensi pengguna untuk sesi berikutnya
      await prisma.studyPreference.upsert({
        where: { userId },
        create: {
          userId,
          lastCourseId: data.courseId ?? null,
          lastTaskId: data.taskId ?? null,
          lastMode: data.mode ?? target.mode,
        },
        update: {
          ...(data.courseId !== undefined ? { lastCourseId: data.courseId } : {}),
          ...(data.taskId !== undefined ? { lastTaskId: data.taskId } : {}),
          ...(data.mode !== undefined ? { lastMode: data.mode } : {}),
        },
      });

      const version = getSessionVersion(updated);
      safeRevalidateFocusPaths(false);

      return {
        version,
        session: serializeActiveSession(updated, version),
      };
    }
  );
}

/**
 * Memperpanjang sesi fokus aktif "Lanjut fokus +5 menit".
 * Akumulasi dikunci di target lama (plannedSec lama), plannedSec bertambah +300 detik,
 * dan waktu dihitung lagi dari saat tombol ditekan.
 */
export async function extendFocusSessionAction(sessionId: string) {
  return runSafeFocusMutation(
    "Focus:extendSession",
    "Gagal memperpanjang sesi fokus.",
    sessionId,
    async (userId) => {
      const target = await prisma.focusSession.findUnique({
        where: { id: sessionId },
      });

      if (!target || target.userId !== userId) {
        throw new FocusBusinessError(
          "Sesi tidak ditemukan atau sudah berakhir.",
          "SESSION_INACTIVE"
        );
      }

      if (
        target.status !== FocusSessionStatus.RUNNING &&
        target.status !== FocusSessionStatus.PAUSED
      ) {
        throw new FocusBusinessError(
          "Sesi sudah selesai, tidak dapat diperpanjang.",
          "SESSION_INACTIVE"
        );
      }

      const now = new Date();
      const planResult = planFocusExtension(
        {
          mode: target.mode,
          plannedSec: target.plannedSec,
          initialPlannedSec: target.initialPlannedSec,
          startedAt: target.startedAt,
          lastResumedAt: target.lastResumedAt,
          accumulatedSec: target.accumulatedSec,
          lastSeenAt: target.lastSeenAt,
          status: target.status,
          updatedAt: target.updatedAt,
        },
        now,
        EXTENSION_STEP_SEC
      );

      if (!planResult.ok) {
        throw new FocusBusinessError(planResult.message, "ACTION_ERROR");
      }

      // Atomic update: lindungi dari double-extend / spam konkuren dengan mencocokkan target.plannedSec
      const updateResult = await prisma.focusSession.updateMany({
        where: {
          id: sessionId,
          userId,
          plannedSec: target.plannedSec,
          status: { in: [FocusSessionStatus.RUNNING, FocusSessionStatus.PAUSED] },
        },
        data: {
          plannedSec: planResult.newPlannedSec,
          initialPlannedSec: planResult.newInitialPlannedSec,
          accumulatedSec: planResult.newAccumulatedSec,
          lastResumedAt: planResult.newLastResumedAt,
          lastSeenAt: now,
          status: FocusSessionStatus.RUNNING,
        },
      });

      if (updateResult.count === 0) {
        throw new FocusBusinessError(
          "Sesi telah diperbarui oleh aksi lain atau target sudah berubah.",
          "SESSION_INACTIVE"
        );
      }

      const updated = await prisma.focusSession.findUnique({
        where: { id: sessionId },
        include: {
          course: { select: { id: true, name: true, code: true } },
          task: { select: { id: true, title: true } },
        },
      });

      if (!updated) {
        throw new FocusBusinessError("Sesi tidak ditemukan.", "SESSION_INACTIVE");
      }

      const version = getSessionVersion(updated);
      safeRevalidateFocusPaths(true);

      return {
        version,
        session: serializeActiveSession(updated, version),
      };
    }
  );
}

/**
 * Membatalkan sesi fokus (disediakan untuk kompatibilitas, disarankan memakai discardFocusSessionAction).
 */
export async function cancelFocusSessionAction(sessionId: string) {
  return discardFocusSessionAction(sessionId);
}

/**
 * Memperbarui catatan sesi fokus.
 */
export async function updateSessionNoteAction(sessionId: string, rawNote: string) {
  return runSafeFocusMutation(
    "Focus:updateNote",
    "Gagal menyimpan catatan sesi.",
    sessionId,
    async (userId) => {
      const note = rawNote.trim().slice(0, 500);

      const target = await prisma.focusSession.findUnique({
        where: { id: sessionId },
      });

      if (!target || target.userId !== userId) {
        throw new FocusBusinessError(
          "Sesi tidak ditemukan atau bukan milik Anda.",
          "SESSION_INACTIVE"
        );
      }

      await prisma.focusSession.update({
        where: { id: sessionId },
        data: { note },
      });

      safeRevalidateFocusPaths(false);
      return { note };
    }
  );
}

/**
 * Menghitung jumlah siklus selesai (status COMPLETED) hari ini berdasarkan zona waktu WIB.
 * Reset otomatis tiap hari berdasarkan wibDayKey.
 */
export async function getTodayCompletedCyclesAction(): Promise<number> {
  const session = await requireUser();
  const userId = session.user!.id;

  const todayKey = wibDayKey(new Date());

  const rows = await prisma.$queryRaw<{ count: number }[]>(Prisma.sql`
    SELECT COUNT(*)::integer AS count
    FROM "focus_sessions"
    WHERE "userId" = ${userId}
      AND "status" = 'COMPLETED'
      AND to_char(${wibLocal('"startedAt"')}, 'YYYY-MM-DD') = ${todayKey};
  `);

  return rows[0]?.count ? Number(rows[0].count) : 0;
}

/**
 * Mengedit entri riwayat sesi fokus (mata kuliah, tugas, catatan, atau koreksi durasi).
 * Koreksi durasi hanya boleh mengurangi durasi yang ada, dan ditandai isCorrected = true.
 */
export async function updateFocusSessionHistoryAction(
  sessionId: string,
  data: {
    courseId?: string | null;
    taskId?: string | null;
    note?: string | null;
    correctedSec?: number;
  }
) {
  return runSafeFocusMutation(
    "Focus:updateHistory",
    "Gagal memperbarui riwayat sesi.",
    sessionId,
    async (userId, session) => {
      const target = await prisma.focusSession.findUnique({
        where: { id: sessionId },
      });

      if (!target || target.userId !== userId) {
        throw new FocusBusinessError(
          "Sesi tidak ditemukan atau bukan milik Anda.",
          "ACTION_ERROR"
        );
      }

      const updateData: {
        courseId?: string | null;
        taskId?: string | null;
        workspaceId?: string | null;
        note?: string | null;
        accumulatedSec?: number;
        isCorrected?: boolean;
        status?: FocusSessionStatus;
      } = {};

      if (data.courseId !== undefined || data.taskId !== undefined) {
        const nextCourseId = data.courseId !== undefined ? data.courseId : target.courseId;
        const nextTaskId = data.taskId !== undefined ? data.taskId : target.taskId;
        const resolved = await resolveFocusTargetContext(session, nextCourseId, nextTaskId);
        updateData.courseId = resolved.courseId;
        updateData.taskId = resolved.taskId;
        updateData.workspaceId = resolved.workspaceId;
      }
      if (data.note !== undefined) updateData.note = data.note?.trim() || null;

      if (data.correctedSec !== undefined) {
        if (data.correctedSec >= target.accumulatedSec) {
          throw new FocusBusinessError(
            "Koreksi durasi hanya boleh mengurangi durasi yang ada.",
            "VALIDATION"
          );
        }
        if (data.correctedSec < 60) {
          throw new FocusBusinessError(
            "Durasi minimal hasil koreksi adalah 60 detik (1 menit).",
            "VALIDATION"
          );
        }
        updateData.accumulatedSec = data.correctedSec;
        updateData.isCorrected = true;
        const newStatus = deriveStatus(
          data.correctedSec,
          target.plannedSec,
          target.mode,
          target.initialPlannedSec
        );
        if (newStatus) {
          updateData.status = newStatus;
        }
      }

      const updated = await prisma.focusSession.update({
        where: { id: sessionId },
        data: updateData,
        include: {
          course: { select: { id: true, name: true, code: true } },
          task: { select: { id: true, title: true } },
        },
      });

      safeRevalidateFocusPaths(true);
      return { session: updated };
    }
  );
}

/**
 * Menghapus sesi fokus dari riwayat oleh pemiliknya.
 */
export async function deleteFocusSessionAction(sessionId: string) {
  return runSafeFocusMutation(
    "Focus:deleteHistory",
    "Gagal menghapus sesi dari riwayat.",
    sessionId,
    async (userId) => {
      const target = await prisma.focusSession.findUnique({
        where: { id: sessionId },
      });

      if (!target || target.userId !== userId) {
        throw new FocusBusinessError(
          "Sesi tidak ditemukan atau bukan milik Anda.",
          "ACTION_ERROR"
        );
      }

      await prisma.focusSession.delete({
        where: { id: sessionId },
      });

      safeRevalidateFocusPaths(true);
      return {};
    }
  );
}

/**
 * Helper untuk mengambil preferensi belajar atau inisialisasi default jika belum ada.
 */
export async function getOrCreateStudyPreference(userId: string): Promise<StudyPreferenceDto> {
  let pref:
    | (StudyPreference & {
        showTargetRemaining?: boolean;
        activeDaysTarget?: number;
        aiMode?: AiPersonaMode;
        aiMemoryEnabled?: boolean;
        aiMemory?: Prisma.JsonValue | null;
      })
    | null = null;
  try {
    pref = await prisma.studyPreference.findUnique({
      where: { userId },
    });
  } catch (err: unknown) {
    const errorObj = err as { code?: string; message?: string };
    if (errorObj?.code === "P2021" || errorObj?.code === "P2022" || errorObj?.message?.includes("column")) {
      // Kolom baru belum di-migrate di database, fallback query raw
      const rows = await prisma.$queryRaw<StudyPreference[]>`SELECT * FROM "study_preferences" WHERE "userId" = ${userId} LIMIT 1`;
      pref = rows[0] || null;
    } else {
      throw err;
    }
  }

  if (!pref) {
    try {
      pref = await prisma.studyPreference.create({
        data: {
          userId,
          focusDuration: 1500,
          shortBreakDuration: 300,
          longBreakDuration: 900,
          longBreakInterval: 4,
          weeklyTargetMin: 600,
          minActiveDayMin: 25,
          showTargetRemaining: true,
          activeDaysTarget: 5,
          aiConsent: false,
          floatMode: FloatMode.IN_APP,
          alertIntensity: AlertIntensity.NORMAL,
          soundVolume: 80,
          autoStartBreak: true,
          autoStartNextFocus: false,
          aiMode: AiPersonaMode.COACH,
          aiMemoryEnabled: false,
          aiMemory: createEmptyAiMemory() as unknown as Prisma.InputJsonValue,
        },
      });
    } catch {
      // Fallback create jika kolom baru belum ada
      pref = await prisma.studyPreference.create({
        data: {
          userId,
          focusDuration: 1500,
          shortBreakDuration: 300,
          longBreakDuration: 900,
          longBreakInterval: 4,
          weeklyTargetMin: 600,
          minActiveDayMin: 25,
          aiConsent: false,
          floatMode: FloatMode.IN_APP,
          alertIntensity: AlertIntensity.NORMAL,
          soundVolume: 80,
          autoStartBreak: true,
          autoStartNextFocus: false,
        } as unknown as Prisma.StudyPreferenceCreateInput,
      });
    }
  }

  return {
    id: pref.id,
    userId: pref.userId,
    focusDuration: pref.focusDuration,
    shortBreakDuration: pref.shortBreakDuration,
    longBreakDuration: pref.longBreakDuration,
    longBreakInterval: pref.longBreakInterval,
    weeklyTargetMin: pref.weeklyTargetMin,
    minActiveDayMin: pref.minActiveDayMin,
    showTargetRemaining: pref.showTargetRemaining ?? true,
    activeDaysTarget: pref.activeDaysTarget ?? 5,
    aiConsent: pref.aiConsent,
    floatMode: pref.floatMode || FloatMode.IN_APP,
    alertIntensity: pref.alertIntensity || AlertIntensity.NORMAL,
    soundVolume: pref.soundVolume ?? 80,
    lastCourseId: pref.lastCourseId,
    lastTaskId: pref.lastTaskId,
    lastMode: pref.lastMode,
    autoStartBreak: pref.autoStartBreak ?? true,
    autoStartNextFocus: pref.autoStartNextFocus ?? false,
    aiMode: "COACH",
    aiMemoryEnabled: pref.aiMemoryEnabled ?? false,
    aiMemory: normalizeAiMemory(pref.aiMemory),
  };
}

/**
 * Mengambil preferensi belajar user (atau menginisialisasi dengan default).
 */
export async function getStudyPreferencesAction(): Promise<StudyPreferenceDto> {
  const session = await requireUser();
  const userId = session.user!.id;
  return getOrCreateStudyPreference(userId);
}

const UpdatePreferenceSchema = z.object({
  focusDuration: z.number().int().min(60).max(14400).optional(),
  shortBreakDuration: z.number().int().min(30).max(3600).optional(),
  longBreakDuration: z.number().int().min(60).max(7200).optional(),
  longBreakInterval: z.number().int().min(1).max(12).optional(),
  weeklyTargetMin: z.number().int().min(30).max(10080).optional(),
  minActiveDayMin: z.number().int().min(5).max(480).optional(),
  showTargetRemaining: z.boolean().optional(),
  activeDaysTarget: z.number().int().min(1).max(7).optional(),
  aiConsent: z.boolean().optional(),
  floatMode: z.nativeEnum(FloatMode).optional(),
  alertIntensity: z.nativeEnum(AlertIntensity).optional(),
  soundVolume: z.number().int().min(0).max(100).optional(),
  lastCourseId: z.string().nullable().optional(),
  lastTaskId: z.string().nullable().optional(),
  lastMode: z.nativeEnum(FocusMode).nullable().optional(),
  autoStartBreak: z.boolean().optional(),
  autoStartNextFocus: z.boolean().optional(),
  aiMode: z.enum(["COACH"]).optional(),
  aiMemoryEnabled: z.boolean().optional(),
});

/**
 * Memperbarui preferensi belajar user.
 */
export async function updateStudyPreferencesAction(rawInput: z.infer<typeof UpdatePreferenceSchema>) {
  return runSafeFocusMutation(
    "Focus:updatePreferences",
    "Gagal menyimpan preferensi belajar.",
    null,
    async (userId) => {
      const data = UpdatePreferenceSchema.parse(rawInput);

      const updatePayload: Prisma.StudyPreferenceUpdateInput = {
        ...(data.focusDuration !== undefined ? { focusDuration: data.focusDuration } : {}),
        ...(data.shortBreakDuration !== undefined ? { shortBreakDuration: data.shortBreakDuration } : {}),
        ...(data.longBreakDuration !== undefined ? { longBreakDuration: data.longBreakDuration } : {}),
        ...(data.longBreakInterval !== undefined ? { longBreakInterval: data.longBreakInterval } : {}),
        ...(data.weeklyTargetMin !== undefined ? { weeklyTargetMin: data.weeklyTargetMin } : {}),
        ...(data.minActiveDayMin !== undefined ? { minActiveDayMin: data.minActiveDayMin } : {}),
        ...(data.showTargetRemaining !== undefined ? { showTargetRemaining: data.showTargetRemaining } : {}),
        ...(data.activeDaysTarget !== undefined ? { activeDaysTarget: data.activeDaysTarget } : {}),
        ...(data.aiConsent !== undefined ? { aiConsent: data.aiConsent } : {}),
        ...(data.floatMode !== undefined ? { floatMode: data.floatMode } : {}),
        ...(data.alertIntensity !== undefined ? { alertIntensity: data.alertIntensity } : {}),
        ...(data.soundVolume !== undefined ? { soundVolume: data.soundVolume } : {}),
        ...(data.lastCourseId !== undefined ? { lastCourseId: data.lastCourseId } : {}),
        ...(data.lastTaskId !== undefined ? { lastTaskId: data.lastTaskId } : {}),
        ...(data.lastMode !== undefined ? { lastMode: data.lastMode } : {}),
        ...(data.autoStartBreak !== undefined ? { autoStartBreak: data.autoStartBreak } : {}),
        ...(data.autoStartNextFocus !== undefined ? { autoStartNextFocus: data.autoStartNextFocus } : {}),
        ...(data.aiMode !== undefined ? { aiMode: AiPersonaMode.COACH } : {}),
        ...(data.aiMemoryEnabled !== undefined ? { aiMemoryEnabled: data.aiMemoryEnabled } : {}),
      };

      let updated: StudyPreference & {
        showTargetRemaining?: boolean;
        activeDaysTarget?: number;
        aiMode?: AiPersonaMode;
        aiMemoryEnabled?: boolean;
        aiMemory?: Prisma.JsonValue | null;
      };
      try {
        updated = await prisma.studyPreference.upsert({
          where: { userId },
          create: {
            userId,
            focusDuration: data.focusDuration ?? 1500,
            shortBreakDuration: data.shortBreakDuration ?? 300,
            longBreakDuration: data.longBreakDuration ?? 900,
            longBreakInterval: data.longBreakInterval ?? 4,
            weeklyTargetMin: data.weeklyTargetMin ?? 600,
            minActiveDayMin: data.minActiveDayMin ?? 25,
            showTargetRemaining: data.showTargetRemaining ?? true,
            activeDaysTarget: data.activeDaysTarget ?? 5,
            aiConsent: data.aiConsent ?? false,
            floatMode: data.floatMode ?? FloatMode.IN_APP,
            alertIntensity: data.alertIntensity ?? AlertIntensity.NORMAL,
            soundVolume: data.soundVolume ?? 80,
            lastCourseId: data.lastCourseId ?? null,
            lastTaskId: data.lastTaskId ?? null,
            lastMode: data.lastMode ?? null,
            autoStartBreak: data.autoStartBreak ?? true,
            autoStartNextFocus: data.autoStartNextFocus ?? false,
            aiMode: AiPersonaMode.COACH,
            aiMemoryEnabled: data.aiMemoryEnabled ?? false,
          },
          update: updatePayload,
        });
      } catch (err: unknown) {
        const errorObj = err as { code?: string; message?: string };
        if (errorObj?.code === "P2021" || errorObj?.code === "P2022" || errorObj?.message?.includes("column")) {
          const fallbackData = { ...updatePayload } as Record<string, unknown>;
          delete fallbackData.showTargetRemaining;
          delete fallbackData.activeDaysTarget;
          delete fallbackData.aiMode;
          delete fallbackData.aiMemoryEnabled;
          delete fallbackData.aiMemory;

          updated = await prisma.studyPreference.upsert({
            where: { userId },
            create: {
              userId,
              focusDuration: data.focusDuration ?? 1500,
              shortBreakDuration: data.shortBreakDuration ?? 300,
              longBreakDuration: data.longBreakDuration ?? 900,
              longBreakInterval: data.longBreakInterval ?? 4,
              weeklyTargetMin: data.weeklyTargetMin ?? 600,
              minActiveDayMin: data.minActiveDayMin ?? 25,
              aiConsent: data.aiConsent ?? false,
              floatMode: data.floatMode ?? FloatMode.IN_APP,
              alertIntensity: data.alertIntensity ?? AlertIntensity.NORMAL,
              soundVolume: data.soundVolume ?? 80,
              lastCourseId: data.lastCourseId ?? null,
              lastTaskId: data.lastTaskId ?? null,
              lastMode: data.lastMode ?? null,
              autoStartBreak: data.autoStartBreak ?? true,
              autoStartNextFocus: data.autoStartNextFocus ?? false,
            } as unknown as Prisma.StudyPreferenceCreateInput,
            update: fallbackData as unknown as Prisma.StudyPreferenceUpdateInput,
          });
          updated.showTargetRemaining = data.showTargetRemaining ?? true;
          updated.activeDaysTarget = data.activeDaysTarget ?? 5;
        } else {
          throw err;
        }
      }

      safeRevalidateFocusPaths(true);

      return {
        preferences: {
          id: updated.id,
          userId: updated.userId,
          focusDuration: updated.focusDuration,
          shortBreakDuration: updated.shortBreakDuration,
          longBreakDuration: updated.longBreakDuration,
          longBreakInterval: updated.longBreakInterval,
          weeklyTargetMin: updated.weeklyTargetMin,
          minActiveDayMin: updated.minActiveDayMin,
          showTargetRemaining: updated.showTargetRemaining ?? data.showTargetRemaining ?? true,
          activeDaysTarget: updated.activeDaysTarget ?? data.activeDaysTarget ?? 5,
          aiConsent: updated.aiConsent,
          floatMode: updated.floatMode,
          alertIntensity: updated.alertIntensity,
          soundVolume: updated.soundVolume,
          lastCourseId: updated.lastCourseId,
          lastTaskId: updated.lastTaskId,
          lastMode: updated.lastMode,
          autoStartBreak: updated.autoStartBreak,
          autoStartNextFocus: updated.autoStartNextFocus,
          aiMode: "COACH" as const,
          aiMemoryEnabled: updated.aiMemoryEnabled ?? data.aiMemoryEnabled ?? false,
          aiMemory: normalizeAiMemory(updated.aiMemory),
        },
      };
    }
  );
}

/**
 * Mengambil riwayat sesi fokus berpaginasi untuk user login.
 * Menyembunyikan sesi berstatus CANCELLED.
 */
export async function getFocusHistoryAction(params?: {
  page?: number;
  pageSize?: number;
  status?: FocusSessionStatus;
  courseId?: string;
}) {
  const session = await requireUser();
  const userId = session.user!.id;

  const page = Math.max(1, params?.page || 1);
  const pageSize = Math.min(50, Math.max(5, params?.pageSize || 10));
  const skip = (page - 1) * pageSize;

  const where = {
    userId,
    status: {
      not: FocusSessionStatus.CANCELLED,
      ...(params?.status ? { equals: params.status } : {}),
    },
    ...(params?.courseId ? { courseId: params.courseId } : {}),
  };

  const [total, items] = await Promise.all([
    prisma.focusSession.count({ where }),
    prisma.focusSession.findMany({
      where,
      include: {
        course: { select: { id: true, name: true, code: true } },
        task: { select: { id: true, title: true } },
      },
      orderBy: { startedAt: "desc" },
      skip,
      take: pageSize,
    }),
  ]);

  return {
    items: items.map((item) => ({
      id: item.id,
      clientSessionId: item.clientSessionId,
      mode: item.mode,
      plannedSec: item.plannedSec,
      startedAt: item.startedAt.toISOString(),
      lastResumedAt: item.lastResumedAt?.toISOString() || null,
      accumulatedSec: item.accumulatedSec,
      lastSeenAt: item.lastSeenAt?.toISOString() || null,
      isCorrected: item.isCorrected,
      endedAt: item.endedAt?.toISOString() || null,
      status: item.status,
      note: item.note,
      courseId: item.courseId,
      taskId: item.taskId,
      course: item.course,
      task: item.task,
    })),
    pagination: {
      page,
      pageSize,
      total,
      totalPages: Math.ceil(total / pageSize),
    },
  };
}
