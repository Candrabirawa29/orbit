import { CurrentUserSession } from "@/lib/auth/session";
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
        <div className="flex-1 w-full">
          <Sidebar session={session} activeWorkspace={activeWorkspace} />
          <main className="md:pl-64 min-w-0">
            <div className="mx-auto w-full max-w-6xl px-4 py-5 sm:px-6 sm:py-6 lg:px-8 lg:py-7 pb-[calc(5rem+env(safe-area-inset-bottom))] md:pb-10">
              {children}
            </div>
          </main>
        </div>
        <MiniFocusFloatingWidget />
        <PictureInPicturePortal />
        <MobileBottomNav session={session} activeWorkspace={activeWorkspace} />
      </div>
    </FocusTimerProvider>
  );
}
