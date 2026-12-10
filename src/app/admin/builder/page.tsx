import { Metadata } from "next";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requirePlatformPermission } from "@/lib/platform/auth";
import { hasPlatformPermission } from "@/lib/platform/permissions";
import {
  DEFAULT_FOOTER_NAV,
  DEFAULT_HEADER_NAV,
  DEFAULT_HOME_BLOCKS,
  DEFAULT_THEME_TOKENS,
} from "@/lib/platform/defaults";
import {
  siteNavigationListSchema,
  sitePageBlocksSchema,
  siteThemeTokensSchema,
} from "@/lib/platform/schemas";
import { getLivePublicPlatformStats } from "@/lib/platform/config-loader";
import { formatWib } from "@/lib/datetime";
import {
  WebsiteBuilderClient,
  type BuilderPageView,
} from "@/components/admin/builder/WebsiteBuilderClient";
import { Paintbrush } from "lucide-react";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Website Builder Platform",
  description:
    "Kustomisasi identitas visual, blok landing page tervalidasi, dan navigasi publik Orbit.",
};

export default async function AdminWebsiteBuilderPage() {
  let session;
  try {
    session = await requirePlatformPermission("platform.site.edit_draft");
  } catch {
    redirect("/admin");
  }

  const [themeRow, navRows, pageRows, liveStats] = await Promise.all([
    prisma.siteThemeConfig.findUnique({ where: { key: "default" } }),
    prisma.siteNavigationConfig.findMany(),
    prisma.sitePage.findMany({
      orderBy: [{ isSystemPage: "desc" }, { slug: "asc" }],
      include: {
        revisions: {
          orderBy: { version: "desc" },
          take: 15,
          include: {
            createdBy: { select: { email: true } },
          },
        },
      },
    }),
    getLivePublicPlatformStats(),
  ]);

  const parsedTheme = siteThemeTokensSchema.safeParse(themeRow?.draftTokens);
  const initialThemeDraft = parsedTheme.success ? parsedTheme.data : DEFAULT_THEME_TOKENS;

  const headerRow = navRows.find((r) => r.slot === "HEADER");
  const footerRow = navRows.find((r) => r.slot === "FOOTER");
  const parsedHeader = siteNavigationListSchema.safeParse(headerRow?.draftItems);
  const parsedFooter = siteNavigationListSchema.safeParse(footerRow?.draftItems);

  const pages: BuilderPageView[] = pageRows.map((p) => {
    const draftRev =
      p.revisions.find((r) => r.id === p.draftRevisionId) ?? p.revisions[0] ?? null;
    const parsedBlocks = sitePageBlocksSchema.safeParse(draftRev?.blocks);
    return {
      slug: p.slug,
      title: p.title,
      draftBlocks: parsedBlocks.success
        ? parsedBlocks.data
        : p.slug === "home"
          ? DEFAULT_HOME_BLOCKS
          : [DEFAULT_HOME_BLOCKS[0]],
      publishedRevisionId: p.publishedRevisionId,
      revisions: p.revisions.map((r) => ({
        id: r.id,
        version: r.version,
        note: r.note,
        createdAtLabel: formatWib(r.createdAt, "datetime-short"),
        authorEmail: r.createdBy?.email ?? null,
      })),
    };
  });

  if (!pages.some((p) => p.slug === "home")) {
    pages.unshift({
      slug: "home",
      title: "Beranda Orbit",
      draftBlocks: DEFAULT_HOME_BLOCKS,
      publishedRevisionId: null,
      revisions: [],
    });
  }

  const canPublish = hasPlatformPermission(
    session.profile!.platformRole,
    "platform.site.publish"
  );

  return (
    <div className="space-y-6">
      <div className="border-b pb-4">
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight flex items-center gap-2">
          <Paintbrush className="h-5 w-5 text-purple-600" />
          Website Builder &amp; Visual Customizer
        </h1>
        <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
          Susun halaman dari 6 blok tervalidasi dengan mode Draft → Live Multi-Viewport Preview →
          Publish &amp; Rollback revisi. Perubahan draft tidak memengaruhi pengguna sampai
          dipublikasikan.
        </p>
      </div>

      <WebsiteBuilderClient
        initialThemeDraft={initialThemeDraft}
        themeVersion={themeRow?.version ?? 1}
        initialHeaderNav={parsedHeader.success ? parsedHeader.data : DEFAULT_HEADER_NAV}
        initialFooterNav={parsedFooter.success ? parsedFooter.data : DEFAULT_FOOTER_NAV}
        pages={pages}
        liveStats={liveStats}
        canPublish={canPublish}
      />
    </div>
  );
}
