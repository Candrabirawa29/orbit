import { Metadata } from "next";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth/session";
import { visibleCoursesWhere } from "@/lib/courses/course-filter";
import {
  getOwnedStudyDocumentDetail,
  getUserFoldersAndTags,
} from "@/lib/knowledge/knowledge-queries";
import { LearningEditorClient } from "@/components/knowledge/LearningEditorClient";
import type { StudyDocumentType } from "@/lib/knowledge/knowledge-logic";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Learning Editor | Knowledge Space",
  description: "Editor belajar terstruktur untuk catatan, ringkasan, dan panduan studi.",
};

interface PageProps {
  params: Promise<{ docId: string }>;
  searchParams: Promise<{ recall?: string }>;
}

export default async function PersonalKnowledgeEditorPage({ params, searchParams }: PageProps) {
  const [{ docId }, sp] = await Promise.all([params, searchParams]);
  const session = await requireUser();
  const userId = session.user!.id;

  const doc = await getOwnedStudyDocumentDetail(userId, docId, {
    touchAccess: true,
  });
  if (!doc) {
    notFound();
  }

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
        id: { not: doc.id },
      },
      select: { id: true, title: true, type: true },
      orderBy: { updatedAt: "desc" },
      take: 200,
    }),
  ]);

  return (
    <LearningEditorClient
      initialDoc={doc}
      autoOpenNoteRecall={sp.recall === "1"}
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
