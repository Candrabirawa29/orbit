import { Prisma } from "@prisma/client";
import { assertCanMutate, type CurrentUserSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { logSystemError } from "@/lib/activity";
import {
  formatFriendlyServerError,
  isTransientDatabaseError,
} from "@/lib/error-handling";
import {
  AutosaveStudyDocumentSchema,
  computeDocumentMetrics,
} from "./knowledge-logic";

export interface StudyDocumentAutosaveResult {
  success: boolean;
  status: number;
  version?: number;
  wordCount?: number;
  updatedAt?: string;
  conflict?: boolean;
  serverVersion?: number;
  error?: string;
}

/**
 * Shared server-side autosave handler used by both the REST autosave route
 * and Server Action fallback. Enforces authentication, mutation guard, Zod validation,
 * PRIVATE ownership, and optimistic concurrency via expectedVersion.
 */
export async function executeStudyDocumentAutosave(
  session: CurrentUserSession,
  rawInput: unknown
): Promise<StudyDocumentAutosaveResult> {
  if (!session.user || !session.profile) {
    return {
      success: false,
      status: 401,
      error: "Sesi berakhir. Silakan login kembali lalu coba lagi.",
    };
  }

  if (session.profile.mustChangePassword) {
    return {
      success: false,
      status: 403,
      error: "Harap selesaikan penggantian password terlebih dahulu.",
    };
  }

  try {
    assertCanMutate(session);
  } catch (err: unknown) {
    return {
      success: false,
      status: 403,
      error: err instanceof Error ? err.message : "Aksi penyimpanan ditolak.",
    };
  }

  const parsed = AutosaveStudyDocumentSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      status: 400,
      error: parsed.error.issues[0]?.message || "Konten dokumen tidak valid.",
    };
  }

  const userId = session.user.id;
  const { id, expectedVersion, title, content } = parsed.data;
  const metrics = computeDocumentMetrics(content);

  try {
    const updateRes = await prisma.studyDocument.updateMany({
      where: {
        id,
        ownerId: userId,
        deletedAt: null,
        version: expectedVersion,
      },
      data: {
        title,
        content: content as unknown as Prisma.InputJsonValue,
        plainText: metrics.plainText,
        excerpt: metrics.excerpt,
        wordCount: metrics.wordCount,
        version: { increment: 1 },
        lastAccessedAt: new Date(),
      },
    });

    if (updateRes.count === 0) {
      const existing = await prisma.studyDocument.findFirst({
        where: { id, ownerId: userId, deletedAt: null },
        select: { version: true },
      });

      if (!existing) {
        return {
          success: false,
          status: 404,
          error: "Dokumen tidak ditemukan atau bukan milik Anda.",
        };
      }

      return {
        success: false,
        status: 409,
        conflict: true,
        serverVersion: existing.version,
        error: "Versi dokumen berubah di sesi lain. Muat ulang untuk menyinkronkan.",
      };
    }

    return {
      success: true,
      status: 200,
      version: expectedVersion + 1,
      wordCount: metrics.wordCount,
      updatedAt: new Date().toISOString(),
    };
  } catch (err: unknown) {
    const friendly = formatFriendlyServerError(err, "Gagal menyimpan dokumen.");
    await logSystemError({
      actorId: userId,
      source: "Knowledge:autosave",
      message: friendly,
      error: err,
      entityId: id,
    });
    return {
      success: false,
      status: isTransientDatabaseError(err) ? 503 : 500,
      error: friendly,
    };
  }
}
