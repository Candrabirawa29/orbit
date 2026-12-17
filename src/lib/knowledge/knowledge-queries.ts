import { prisma } from "@/lib/prisma";
import {
  ContentScope,
  DocumentType,
  ModerationStatus,
  Prisma,
} from "@prisma/client";
import {
  canViewSharedDocument,
  isUuidString,
  sanitizeLinkedDocumentsForViewer,
  StudyDocumentPublishStatus,
  StudyDocumentType,
  StudyDocumentVisibility,
  type SharedViewerContext,
} from "./knowledge-logic";

export interface DocumentFolderDto {
  id: string;
  name: string;
  color: string | null;
  documentCount: number;
}

export interface DocumentTagDto {
  id: string;
  name: string;
}

export interface StudyDocumentCardDto {
  id: string;
  title: string;
  workspaceId: string | null;
  type: StudyDocumentType;
  excerpt: string | null;
  wordCount: number;
  isFavorite: boolean;
  version: number;
  visibility: StudyDocumentVisibility;
  publishStatus: StudyDocumentPublishStatus;
  shareSlug: string | null;
  allowFork: boolean;
  viewCount: number;
  copyCount: number;
  publishedAt: string | null;
  reviewNote: string | null;
  owner: { id: string; name: string | null };
  forkedFrom: { id: string; title: string; authorName: string | null } | null;
  courseId: string | null;
  course: { id: string; name: string; code: string | null } | null;
  folderId: string | null;
  folder: { id: string; name: string; color: string | null } | null;
  tags: string[];
  linkedTermsCount: number;
  linkedDocsCount: number;
  lastAccessedAt: string;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StudyDocumentDetailDto extends StudyDocumentCardDto {
  content: unknown;
  plainText: string;
  linkedTerms: { id: string; term: string; shortDefinition: string | null }[];
  linkedDocuments: {
    id: string;
    title: string;
    type: StudyDocumentType;
    visibility?: StudyDocumentVisibility;
    shareSlug?: string | null;
  }[];
}

export interface KnowledgeOverviewStatsDto {
  totalDocuments: number;
  totalStudyNotes: number;
  totalConcepts: number;
  totalNotes: number;
  totalSummaries: number;
  totalGlossaryTerms: number;
  linkedCoursesCount: number;
}

export interface ListDocumentsQuery {
  search?: string;
  type?: StudyDocumentType | "ALL";
  excludeType?: StudyDocumentType;
  courseId?: string;
  folderId?: string;
  tag?: string;
  favoriteOnly?: boolean;
  archived?: boolean;
  sortBy?: "updated_desc" | "created_desc" | "title_asc" | "title_desc";
  page?: number;
  limit?: number;
}

export interface ListSharedDocumentsQuery {
  search?: string;
  type?: StudyDocumentType | "ALL";
  excludeType?: StudyDocumentType;
  workspaceId?: string;
  courseId?: string;
  scope?: "ALL" | "WORKSPACE" | "PUBLIC";
  sortBy?: "recent" | "popular" | "most_copied";
  page?: number;
  limit?: number;
}

const cardInclude = {
  owner: { select: { id: true, name: true } },
  forkedFrom: {
    select: {
      id: true,
      title: true,
      owner: { select: { name: true } },
    },
  },
  course: { select: { id: true, name: true, code: true } },
  folder: { select: { id: true, name: true, color: true } },
  tagLinks: { include: { tag: { select: { name: true } } } },
  _count: { select: { termLinks: true, outgoingLinks: true, incomingLinks: true } },
} satisfies Prisma.StudyDocumentInclude;

function serializeCard(
  doc: Prisma.StudyDocumentGetPayload<{ include: typeof cardInclude }>,
  options?: { hidePrivateFolder?: boolean }
): StudyDocumentCardDto {
  return {
    id: doc.id,
    title: doc.title,
    workspaceId: doc.workspaceId,
    type: doc.type as StudyDocumentType,
    excerpt: doc.excerpt,
    wordCount: doc.wordCount,
    isFavorite: doc.isFavorite,
    version: doc.version,
    visibility: doc.visibility as StudyDocumentVisibility,
    publishStatus: doc.publishStatus as StudyDocumentPublishStatus,
    shareSlug: doc.shareSlug,
    allowFork: doc.allowFork,
    viewCount: doc.viewCount,
    copyCount: doc.copyCount,
    publishedAt: doc.publishedAt ? doc.publishedAt.toISOString() : null,
    reviewNote: doc.reviewNote,
    owner: { id: doc.owner.id, name: doc.owner.name },
    forkedFrom: doc.forkedFrom
      ? {
          id: doc.forkedFrom.id,
          title: doc.forkedFrom.title,
          authorName: doc.forkedFrom.owner?.name ?? "Mantan anggota",
        }
      : null,
    courseId: doc.courseId,
    course: doc.course,
    folderId: options?.hidePrivateFolder ? null : doc.folderId,
    folder: options?.hidePrivateFolder ? null : doc.folder,
    tags: doc.tagLinks.map((tl) => tl.tag.name).sort((a, b) => a.localeCompare(b)),
    linkedTermsCount: options?.hidePrivateFolder ? 0 : doc._count.termLinks,
    linkedDocsCount: doc._count.outgoingLinks + doc._count.incomingLinks,
    lastAccessedAt: doc.lastAccessedAt.toISOString(),
    archivedAt: doc.archivedAt ? doc.archivedAt.toISOString() : null,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

export async function getKnowledgeOverviewStats(
  userId: string
): Promise<KnowledgeOverviewStatsDto> {
  const [
    totalDocuments,
    totalConcepts,
    totalNotes,
    totalSummaries,
    totalGlossaryTerms,
    docCourses,
    termCourses,
  ] = await Promise.all([
    prisma.studyDocument.count({ where: { ownerId: userId, archivedAt: null, deletedAt: null } }),
    prisma.studyDocument.count({
      where: { ownerId: userId, archivedAt: null, deletedAt: null, type: DocumentType.CONCEPT },
    }),
    prisma.studyDocument.count({
      where: { ownerId: userId, archivedAt: null, deletedAt: null, type: DocumentType.NOTE },
    }),
    prisma.studyDocument.count({
      where: { ownerId: userId, archivedAt: null, deletedAt: null, type: DocumentType.SUMMARY },
    }),
    prisma.glossaryTerm.count({ where: { userId, archivedAt: null } }),
    prisma.studyDocument.findMany({
      where: { ownerId: userId, archivedAt: null, deletedAt: null, courseId: { not: null } },
      distinct: ["courseId"],
      select: { courseId: true },
    }),
    prisma.glossaryTerm.findMany({
      where: { userId, archivedAt: null, courseId: { not: null } },
      distinct: ["courseId"],
      select: { courseId: true },
    }),
  ]);

  const courseIds = new Set<string>();
  for (const r of docCourses) if (r.courseId) courseIds.add(r.courseId);
  for (const r of termCourses) if (r.courseId) courseIds.add(r.courseId);

  return {
    totalDocuments,
    totalStudyNotes: Math.max(0, totalDocuments - totalConcepts),
    totalConcepts,
    totalNotes,
    totalSummaries,
    totalGlossaryTerms,
    linkedCoursesCount: courseIds.size,
  };
}

export async function getUserFoldersAndTags(userId: string): Promise<{
  folders: DocumentFolderDto[];
  tags: DocumentTagDto[];
}> {
  const [foldersRaw, tagsRaw] = await Promise.all([
    prisma.documentFolder.findMany({
      where: { ownerId: userId },
      include: {
        _count: { select: { documents: { where: { archivedAt: null, deletedAt: null } } } },
      },
      orderBy: { name: "asc" },
    }),
    prisma.documentTag.findMany({
      where: { ownerId: userId },
      orderBy: { name: "asc" },
    }),
  ]);

  return {
    folders: foldersRaw.map((f) => ({
      id: f.id,
      name: f.name,
      color: f.color,
      documentCount: f._count.documents,
    })),
    tags: tagsRaw.map((t) => ({ id: t.id, name: t.name })),
  };
}

export async function getRecentlyAccessedDocuments(
  userId: string,
  limit = 4
): Promise<StudyDocumentCardDto[]> {
  const docs = await prisma.studyDocument.findMany({
    where: { ownerId: userId, archivedAt: null, deletedAt: null },
    orderBy: [{ lastAccessedAt: "desc" }, { updatedAt: "desc" }],
    take: limit,
    include: cardInclude,
  });

  return docs.map((d) => serializeCard(d));
}

export async function listUserStudyDocuments(
  userId: string,
  query: ListDocumentsQuery
): Promise<{
  items: StudyDocumentCardDto[];
  total: number;
  page: number;
  totalPages: number;
}> {
  const page = Math.max(1, query.page || 1);
  const limit = Math.min(36, Math.max(6, query.limit || 12));

  const where: Prisma.StudyDocumentWhereInput = {
    ownerId: userId,
    deletedAt: null,
    archivedAt: query.archived ? { not: null } : null,
  };

  if (query.type && query.type !== "ALL") {
    where.type = query.type as DocumentType;
  } else if (query.excludeType) {
    where.type = { not: query.excludeType as DocumentType };
  }
  if (query.courseId && query.courseId.toLowerCase() !== "all") {
    where.courseId = query.courseId;
  }
  if (query.folderId === "__none__") {
    where.folderId = null;
  } else if (query.folderId && query.folderId !== "all") {
    where.folderId = query.folderId;
  }
  if (query.favoriteOnly) {
    where.isFavorite = true;
  }
  if (query.tag && query.tag !== "all") {
    where.tagLinks = {
      some: {
        tag: {
          ownerId: userId,
          name: query.tag,
        },
      },
    };
  }

  if (query.search && query.search.trim().length > 0) {
    const s = query.search.trim();
    where.OR = [
      { title: { contains: s, mode: "insensitive" } },
      { plainText: { contains: s, mode: "insensitive" } },
      { excerpt: { contains: s, mode: "insensitive" } },
      {
        tagLinks: {
          some: {
            tag: { name: { contains: s, mode: "insensitive" } },
          },
        },
      },
    ];
  }

  let orderBy: Prisma.StudyDocumentOrderByWithRelationInput[];
  switch (query.sortBy) {
    case "created_desc":
      orderBy = [{ createdAt: "desc" }];
      break;
    case "title_asc":
      orderBy = [{ title: "asc" }];
      break;
    case "title_desc":
      orderBy = [{ title: "desc" }];
      break;
    case "updated_desc":
    default:
      orderBy = [{ updatedAt: "desc" }];
      break;
  }

  const [total, rows] = await Promise.all([
    prisma.studyDocument.count({ where }),
    prisma.studyDocument.findMany({
      where,
      orderBy,
      skip: (page - 1) * limit,
      take: limit,
      include: cardInclude,
    }),
  ]);

  return {
    items: rows.map((d) => serializeCard(d)),
    total,
    page,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };
}

export async function getOwnedStudyDocumentDetail(
  userId: string,
  docId: string,
  options?: { touchAccess?: boolean }
): Promise<StudyDocumentDetailDto | null> {
  const doc = await prisma.studyDocument.findFirst({
    where: { id: docId, ownerId: userId, deletedAt: null },
    include: {
      ...cardInclude,
      termLinks: {
        include: {
          term: { select: { id: true, term: true, shortDefinition: true, archivedAt: true } },
        },
      },
      outgoingLinks: {
        include: {
          targetDoc: {
            select: {
              id: true,
              title: true,
              type: true,
              visibility: true,
              shareSlug: true,
              archivedAt: true,
              deletedAt: true,
            },
          },
        },
      },
      incomingLinks: {
        include: {
          sourceDoc: {
            select: {
              id: true,
              title: true,
              type: true,
              visibility: true,
              shareSlug: true,
              archivedAt: true,
              deletedAt: true,
            },
          },
        },
      },
    },
  });

  if (!doc) return null;

  if (options?.touchAccess) {
    await prisma.studyDocument
      .update({
        where: { id: doc.id },
        data: { lastAccessedAt: new Date() },
      })
      .catch(() => {});
  }

  const linkedDocMap = new Map<
    string,
    {
      id: string;
      title: string;
      type: StudyDocumentType;
      visibility?: StudyDocumentVisibility;
      shareSlug?: string | null;
    }
  >();
  for (const out of doc.outgoingLinks) {
    if (!out.targetDoc.archivedAt && !out.targetDoc.deletedAt) {
      linkedDocMap.set(out.targetDoc.id, {
        id: out.targetDoc.id,
        title: out.targetDoc.title,
        type: out.targetDoc.type as StudyDocumentType,
        visibility: out.targetDoc.visibility as StudyDocumentVisibility,
        shareSlug: out.targetDoc.shareSlug,
      });
    }
  }
  for (const inc of doc.incomingLinks) {
    if (!inc.sourceDoc.archivedAt && !inc.sourceDoc.deletedAt) {
      linkedDocMap.set(inc.sourceDoc.id, {
        id: inc.sourceDoc.id,
        title: inc.sourceDoc.title,
        type: inc.sourceDoc.type as StudyDocumentType,
        visibility: inc.sourceDoc.visibility as StudyDocumentVisibility,
        shareSlug: inc.sourceDoc.shareSlug,
      });
    }
  }

  const card = serializeCard(doc);

  return {
    ...card,
    content: doc.content,
    plainText: doc.plainText,
    linkedTerms: doc.termLinks
      .filter((tl) => !tl.term.archivedAt)
      .map((tl) => ({
        id: tl.term.id,
        term: tl.term.term,
        shortDefinition: tl.term.shortDefinition,
      })),
    linkedDocuments: Array.from(linkedDocMap.values()),
  };
}

/**
 * Daftar dokumen untuk tab "Jelajah Kelas & Publik" (/home/kosakata) maupun Direktori Publik (/knowledge).
 * Bila viewer tidak login (null), HANYA dokumen visibility = PUBLIC dan publishStatus = APPROVED yang dikembalikan.
 */
export async function listSharedStudyDocuments(
  query: ListSharedDocumentsQuery,
  viewer?: SharedViewerContext | null
): Promise<{
  items: StudyDocumentCardDto[];
  total: number;
  page: number;
  totalPages: number;
}> {
  const page = Math.max(1, query.page || 1);
  const limit = Math.min(36, Math.max(6, query.limit || 12));
  const isAuthenticated = Boolean(viewer?.userId);
  const memberWsIds = viewer?.memberWorkspaceIds ?? [];
  const filteredWsIds = query.workspaceId
    ? memberWsIds.filter((id) => id === query.workspaceId)
    : memberWsIds;

  const workspaceScopedClause: Prisma.StudyDocumentWhereInput =
    filteredWsIds.length > 0
      ? {
          visibility: ContentScope.WORKSPACE,
          workspaceId: { in: filteredWsIds },
        }
      : { id: "__no_accessible_workspace_docs__" };

  const approvedPublicClause: Prisma.StudyDocumentWhereInput = {
    visibility: ContentScope.PUBLIC,
    publishStatus: ModerationStatus.APPROVED,
  };

  const scopeFilter: Prisma.StudyDocumentWhereInput = !isAuthenticated
    ? approvedPublicClause
    : query.scope === "WORKSPACE"
      ? workspaceScopedClause
      : query.scope === "PUBLIC"
        ? approvedPublicClause
        : {
            OR: [workspaceScopedClause, approvedPublicClause],
          };

  const where: Prisma.StudyDocumentWhereInput = {
    archivedAt: null,
    deletedAt: null,
    AND: [scopeFilter],
  };

  if (query.type && query.type !== "ALL") {
    where.type = query.type as DocumentType;
  } else if (query.excludeType) {
    where.type = { not: query.excludeType as DocumentType };
  }
  if (query.courseId && query.courseId.toLowerCase() !== "all") {
    where.courseId = query.courseId;
  }
  if (query.search && query.search.trim().length > 0) {
    const s = query.search.trim();
    (where.AND as Prisma.StudyDocumentWhereInput[]).push({
      OR: [
        { title: { contains: s, mode: "insensitive" } },
        { plainText: { contains: s, mode: "insensitive" } },
        { excerpt: { contains: s, mode: "insensitive" } },
        { owner: { name: { contains: s, mode: "insensitive" } } },
        {
          tagLinks: {
            some: {
              tag: { name: { contains: s, mode: "insensitive" } },
            },
          },
        },
      ],
    });
  }

  let orderBy: Prisma.StudyDocumentOrderByWithRelationInput[];
  switch (query.sortBy) {
    case "popular":
      orderBy = [{ viewCount: "desc" }, { updatedAt: "desc" }];
      break;
    case "most_copied":
      orderBy = [{ copyCount: "desc" }, { updatedAt: "desc" }];
      break;
    case "recent":
    default:
      orderBy = [{ publishedAt: "desc" }, { updatedAt: "desc" }];
      break;
  }

  const [total, rows] = await Promise.all([
    prisma.studyDocument.count({ where }),
    prisma.studyDocument.findMany({
      where,
      orderBy,
      skip: (page - 1) * limit,
      take: limit,
      include: cardInclude,
    }),
  ]);

  return {
    items: rows.map((d) => serializeCard(d, { hidePrivateFolder: true })),
    total,
    page,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };
}

/**
 * Antrean moderasi publikasi khusus PJ & Admin:
 * - pending: ajuan PUBLIC yang menunggu persetujuan
 * - approvedPublic: dokumen PUBLIC yang sedang tayang (dapat dicabut sewaktu-waktu)
 */
export async function getModerationQueueDocuments(workspaceId?: string): Promise<{
  pending: StudyDocumentCardDto[];
  approvedPublic: StudyDocumentCardDto[];
}> {
  const wsFilter: Prisma.StudyDocumentWhereInput = workspaceId
    ? { workspaceId }
    : {};

  const [pendingRows, approvedRows] = await Promise.all([
    prisma.studyDocument.findMany({
      where: {
        ...wsFilter,
        archivedAt: null,
        deletedAt: null,
        visibility: ContentScope.PUBLIC,
        publishStatus: ModerationStatus.PENDING,
      },
      orderBy: [{ updatedAt: "desc" }],
      take: 50,
      include: cardInclude,
    }),
    prisma.studyDocument.findMany({
      where: {
        ...wsFilter,
        archivedAt: null,
        deletedAt: null,
        visibility: ContentScope.PUBLIC,
        publishStatus: ModerationStatus.APPROVED,
      },
      orderBy: [{ publishedAt: "desc" }, { updatedAt: "desc" }],
      take: 50,
      include: cardInclude,
    }),
  ]);

  return {
    pending: pendingRows.map((d) => serializeCard(d, { hidePrivateFolder: true })),
    approvedPublic: approvedRows.map((d) => serializeCard(d, { hidePrivateFolder: true })),
  };
}

/**
 * Mengambil detail dokumen untuk mode baca publik / kelas (read-only).
 * - Menegakkan `canViewSharedDocument`
 * - Menyembunyikan Folder & GlossaryTerm pribadi pemilik
 * - Menyaring DocumentLink agar tautan PRIVATE tidak pernah bocor
 */
export async function getSharedStudyDocumentDetail(
  slugOrId: string,
  viewer?: SharedViewerContext | null,
  options?: { incrementView?: boolean }
): Promise<StudyDocumentDetailDto | null> {
  const cleanKey = slugOrId.trim();
  if (!cleanKey) return null;

  const doc = await prisma.studyDocument.findFirst({
    where: {
      deletedAt: null,
      OR: [
        { shareSlug: cleanKey },
        ...(isUuidString(cleanKey) ? [{ id: cleanKey }] : []),
      ],
    },
    include: {
      ...cardInclude,
      outgoingLinks: {
        include: {
          targetDoc: {
            select: {
              id: true,
              title: true,
              type: true,
              ownerId: true,
              workspaceId: true,
              visibility: true,
              publishStatus: true,
              shareSlug: true,
              archivedAt: true,
              deletedAt: true,
            },
          },
        },
      },
      incomingLinks: {
        include: {
          sourceDoc: {
            select: {
              id: true,
              title: true,
              type: true,
              ownerId: true,
              workspaceId: true,
              visibility: true,
              publishStatus: true,
              shareSlug: true,
              archivedAt: true,
              deletedAt: true,
            },
          },
        },
      },
    },
  });

  if (!doc) return null;

  const allowed = canViewSharedDocument(
    {
      ownerId: doc.ownerId,
      workspaceId: doc.workspaceId,
      visibility: doc.visibility as StudyDocumentVisibility,
      publishStatus: doc.publishStatus as StudyDocumentPublishStatus,
      archivedAt: doc.archivedAt,
      deletedAt: doc.deletedAt,
    },
    viewer
  );

  if (!allowed) return null;

  let effectiveViewCount = doc.viewCount;
  if (
    options?.incrementView &&
    viewer?.userId !== doc.ownerId &&
    (doc.visibility === ContentScope.WORKSPACE ||
      (doc.visibility === ContentScope.PUBLIC &&
        doc.publishStatus === ModerationStatus.APPROVED))
  ) {
    await prisma.studyDocument
      .updateMany({
        where: { id: doc.id },
        data: { viewCount: { increment: 1 } },
      })
      .then(() => {
        effectiveViewCount += 1;
      })
      .catch(() => {});
  }

  const rawConnected = [
    ...doc.outgoingLinks.map((o) => o.targetDoc),
    ...doc.incomingLinks.map((i) => i.sourceDoc),
  ];
  const uniqueMap = new Map<string, (typeof rawConnected)[number]>();
  for (const item of rawConnected) {
    uniqueMap.set(item.id, item);
  }

  const safeLinkedDocs = sanitizeLinkedDocumentsForViewer(
    Array.from(uniqueMap.values()).map((d) => ({
      ...d,
      type: d.type as StudyDocumentType,
      visibility: d.visibility as StudyDocumentVisibility,
      publishStatus: d.publishStatus as StudyDocumentPublishStatus,
    })),
    viewer
  );

  const card = serializeCard(doc, { hidePrivateFolder: true });
  card.viewCount = effectiveViewCount;

  return {
    ...card,
    content: doc.content,
    plainText: doc.plainText,
    linkedTerms: [], // Tidak membocorkan GlossaryTerm pribadi ke pembaca
    linkedDocuments: safeLinkedDocs,
  };
}

export function isDocumentAccessibleForAi(
  doc: {
    ownerId: string;
    visibility: string;
    workspaceId: string | null;
    archivedAt?: Date | null;
    deletedAt?: Date | null;
  },
  actor: {
    userId: string;
    activeWorkspaceIds: string[];
    aiConsent: boolean;
  }
): boolean {
  if (!actor.aiConsent) return false;
  if (doc.archivedAt || doc.deletedAt) return false;
  if (doc.ownerId === actor.userId) return true;
  if (
    doc.visibility === "WORKSPACE" &&
    doc.workspaceId !== null &&
    actor.activeWorkspaceIds.includes(doc.workspaceId)
  ) {
    return true;
  }
  return false;
}

/**
 * Helper aman untuk integrasi AI Study Coach (Fase 2 Tenant-Scoped RAG):
 * Hanya membaca teks dokumen apabila aiConsent aktif DAN dokumen dimiliki user sendiri
 * atau bertanda WORKSPACE di ruang tempat user terverifikasi aktif.
 */
export async function getDocumentContextForAi(
  userId: string,
  docId: string,
  activeWorkspaceIds: string[] = []
) {
  const [pref, doc] = await Promise.all([
    prisma.studyPreference.findUnique({ where: { userId }, select: { aiConsent: true } }),
    prisma.studyDocument.findFirst({
      where: {
        id: docId,
        archivedAt: null,
        deletedAt: null,
        OR: [
          { ownerId: userId },
          ...(activeWorkspaceIds.length > 0
            ? [{ visibility: ContentScope.WORKSPACE, workspaceId: { in: activeWorkspaceIds } }]
            : []),
        ],
      },
      select: {
        id: true,
        title: true,
        type: true,
        plainText: true,
        wordCount: true,
        ownerId: true,
        visibility: true,
        workspaceId: true,
        archivedAt: true,
        deletedAt: true,
      },
    }),
  ]);

  if (
    !doc ||
    !isDocumentAccessibleForAi(doc, {
      userId,
      activeWorkspaceIds,
      aiConsent: Boolean(pref?.aiConsent),
    })
  ) {
    return null;
  }

  return {
    id: doc.id,
    title: doc.title,
    type: doc.type,
    plainText: doc.plainText.slice(0, 2000),
    wordCount: doc.wordCount,
  };
}

/**
 * Mencari hingga `limit` dokumen relevan secara aman dalam scope tenant user (owner sendiri / workspace aktif).
 */
export async function searchRelevantDocumentsForAi(
  userId: string,
  query: string,
  activeWorkspaceIds: string[] = [],
  limit = 2
) {
  const pref = await prisma.studyPreference.findUnique({
    where: { userId },
    select: { aiConsent: true },
  });
  if (!pref?.aiConsent) return [];

  const keywords = query
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 4)
    .slice(0, 4);

  const scopeFilter: Prisma.StudyDocumentWhereInput[] = [
    { ownerId: userId },
    ...(activeWorkspaceIds.length > 0
      ? [{ visibility: ContentScope.WORKSPACE, workspaceId: { in: activeWorkspaceIds } }]
      : []),
  ];

  const docs = await prisma.studyDocument.findMany({
    where: {
      archivedAt: null,
      deletedAt: null,
      AND: [
        { OR: scopeFilter },
        ...(keywords.length > 0
          ? [
              {
                OR: keywords.flatMap((kw) => [
                  { title: { contains: kw, mode: "insensitive" as const } },
                  { plainText: { contains: kw, mode: "insensitive" as const } },
                ]),
              },
            ]
          : []),
      ],
    },
    orderBy: { updatedAt: "desc" },
    take: Math.min(3, Math.max(1, limit)),
    select: {
      id: true,
      title: true,
      type: true,
      plainText: true,
      ownerId: true,
      visibility: true,
      workspaceId: true,
    },
  });

  return docs
    .filter((d) =>
      isDocumentAccessibleForAi(d, {
        userId,
        activeWorkspaceIds,
        aiConsent: true,
      })
    )
    .map((d) => ({
      id: d.id,
      title: d.title,
      type: d.type,
      excerpt: d.plainText.slice(0, 1200),
    }));
}
