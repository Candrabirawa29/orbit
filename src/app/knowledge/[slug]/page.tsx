import { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCurrentSession } from "@/lib/auth/session";
import { getSharedStudyDocumentDetail } from "@/lib/knowledge/knowledge-queries";
import { SharedDocumentViewClient } from "@/components/knowledge/SharedDocumentViewClient";

export const dynamic = "force-dynamic";

interface PublicDocPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: PublicDocPageProps): Promise<Metadata> {
  const { slug } = await params;
  const session = await getCurrentSession();
  const doc = await getSharedStudyDocumentDetail(
    slug,
    session.user
      ? {
          userId: session.user.id,
          memberWorkspaceIds: session.workspaces.map((w) => w.id),
        }
      : null,
    { incrementView: false }
  );

  if (!doc || doc.visibility !== "PUBLIC" || doc.publishStatus !== "APPROVED") {
    return {
      title: "Catatan Publik",
    };
  }

  return {
    title: `${doc.title} · Ruang Pengetahuan`,
    description: doc.excerpt || `Catatan belajar oleh ${doc.owner.name} di Orbit.`,
  };
}

export default async function PublicSharedDocumentPage({ params }: PublicDocPageProps) {
  const { slug } = await params;
  const session = await getCurrentSession();
  const viewer = session.user
    ? {
        userId: session.user.id,
        memberWorkspaceIds: session.workspaces.map((w) => w.id),
      }
    : null;

  const doc = await getSharedStudyDocumentDetail(slug, viewer, { incrementView: true });
  if (!doc || doc.visibility !== "PUBLIC") {
    notFound();
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SharedDocumentViewClient
        doc={doc}
        mode="public"
        viewerUserId={session.user?.id ?? null}
        backHref="/knowledge"
        backLabel="Direktori Publik"
      />
    </div>
  );
}
