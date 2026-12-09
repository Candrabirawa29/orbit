import { prisma } from "@/lib/prisma";
import { ActivityAction, ActivityScope } from "@prisma/client";
import {
  extractSanitizedErrorDetails,
  sanitizeSensitiveText,
} from "./error-handling";

export async function logActivity({
  workspaceId = null,
  scope = ActivityScope.WORKSPACE,
  actorId,
  action,
  entityType,
  entityId,
  metadata,
}: {
  workspaceId?: string | null;
  scope?: ActivityScope;
  actorId?: string | null;
  action: ActivityAction;
  entityType: string;
  entityId?: string | null;
  metadata?: Record<string, unknown>;
}) {
  try {
    // Sanitasi metadata agar tidak pernah memuat password, token, atau email mentah
    const safeMetadata = metadata ? { ...metadata } : {};
    delete safeMetadata.password;
    delete safeMetadata.newPassword;
    delete safeMetadata.oldPassword;
    delete safeMetadata.token;
    delete safeMetadata.email;

    await prisma.activityLog.create({
      data: {
        workspaceId: workspaceId || null,
        scope,
        actorId: actorId || null,
        action,
        entityType,
        entityId: entityId || null,
        metadata: Object.keys(safeMetadata).length > 0 ? JSON.stringify(safeMetadata) : null,
      },
    });
  } catch (error) {
    // Activity logging should not fail the main user transaction
    console.error("Gagal mencatat log aktivitas:", error);
  }
}

/**
 * Mencatat error server maupun client ke Log Sistem (scope = SYSTEM, action = SYSTEM_ERROR)
 * tanpa melempar error tambahan jika koneksi database sedang bermasalah.
 */
export async function logSystemError({
  actorId,
  source,
  message,
  error,
  entityId,
  metadata,
}: {
  actorId?: string | null;
  source: string;
  message?: string;
  error?: unknown;
  entityId?: string | null;
  metadata?: Record<string, unknown>;
}) {
  const details = extractSanitizedErrorDetails(error);
  const safeMessage = message
    ? sanitizeSensitiveText(message).slice(0, 300)
    : details.errorMessage;

  console.error(`[SystemError:${source}]`, {
    actorId: actorId ?? null,
    entityId: entityId ?? null,
    message: safeMessage,
    code: details.errorCode,
    errorMessage: details.errorMessage,
  });

  await logActivity({
    workspaceId: null,
    scope: ActivityScope.SYSTEM,
    actorId: actorId ?? null,
    action: ActivityAction.SYSTEM_ERROR,
    entityType: source.slice(0, 80),
    entityId: entityId ?? null,
    metadata: {
      message: safeMessage,
      errorName: details.errorName,
      errorCode: details.errorCode,
      errorDetail: details.errorMessage,
      stackPreview: details.stackPreview,
      ...(metadata ?? {}),
    },
  });
}
