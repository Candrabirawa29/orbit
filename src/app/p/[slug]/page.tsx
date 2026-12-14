import { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCurrentSession } from "@/lib/auth/session";
import {
  getLivePublicPlatformStats,
  getPublishedCmsDocument,
  getPublishedSiteNavigation,
  getPublishedSitePage,
  getPublishedSiteTheme,
  isPlatformFeatureEnabled,
} from "@/lib/platform/config-loader";
import { isPlatformStaffRole } from "@/lib/platform/permissions";
import { MaintenanceNotice } from "@/components/site/MaintenanceNotice";
import { SiteBlockRenderer } from "@/components/site/SiteBlockRenderer";
import {
  PublicSiteFooter,
  PublicSiteHeader,
} from "@/components/site/PublicSiteHeaderFooter";
import { KnowledgeReadOnlyViewer } from "@/components/knowledge/KnowledgeReadOnlyViewer";
import { Badge } from "@/components/ui/badge";
import { formatWib } from "@/lib/datetime";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const [page, cmsDoc, theme] = await Promise.all([
    getPublishedSitePage(slug),
    getPublishedCmsDocument(slug),
    getPublishedSiteTheme(),
  ]);

  if (page) {
    return {
      title: page.title,
      description: `${page.title} — ${theme.appName}`,
    };
  }
  if (cmsDoc) {
    return {
      title: cmsDoc.title,
      description: cmsDoc.seoDescription || `${cmsDoc.title} — ${theme.appName}`,
    };
  }
  return { title: "Halaman Tidak Ditemukan" };
}

export default async function DynamicPlatformPublicPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  const [session, theme, headerNav, footerNav, page, cmsDoc, liveStats, maintenanceMode] =
    await Promise.all([
      getCurrentSession(),
      getPublishedSiteTheme(),
      getPublishedSiteNavigation("HEADER"),
      getPublishedSiteNavigation("FOOTER"),
      getPublishedSitePage(slug),
      getPublishedCmsDocument(slug),
      getLivePublicPlatformStats(),
      isPlatformFeatureEnabled("maintenance_mode"),
    ]);

  if (maintenanceMode && !isPlatformStaffRole(session.profile?.platformRole)) {
    return <MaintenanceNotice appName={theme.appName} />;
  }

  if (!page && !cmsDoc) {
    notFound();
  }

  const isLoggedIn = Boolean(session.user && session.profile);

  return (
    <div className="min-h-screen flex flex-col bg-background overflow-x-clip">
      <PublicSiteHeader theme={theme} navItems={headerNav} session={session} />

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-10 sm:py-14">
        {page ? (
          <SiteBlockRenderer
            blocks={page.blocks}
            theme={theme}
            liveStats={liveStats}
            isLoggedIn={isLoggedIn}
          />
        ) : cmsDoc ? (
          <article className="max-w-3xl mx-auto space-y-6">
            <header className="space-y-2 border-b pb-5">
              <div className="flex items-center gap-2">
                <Badge variant="outline" className="text-[10px] font-mono">
                  {cmsDoc.category}
                </Badge>
                <span className="text-[11px] text-muted-foreground">
                  Revisi v{cmsDoc.version} · Diperbarui{" "}
                  {formatWib(new Date(cmsDoc.updatedAt), "datetime-short")}
                </span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">{cmsDoc.title}</h1>
              {cmsDoc.seoDescription && (
                <p className="text-sm text-muted-foreground leading-relaxed">
                  {cmsDoc.seoDescription}
                </p>
              )}
            </header>

            <KnowledgeReadOnlyViewer
              content={
                typeof cmsDoc.content === "object" && cmsDoc.content !== null
                  ? (cmsDoc.content as Record<string, unknown>)
                  : { type: "doc", content: [] }
              }
              fallbackPlainText={cmsDoc.plainText}
            />
          </article>
        ) : null}
      </main>

      <PublicSiteFooter theme={theme} navItems={footerNav} isLoggedIn={isLoggedIn} />
    </div>
  );
}
