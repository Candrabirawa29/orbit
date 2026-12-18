import { Metadata } from "next";
import { DocumentType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getCurrentSession } from "@/lib/auth/session";
import { visibleCoursesWhere } from "@/lib/courses/course-filter";
import { listSharedStudyDocuments } from "@/lib/knowledge/knowledge-queries";
import { PublicDirectoryClient } from "@/components/knowledge/PublicDirectoryClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Perpustakaan Pengetahuan Publik",
  description:
    "Direktori catatan belajar, ringkasan materi, dan panduan belajar publik terkurasi di Orbit.",
};

interface PublicKnowledgePageProps {
  searchParams: Promise<{
    q?: string;
    type?: string;
    courseId?: string;
    sort?: string;
    page?: string;
  }>;
}

const VALID_TYPES = new Set<string>(Object.values(DocumentType));
const PUBLIC_DIRECTORY_PAGE_SIZE = 12;

export default async function PublicKnowledgeDirectoryPage({
  searchParams,
}: PublicKnowledgePageProps) {
  const sp = await searchParams;
  const session = await getCurrentSession();

  const search = typeof sp.q === "string" ? sp.q.trim() : "";
  const type = typeof sp.type === "string" && VALID_TYPES.has(sp.type) ? (sp.type as DocumentType) : "ALL";
  const courseId = typeof sp.courseId === "string" && sp.courseId.trim() ? sp.courseId.trim() : "ALL";
  const sort =
    sp.sort === "popular" || sp.sort === "copied" || sp.sort === "recent" ? sp.sort : "recent";
  const rawPage = typeof sp.page === "string" ? Number.parseInt(sp.page, 10) : 1;
  const page = Number.isFinite(rawPage) && rawPage >= 1 ? rawPage : 1;

  const [result, courses] = await Promise.all([
    // Selalu kirim viewer = null pada direktori /knowledge agar dokumen WORKSPACE tidak pernah bocor ke rute publik.
    listSharedStudyDocuments(
      {
        scope: "PUBLIC",
        search,
        type,
        courseId: courseId === "ALL" ? undefined : courseId,
        sortBy: sort === "copied" ? "most_copied" : sort,
        page,
        limit: PUBLIC_DIRECTORY_PAGE_SIZE,
      },
      null
    ),
    prisma.course.findMany({
      where: visibleCoursesWhere(null, { includeArchived: false }),
      select: { id: true, name: true, code: true },
      orderBy: { name: "asc" },
    }),
  ]);

  return (
    <PublicDirectoryClient
      items={result.items}
      total={result.total}
      page={result.page}
      totalPages={result.totalPages}
      pageSize={PUBLIC_DIRECTORY_PAGE_SIZE}
      courses={courses}
      isLoggedIn={Boolean(session.user)}
      initialQuery={{
        search,
        type,
        courseId,
        sort,
      }}
    />
  );
}
