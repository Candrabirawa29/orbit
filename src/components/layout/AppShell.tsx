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
        <div className="flex-1 max-w-7xl w-full mx-auto">
          <Sidebar session={session} activeWorkspace={activeWorkspace} />
          <main className="md:ml-64 p-4 sm:p-6 lg:p-8 pb-[calc(5rem+env(safe-area-inset-bottom))] md:pb-8 min-w-0">
            {children}
          </main>
        </div>
        <MiniFocusFloatingWidget />
        <PictureInPicturePortal />
        <MobileBottomNav session={session} activeWorkspace={activeWorkspace} />
      </div>
    </FocusTimerProvider>
  );
}
