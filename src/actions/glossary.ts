"use server";

import { prisma } from "@/lib/prisma";
import { requireUser, assertCanMutate } from "@/lib/auth/session";
import { visibleCoursesWhere } from "@/lib/courses/course-filter";
import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import {
  CreateGlossaryTermSchema,
  UpdateGlossaryTermSchema,
  ListGlossaryTermsQuerySchema,
  normalizeTermKey,
  extractSummaryFromBody,
} from "@/lib/glossary/glossary-logic";
import {
  ActiveRecallScopeQuery,
  GlossaryTermDto,
  CreateGlossaryTermInput,
  UpdateGlossaryTermInput,
  ListGlossaryTermsQuery,
  ListGlossaryTermsResult,
  GlossaryActionResult,
  DueGlossaryReviewQueueResult,
} from "@/types/glossary";
import {
  computeKnowledgeMasterySummary,
  FsrsRating,
  FsrsState,
  scheduleFsrsReview,
} from "@/lib/glossary/fsrs";

function serializeGlossaryTerm(term: {
  id: string;
  userId: string;
  term: string;
  termKey: string;
  shortDefinition: string | null;
  body: string;
  courseId: string | null;
  tags: string[];
  source: string | null;
  verified: boolean;
  box: number;
  nextReviewAt: Date | null;
  fsrsStability?: number;
  fsrsDifficulty?: number;
  fsrsElapsedDays?: number;
  fsrsScheduledDays?: number;
  fsrsReps?: number;
  fsrsLapses?: number;
  fsrsState?: FsrsState;
  fsrsLastReviewAt?: Date | null;
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  course?: { id: string; name: string; code: string | null } | null;
  documentLinks?: { document: { id: string; title: string } }[];
}): GlossaryTermDto {
  return {
    id: term.id,
    userId: term.userId,
    term: term.term,
    termKey: term.termKey,
    shortDefinition: term.shortDefinition,
    body: term.body,
    courseId: term.courseId,
    tags: term.tags || [],
    source: term.source,
    verified: term.verified,
    box: term.box,
    nextReviewAt: term.nextReviewAt ? term.nextReviewAt.toISOString() : null,
    fsrsStability: term.fsrsStability ?? 0,
    fsrsDifficulty: term.fsrsDifficulty ?? 0,
    fsrsElapsedDays: term.fsrsElapsedDays ?? 0,
    fsrsScheduledDays: term.fsrsScheduledDays ?? 0,
    fsrsReps: term.fsrsReps ?? 0,
    fsrsLapses: term.fsrsLapses ?? 0,
    fsrsState: term.fsrsState ?? "NEW",
    fsrsLastReviewAt: term.fsrsLastReviewAt ? term.fsrsLastReviewAt.toISOString() : null,
    archivedAt: term.archivedAt ? term.archivedAt.toISOString() : null,
    createdAt: term.createdAt.toISOString(),
    updatedAt: term.updatedAt.toISOString(),
    course: term.course
      ? {
          id: term.course.id,
          name: term.course.name,
          code: term.course.code,
        }
      : null,
    linkedDocuments: term.documentLinks?.map((dl) => ({
      id: dl.document.id,
      title: dl.document.title,
    })),
  };
}

/**
 * Menambahkan istilah baru ke kamus istilah pribadi.
 */
export async function createGlossaryTerm(
  rawInput: CreateGlossaryTermInput
): Promise<GlossaryActionResult> {
  const user = await requireUser();
  assertCanMutate(user);
  const userId = user.user!.id;

  const parsedResult = CreateGlossaryTermSchema.safeParse(rawInput);
  if (!parsedResult.success) {
    return {
      success: false,
      error: parsedResult.error.issues.map((i) => i.message).join(", "),
    };
  }
  const data = parsedResult.data;
  const termKey = normalizeTermKey(data.term);

  // 1. Cek duplikasi istilah untuk user ini
  const existing = await prisma.glossaryTerm.findUnique({
    where: {
      userId_termKey: {
        userId,
        termKey,
      },
    },
  });

  if (existing) {
    return {
      success: false,
      error: `Istilah "${data.term}" sudah ada di kamus Anda.`,
      existingId: existing.id,
    };
  }

  // 2. Cek validitas akses mata kuliah jika courseId disediakan & sinkronkan workspaceId
  let resolvedWorkspaceId: string | null = null;
  if (data.courseId) {
    const course = await prisma.course.findFirst({
      where: {
        id: data.courseId,
        ...visibleCoursesWhere(user, { includeArchived: true }),
      },
      select: { id: true, workspaceId: true },
    });

    if (!course) {
      return {
        success: false,
        error: "Mata kuliah tidak ditemukan atau tidak memiliki izin akses.",
      };
    }
    resolvedWorkspaceId = course.workspaceId ?? null;
  }

  // 2b. Jika dibuat dari dalam catatan StudyDocument, pastikan kepemilikan sah & tautkan otomatis
  let validDocumentId: string | null = null;
  let resolvedCourseId = data.courseId || null;
  if (data.documentId) {
    const ownedDoc = await prisma.studyDocument.findFirst({
      where: { id: data.documentId, ownerId: userId, deletedAt: null },
      select: { id: true, courseId: true, workspaceId: true },
    });
    if (!ownedDoc) {
      return {
        success: false,
        error: "Catatan terkait tidak ditemukan atau Anda tidak memiliki akses.",
      };
    }
    validDocumentId = ownedDoc.id;
    if (!resolvedCourseId && ownedDoc.courseId) {
      resolvedCourseId = ownedDoc.courseId;
    }
    if (!resolvedWorkspaceId && ownedDoc.workspaceId) {
      resolvedWorkspaceId = ownedDoc.workspaceId;
    }
  }

  // 3. Ringkasan kosong otomatis diambil dari kalimat pertama catatan (maks 200 karakter), tanpa AI.
  const finalShortDef =
    data.shortDefinition?.trim() || extractSummaryFromBody(data.body);

  const created = await prisma.glossaryTerm.create({
    data: {
      userId,
      workspaceId: resolvedWorkspaceId,
      term: data.term.trim(),
      termKey,
      shortDefinition: finalShortDef || null,
      body: data.body.trim(),
      courseId: resolvedCourseId,
      tags: data.tags,
      source: data.source || null,
      verified: data.verified,
      ...(validDocumentId
        ? {
            documentLinks: {
              create: {
                documentId: validDocumentId,
              },
            },
          }
        : {}),
    },
    include: {
      course: {
        select: { id: true, name: true, code: true },
      },
      documentLinks: {
        take: 3,
        include: {
          document: { select: { id: true, title: true } },
        },
      },
    },
  });

  revalidatePath("/app/knowledge");
  if (validDocumentId) {
    revalidatePath(`/app/knowledge/${validDocumentId}`);
  }
  revalidatePath("/home/kosakata");

  return {
    success: true,
    message: validDocumentId
      ? "Kartu Active Recall berhasil dibuat & ditautkan ke catatan."
      : "Istilah berhasil ditambahkan ke kamus.",
    data: serializeGlossaryTerm(created),
    term: serializeGlossaryTerm(created),
  };
}

/**
 * Memperbarui data istilah yang sudah ada.
 */
export async function updateGlossaryTerm(
  rawInput: UpdateGlossaryTermInput
): Promise<GlossaryActionResult> {
  const user = await requireUser();
  assertCanMutate(user);
  const userId = user.user!.id;

  const parsedResult = UpdateGlossaryTermSchema.safeParse(rawInput);
  if (!parsedResult.success) {
    return {
      success: false,
      error: parsedResult.error.issues.map((i) => i.message).join(", "),
    };
  }
  const data = parsedResult.data;

  // 1. Ambil data lama milik user
  const current = await prisma.glossaryTerm.findFirst({
    where: { id: data.id, userId },
  });

  if (!current) {
    return {
      success: false,
      error: "Istilah tidak ditemukan di kamus Anda.",
    };
  }

  // 2. Jika nama istilah diubah, periksa duplikasi termKey baru
  let newTermKey = current.termKey;
  if (data.term && data.term.trim() !== current.term) {
    newTermKey = normalizeTermKey(data.term);
    if (newTermKey !== current.termKey) {
      const duplicate = await prisma.glossaryTerm.findUnique({
        where: {
          userId_termKey: {
            userId,
            termKey: newTermKey,
          },
        },
      });

      if (duplicate && duplicate.id !== current.id) {
        return {
          success: false,
          error: `Istilah "${data.term}" sudah ada di kamus Anda.`,
          existingId: duplicate.id,
        };
      }
    }
  }

  // 3. Periksa validitas courseId & sinkronkan workspaceId jika diperbarui
  let nextWorkspaceId: string | null | undefined = undefined;
  if (data.courseId !== undefined && data.courseId !== current.courseId) {
    if (!data.courseId) {
      nextWorkspaceId = null;
    } else {
      const course = await prisma.course.findFirst({
        where: {
          id: data.courseId,
          ...visibleCoursesWhere(user, { includeArchived: true }),
        },
        select: { id: true, workspaceId: true },
      });

      if (!course) {
        return {
          success: false,
          error: "Mata kuliah tidak ditemukan atau tidak memiliki izin akses.",
        };
      }
      nextWorkspaceId = course.workspaceId ?? null;
    }
  }

  // 4. Hitung ringkasan baru bila diperlukan
  let finalShortDef = current.shortDefinition;
  if (data.shortDefinition !== undefined) {
    finalShortDef = data.shortDefinition?.trim() || null;
  }
  // Jika ringkasan kosong dan catatan ada, fallback otomatis ke kalimat pertama
  const finalBody = data.body !== undefined ? data.body.trim() : current.body;
  if (!finalShortDef && finalBody) {
    finalShortDef = extractSummaryFromBody(finalBody);
  }

  const updated = await prisma.glossaryTerm.update({
    where: { id: current.id },
    data: {
      term: data.term !== undefined ? data.term.trim() : undefined,
      termKey: newTermKey,
      shortDefinition: finalShortDef || null,
      body: finalBody,
      courseId: data.courseId === "" ? null : data.courseId,
      ...(nextWorkspaceId !== undefined ? { workspaceId: nextWorkspaceId } : {}),
      tags: data.tags !== undefined ? data.tags : undefined,
      source: data.source !== undefined ? (data.source ? data.source.trim() : null) : undefined,
      verified: data.verified !== undefined ? data.verified : undefined,
    },
    include: {
      course: {
        select: { id: true, name: true, code: true },
      },
    },
  });

  revalidatePath("/home/kosakata");

  return {
    success: true,
    message: "Istilah berhasil diperbarui.",
    data: serializeGlossaryTerm(updated),
    term: serializeGlossaryTerm(updated),
  };
}

/**
 * Mengarsipkan istilah.
 */
export async function archiveGlossaryTerm(id: string): Promise<GlossaryActionResult> {
  const user = await requireUser();
  assertCanMutate(user);
  const userId = user.user!.id;

  const current = await prisma.glossaryTerm.findFirst({
    where: { id, userId },
  });

  if (!current) {
    return {
      success: false,
      error: "Istilah tidak ditemukan di kamus Anda.",
    };
  }

  const updated = await prisma.glossaryTerm.update({
    where: { id },
    data: { archivedAt: new Date() },
    include: {
      course: {
        select: { id: true, name: true, code: true },
      },
    },
  });

  revalidatePath("/home/kosakata");

  return {
    success: true,
    message: `Istilah "${updated.term}" berhasil diarsipkan.`,
    data: serializeGlossaryTerm(updated),
    term: serializeGlossaryTerm(updated),
  };
}

/**
 * Memulihkan istilah dari arsip.
 */
export async function restoreGlossaryTerm(id: string): Promise<GlossaryActionResult> {
  const user = await requireUser();
  assertCanMutate(user);
  const userId = user.user!.id;

  const current = await prisma.glossaryTerm.findFirst({
    where: { id, userId },
  });

  if (!current) {
    return {
      success: false,
      error: "Istilah tidak ditemukan di kamus Anda.",
    };
  }

  // Cek apakah ada istilah aktif lain dengan termKey yang sama
  const activeConflict = await prisma.glossaryTerm.findFirst({
    where: {
      userId,
      termKey: current.termKey,
      archivedAt: null,
      id: { not: current.id },
    },
  });

  if (activeConflict) {
    return {
      success: false,
      error: `Istilah "${current.term}" sudah ada pada daftar istilah aktif.`,
      existingId: activeConflict.id,
    };
  }

  const updated = await prisma.glossaryTerm.update({
    where: { id },
    data: { archivedAt: null },
    include: {
      course: {
        select: { id: true, name: true, code: true },
      },
    },
  });

  revalidatePath("/home/kosakata");

  return {
    success: true,
    message: `Istilah "${updated.term}" berhasil dipulihkan ke daftar aktif.`,
    data: serializeGlossaryTerm(updated),
    term: serializeGlossaryTerm(updated),
  };
}

/**
 * Menghapus istilah secara permanen.
 */
export async function deleteGlossaryTerm(id: string): Promise<GlossaryActionResult> {
  const user = await requireUser();
  assertCanMutate(user);
  const userId = user.user!.id;

  const current = await prisma.glossaryTerm.findFirst({
    where: { id, userId },
  });

  if (!current) {
    return {
      success: false,
      error: "Istilah tidak ditemukan di kamus Anda.",
    };
  }

  await prisma.glossaryTerm.delete({
    where: { id },
  });

  revalidatePath("/home/kosakata");

  return {
    success: true,
    message: `Istilah "${current.term}" berhasil dihapus.`,
  };
}

/**
 * Mengambil detail satu istilah milik user.
 */
export async function getGlossaryTerm(id: string): Promise<GlossaryTermDto | null> {
  const user = await requireUser();
  const userId = user.user!.id;

  const term = await prisma.glossaryTerm.findFirst({
    where: { id, userId },
    include: {
      course: {
        select: { id: true, name: true, code: true },
      },
    },
  });

  if (!term) return null;
  return serializeGlossaryTerm(term);
}

/**
 * Mengambil daftar istilah (pencarian, filter mata kuliah dan tag, urutan, paginasi).
 */
export async function listGlossaryTerms(
  rawQuery: ListGlossaryTermsQuery = {}
): Promise<ListGlossaryTermsResult> {
  const user = await requireUser();
  const userId = user.user!.id;

  const parsedQuery = ListGlossaryTermsQuerySchema.parse(rawQuery);
  const { search, courseId, tag, verified, isArchived, sortBy, page, limit } =
    parsedQuery;

  const where: Prisma.GlossaryTermWhereInput = {
    userId,
    archivedAt: isArchived ? { not: null } : null,
  };

  if (courseId && courseId !== "all") {
    where.courseId = courseId;
  }

  if (tag && tag !== "all") {
    where.tags = { has: tag };
  }

  if (typeof verified === "boolean") {
    where.verified = verified;
  }

  if (search && search.trim().length > 0) {
    const s = search.trim();
    const termKeySearch = normalizeTermKey(s);
    where.OR = [
      { term: { contains: s, mode: "insensitive" } },
      { termKey: { contains: termKeySearch, mode: "insensitive" } },
      { shortDefinition: { contains: s, mode: "insensitive" } },
      { body: { contains: s, mode: "insensitive" } },
      { tags: { has: s } },
    ];
  }

  let orderBy: Prisma.GlossaryTermOrderByWithRelationInput;
  switch (sortBy) {
    case "term_desc":
      orderBy = { term: "desc" };
      break;
    case "newest":
      orderBy = { createdAt: "desc" };
      break;
    case "oldest":
      orderBy = { createdAt: "asc" };
      break;
    case "term_asc":
    default:
      orderBy = { term: "asc" };
      break;
  }

  const [total, items] = await Promise.all([
    prisma.glossaryTerm.count({ where }),
    prisma.glossaryTerm.findMany({
      where,
      orderBy,
      skip: (page - 1) * limit,
      take: limit,
      include: {
        course: {
          select: { id: true, name: true, code: true },
        },
      },
    }),
  ]);

  return {
    items: items.map(serializeGlossaryTerm),
    total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };
}

/**
 * Mengambil daftar seluruh tag yang digunakan oleh istilah user.
 */
export async function getGlossaryUserTags(): Promise<string[]> {
  const user = await requireUser();
  const userId = user.user!.id;

  const terms = await prisma.glossaryTerm.findMany({
    where: { userId },
    select: { tags: true },
  });

  const tagSet = new Set<string>();
  for (const t of terms) {
    for (const tag of t.tags) {
      if (tag && tag.trim()) tagSet.add(tag.trim());
    }
  }

  return Array.from(tagSet).sort((a, b) => a.localeCompare(b));
}

/**
 * Mengambil antrean kartu untuk sesi Active Recall (FSRS) dengan dukungan filter scope:
 * semua kartu, per mata kuliah (`courseId`), per catatan (`documentId`), per tag,
 * dan mode latihan bebas / pra-ujian (`practiceAll`).
 */
export async function getDueGlossaryReviewQueueAction(
  limitOrQuery: number | ActiveRecallScopeQuery = 20
): Promise<DueGlossaryReviewQueueResult> {
  const user = await requireUser();
  const userId = user.user!.id;
  const now = new Date();

  const query: ActiveRecallScopeQuery =
    typeof limitOrQuery === "number" ? { limit: limitOrQuery } : limitOrQuery ?? {};
  const safeLimit = Math.min(50, Math.max(1, Math.round(query.limit ?? 25)));

  const scopeWhere: Prisma.GlossaryTermWhereInput = {
    userId,
    archivedAt: null,
    ...(query.courseId && query.courseId !== "all" ? { courseId: query.courseId } : {}),
    ...(query.tag && query.tag !== "all" ? { tags: { has: query.tag } } : {}),
    ...(query.documentId && query.documentId !== "all"
      ? { documentLinks: { some: { documentId: query.documentId } } }
      : {}),
  };

  const queueWhere: Prisma.GlossaryTermWhereInput = query.practiceAll
    ? scopeWhere
    : {
        ...scopeWhere,
        OR: [{ nextReviewAt: null }, { nextReviewAt: { lte: now } }],
      };

  const [allScopedCards, dueRecords, userDocsRaw] = await Promise.all([
    prisma.glossaryTerm.findMany({
      where: scopeWhere,
      select: {
        box: true,
        nextReviewAt: true,
        fsrsStability: true,
        fsrsDifficulty: true,
        fsrsElapsedDays: true,
        fsrsScheduledDays: true,
        fsrsReps: true,
        fsrsLapses: true,
        fsrsState: true,
        fsrsLastReviewAt: true,
      },
    }),
    prisma.glossaryTerm.findMany({
      where: queueWhere,
      orderBy: [{ nextReviewAt: "asc" }, { createdAt: "asc" }],
      take: safeLimit,
      include: {
        course: { select: { id: true, name: true, code: true } },
        documentLinks: {
          take: 3,
          include: {
            document: { select: { id: true, title: true } },
          },
        },
      },
    }),
    prisma.studyDocument.findMany({
      where: {
        ownerId: userId,
        deletedAt: null,
        archivedAt: null,
        ...(query.courseId && query.courseId !== "all" ? { courseId: query.courseId } : {}),
      },
      select: {
        id: true,
        title: true,
        type: true,
        updatedAt: true,
        _count: {
          select: {
            termLinks: {
              where: { term: { archivedAt: null } },
            },
          },
        },
      },
      orderBy: [{ updatedAt: "desc" }],
      take: 100,
    }),
  ]);

  const availableDocuments = userDocsRaw
    .map((doc) => ({
      id: doc.id,
      title: doc.title,
      type: doc.type,
      cardCount: doc._count.termLinks,
      updatedAtMs: doc.updatedAt.getTime(),
    }))
    .sort((a, b) => {
      if (a.cardCount > 0 !== b.cardCount > 0) return b.cardCount - a.cardCount;
      if (b.cardCount !== a.cardCount) return b.cardCount - a.cardCount;
      return b.updatedAtMs - a.updatedAtMs;
    })
    .map(({ id, title, type, cardCount }) => ({ id, title, type, cardCount }));

  return {
    dueTerms: dueRecords.map(serializeGlossaryTerm),
    mastery: computeKnowledgeMasterySummary(allScopedCards, now),
    totalInScope: allScopedCards.length,
    availableDocuments,
  };
}

/**
 * Mencatat hasil Active Recall untuk 1 kartu GlossaryTerm menggunakan algoritma FSRS-4.5.
 */
export async function reviewGlossaryTermFsrsAction(input: {
  termId: string;
  rating: FsrsRating;
}): Promise<GlossaryActionResult> {
  const user = await requireUser();
  assertCanMutate(user);
  const userId = user.user!.id;

  if (![1, 2, 3, 4].includes(input.rating)) {
    return { success: false, error: "Nilai penilaian recall harus antara 1 (Ulangi) hingga 4 (Mudah)." };
  }

  const existing = await prisma.glossaryTerm.findFirst({
    where: { id: input.termId, userId, archivedAt: null },
    include: {
      course: { select: { id: true, name: true, code: true } },
      documentLinks: {
        take: 3,
        include: {
          document: { select: { id: true, title: true } },
        },
      },
    },
  });

  if (!existing) {
    return { success: false, error: "Istilah tidak ditemukan atau sudah diarsipkan." };
  }

  const scheduled = scheduleFsrsReview(existing, input.rating, new Date());

  const updated = await prisma.glossaryTerm.update({
    where: { id: existing.id },
    data: {
      fsrsStability: scheduled.fsrsStability,
      fsrsDifficulty: scheduled.fsrsDifficulty,
      fsrsElapsedDays: scheduled.fsrsElapsedDays,
      fsrsScheduledDays: scheduled.fsrsScheduledDays,
      fsrsReps: scheduled.fsrsReps,
      fsrsLapses: scheduled.fsrsLapses,
      fsrsState: scheduled.fsrsState,
      fsrsLastReviewAt: scheduled.fsrsLastReviewAt,
      nextReviewAt: scheduled.nextReviewAt,
      box: scheduled.derivedLeitnerBox,
    },
    include: {
      course: { select: { id: true, name: true, code: true } },
      documentLinks: {
        take: 3,
        include: {
          document: { select: { id: true, title: true } },
        },
      },
    },
  });

  revalidatePath("/app/glossary");
  revalidatePath("/app/knowledge");
  revalidatePath("/app/analytics");

  return {
    success: true,
    data: serializeGlossaryTerm(updated),
    term: serializeGlossaryTerm(updated),
  };
}
