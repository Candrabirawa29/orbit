import Link from "next/link";
import { CurrentUserSession } from "@/lib/auth/session";
import { siteConfig } from "@/lib/config";
import { Navbar } from "@/components/layout/Navbar";
import { Sidebar } from "@/components/layout/Sidebar";
import { MobileBottomNav } from "@/components/layout/MobileBottomNav";
import { ActiveWorkspaceHeaderMeta } from "@/components/layout/WorkspaceSwitcher";
import { FocusTimerProvider } from "@/components/focus/FocusTimerContext";
import { MiniFocusFloatingWidget } from "@/components/focus/MiniFocusFloatingWidget";
import { PictureInPicturePortal } from "@/components/focus/PictureInPicturePortal";
import { GlobalErrorInterceptor } from "@/components/audit/GlobalErrorInterceptor";

interface AppShellProps {
  session: CurrentUserSession;
  activeWorkspace?: ActiveWorkspaceHeaderMeta | null;
  children: React.ReactNode;
}

export function AppShell({ session, activeWorkspace, children }: AppShellProps) {
  return (
    <FocusTimerProvider>
      <GlobalErrorInterceptor />
      <div className="min-h-screen flex flex-col bg-background overflow-x-clip">
        <Navbar session={session} activeWorkspace={activeWorkspace} />
        <div className="flex-1 max-w-7xl w-full mx-auto">
          <Sidebar session={session} activeWorkspace={activeWorkspace} />
          <main className="md:ml-64 p-4 sm:p-6 lg:p-8 pb-20 md:pb-8 min-w-0">{children}</main>
        </div>
        <MiniFocusFloatingWidget />
        <PictureInPicturePortal />
        <MobileBottomNav session={session} activeWorkspace={activeWorkspace} />
        <footer className="md:ml-64 border-t border-border/70 pt-3 pb-[calc(4.25rem+env(safe-area-inset-bottom))] md:pb-[calc(0.75rem+env(safe-area-inset-bottom))] px-4 text-center text-[11px] text-muted-foreground bg-muted/20 space-y-1">
          <div className="flex flex-wrap items-center justify-center gap-3">
            <Link href="/privacy" className="hover:text-foreground underline underline-offset-2">
              Privasi
            </Link>
            <Link href="/terms" className="hover:text-foreground underline underline-offset-2">
              Etika &amp; Ketentuan
            </Link>
            <Link href="/research" className="hover:text-foreground underline underline-offset-2">
              Landasan Riset
            </Link>
          </div>
          <div>{siteConfig.footerText}</div>
        </footer>
      </div>
    </FocusTimerProvider>
  );
}
