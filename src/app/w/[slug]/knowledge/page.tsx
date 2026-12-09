import { Metadata } from "next";
import Link from "next/link";
import { getValidatedWorkspacePageContext } from "@/lib/auth/workspace-page";
import { listSharedStudyDocuments } from "@/lib/knowledge/knowledge-queries";
import { DOCUMENT_TYPE_MAP } from "@/lib/knowledge/knowledge-logic";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatWib } from "@/lib/datetime";
import { BookA, Eye, GitFork, ArrowRight } from "lucide-react";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Knowledge Ruang",
};

interface WorkspaceKnowledgePageProps {
  params: Promise<{ slug: string }>;
}

export default async function WorkspaceKnowledgePage({
  params,
}: WorkspaceKnowledgePageProps) {
  const { slug } = await params;
  const ctx = await getValidatedWorkspacePageContext(slug);

  const feed = await listSharedStudyDocuments(
    {
      scope: "WORKSPACE",
      workspaceId: ctx.workspace.id,
      sortBy: "recent",
      limit: 36,
    },
    {
      userId: ctx.user.id,
      memberWorkspaceIds: [ctx.workspace.id],
    }
  );

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight flex items-center gap-2">
            <BookA className="h-5 w-5 text-primary" />
            Knowledge Ruang — {ctx.workspace.name}
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Catatan, ringkasan, dan panduan yang dibagikan sesama anggota ruang ini (scope{" "}
            <span className="font-mono">WORKSPACE</span>).
          </p>
        </div>
        <Link href="/app/knowledge">
          <Button variant="outline" size="sm" className="h-8 text-xs gap-1.5">
            Buat / Kelola Catatan Saya
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </Link>
      </div>

      {feed.items.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="py-10 text-center text-xs text-muted-foreground space-y-2">
            <p>Belum ada catatan yang dibagikan ke ruang ini.</p>
            <p>
              Anda dapat membuka{" "}
              <Link href="/app/knowledge" className="text-primary underline">
                Knowledge Space Pribadi
              </Link>{" "}
              dan menyetel berbagi ke ruang belajar ini.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {feed.items.map((doc) => {
            const typeMeta = DOCUMENT_TYPE_MAP[doc.type];
            return (
              <Link
                key={doc.id}
                href={`/w/${ctx.workspace.slug}/knowledge/${doc.id}`}
                className="group block"
              >
                <Card className="h-full transition-colors hover:border-primary/40 hover:bg-muted/20">
                  <CardHeader className="p-4 pb-2 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="outline" className="text-[10px]">
                        {typeMeta?.shortLabel || doc.type}
                      </Badge>
                      {doc.course && (
                        <Badge variant="secondary" className="text-[10px] truncate max-w-[140px]">
                          {doc.course.name}
                        </Badge>
                      )}
                    </div>
                    <CardTitle className="text-sm font-semibold group-hover:underline line-clamp-2">
                      {doc.title}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="p-4 pt-0 space-y-3 text-xs">
                    {doc.excerpt && (
                      <CardDescription className="text-xs line-clamp-3">
                        {doc.excerpt}
                      </CardDescription>
                    )}
                    <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-2 border-t">
                      <span className="truncate">Oleh {doc.owner.name || "Anggota"}</span>
                      <span className="flex items-center gap-2 shrink-0">
                        <span className="inline-flex items-center gap-0.5">
                          <Eye className="h-3 w-3" /> {doc.viewCount}
                        </span>
                        <span className="inline-flex items-center gap-0.5">
                          <GitFork className="h-3 w-3" /> {doc.copyCount}
                        </span>
                        <span>{formatWib(doc.updatedAt, "date-short")}</span>
                      </span>
                    </div>
                  </CardContent>
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
