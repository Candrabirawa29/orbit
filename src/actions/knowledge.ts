"use server";

import { prisma } from "@/lib/prisma";
import {
  assertCanMutate,
  assertCanMutateWorkspace,
  requireUser,
  requireWorkspaceContext,
} from "@/lib/auth/session";
import { visibleCoursesWhere } from "@/lib/courses/course-filter";
import {
  ActivityAction,
  ActivityScope,
  ContentScope,
  DocumentType,
  ModerationStatus,
  Prisma,
  WorkspaceRole,
} from "@prisma/client";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { logActivity } from "@/lib/activity";
import {
  CreateStudyDocumentSchema,
  DOCUMENT_TYPE_MAP,
  FolderMutationSchema,
  ModeratePublicDocumentSchema,
  UpdateDocumentMetadataSchema,
  UpdateDocumentSharingSchema,
  canViewSharedDocument,
  computeDocumentMetrics,
  generateShareSlug,
  getStarterDocumentContent,
} from "@/lib/knowledge/knowledge-logic";
import { AutosaveStudyDocumentSchema } from "@/lib/knowledge/knowledge-logic";
import { executeStudyDocumentAutosave } from "@/lib/knowledge/knowledge-autosave";
import {
  ListDocumentsQuery,
  ListSharedDocumentsQuery,
  getKnowledgeOverviewStats,
  getModerationQueueDocuments,
  getRecentlyAccessedDocuments,
  getUserFoldersAndTags,
  listSharedStudyDocuments,
  listUserStudyDocuments,
} from "@/lib/knowledge/knowledge-queries";
import {
  parseAiExtractedRecallCards,
  type ExtractedRecallCardDraft,
} from "@/lib/knowledge/note-recall";
import { generateSimpleTextWithAiFallback } from "@/lib/analytics/ai-providers";

function revalidateKnowledgePaths(docId?: string, shareSlug?: string | null) {
  revalidatePath("/app/knowledge");
  revalidatePath("/home/kosakata");
  revalidatePath("/knowledge");
  if (docId) {
    revalidatePath(`/app/knowledge/${docId}`);
    revalidatePath(`/home/kosakata/${docId}`);
    revalidatePath(`/home/kosakata/shared/${docId}`);
  }
  if (shareSlug) {
    revalidatePath(`/knowledge/${shareSlug}`);
  }
}

export async function fetchKnowledgeWorkspaceAction(query: ListDocumentsQuery) {
  const session = await requireUser();
  const userId = session.user!.id;

  const [stats, docsResult, foldersAndTags, recentDocs] = await Promise.all([
    getKnowledgeOverviewStats(userId),
    listUserStudyDocuments(userId, query),
    getUserFoldersAndTags(userId),
    getRecentlyAccessedDocuments(userId, 4),
  ]);

  return {
    stats,
    documents: docsResult,
    folders: foldersAndTags.folders,
    tags: foldersAndTags.tags,
    recentDocs,
  };
}

export async function createStudyDocumentAction(
  rawInput: z.infer<typeof CreateStudyDocumentSchema>
): Promise<{ success: boolean; documentId?: string; version?: number; error?: string }> {
  const session = await requireUser();
  try {
    assertCanMutate(session);
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : "Aksi ditolak." };
  }

  const parsed = CreateStudyDocumentSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message || "Input tidak valid." };
  }

  const userId = session.user!.id;
  const data = parsed.data;

  let resolvedWorkspaceId: string | null = null;
  if (data.courseId) {
    const allowedCourse = await prisma.course.findFirst({
      where: { id: data.courseId, ...visibleCoursesWhere(session) },
      select: { id: true, workspaceId: true },
    });
    if (!allowedCourse) {
      return { success: false, error: "Mata kuliah tidak ditemukan atau tidak dapat diakses." };
    }
    resolvedWorkspaceId = allowedCourse.workspaceId ?? null;
  }

  if (data.folderId) {
    const ownedFolder = await prisma.documentFolder.findFirst({
      where: { id: data.folderId, ownerId: userId },
      select: { id: true },
    });
    if (!ownedFolder) {
      return { success: false, error: "Folder tidak ditemukan." };
    }
  }

  const rawContent =
    data.content && typeof data.content === "object"
      ? data.content
      : getStarterDocumentContent(data.type);

  let initialContent: Record<string, unknown>;
  try {
    initialContent = JSON.parse(JSON.stringify(rawContent)) as Record<string, unknown>;
  } catch {
    return {
      success: false,
      error: "Format konten dokumen tidak dapat diserialisasi. Muat ulang editor lalu coba lagi.",
    };
  }

  const metrics = computeDocumentMetrics(initialContent);
  const defaultTitle = DOCUMENT_TYPE_MAP[data.type]?.defaultTitle || "Dokumen Baru";

  try {
    const created = await prisma.studyDocument.create({
      data: {
        ownerId: userId,
        workspaceId: resolvedWorkspaceId,
        title: data.title?.trim() || defaultTitle,
        type: data.type as DocumentType,
        courseId: data.courseId ?? null,
        folderId: data.folderId ?? null,
        content: initialContent as unknown as Prisma.InputJsonValue,
        plainText: metrics.plainText,
        excerpt: metrics.excerpt,
        wordCount: metrics.wordCount,
        visibility: ContentScope.PRIVATE,
      },
      select: { id: true, version: true },
    });

    revalidateKnowledgePaths(created.id);
    return { success: true, documentId: created.id, version: created.version };
  } catch (err: unknown) {
    console.error("[createStudyDocumentAction]", err);
    return {
      success: false,
      error: err instanceof Error ? err.message : "Gagal membuat dokumen baru.",
    };
  }
}

export async function autosaveStudyDocumentAction(
  rawInput: z.infer<typeof AutosaveStudyDocumentSchema>
): Promise<{
  success: boolean;
  version?: number;
  wordCount?: number;
  updatedAt?: string;
  conflict?: boolean;
  serverVersion?: number;
  error?: string;
}> {
  const session = await requireUser();
  const result = await executeStudyDocumentAutosave(session, rawInput);
  if (result.success) {
    revalidatePath("/home/kosakata");
  }
  return {
    success: result.success,
    version: result.version,
    wordCount: result.wordCount,
    updatedAt: result.updatedAt,
    conflict: result.conflict,
    serverVersion: result.serverVersion,
    error: result.error,
  };
}

export async function updateStudyDocumentMetadataAction(
  rawInput: z.infer<typeof UpdateDocumentMetadataSchema>
): Promise<{ success: boolean; error?: string }> {
  const session = await requireUser();
  try {
    assertCanMutate(session);
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : "Aksi ditolak." };
  }

  const parsed = UpdateDocumentMetadataSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message || "Metadata tidak valid." };
  }

  const userId = session.user!.id;
  const data = parsed.data;

  const existing = await prisma.studyDocument.findFirst({
    where: { id: data.id, ownerId: userId, deletedAt: null },
    select: { id: true },
  });
  if (!existing) {
    return { success: false, error: "Dokumen tidak ditemukan." };
  }

  let nextWorkspaceId: string | null | undefined = undefined;
  if (data.courseId !== undefined) {
    if (!data.courseId) {
      nextWorkspaceId = null;
    } else {
      const allowedCourse = await prisma.course.findFirst({
        where: { id: data.courseId, ...visibleCoursesWhere(session) },
        select: { id: true, workspaceId: true },
      });
      if (!allowedCourse) {
        return { success: false, error: "Mata kuliah tidak ditemukan." };
      }
      nextWorkspaceId = allowedCourse.workspaceId ?? null;
    }
  }

  if (data.folderId) {
    const ownedFolder = await prisma.documentFolder.findFirst({
      where: { id: data.folderId, ownerId: userId },
      select: { id: true },
    });
    if (!ownedFolder) {
      return { success: false, error: "Folder tidak ditemukan." };
    }
  }

  await prisma.$transaction(async (tx) => {
    await tx.studyDocument.update({
      where: { id: existing.id },
      data: {
        ...(data.type !== undefined ? { type: data.type as DocumentType } : {}),
        ...(data.courseId !== undefined ? { courseId: data.courseId } : {}),
        ...(nextWorkspaceId !== undefined ? { workspaceId: nextWorkspaceId } : {}),
        ...(data.folderId !== undefined ? { folderId: data.folderId } : {}),
        ...(data.excerpt !== undefined ? { excerpt: data.excerpt } : {}),
      },
    });

    if (data.tags !== undefined) {
      const normalizedNames = Array.from(
        new Set(data.tags.map((t) => t.trim()).filter(Boolean))
      );

      await tx.documentTagRelation.deleteMany({
        where: { documentId: existing.id },
      });

      for (const name of normalizedNames) {
        const tag = await tx.documentTag.upsert({
          where: { ownerId_name: { ownerId: userId, name } },
          create: { ownerId: userId, name },
          update: {},
          select: { id: true },
        });
        await tx.documentTagRelation.create({
          data: { documentId: existing.id, tagId: tag.id },
        });
      }
    }
  });

  revalidateKnowledgePaths(existing.id);
  return { success: true };
}

export async function toggleStudyDocumentFavoriteAction(
  docId: string
): Promise<{ success: boolean; isFavorite?: boolean; error?: string }> {
  const session = await requireUser();
  try {
    assertCanMutate(session);
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : "Aksi ditolak." };
  }

  const userId = session.user!.id;
  const doc = await prisma.studyDocument.findFirst({
    where: { id: docId, ownerId: userId },
    select: { id: true, isFavorite: true },
  });
  if (!doc) return { success: false, error: "Dokumen tidak ditemukan." };

  const updated = await prisma.studyDocument.update({
    where: { id: doc.id },
    data: { isFavorite: !doc.isFavorite },
    select: { isFavorite: true },
  });

  // Halaman /app/knowledge & /app/knowledge/[docId] sudah force-dynamic;
  // tidak perlu revalidatePath agar klik Favorit (optimistic UI) tidak memicu re-render RSC penuh.
  return { success: true, isFavorite: updated.isFavorite };
}

export async function archiveStudyDocumentAction(
  docId: string,
  archive: boolean
): Promise<{ success: boolean; error?: string }> {
  const session = await requireUser();
  try {
    assertCanMutate(session);
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : "Aksi ditolak." };
  }

  const res = await prisma.studyDocument.updateMany({
    where: { id: docId, ownerId: session.user!.id, deletedAt: null },
    data: { archivedAt: archive ? new Date() : null },
  });

  if (res.count === 0) return { success: false, error: "Dokumen tidak ditemukan." };
  revalidateKnowledgePaths(docId);
  return { success: true };
}

export async function deleteStudyDocumentAction(
  docId: string
): Promise<{ success: boolean; error?: string }> {
  const session = await requireUser();
  try {
    assertCanMutate(session);
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : "Aksi ditolak." };
  }

  const userId = session.user!.id;
  const res = await prisma.studyDocument.updateMany({
    where: { id: docId, ownerId: userId, deletedAt: null },
    data: { deletedAt: new Date(), deletedById: userId },
  });

  if (res.count === 0) return { success: false, error: "Dokumen tidak ditemukan." };
  revalidateKnowledgePaths();
  return { success: true };
}

export async function saveDocumentFolderAction(
  rawInput: z.infer<typeof FolderMutationSchema>
): Promise<{ success: boolean; folder?: { id: string; name: string; color: string | null }; error?: string }> {
  const session = await requireUser();
  try {
    assertCanMutate(session);
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : "Aksi ditolak." };
  }

  const parsed = FolderMutationSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message || "Nama folder tidak valid." };
  }

  const userId = session.user!.id;
  const { id, name, color } = parsed.data;

  try {
    if (id) {
      const existing = await prisma.documentFolder.findFirst({
        where: { id, ownerId: userId },
        select: { id: true },
      });
      if (!existing) return { success: false, error: "Folder tidak ditemukan." };
      const updated = await prisma.documentFolder.update({
        where: { id: existing.id },
        data: { name, color: color ?? null },
        select: { id: true, name: true, color: true },
      });
      revalidateKnowledgePaths();
      return { success: true, folder: updated };
    }

    const created = await prisma.documentFolder.create({
      data: { ownerId: userId, name, color: color ?? null },
      select: { id: true, name: true, color: true },
    });
    revalidateKnowledgePaths();
    return { success: true, folder: created };
  } catch (err: unknown) {
    const e = err as { code?: string };
    if (e?.code === "P2002") {
      return { success: false, error: "Folder dengan nama tersebut sudah ada." };
    }
    throw err;
  }
}

export async function deleteDocumentFolderAction(
  folderId: string
): Promise<{ success: boolean; error?: string }> {
  const session = await requireUser();
  try {
    assertCanMutate(session);
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : "Aksi ditolak." };
  }

  // Penghapusan folder otomatis menyetel folderId = null pada StudyDocument (ON DELETE SET NULL)
  const res = await prisma.documentFolder.deleteMany({
    where: { id: folderId, ownerId: session.user!.id },
  });

  if (res.count === 0) return { success: false, error: "Folder tidak ditemukan." };
  revalidateKnowledgePaths();
  return { success: true };
}

export async function linkTermToDocumentAction(params: {
  documentId: string;
  termId: string;
}): Promise<{ success: boolean; error?: string }> {
  const session = await requireUser();
  try {
    assertCanMutate(session);
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : "Aksi ditolak." };
  }

  const userId = session.user!.id;
  const [doc, term] = await Promise.all([
    prisma.studyDocument.findFirst({
      where: { id: params.documentId, ownerId: userId, deletedAt: null },
      select: { id: true },
    }),
    prisma.glossaryTerm.findFirst({
      where: { id: params.termId, userId },
      select: { id: true },
    }),
  ]);

  if (!doc || !term) {
    return { success: false, error: "Dokumen atau istilah tidak ditemukan." };
  }

  await prisma.documentTermLink.upsert({
    where: { documentId_termId: { documentId: doc.id, termId: term.id } },
    create: { documentId: doc.id, termId: term.id },
    update: {},
  });

  revalidateKnowledgePaths(doc.id);
  return { success: true };
}

export async function unlinkTermFromDocumentAction(params: {
  documentId: string;
  termId: string;
}): Promise<{ success: boolean; error?: string }> {
  const session = await requireUser();
  try {
    assertCanMutate(session);
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : "Aksi ditolak." };
  }

  const doc = await prisma.studyDocument.findFirst({
    where: { id: params.documentId, ownerId: session.user!.id, deletedAt: null },
    select: { id: true },
  });
  if (!doc) return { success: false, error: "Dokumen tidak ditemukan." };

  await prisma.documentTermLink.deleteMany({
    where: { documentId: doc.id, termId: params.termId },
  });

  revalidateKnowledgePaths(doc.id);
  return { success: true };
}

export async function linkRelatedDocumentAction(params: {
  sourceDocId: string;
  targetDocId: string;
}): Promise<{ success: boolean; error?: string }> {
  const session = await requireUser();
  try {
    assertCanMutate(session);
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : "Aksi ditolak." };
  }

  if (params.sourceDocId === params.targetDocId) {
    return { success: false, error: "Tidak dapat menautkan dokumen ke dirinya sendiri." };
  }

  const userId = session.user!.id;
  const ownedDocs = await prisma.studyDocument.findMany({
    where: {
      ownerId: userId,
      deletedAt: null,
      id: { in: [params.sourceDocId, params.targetDocId] },
    },
    select: { id: true },
  });

  if (ownedDocs.length !== 2) {
    return { success: false, error: "Dokumen sumber atau target tidak ditemukan." };
  }

  await prisma.documentLink.upsert({
    where: {
      sourceDocId_targetDocId: {
        sourceDocId: params.sourceDocId,
        targetDocId: params.targetDocId,
      },
    },
    create: {
      sourceDocId: params.sourceDocId,
      targetDocId: params.targetDocId,
    },
    update: {},
  });

  revalidateKnowledgePaths(params.sourceDocId);
  return { success: true };
}

export async function unlinkRelatedDocumentAction(params: {
  sourceDocId: string;
  targetDocId: string;
}): Promise<{ success: boolean; error?: string }> {
  const session = await requireUser();
  try {
    assertCanMutate(session);
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : "Aksi ditolak." };
  }

  const userId = session.user!.id;
  const doc = await prisma.studyDocument.findFirst({
    where: { id: params.sourceDocId, ownerId: userId },
    select: { id: true },
  });
  if (!doc) return { success: false, error: "Dokumen tidak ditemukan." };

  await prisma.documentLink.deleteMany({
    where: {
      OR: [
        { sourceDocId: params.sourceDocId, targetDocId: params.targetDocId },
        { sourceDocId: params.targetDocId, targetDocId: params.sourceDocId },
      ],
    },
  });

  revalidateKnowledgePaths(params.sourceDocId);
  return { success: true };
}

export async function fetchSharedKnowledgeWorkspaceAction(query: ListSharedDocumentsQuery) {
  const session = await requireUser();
  return listSharedStudyDocuments(query, {
    userId: session.user!.id,
    memberWorkspaceIds: session.workspaces.map((w) => w.id),
  });
}

export async function fetchModerationQueueAction(workspaceId: string) {
  const ctx = await requireWorkspaceContext(workspaceId, [
    WorkspaceRole.OWNER,
    WorkspaceRole.ADMIN,
    WorkspaceRole.PJ,
  ]);
  return getModerationQueueDocuments(ctx.workspace.id);
}

export async function updateStudyDocumentSharingAction(
  rawInput: z.infer<typeof UpdateDocumentSharingSchema>
): Promise<{
  success: boolean;
  visibility?: ContentScope;
  publishStatus?: ModerationStatus;
  shareSlug?: string | null;
  allowFork?: boolean;
  publishedAt?: string | null;
  error?: string;
}> {
  const session = await requireUser();
  try {
    assertCanMutate(session);
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : "Aksi ditolak." };
  }

  // Block V1 self-service PUBLIC publishing explicitly even if called from unvalidated JS
  if (
    rawInput &&
    typeof rawInput === "object" &&
    "visibility" in rawInput &&
    (rawInput as { visibility?: string }).visibility === "PUBLIC"
  ) {
    return {
      success: false,
      error:
        "Publikasi ke web publik (PUBLIC) dinonaktifkan di versi ini; gunakan PRIVATE atau WORKSPACE.",
    };
  }

  const parsed = UpdateDocumentSharingSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message || "Pengaturan berbagi tidak valid." };
  }

  const userId = session.user!.id;
  const data = parsed.data;

  const doc = await prisma.studyDocument.findFirst({
    where: { id: data.id, ownerId: userId, deletedAt: null },
    select: {
      id: true,
      workspaceId: true,
      title: true,
      visibility: true,
      publishStatus: true,
      shareSlug: true,
      allowFork: true,
      publishedAt: true,
      archivedAt: true,
    },
  });

  if (!doc) {
    return { success: false, error: "Dokumen tidak ditemukan." };
  }

  if (doc.archivedAt && data.visibility !== "PRIVATE") {
    return {
      success: false,
      error: "Keluarkan dokumen dari arsip terlebih dahulu sebelum membagikannya.",
    };
  }

  const nextAllowFork = data.allowFork ?? doc.allowFork;
  let nextVisibility: ContentScope = ContentScope.PRIVATE;
  const nextPublishStatus: ModerationStatus = ModerationStatus.NONE;
  let nextShareSlug: string | null = doc.shareSlug;
  let nextPublishedAt: Date | null = doc.publishedAt;
  let nextWorkspaceId: string | null = doc.workspaceId;

  if (data.visibility === "PRIVATE") {
    nextVisibility = ContentScope.PRIVATE;
  } else {
    const targetWorkspaceId = data.workspaceId ?? doc.workspaceId;
    if (!targetWorkspaceId) {
      return {
        success: false,
        error: "Pilih ruang belajar tujuan sebelum membagikan catatan ke sesama anggota ruang.",
      };
    }

    const wsCtx = await requireWorkspaceContext(targetWorkspaceId);
    assertCanMutateWorkspace(wsCtx);

    nextVisibility = ContentScope.WORKSPACE;
    nextWorkspaceId = wsCtx.workspace.id;
    nextShareSlug = doc.shareSlug ?? generateShareSlug(doc.title, doc.id);
    nextPublishedAt = doc.publishedAt ?? new Date();
  }

  const updated = await prisma.studyDocument.update({
    where: { id: doc.id },
    data: {
      visibility: nextVisibility,
      workspaceId: nextWorkspaceId,
      publishStatus: nextPublishStatus,
      shareSlug: nextShareSlug,
      allowFork: nextAllowFork,
      publishedAt: nextPublishedAt,
      reviewNote: null,
    },
    select: {
      visibility: true,
      publishStatus: true,
      shareSlug: true,
      allowFork: true,
      publishedAt: true,
    },
  });

  revalidateKnowledgePaths(doc.id, updated.shareSlug ?? doc.shareSlug);

  return {
    success: true,
    visibility: updated.visibility,
    publishStatus: updated.publishStatus,
    shareSlug: updated.shareSlug,
    allowFork: updated.allowFork,
    publishedAt: updated.publishedAt ? updated.publishedAt.toISOString() : null,
  };
}

export async function moderatePublicDocumentAction(
  workspaceId: string,
  rawInput: z.infer<typeof ModeratePublicDocumentSchema>
): Promise<{ success: boolean; error?: string }> {
  let ctx;
  try {
    ctx = await requireWorkspaceContext(workspaceId, [
      WorkspaceRole.OWNER,
      WorkspaceRole.ADMIN,
      WorkspaceRole.PJ,
    ]);
    assertCanMutateWorkspace(ctx);
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : "Akses ditolak." };
  }

  const parsed = ModeratePublicDocumentSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message || "Data moderasi tidak valid." };
  }

  const data = parsed.data;
  const doc = await prisma.studyDocument.findFirst({
    where: {
      id: data.id,
      workspaceId: ctx.workspace.id,
      deletedAt: null,
    },
    select: {
      id: true,
      ownerId: true,
      title: true,
      visibility: true,
      publishStatus: true,
      shareSlug: true,
    },
  });

  if (!doc) {
    return { success: false, error: "Dokumen tidak ditemukan di ruang ini." };
  }

  if ((data.decision === "APPROVE" || data.decision === "REJECT") && doc.visibility !== ContentScope.PUBLIC) {
    return {
      success: false,
      error: "Hanya dokumen dengan target Publik Web yang dapat disetujui atau ditolak.",
    };
  }

  const trimmedNote = data.reviewNote?.trim() || null;
  const now = new Date();
  let nextShareSlug = doc.shareSlug;

  if (data.decision === "APPROVE") {
    nextShareSlug = doc.shareSlug ?? generateShareSlug(doc.title, doc.id);
    await prisma.studyDocument.update({
      where: { id: doc.id },
      data: {
        publishStatus: ModerationStatus.APPROVED,
        shareSlug: nextShareSlug,
        publishedAt: now,
        reviewedById: ctx.user.id,
        reviewedAt: now,
        reviewNote: trimmedNote,
      },
    });
  } else if (data.decision === "REJECT") {
    await prisma.studyDocument.update({
      where: { id: doc.id },
      data: {
        publishStatus: ModerationStatus.REJECTED,
        reviewedById: ctx.user.id,
        reviewedAt: now,
        reviewNote: trimmedNote || "Pengajuan publikasi ditolak oleh moderator.",
      },
    });
  } else {
    await prisma.studyDocument.update({
      where: { id: doc.id },
      data: {
        visibility: ContentScope.PRIVATE,
        publishStatus: ModerationStatus.NONE,
        reviewedById: ctx.user.id,
        reviewedAt: now,
        reviewNote: trimmedNote || "Publikasi ditarik kembali oleh moderator.",
      },
    });
  }

  await logActivity({
    workspaceId: ctx.workspace.id,
    scope: ActivityScope.WORKSPACE,
    actorId: ctx.user.id,
    action: ActivityAction.KNOWLEDGE_PUBLIC_MODERATED,
    entityType: "StudyDocument",
    entityId: doc.id,
    metadata: {
      title: doc.title,
      ownerId: doc.ownerId,
      decision: data.decision,
      previousVisibility: doc.visibility,
      previousPublishStatus: doc.publishStatus,
      reviewNote: trimmedNote,
    },
  });

  revalidateKnowledgePaths(doc.id, nextShareSlug);
  return { success: true };
}

export async function forkStudyDocumentAction(
  sourceDocId: string
): Promise<{ success: boolean; documentId?: string; error?: string }> {
  const idCheck = z.string().uuid().safeParse(sourceDocId);
  if (!idCheck.success) {
    return { success: false, error: "ID dokumen sumber tidak valid." };
  }

  const session = await requireUser();
  try {
    assertCanMutate(session);
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : "Aksi ditolak." };
  }

  const viewerId = session.user!.id;
  const memberWorkspaceIds = session.workspaces.map((w) => w.id);
  const source = await prisma.studyDocument.findFirst({
    where: { id: sourceDocId, deletedAt: null },
    select: {
      id: true,
      ownerId: true,
      workspaceId: true,
      title: true,
      type: true,
      courseId: true,
      content: true,
      plainText: true,
      excerpt: true,
      wordCount: true,
      tagLinks: {
        select: {
          tag: { select: { name: true } },
        },
      },
      visibility: true,
      publishStatus: true,
      allowFork: true,
      shareSlug: true,
      archivedAt: true,
      deletedAt: true,
    },
  });

  if (
    !source ||
    !canViewSharedDocument(
      {
        ownerId: source.ownerId,
        workspaceId: source.workspaceId,
        visibility: source.visibility,
        publishStatus: source.publishStatus,
        archivedAt: source.archivedAt,
        deletedAt: source.deletedAt,
      },
      { userId: viewerId, memberWorkspaceIds }
    )
  ) {
    return { success: false, error: "Dokumen tidak ditemukan atau Anda tidak memiliki akses." };
  }

  if (!source.allowFork && source.ownerId !== viewerId) {
    return { success: false, error: "Pemilik dokumen tidak mengizinkan penyalinan dokumen ini." };
  }

  let safeCourseId: string | null = null;
  let safeWorkspaceId: string | null = null;
  if (source.courseId) {
    const accessibleCourse = await prisma.course.findFirst({
      where: { id: source.courseId, ...visibleCoursesWhere(session) },
      select: { id: true, workspaceId: true },
    });
    safeCourseId = accessibleCourse?.id ?? null;
    safeWorkspaceId = accessibleCourse?.workspaceId ?? null;
  }

  const forkedTitle = `${source.title} (Salinan)`.slice(0, 160);
  const created = await prisma.$transaction(async (tx) => {
    const newDoc = await tx.studyDocument.create({
      data: {
        ownerId: viewerId,
        workspaceId: safeWorkspaceId,
        title: forkedTitle,
        type: source.type,
        courseId: safeCourseId,
        folderId: null,
        content: source.content as Prisma.InputJsonValue,
        plainText: source.plainText,
        excerpt: source.excerpt,
        wordCount: source.wordCount,
        visibility: ContentScope.PRIVATE,
        publishStatus: ModerationStatus.NONE,
        allowFork: true,
        forkedFromId: source.id,
      },
      select: { id: true },
    });

    const sourceTagNames = Array.from(
      new Set(source.tagLinks.map((tl) => tl.tag.name.trim()).filter(Boolean))
    );
    for (const tagName of sourceTagNames) {
      const viewerTag = await tx.documentTag.upsert({
        where: { ownerId_name: { ownerId: viewerId, name: tagName } },
        create: { ownerId: viewerId, name: tagName },
        update: {},
        select: { id: true },
      });
      await tx.documentTagRelation.create({
        data: { documentId: newDoc.id, tagId: viewerTag.id },
      });
    }

    if (source.ownerId !== viewerId) {
      await tx.studyDocument.update({
        where: { id: source.id },
        data: { copyCount: { increment: 1 } },
      });
    }

    return newDoc;
  });

  revalidateKnowledgePaths(created.id, source.shareSlug);
  return { success: true, documentId: created.id };
}

const ExtractRecallCardsSchema = z.object({
  title: z.string().trim().max(160).optional(),
  plainText: z.string().trim().min(30, "Isi catatan minimal 30 karakter agar bisa diekstrak menjadi kartu recall."),
  existingTerms: z.array(z.string().trim().max(120)).max(50).optional(),
  maxCards: z.number().int().min(2).max(8).optional(),
});

export async function extractRecallCardsFromNoteAction(
  rawInput: z.infer<typeof ExtractRecallCardsSchema>
): Promise<{
  success: boolean;
  cards?: ExtractedRecallCardDraft[];
  error?: string;
}> {
  const session = await requireUser();
  try {
    assertCanMutate(session);
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Aksi ditolak.",
    };
  }

  const parsed = ExtractRecallCardsSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Input catatan tidak valid.",
    };
  }

  const title = parsed.data.title || "Catatan Belajar";
  const content = parsed.data.plainText.slice(0, 6000);
  const maxCards = parsed.data.maxCards ?? 5;
  const existingTerms = parsed.data.existingTerms?.filter(Boolean) ?? [];

  const systemInstruction = [
    "Kamu adalah asisten ahli learning science untuk platform Orbit.",
    "Tugasmu: ekstrak konsep paling penting dari catatan belajar mahasiswa menjadi kartu Active Recall (FSRS) yang atomik, jelas, dan langsung bisa diuji.",
    "Aturan wajib:",
    `1. Hasilkan antara 3 sampai ${maxCards} kartu konsep paling bernilai tinggi (definisi inti, perbandingan, mekanisme, atau sebab-akibat).`,
    "2. Gunakan Bahasa Indonesia yang jelas dan akurat sesuai isi catatan (jangan mengarang fakta di luar catatan).",
    "3. Field 'term' berisi istilah/pertanyaan pemicu singkat (maks 100 karakter), 'shortDefinition' berisi ringkasan 1 kalimat (maks 180 karakter), 'body' berisi penjelasan lengkap untuk jawaban kartu, dan 'tags' maksimal 3 kata kunci singkat huruf kecil.",
    "4. Balas HANYA dengan JSON array valid tanpa teks pembuka atau penutup lain: [{\"term\": \"...\", \"shortDefinition\": \"...\", \"body\": \"...\", \"tags\": [\"...\"]}]",
  ].join("\n");

  const avoidList =
    existingTerms.length > 0
      ? `\nHindari mengulang istilah yang sudah ada ini: ${existingTerms.slice(0, 25).join(", ")}.\n`
      : "";

  const userPrompt = `Judul Catatan: ${title}${avoidList}\nIsi Catatan:\n${content}`;

  try {
    const rawResponse = await generateSimpleTextWithAiFallback({
      systemInstruction,
      userPrompt,
      temperature: 0.25,
      maxOutputTokens: 1600,
    });

    const cards = parseAiExtractedRecallCards(rawResponse, maxCards);
    if (cards.length === 0) {
      return {
        success: false,
        error: "AI belum menemukan kartu yang dapat diparsing dari catatan ini. Coba tambahkan sedikit isi lagi lalu ulangi.",
      };
    }

    return { success: true, cards };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes("NO_PROVIDER_CONFIGURED")) {
      return {
        success: false,
        error: "Provider AI belum dikonfigurasi di server. Gunakan tab Uji Ingatan Instan (tanpa AI) terlebih dahulu.",
      };
    }
    return {
      success: false,
      error: "Layanan AI sedang sibuk. Silakan coba lagi beberapa saat atau gunakan mode Uji Ingatan Instan.",
    };
  }
}

export async function createPersonalNoteFromMaterialAction(
  workspaceId: string,
  materialId: string
): Promise<{ success: boolean; documentId?: string; error?: string }> {
  const ctx = await requireWorkspaceContext(workspaceId);
  try {
    // Tetap diizinkan meski ruang/matkul sudah diarsipkan agar materi lama bisa didalami secara pribadi
    assertCanMutate({ user: ctx.user, profile: ctx.profile, workspaces: [] });
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : "Aksi ditolak." };
  }

  const material = await prisma.material.findFirst({
    where: {
      id: materialId,
      workspaceId: ctx.workspace.id,
      deletedAt: null,
    },
    include: {
      course: { select: { name: true, code: true, termLabel: true } },
      topic: { select: { title: true } },
    },
  });

  if (!material) {
    return { success: false, error: "Materi tidak ditemukan di ruang ini." };
  }

  const metaBullets: string[] = [
    `Ruang asal: ${ctx.workspace.name}`,
    `Mata kuliah / topik: ${material.course?.name ?? "Umum"}${
      material.course?.code ? ` (${material.course.code})` : ""
    }${material.course?.termLabel ? ` · ${material.course.termLabel}` : ""}`,
  ];
  if (material.topic?.title) {
    metaBullets.push(`Sub-topik: ${material.topic.title}`);
  }
  if (material.externalUrl && material.externalUrl.startsWith("https://")) {
    metaBullets.push(`Tautan referensi: ${material.externalUrl}`);
  } else if (material.fileName) {
    metaBullets.push(`Berkas referensi: ${material.fileName}`);
  }

  const contentNodes: Array<Record<string, unknown>> = [
    {
      type: "heading",
      attrs: { level: 2 },
      content: [{ type: "text", text: material.title }],
    },
    {
      type: "bulletList",
      content: metaBullets.map((text) => ({
        type: "listItem",
        content: [{ type: "paragraph", content: [{ type: "text", text }] }],
      })),
    },
  ];

  if (material.description?.trim()) {
    contentNodes.push({
      type: "paragraph",
      content: [{ type: "text", text: material.description.trim() }],
    });
  }

  contentNodes.push(
    {
      type: "heading",
      attrs: { level: 2 },
      content: [{ type: "text", text: "Ringkasan & Catatan Pribadi" }],
    },
    {
      type: "paragraph",
      content: [
        {
          type: "text",
          text: "Tuliskan inti materi, rumus penting, atau pertanyaan untuk Active Recall di sini...",
        },
      ],
    }
  );

  const contentJson = {
    type: "doc",
    content: contentNodes,
  };
  const metrics = computeDocumentMetrics(contentJson);

  const created = await prisma.studyDocument.create({
    data: {
      ownerId: ctx.user.id,
      workspaceId: null,
      courseId: null,
      title: `Catatan: ${material.title}`.slice(0, 180),
      type: DocumentType.LECTURE_NOTE,
      visibility: ContentScope.PRIVATE,
      publishStatus: ModerationStatus.NONE,
      content: contentJson as Prisma.InputJsonValue,
      plainText: metrics.plainText,
      excerpt: metrics.excerpt,
      wordCount: metrics.wordCount,
    },
    select: { id: true },
  });

  revalidateKnowledgePaths(created.id);
  return { success: true, documentId: created.id };
}

export async function importSharedDocumentRecallCardsAction(
  workspaceId: string,
  documentId: string
): Promise<{
  success: boolean;
  importedCount?: number;
  skippedCount?: number;
  error?: string;
}> {
  const ctx = await requireWorkspaceContext(workspaceId);
  try {
    assertCanMutate({ user: ctx.user, profile: ctx.profile, workspaces: [] });
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : "Aksi ditolak." };
  }

  const doc = await prisma.studyDocument.findFirst({
    where: {
      id: documentId,
      workspaceId: ctx.workspace.id,
      visibility: { in: [ContentScope.WORKSPACE, ContentScope.PUBLIC] },
      deletedAt: null,
    },
    select: { id: true, title: true },
  });

  if (!doc) {
    return { success: false, error: "Catatan ruang tidak ditemukan atau tidak dibagikan." };
  }

  const links = await prisma.documentTermLink.findMany({
    where: {
      documentId: doc.id,
      term: { archivedAt: null },
    },
    include: {
      term: {
        select: {
          term: true,
          termKey: true,
          shortDefinition: true,
          body: true,
          tags: true,
        },
      },
    },
  });

  if (links.length === 0) {
    return { success: true, importedCount: 0, skippedCount: 0 };
  }

  const uniqueByKey = new Map<string, (typeof links)[number]["term"]>();
  for (const link of links) {
    if (!uniqueByKey.has(link.term.termKey)) {
      uniqueByKey.set(link.term.termKey, link.term);
    }
  }

  const candidateKeys = Array.from(uniqueByKey.keys());
  const existing = await prisma.glossaryTerm.findMany({
    where: {
      userId: ctx.user.id,
      termKey: { in: candidateKeys },
    },
    select: { termKey: true },
  });
  const existingKeySet = new Set(existing.map((e) => e.termKey));

  const toCreate = Array.from(uniqueByKey.values()).filter(
    (item) => !existingKeySet.has(item.termKey)
  );
  const skippedCount = uniqueByKey.size - toCreate.length;

  if (toCreate.length > 0) {
    await prisma.glossaryTerm.createMany({
      data: toCreate.map((item) => ({
        userId: ctx.user.id,
        workspaceId: null,
        courseId: null,
        term: item.term,
        termKey: item.termKey,
        shortDefinition: item.shortDefinition,
        body: item.body,
        tags: item.tags,
        source: `Diimpor dari ${doc.title}`.slice(0, 200),
        verified: false,
        box: 1,
        nextReviewAt: null,
      })),
      skipDuplicates: true,
    });
  }

  revalidatePath("/app/knowledge");
  revalidatePath("/app/glossary");
  return {
    success: true,
    importedCount: toCreate.length,
    skippedCount,
  };
}
