import { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth/session";
import { visibleCoursesWhere } from "@/lib/courses/course-filter";
import {
  getUserFoldersAndTags,
  type StudyDocumentDetailDto,
} from "@/lib/knowledge/knowledge-queries";
import {
  computeDocumentMetrics,
  DOCUMENT_TYPE_MAP,
  getStarterDocumentContent,
  isUuidString,
  type StudyDocumentType,
} from "@/lib/knowledge/knowledge-logic";
import { LearningEditorClient } from "@/components/knowledge/LearningEditorClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Draft Baru | Knowledge Space",
  description: "Draft editor catatan baru yang hanya disimpan saat Anda mulai menulis.",
};

interface PageProps {
  searchParams: Promise<{
    type?: string;
    courseId?: string;
    folderId?: string;
  }>;
}

const VALID_TYPES = new Set<string>(Object.keys(DOCUMENT_TYPE_MAP));

export default async function NewKnowledgeDraftPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const session = await requireUser();
  const userId = session.user!.id;

  const resolvedType: StudyDocumentType =
    params.type && VALID_TYPES.has(params.type)
      ? (params.type as StudyDocumentType)
      : "NOTE";

  const [courses, { folders }, availableTerms, availableDocs] = await Promise.all([
    prisma.course.findMany({
      where: visibleCoursesWhere(session, { includeArchived: false }),
      select: { id: true, name: true, code: true, kind: true },
      orderBy: { name: "asc" },
    }),
    getUserFoldersAndTags(userId),
    prisma.glossaryTerm.findMany({
      where: { userId, archivedAt: null },
      select: { id: true, term: true, shortDefinition: true },
      orderBy: { term: "asc" },
      take: 250,
    }),
    prisma.studyDocument.findMany({
      where: {
        ownerId: userId,
        archivedAt: null,
        deletedAt: null,
      },
      select: { id: true, title: true, type: true },
      orderBy: { updatedAt: "desc" },
      take: 200,
    }),
  ]);

  const initialCourse =
    params.courseId && isUuidString(params.courseId)
      ? courses.find((c) => c.id === params.courseId) ?? null
      : null;
  const initialFolder =
    params.folderId && isUuidString(params.folderId)
      ? folders.find((f) => f.id === params.folderId) ?? null
      : null;

  const starterContent = getStarterDocumentContent(resolvedType);
  const metrics = computeDocumentMetrics(starterContent);
  const nowIso = new Date().toISOString();

  const draftDoc: StudyDocumentDetailDto = {
    id: "",
    owner: { id: userId, name: session.profile?.name ?? null },
    workspaceId: null,
    title: DOCUMENT_TYPE_MAP[resolvedType].defaultTitle,
    type: resolvedType,
    content: starterContent,
    plainText: metrics.plainText,
    excerpt: metrics.excerpt,
    wordCount: metrics.wordCount,
    version: 1,
    isFavorite: false,
    archivedAt: null,
    lastAccessedAt: nowIso,
    createdAt: nowIso,
    updatedAt: nowIso,
    courseId: initialCourse?.id ?? null,
    course: initialCourse
      ? { id: initialCourse.id, name: initialCourse.name, code: initialCourse.code }
      : null,
    folderId: initialFolder?.id ?? null,
    folder: initialFolder
      ? { id: initialFolder.id, name: initialFolder.name, color: initialFolder.color }
      : null,
    tags: [],
    linkedTerms: [],
    linkedDocuments: [],
    linkedTermsCount: 0,
    linkedDocsCount: 0,
    visibility: "PRIVATE",
    publishStatus: "NONE",
    shareSlug: null,
    allowFork: true,
    viewCount: 0,
    copyCount: 0,
    publishedAt: null,
    reviewNote: null,
    forkedFrom: null,
  };

  return (
    <LearningEditorClient
      initialDoc={draftDoc}
      isNewDraft
      courses={courses}
      folders={folders}
      availableTerms={availableTerms}
      availableDocs={availableDocs.map((d) => ({
        id: d.id,
        title: d.title,
        type: d.type as StudyDocumentType,
      }))}
      workspaces={session.workspaces.map((w) => ({
        id: w.id,
        name: w.name,
        slug: w.slug,
      }))}
    />
  );
}
