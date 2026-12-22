import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { Archive } from "lucide-react";
import { WorkspaceRole } from "@prisma/client";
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
import { WorkspaceMobileTabs } from "@/components/workspace/WorkspaceSubnav";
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
    const isArchived = Boolean(ctx.workspace.archivedAt);
    return (
      <AppShell
        session={session}
        activeWorkspace={{
          id: ctx.workspace.id,
          name: ctx.workspace.name,
          slug: ctx.workspace.slug,
          type: ctx.workspace.type,
          role: ctx.role,
          enabledModules: ctx.workspace.enabledModules,
          archivedAt: ctx.workspace.archivedAt ? ctx.workspace.archivedAt.toISOString() : null,
        }}
      >
        <WorkspaceMobileTabs
          slug={ctx.workspace.slug}
          type={ctx.workspace.type}
          role={ctx.role}
          workspaceName={ctx.workspace.name}
          enabledModules={ctx.workspace.enabledModules}
          isArchived={isArchived}
        />
        {isArchived && (
          <div className="mb-5 rounded-xl border border-amber-300/60 bg-amber-50/60 dark:border-amber-900/60 dark:bg-amber-950/25 px-4 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-amber-900 dark:text-amber-200 min-w-0">
              <Archive className="h-3.5 w-3.5 shrink-0" />
              <span>
                <strong>Mode Arsip (Baca-Saja):</strong> Ruang ini telah berlalu. Seluruh mata
                kuliah, materi, dan catatan tetap dapat dibuka kembali kapan saja.
              </span>
            </div>
            {ctx.role === WorkspaceRole.OWNER && (
              <Link
                href={`/w/${ctx.workspace.slug}/manage/settings`}
                className="shrink-0 font-semibold text-amber-900 dark:text-amber-200 underline underline-offset-4 hover:opacity-80"
              >
                Kelola Status
              </Link>
            )}
          </div>
        )}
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
