import { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth/session";
import { visibleCoursesWhere } from "@/lib/courses/course-filter";
import {
  getKnowledgeOverviewStats,
  getRecentlyAccessedDocuments,
  getUserFoldersAndTags,
  listUserStudyDocuments,
} from "@/lib/knowledge/knowledge-queries";
import { KnowledgeSpaceClient } from "@/components/knowledge/KnowledgeSpaceClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Ruang Pengetahuan | Orbit",
  description:
    "Personal Knowledge & Learning Workspace: catatan kuliah, konsep pengetahuan, dan kartu Active Recall (FSRS) di Orbit.",
};

export default async function PersonalKnowledgePage() {
  const session = await requireUser();
  const userId = session.user!.id;

  const [courses, stats, { folders, tags }, recentDocs, docsResult, conceptsResult] =
    await Promise.all([
      prisma.course.findMany({
        where: visibleCoursesWhere(session, { includeArchived: false }),
        select: { id: true, name: true, code: true, kind: true },
        orderBy: { name: "asc" },
      }),
      getKnowledgeOverviewStats(userId),
      getUserFoldersAndTags(userId),
      getRecentlyAccessedDocuments(userId, 4),
      listUserStudyDocuments(userId, { archived: false, excludeType: "CONCEPT" }),
      listUserStudyDocuments(userId, { archived: false, type: "CONCEPT" }),
    ]);

  return (
    <KnowledgeSpaceClient
        courses={courses}
        initialStats={stats}
        initialFolders={folders}
        initialTags={tags}
        initialRecentDocs={recentDocs}
        initialDocs={docsResult.items}
        initialDocsTotal={docsResult.total}
        initialDocsTotalPages={docsResult.totalPages}
        initialConcepts={conceptsResult.items}
        initialConceptsTotal={conceptsResult.total}
        initialConceptsTotalPages={conceptsResult.totalPages}
        workspaces={session.workspaces.map((w) => ({
          id: w.id,
          name: w.name,
          slug: w.slug,
        }))}
      />
  );
}
