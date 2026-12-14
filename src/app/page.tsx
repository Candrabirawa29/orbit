import { Metadata } from "next";
import Link from "next/link";
import { getCurrentSession } from "@/lib/auth/session";
import { isPlatformStaffRole } from "@/lib/platform/permissions";
import {
  getLivePublicPlatformStats,
  getPublishedSiteNavigation,
  getPublishedSitePage,
  getPublishedSiteTheme,
  isPlatformFeatureEnabled,
} from "@/lib/platform/config-loader";
import { DEFAULT_HOME_BLOCKS } from "@/lib/platform/defaults";
import { SiteBlockRenderer } from "@/components/site/SiteBlockRenderer";
import {
  PublicSiteFooter,
  PublicSiteHeader,
} from "@/components/site/PublicSiteHeaderFooter";
import { AlertTriangle } from "lucide-react";
import { MaintenanceNotice } from "@/components/site/MaintenanceNotice";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const theme = await getPublishedSiteTheme();
  return {
    title: `${theme.appName} — ${theme.tagline}`,
    description:
      "Platform produktivitas belajar mandiri dan kolaborasi multi-ruang privat berbasis riset.",
  };
}

export default async function LandingPage() {
  const [session, theme, headerNav, footerNav, homePage, liveStats, maintenanceMode] =
    await Promise.all([
      getCurrentSession(),
      getPublishedSiteTheme(),
      getPublishedSiteNavigation("HEADER"),
      getPublishedSiteNavigation("FOOTER"),
      getPublishedSitePage("home"),
      getLivePublicPlatformStats(),
      isPlatformFeatureEnabled("maintenance_mode"),
    ]);

  const isLoggedIn = Boolean(session.user && session.profile);
  const isStaff = isPlatformStaffRole(session.profile?.platformRole);

  if (maintenanceMode && !isStaff) {
    return <MaintenanceNotice appName={theme.appName} />;
  }

  return (
    <div className="min-h-screen flex flex-col bg-background overflow-x-clip">
      {maintenanceMode && isStaff && (
        <div className="bg-amber-600 text-white text-xs py-2 px-4 text-center flex items-center justify-center gap-2">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          <span>
            Maintenance Mode sedang AKTIF untuk pengunjung umum. Anda melihat situs ini karena
            masuk sebagai pengelola platform.
          </span>
          <Link href="/admin/features" className="underline font-semibold">
            Kelola di Control Center
          </Link>
        </div>
      )}

      <PublicSiteHeader theme={theme} navItems={headerNav} session={session} />

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-10 sm:py-16">
        <SiteBlockRenderer
          blocks={homePage?.blocks ?? DEFAULT_HOME_BLOCKS}
          theme={theme}
          liveStats={liveStats}
          isLoggedIn={isLoggedIn}
        />
      </main>

      <PublicSiteFooter theme={theme} navItems={footerNav} isLoggedIn={isLoggedIn} />
    </div>
  );
}
