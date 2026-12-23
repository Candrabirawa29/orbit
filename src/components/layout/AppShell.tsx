"use client";

import * as React from "react";
import { CurrentUserSession } from "@/lib/auth/session";
import { cn } from "@/lib/utils";
import { Navbar } from "@/components/layout/Navbar";
import { Sidebar } from "@/components/layout/Sidebar";
import { MobileBottomNav } from "@/components/layout/MobileBottomNav";
import { ActiveWorkspaceHeaderMeta } from "@/components/layout/WorkspaceSwitcher";
import { FocusTimerProvider } from "@/components/focus/FocusTimerContext";
import { MiniFocusFloatingWidget } from "@/components/focus/MiniFocusFloatingWidget";
import { DeferredPipPortal } from "@/components/focus/DeferredPipPortal";
import { GlobalErrorInterceptor } from "@/components/audit/GlobalErrorInterceptor";

const MAIN_SIDEBAR_STORAGE_KEY = "orbit_main_sidebar_collapsed";

interface AppShellProps {
  session: CurrentUserSession;
  activeWorkspace?: ActiveWorkspaceHeaderMeta | null;
  children: React.ReactNode;
}

export function AppShell({ session, activeWorkspace, children }: AppShellProps) {
  const [sidebarCollapsed, setSidebarCollapsed] = React.useState(false);

  React.useEffect(() => {
    try {
      setSidebarCollapsed(window.localStorage.getItem(MAIN_SIDEBAR_STORAGE_KEY) === "1");
    } catch {
      // Abaikan jika localStorage tidak tersedia
    }
  }, []);

  const handleToggleSidebar = React.useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(MAIN_SIDEBAR_STORAGE_KEY, next ? "1" : "0");
      } catch {
        // Abaikan jika localStorage tidak tersedia
      }
      return next;
    });
  }, []);

  return (
    <FocusTimerProvider>
      <GlobalErrorInterceptor />
      <div className="min-h-screen flex flex-col bg-background overflow-x-clip">
        <Navbar
          session={session}
          activeWorkspace={activeWorkspace}
          sidebarCollapsed={sidebarCollapsed}
          onToggleSidebar={handleToggleSidebar}
        />
        <div className="flex-1 w-full">
          <Sidebar
            session={session}
            activeWorkspace={activeWorkspace}
            collapsed={sidebarCollapsed}
          />
          <main
            className={cn(
              "min-w-0 transition-[padding] duration-200 ease-out",
              sidebarCollapsed ? "md:pl-0" : "md:pl-64"
            )}
          >
            <div className="mx-auto w-full max-w-6xl px-4 py-5 sm:px-6 sm:py-6 lg:px-8 lg:py-7 pb-[calc(5rem+env(safe-area-inset-bottom))] md:pb-10">
              {children}
            </div>
          </main>
        </div>
        <MiniFocusFloatingWidget />
        <DeferredPipPortal />
        <MobileBottomNav session={session} activeWorkspace={activeWorkspace} />
      </div>
    </FocusTimerProvider>
  );
}
