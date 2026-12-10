import { unstable_cache } from "next/cache";
import { prisma } from "@/lib/prisma";
import {
  DEFAULT_FEATURE_FLAGS,
  DEFAULT_FOOTER_NAV,
  DEFAULT_HEADER_NAV,
  DEFAULT_HOME_BLOCKS,
  DEFAULT_QUOTA_LIMITS,
  DEFAULT_THEME_TOKENS,
} from "./defaults";
import {
  PlatformQuotaLimits,
  platformQuotaLimitsSchema,
  SiteBlock,
  SiteNavigationItem,
  siteNavigationListSchema,
  sitePageBlocksSchema,
  SiteThemeTokens,
  siteThemeTokensSchema,
} from "./schemas";

export const PLATFORM_CACHE_TAGS = {
  THEME: "platform-theme",
  NAV: "platform-nav",
  PAGES: "platform-pages",
  CMS: "platform-cms",
  FLAGS: "platform-flags",
  SETTINGS: "platform-settings",
  STATS: "platform-public-stats",
} as const;

export const getPublishedSiteTheme = unstable_cache(
  async (): Promise<SiteThemeTokens> => {
    try {
      const row = await prisma.siteThemeConfig.findUnique({
        where: { key: "default" },
        select: { publishedTokens: true },
      });
      if (!row) return DEFAULT_THEME_TOKENS;
      const parsed = siteThemeTokensSchema.safeParse(row.publishedTokens);
      return parsed.success ? parsed.data : DEFAULT_THEME_TOKENS;
    } catch {
      return DEFAULT_THEME_TOKENS;
    }
  },
  ["orbit-published-site-theme"],
  { revalidate: 60, tags: [PLATFORM_CACHE_TAGS.THEME] }
);

export const getPublishedSiteNavigation = unstable_cache(
  async (slot: "HEADER" | "FOOTER"): Promise<SiteNavigationItem[]> => {
    const fallback = slot === "HEADER" ? DEFAULT_HEADER_NAV : DEFAULT_FOOTER_NAV;
    try {
      const row = await prisma.siteNavigationConfig.findUnique({
        where: { slot },
        select: { publishedItems: true },
      });
      if (!row) return fallback;
      const parsed = siteNavigationListSchema.safeParse(row.publishedItems);
      if (!parsed.success) return fallback;
      return [...parsed.data].sort((a, b) => a.order - b.order);
    } catch {
      return fallback;
    }
  },
  ["orbit-published-site-navigation"],
  { revalidate: 60, tags: [PLATFORM_CACHE_TAGS.NAV] }
);

export interface PublishedSitePageData {
  slug: string;
  title: string;
  blocks: SiteBlock[];
  version: number;
  updatedAt: string;
}

export const getPublishedSitePage = unstable_cache(
  async (slug: string): Promise<PublishedSitePageData | null> => {
    const cleanSlug = slug.trim().toLowerCase();
    try {
      const page = await prisma.sitePage.findUnique({
        where: { slug: cleanSlug },
        select: {
          slug: true,
          title: true,
          publishedRevisionId: true,
          updatedAt: true,
        },
      });

      if (page?.publishedRevisionId) {
        const rev = await prisma.sitePageRevision.findUnique({
          where: { id: page.publishedRevisionId },
          select: { version: true, blocks: true, createdAt: true },
        });
        if (rev) {
          const parsed = sitePageBlocksSchema.safeParse(rev.blocks);
          if (parsed.success) {
            return {
              slug: page.slug,
              title: page.title,
              blocks: parsed.data,
              version: rev.version,
              updatedAt: rev.createdAt.toISOString(),
            };
          }
        }
      }
    } catch {
      // Fallback safely below
    }

    if (cleanSlug === "home") {
      return {
        slug: "home",
        title: "Beranda",
        blocks: DEFAULT_HOME_BLOCKS,
        version: 1,
        updatedAt: new Date(0).toISOString(),
      };
    }

    return null;
  },
  ["orbit-published-site-page"],
  { revalidate: 60, tags: [PLATFORM_CACHE_TAGS.PAGES] }
);

export interface PublishedCmsDocumentData {
  slug: string;
  title: string;
  category: string;
  seoDescription: string | null;
  content: unknown;
  plainText: string;
  version: number;
  updatedAt: string;
}

export const getPublishedCmsDocument = unstable_cache(
  async (slug: string): Promise<PublishedCmsDocumentData | null> => {
    const cleanSlug = slug.trim().toLowerCase();
    try {
      const doc = await prisma.siteCmsDocument.findUnique({
        where: { slug: cleanSlug },
        select: {
          slug: true,
          title: true,
          category: true,
          seoDescription: true,
          publishedRevisionId: true,
        },
      });
      if (!doc?.publishedRevisionId) return null;

      const rev = await prisma.siteCmsRevision.findUnique({
        where: { id: doc.publishedRevisionId },
        select: { version: true, content: true, plainText: true, createdAt: true },
      });
      if (!rev) return null;

      return {
        slug: doc.slug,
        title: doc.title,
        category: doc.category,
        seoDescription: doc.seoDescription,
        content: rev.content,
        plainText: rev.plainText,
        version: rev.version,
        updatedAt: rev.createdAt.toISOString(),
      };
    } catch {
      return null;
    }
  },
  ["orbit-published-cms-doc"],
  { revalidate: 60, tags: [PLATFORM_CACHE_TAGS.CMS] }
);

export const getPlatformFeatureFlagsMap = unstable_cache(
  async (): Promise<Record<string, { enabled: boolean; scope: string; description: string }>> => {
    const map: Record<string, { enabled: boolean; scope: string; description: string }> = {};
    for (const def of DEFAULT_FEATURE_FLAGS) {
      map[def.key] = {
        enabled: def.defaultEnabled,
        scope: def.scope,
        description: def.description,
      };
    }

    try {
      const rows = await prisma.featureFlag.findMany({
        select: { key: true, enabled: true, scope: true, description: true },
      });
      for (const row of rows) {
        map[row.key] = {
          enabled: row.enabled,
          scope: row.scope,
          description: row.description ?? map[row.key]?.description ?? "",
        };
      }
    } catch {
      // Safe fallback to defaults
    }

    return map;
  },
  ["orbit-platform-feature-flags"],
  { revalidate: 30, tags: [PLATFORM_CACHE_TAGS.FLAGS] }
);

export async function isPlatformFeatureEnabled(key: string): Promise<boolean> {
  const flags = await getPlatformFeatureFlagsMap();
  return flags[key]?.enabled ?? true;
}

export const getEffectivePlatformQuotaLimits = unstable_cache(
  async (): Promise<PlatformQuotaLimits> => {
    try {
      const row = await prisma.platformSetting.findUnique({
        where: { key: "quota_limits" },
        select: { value: true },
      });
      if (!row) return DEFAULT_QUOTA_LIMITS;
      const parsed = platformQuotaLimitsSchema.safeParse({
        ...DEFAULT_QUOTA_LIMITS,
        ...(typeof row.value === "object" && row.value !== null ? row.value : {}),
      });
      return parsed.success ? parsed.data : DEFAULT_QUOTA_LIMITS;
    } catch {
      return DEFAULT_QUOTA_LIMITS;
    }
  },
  ["orbit-platform-quota-limits"],
  { revalidate: 60, tags: [PLATFORM_CACHE_TAGS.SETTINGS] }
);

export const getLivePublicPlatformStats = unstable_cache(
  async (): Promise<{
    totalUsers: number;
    totalWorkspaces: number;
    totalFocusHours: number;
  }> => {
    try {
      const [totalUsers, totalWorkspaces, focusAgg] = await Promise.all([
        prisma.profile.count({ where: { isActive: true, deletedAt: null } }),
        prisma.workspace.count({ where: { deletedAt: null, archivedAt: null } }),
        prisma.focusSession.aggregate({
          where: { status: { in: ["COMPLETED", "STOPPED_EARLY"] } },
          _sum: { accumulatedSec: true },
        }),
      ]);
      const totalFocusHours = Math.round(((focusAgg._sum.accumulatedSec ?? 0) / 3600) * 10) / 10;
      return { totalUsers, totalWorkspaces, totalFocusHours };
    } catch {
      return { totalUsers: 0, totalWorkspaces: 0, totalFocusHours: 0 };
    }
  },
  ["orbit-live-public-stats"],
  { revalidate: 120, tags: [PLATFORM_CACHE_TAGS.STATS] }
);

export function buildThemeCssVariables(tokens: SiteThemeTokens): Record<string, string> {
  const radiusValue =
    tokens.radiusScale === "sharp"
      ? "0.35rem"
      : tokens.radiusScale === "rounded"
        ? "0.95rem"
        : "0.625rem";

  return {
    "--orbit-brand-primary": tokens.primaryHex,
    "--orbit-brand-accent": tokens.accentHex,
    "--radius": radiusValue,
  };
}
