import { Metadata } from "next";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getValidatedWorkspacePageContext } from "@/lib/auth/workspace-page";
import { getSharedStudyDocumentDetail } from "@/lib/knowledge/knowledge-queries";
import { SharedDocumentViewClient } from "@/components/knowledge/SharedDocumentViewClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Baca Catatan Ruang",
};

interface WorkspaceSharedDocDetailPageProps {
  params: Promise<{ slug: string; docId: string }>;
}

export default async function WorkspaceSharedDocDetailPage({
  params,
}: WorkspaceSharedDocDetailPageProps) {
  const { slug, docId } = await params;
  const ctx = await getValidatedWorkspacePageContext(slug);

  const doc = await getSharedStudyDocumentDetail(
    docId,
    {
      userId: ctx.user.id,
      memberWorkspaceIds: [ctx.workspace.id],
    },
    { incrementView: true }
  );

  // Isolasi ketat: dokumen ruang lain atau PRIVATE milik orang lain ditolak seragam 404.
  if (!doc || doc.workspaceId !== ctx.workspace.id) {
    notFound();
  }

  const sharedRecallCardCount = await prisma.documentTermLink.count({
    where: {
      documentId: doc.id,
      term: { archivedAt: null },
    },
  });

  return (
    <SharedDocumentViewClient
      doc={doc}
      mode="workspace"
      viewerUserId={ctx.user.id}
      workspaceId={ctx.workspace.id}
      sharedRecallCardCount={sharedRecallCardCount}
      backHref={`/w/${ctx.workspace.slug}/knowledge`}
      backLabel={`Kembali ke Knowledge ${ctx.workspace.name}`}
    />
  );
}
