import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import {
  getCurrentSession,
  getPublicWorkspacePreview,
  requireWorkspaceContext,
} from "@/lib/auth/session";
import { siteConfig } from "@/lib/config";
import { MaintenanceNotice } from "@/components/site/MaintenanceNotice";
import {
  getPublishedSiteTheme,
  isPlatformFeatureEnabled,
} from "@/lib/platform/config-loader";
import { isPlatformStaffRole } from "@/lib/platform/permissions";
import { AppShell } from "@/components/layout/AppShell";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { buttonVariants } from "@/components/ui/button";

export const dynamic = "force-dynamic";

interface WorkspaceLayoutProps {
  children: React.ReactNode;
  params: Promise<{ slug: string }>;
}

export default async function WorkspaceLayout({
  children,
  params,
}: WorkspaceLayoutProps) {
  const { slug } = await params;
  const [session, maintenanceMode, theme] = await Promise.all([
    getCurrentSession(),
    isPlatformFeatureEnabled("maintenance_mode"),
    getPublishedSiteTheme(),
  ]);

  if (maintenanceMode && !isPlatformStaffRole(session.profile?.platformRole)) {
    return <MaintenanceNotice appName={theme.appName} />;
  }

  const isMember = Boolean(
    session.user && session.workspaces.some((ws) => ws.slug === slug)
  );

  if (isMember) {
    const ctx = await requireWorkspaceContext(slug);
    return (
      <AppShell
        session={session}
        activeWorkspace={{
          id: ctx.workspace.id,
          name: ctx.workspace.name,
          slug: ctx.workspace.slug,
          type: ctx.workspace.type,
          role: ctx.role,
        }}
      >
        {children}
      </AppShell>
    );
  }

  // Tamu atau non-anggota hanya boleh mengakses etalase publik jika feature flag & `isPublic === true`.
  const publicShowcaseEnabled = await isPlatformFeatureEnabled("public_workspace_showcase");
  if (!publicShowcaseEnabled) {
    notFound();
  }
  const publicPreview = await getPublicWorkspacePreview(slug);
  if (!publicPreview) {
    notFound();
  }

  return (
    <div className="min-h-screen flex flex-col bg-background overflow-x-clip">
      <header className="sticky top-0 z-40 w-full border-b bg-background/95 backdrop-blur">
        <div className="flex h-14 items-center justify-between px-4 sm:px-6 max-w-5xl mx-auto">
          <Link href="/" className="flex items-center gap-2.5">
            <Image
              src="/icon-192.png"
              alt="Logo Orbit"
              width={32}
              height={32}
              unoptimized
              className="h-8 w-8 rounded-full object-contain"
            />
            <span className="font-semibold text-sm">{siteConfig.name}</span>
          </Link>

          <div className="flex items-center gap-2">
            <ThemeToggle />
            {session.user ? (
              <Link
                href="/app"
                className={buttonVariants({
                  variant: "outline",
                  size: "sm",
                  className: "h-8 text-xs",
                })}
              >
                Area Pribadi (/app)
              </Link>
            ) : (
              <Link
                href="/login"
                className={buttonVariants({ size: "sm", className: "h-8 text-xs" })}
              >
                Masuk
              </Link>
            )}
          </div>
        </div>
      </header>
      <main className="flex-1 max-w-5xl w-full mx-auto p-4 sm:p-6 lg:p-8 min-w-0">
        {children}
      </main>
      <footer className="border-t py-3 text-center text-[11px] text-muted-foreground bg-muted/10">
        {siteConfig.footerText}
      </footer>
    </div>
  );
}
