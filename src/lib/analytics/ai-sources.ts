import { ContentScope, CourseScope } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getOrExtractMaterialText } from "@/lib/analytics/material-text-extractor";
import { getDocumentContextForAi } from "@/lib/knowledge/knowledge-queries";
import type {
  AiSelectableSourceCatalog,
  AiThreadSourceRef,
  AiThreadSourceType,
} from "@/types/analytics";

export const MAX_AI_THREAD_SOURCES = 6;
const TOTAL_MULTI_SOURCE_CHAR_BUDGET = 22_000;

const UuidSchema = z.string().uuid();
const SourceRefSchema = z.object({
  type: z.enum(["MATERIAL", "COURSE", "DOCUMENT"]),
  id: UuidSchema,
});

/**
 * Validasi, deduplikasi, dan pembatasan jumlah sumber (maks 6) per obrolan AI.
 */
export function normalizeThreadSources(input: unknown): AiThreadSourceRef[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  const result: AiThreadSourceRef[] = [];

  for (const item of input) {
    const parsed = SourceRefSchema.safeParse(item);
    if (!parsed.success) continue;
    const key = `${parsed.data.type}:${parsed.data.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(parsed.data);
    if (result.length >= MAX_AI_THREAD_SOURCES) break;
  }

  return result;
}

export function derivePrimarySourceFields(sources: AiThreadSourceRef[]): {
  sourceType: AiThreadSourceType;
  materialId: string | null;
  courseId: string | null;
  documentId: string | null;
} {
  if (sources.length === 0) {
    return { sourceType: "GENERAL", materialId: null, courseId: null, documentId: null };
  }
  if (sources.length === 1) {
    const [only] = sources;
    return {
      sourceType: only.type,
      materialId: only.type === "MATERIAL" ? only.id : null,
      courseId: only.type === "COURSE" ? only.id : null,
      documentId: only.type === "DOCUMENT" ? only.id : null,
    };
  }
  const firstMaterial = sources.find((s) => s.type === "MATERIAL")?.id ?? null;
  const firstCourse = sources.find((s) => s.type === "COURSE")?.id ?? null;
  const firstDocument = sources.find((s) => s.type === "DOCUMENT")?.id ?? null;
  return {
    sourceType: "MULTI",
    materialId: firstMaterial,
    courseId: firstCourse,
    documentId: firstDocument,
  };
}

export interface VerifiedSourceContextResult {
  sourceType: "MATERIAL" | "COURSE" | "DOCUMENT";
  sourceId: string;
  label: string;
  subLabel: string | null;
  promptBlock: string;
  status: "extracted" | "metadata_only" | "none";
  note?: string;
}

export interface VerifiedMultiSourceContextResult {
  items: VerifiedSourceContextResult[];
  primarySourceType: "MATERIAL" | "COURSE" | "DOCUMENT" | "MULTI";
  combinedLabel: string;
  labels: string[];
  combinedPromptBlock: string;
  overallStatus: "extracted" | "partial" | "metadata_only" | "none";
  notes: string[];
}

/**
 * Mengambil seluruh sumber belajar yang boleh diakses user untuk Source Picker AI Study Coach.
 * Mendukung akun dengan 0 workspace (hanya materi/matkul/catatan pribadi) serta arsip ruang/matkul.
 */
export async function listAccessibleAiSources(
  userId: string,
  activeWorkspaceIds: string[] = []
): Promise<AiSelectableSourceCatalog> {
  const memberships = await prisma.workspaceMember.findMany({
    where: {
      profileId: userId,
      workspace: { deletedAt: null },
    },
    select: { workspaceId: true },
  });
  const memberWorkspaceIds = Array.from(
    new Set([...activeWorkspaceIds, ...memberships.map((m) => m.workspaceId)])
  );

  const courseWhereOr = [
    { workspaceId: null, ownerId: userId },
    ...(memberWorkspaceIds.length > 0
      ? [
          {
            workspaceId: { in: memberWorkspaceIds },
            OR: [{ scope: CourseScope.WORKSPACE }, { ownerId: userId }],
          },
        ]
      : []),
  ];

  const materialWhereOr = [
    { workspaceId: null, uploadedById: userId },
    ...(memberWorkspaceIds.length > 0
      ? [
          {
            workspaceId: { in: memberWorkspaceIds },
            OR: [
              { courseId: null },
              {
                course: {
                  deletedAt: null,
                  OR: [{ scope: CourseScope.WORKSPACE }, { ownerId: userId }],
                },
              },
            ],
          },
        ]
      : []),
  ];

  const documentWhereOr = [
    { ownerId: userId },
    ...(memberWorkspaceIds.length > 0
      ? [
          {
            visibility: ContentScope.WORKSPACE,
            workspaceId: { in: memberWorkspaceIds },
          },
        ]
      : []),
  ];

  const [materialsRaw, coursesRaw, documentsRaw] = await Promise.all([
    prisma.material.findMany({
      where: {
        deletedAt: null,
        OR: materialWhereOr,
      },
      orderBy: { createdAt: "desc" },
      take: 80,
      select: {
        id: true,
        title: true,
        materialType: true,
        fileName: true,
        extractedText: true,
        courseId: true,
        course: { select: { name: true, code: true, termLabel: true } },
        topic: { select: { title: true } },
        workspace: { select: { name: true } },
      },
    }),
    prisma.course.findMany({
      where: {
        deletedAt: null,
        OR: courseWhereOr,
      },
      orderBy: [{ archivedAt: "asc" }, { updatedAt: "desc" }],
      take: 50,
      select: {
        id: true,
        name: true,
        code: true,
        termLabel: true,
        archivedAt: true,
        workspace: { select: { name: true } },
        _count: { select: { materials: { where: { deletedAt: null } } } },
      },
    }),
    prisma.studyDocument.findMany({
      where: {
        archivedAt: null,
        deletedAt: null,
        OR: documentWhereOr,
      },
      orderBy: { updatedAt: "desc" },
      take: 60,
      select: {
        id: true,
        title: true,
        type: true,
        wordCount: true,
        courseId: true,
        course: { select: { name: true } },
      },
    }),
  ]);

  return {
    materials: materialsRaw.map((m) => ({
      id: m.id,
      title: m.title,
      materialType: String(m.materialType),
      fileName: m.fileName,
      courseId: m.courseId,
      courseName: m.course?.name ?? null,
      topicTitle: m.topic?.title ?? null,
      workspaceName: m.workspace?.name ?? "Pribadi",
      hasCachedText: Boolean(m.extractedText && m.extractedText.trim().length >= 40),
    })),
    courses: coursesRaw.map((c) => ({
      id: c.id,
      name: c.name,
      code: c.code,
      termLabel: c.termLabel,
      workspaceName: c.workspace?.name ?? "Pribadi",
      materialsCount: c._count.materials,
      isArchived: Boolean(c.archivedAt),
    })),
    documents: documentsRaw.map((d) => ({
      id: d.id,
      title: d.title,
      type: String(d.type),
      courseId: d.courseId,
      courseName: d.course?.name ?? null,
      wordCount: d.wordCount,
    })),
  };
}

async function getMemberWorkspaceIds(userId: string, activeWorkspaceIds: string[]): Promise<string[]> {
  const memberships = await prisma.workspaceMember.findMany({
    where: {
      profileId: userId,
      workspace: { deletedAt: null },
    },
    select: { workspaceId: true },
  });
  return Array.from(new Set([...activeWorkspaceIds, ...memberships.map((m) => m.workspaceId)]));
}

/**
 * Memvalidasi ulang hak akses satu sumber (anti-IDOR) dan membangun blok konteks teks
 * terverifikasi untuk dikirim ke AI Study Coach.
 */
export async function resolveVerifiedSourceContext(
  userId: string,
  activeWorkspaceIds: string[],
  source: {
    sourceType: AiThreadSourceType;
    materialId?: string | null;
    courseId?: string | null;
    documentId?: string | null;
  },
  options?: {
    forceReextract?: boolean;
    charBudget?: number;
    memberWorkspaceIds?: string[];
  }
): Promise<VerifiedSourceContextResult | null> {
  if (source.sourceType === "GENERAL" || source.sourceType === "MULTI") {
    return null;
  }

  const memberWorkspaceIds =
    options?.memberWorkspaceIds ?? (await getMemberWorkspaceIds(userId, activeWorkspaceIds));
  const charBudget = options?.charBudget ?? 14_000;

  if (source.sourceType === "MATERIAL" && source.materialId) {
    const material = await prisma.material.findFirst({
      where: {
        id: source.materialId,
        deletedAt: null,
        OR: [
          { workspaceId: null, uploadedById: userId },
          ...(memberWorkspaceIds.length > 0
            ? [
                {
                  workspaceId: { in: memberWorkspaceIds },
                  OR: [
                    { courseId: null },
                    {
                      course: {
                        deletedAt: null,
                        OR: [{ scope: CourseScope.WORKSPACE }, { ownerId: userId }],
                      },
                    },
                  ],
                },
              ]
            : []),
        ],
      },
      include: {
        course: { select: { id: true, name: true, code: true, termLabel: true } },
        topic: { select: { title: true } },
        workspace: { select: { name: true } },
        backupBlob: { select: { data: true, mimeType: true, fileName: true } },
      },
    });

    if (!material) return null;

    const [extracted, relatedNotes] = await Promise.all([
      getOrExtractMaterialText(
        {
          id: material.id,
          provider: String(material.provider),
          fileUrl: material.fileUrl,
          fileName: material.fileName,
          materialType: String(material.materialType),
          extractedText: material.extractedText,
          backupBlob: material.backupBlob,
        },
        { forceReextract: options?.forceReextract }
      ),
      material.courseId
        ? prisma.studyDocument.findMany({
            where: {
              ownerId: userId,
              courseId: material.courseId,
              archivedAt: null,
              deletedAt: null,
            },
            orderBy: { updatedAt: "desc" },
            take: 1,
            select: { title: true, type: true, plainText: true },
          })
        : Promise.resolve([]),
    ]);

    const metaLines = [
      `Judul Materi: ${material.title}`,
      `Tipe: ${material.materialType}${material.fileName ? ` (${material.fileName})` : ""}`,
      material.course
        ? `Mata Kuliah: ${material.course.name}${material.course.code ? ` (${material.course.code})` : ""}`
        : null,
      material.topic ? `Sub-Topik: ${material.topic.title}` : null,
      material.workspace ? `Ruang: ${material.workspace.name}` : "Ruang: Pribadi",
      material.description ? `Deskripsi: ${material.description.slice(0, 600)}` : null,
    ].filter(Boolean);

    const contentBlock =
      extracted.status === "extracted"
        ? `--- ISI TEKS, GAMBAR & RUMUS MATERI ---\n${extracted.text.slice(0, charBudget)}`
        : `--- CATATAN EKSTRAKSI ---\n${extracted.note || "Isi berkas tidak tersedia sebagai teks."}`;

    const notesBlock =
      relatedNotes.length > 0
        ? `\n\n--- CATATAN PRIBADI TERKAIT ---\n${relatedNotes
            .map((n) => `[${n.type}] ${n.title}: ${n.plainText.slice(0, 900)}`)
            .join("\n\n")}`
        : "";

    const subParts = [
      material.course?.name || material.workspace?.name || "Materi",
      material.topic?.title || null,
    ].filter(Boolean);

    return {
      sourceType: "MATERIAL",
      sourceId: material.id,
      label: material.title,
      subLabel: subParts.join(" · ") || "Materi Kuliah",
      status: extracted.status,
      note: extracted.note,
      promptBlock: `${metaLines.join("\n")}\n\n${contentBlock}${notesBlock}`,
    };
  }

  if (source.sourceType === "COURSE" && source.courseId) {
    const course = await prisma.course.findFirst({
      where: {
        id: source.courseId,
        deletedAt: null,
        OR: [
          { workspaceId: null, ownerId: userId },
          ...(memberWorkspaceIds.length > 0
            ? [
                {
                  workspaceId: { in: memberWorkspaceIds },
                  OR: [{ scope: CourseScope.WORKSPACE }, { ownerId: userId }],
                },
              ]
            : []),
        ],
      },
      include: {
        workspace: { select: { name: true } },
        materials: {
          where: { deletedAt: null },
          orderBy: { createdAt: "desc" },
          take: 4,
          include: {
            topic: { select: { title: true } },
            backupBlob: { select: { data: true, mimeType: true, fileName: true } },
          },
        },
      },
    });

    if (!course) return null;

    const userNotes = await prisma.studyDocument.findMany({
      where: {
        ownerId: userId,
        courseId: course.id,
        archivedAt: null,
        deletedAt: null,
      },
      orderBy: { updatedAt: "desc" },
      take: 3,
      select: { title: true, type: true, plainText: true },
    });

    const perMaterialBudget =
      course.materials.length > 0
        ? Math.max(1_500, Math.floor(charBudget / course.materials.length))
        : 0;

    let anyExtracted = false;
    const materialBlocks: string[] = [];

    for (const m of course.materials) {
      const extracted = await getOrExtractMaterialText(
        {
          id: m.id,
          provider: String(m.provider),
          fileUrl: m.fileUrl,
          fileName: m.fileName,
          materialType: String(m.materialType),
          extractedText: m.extractedText,
          backupBlob: m.backupBlob,
        },
        { forceReextract: options?.forceReextract }
      );
      if (extracted.status === "extracted") {
        anyExtracted = true;
      }
      const header = `### Materi: ${m.title} (${m.materialType}${m.topic ? ` · ${m.topic.title}` : ""})`;
      const desc = m.description ? `Deskripsi: ${m.description.slice(0, 300)}` : "";
      const body =
        extracted.status === "extracted"
          ? extracted.text.slice(0, perMaterialBudget)
          : `(${extracted.note || "Hanya metadata yang tersedia."})`;
      materialBlocks.push([header, desc, body].filter(Boolean).join("\n"));
    }

    const metaLines = [
      `Mata Kuliah: ${course.name}${course.code ? ` (${course.code})` : ""}`,
      course.termLabel ? `Periode: ${course.termLabel}` : null,
      course.lecturer ? `Dosen: ${course.lecturer}` : null,
      course.workspace ? `Ruang: ${course.workspace.name}` : "Ruang: Pribadi",
      course.description ? `Deskripsi: ${course.description.slice(0, 500)}` : null,
    ].filter(Boolean);

    const materialsSection =
      materialBlocks.length > 0
        ? `\n\n--- MATERI TERBARU (${materialBlocks.length}) ---\n${materialBlocks.join("\n\n")}`
        : "\n\n(Belum ada berkas materi yang diunggah pada mata kuliah ini.)";

    const notesSection =
      userNotes.length > 0
        ? `\n\n--- CATATAN PRIBADI DI MATA KULIAH INI ---\n${userNotes
            .map((n) => `[${n.type}] ${n.title}: ${n.plainText.slice(0, 800)}`)
            .join("\n\n")}`
        : "";

    const overallStatus: "extracted" | "metadata_only" | "none" =
      anyExtracted || userNotes.some((n) => n.plainText.trim().length >= 40)
        ? "extracted"
        : course.materials.length > 0
          ? "metadata_only"
          : "none";

    return {
      sourceType: "COURSE",
      sourceId: course.id,
      label: course.name,
      subLabel: [course.workspace?.name || "Pribadi", course.termLabel || null]
        .filter(Boolean)
        .join(" · "),
      status: overallStatus,
      note:
        overallStatus === "metadata_only"
          ? "Berkas pada mata kuliah ini belum memiliki teks terbaca; AI akan membantu dari judul, deskripsi, dan catatan terkait."
          : undefined,
      promptBlock: `${metaLines.join("\n")}${materialsSection}${notesSection}`,
    };
  }

  if (source.sourceType === "DOCUMENT" && source.documentId) {
    const doc = await getDocumentContextForAi(userId, source.documentId, memberWorkspaceIds);
    if (!doc) return null;

    const fullDoc = await prisma.studyDocument.findUnique({
      where: { id: doc.id },
      select: { plainText: true, course: { select: { name: true } } },
    });
    const fullText = (fullDoc?.plainText || doc.plainText).slice(0, Math.min(8_000, charBudget));

    return {
      sourceType: "DOCUMENT",
      sourceId: doc.id,
      label: doc.title,
      subLabel: fullDoc?.course?.name ? `Catatan · ${fullDoc.course.name}` : `Catatan (${doc.type})`,
      status: fullText.trim().length >= 20 ? "extracted" : "metadata_only",
      promptBlock: `Judul Catatan: ${doc.title}\nTipe: ${doc.type}${fullDoc?.course?.name ? `\nMata Kuliah: ${fullDoc.course.name}` : ""}\n\n--- ISI CATATAN ---\n${fullText}`,
    };
  }

  return null;
}

/**
 * Memvalidasi & mengekstrak banyak sumber sekaligus (maks 6 sumber per obrolan)
 * dengan pembagian budget karakter yang adil antar sumber.
 */
export async function resolveVerifiedSourcesContext(
  userId: string,
  activeWorkspaceIds: string[],
  sources: AiThreadSourceRef[],
  options?: { forceReextract?: boolean }
): Promise<VerifiedMultiSourceContextResult | null> {
  const normalized = normalizeThreadSources(sources);
  if (normalized.length === 0) return null;

  const memberWorkspaceIds = await getMemberWorkspaceIds(userId, activeWorkspaceIds);
  const perSourceBudget = Math.max(3_000, Math.floor(TOTAL_MULTI_SOURCE_CHAR_BUDGET / normalized.length));

  const resolvedList = await Promise.all(
    normalized.map((ref) =>
      resolveVerifiedSourceContext(
        userId,
        activeWorkspaceIds,
        {
          sourceType: ref.type,
          materialId: ref.type === "MATERIAL" ? ref.id : null,
          courseId: ref.type === "COURSE" ? ref.id : null,
          documentId: ref.type === "DOCUMENT" ? ref.id : null,
        },
        {
          forceReextract: options?.forceReextract,
          charBudget: perSourceBudget,
          memberWorkspaceIds,
        }
      )
    )
  );

  const items = resolvedList.filter((item): item is VerifiedSourceContextResult => item !== null);
  if (items.length === 0) return null;

  const extractedCount = items.filter((i) => i.status === "extracted").length;
  const metadataOnlyCount = items.filter((i) => i.status === "metadata_only").length;

  let overallStatus: "extracted" | "partial" | "metadata_only" | "none" = "none";
  if (extractedCount === items.length) {
    overallStatus = "extracted";
  } else if (extractedCount > 0) {
    overallStatus = "partial";
  } else if (metadataOnlyCount > 0) {
    overallStatus = "metadata_only";
  }

  const labels = items.map((i) => i.label);
  const combinedLabel =
    items.length === 1
      ? items[0].label
      : `${items[0].label} + ${items.length - 1} sumber lainnya`;

  const combinedPromptBlock = items
    .map(
      (item, idx) =>
        `=== SUMBER ${idx + 1} (${item.sourceType}: ${item.label}) ===\n${item.promptBlock}`
    )
    .join("\n\n");

  const notes = items
    .map((item) => (item.note ? `${item.label}: ${item.note}` : null))
    .filter((n): n is string => Boolean(n));

  return {
    items,
    primarySourceType: items.length === 1 ? items[0].sourceType : "MULTI",
    combinedLabel,
    labels,
    combinedPromptBlock,
    overallStatus,
    notes,
  };
}

/**
 * Ekstraksi ulang paksa (termasuk Vision OCR gambar & rumus) untuk daftar materi
 * milik/yang dapat diakses user.
 */
export async function reextractMaterialsForUser(
  userId: string,
  activeWorkspaceIds: string[],
  materialIds: string[]
) {
  const cleanIds = Array.from(
    new Set(materialIds.filter((id) => UuidSchema.safeParse(id).success))
  ).slice(0, MAX_AI_THREAD_SOURCES);

  if (cleanIds.length === 0) return [];
  const memberWorkspaceIds = await getMemberWorkspaceIds(userId, activeWorkspaceIds);

  const materials = await prisma.material.findMany({
    where: {
      id: { in: cleanIds },
      deletedAt: null,
      OR: [
        { workspaceId: null, uploadedById: userId },
        ...(memberWorkspaceIds.length > 0
          ? [
              {
                workspaceId: { in: memberWorkspaceIds },
                OR: [
                  { courseId: null },
                  {
                    course: {
                      deletedAt: null,
                      OR: [{ scope: CourseScope.WORKSPACE }, { ownerId: userId }],
                    },
                  },
                ],
              },
            ]
          : []),
      ],
    },
    include: {
      backupBlob: { select: { data: true, mimeType: true, fileName: true } },
    },
  });

  const results = await Promise.all(
    materials.map(async (m) => {
      const res = await getOrExtractMaterialText(
        {
          id: m.id,
          provider: String(m.provider),
          fileUrl: m.fileUrl,
          fileName: m.fileName,
          materialType: String(m.materialType),
          extractedText: m.extractedText,
          backupBlob: m.backupBlob,
        },
        { forceReextract: true }
      );
      return {
        materialId: m.id,
        title: m.title,
        status: res.status,
        charCount: res.text.length,
        note: res.note ?? null,
      };
    })
  );

  return results;
}
