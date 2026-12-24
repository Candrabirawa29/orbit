"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CurrentUserSession } from "@/lib/auth/session";
import { getWorkspaceTypeLabels } from "@/lib/workspace-labels";
import {
  getWorkspaceNavItems,
  splitActiveAndArchivedWorkspaces,
  type WorkspaceNavItemKey,
} from "@/lib/workspace-modules";
import { cn } from "@/lib/utils";
import {
  Archive,
  BarChart2,
  BookA,
  BookOpen,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  LayoutDashboard,
  Layers,
  ListTodo,
  Megaphone,
  MessageSquare,
  Settings,
  Timer,
  Wind,
} from "lucide-react";
import { CreateWorkspaceDialog } from "./CreateWorkspaceDialog";
import { JoinWorkspaceByCodeDialog } from "./JoinWorkspaceByCodeDialog";
import type { ActiveWorkspaceHeaderMeta } from "./WorkspaceSwitcher";

interface SidebarNavProps {
  session: CurrentUserSession;
  activeWorkspace?: ActiveWorkspaceHeaderMeta | null;
  isMobile?: boolean;
}

const WORKSPACE_NAV_ICONS: Record<
  WorkspaceNavItemKey,
  React.ComponentType<{ className?: string }>
> = {
  home: LayoutDashboard,
  materials: BookOpen,
  tasks: CheckSquare,
  announcements: Megaphone,
  knowledge: BookA,
  routines: Layers,
  settings: Settings,
};

export function SidebarNav({
  session,
  activeWorkspace,
  isMobile = false,
}: SidebarNavProps) {
  const pathname = usePathname();
  const isAuthenticated = Boolean(session.user && session.profile);
  const [showArchived, setShowArchived] = React.useState(false);

  const primaryLinks = [
    { href: "/app", label: "Beranda", icon: LayoutDashboard, exact: true },
    { href: "/app/tasks", label: "Tugas Saya", icon: ListTodo },
    { href: "/app/materials", label: "Jadwal & Materi", icon: BookOpen },
    { href: "/app/knowledge", label: "Ruang Pengetahuan", icon: BookA },
  ];

  const focusLinks = [
    { href: "/app/focus", label: "Ruang Fokus", icon: Timer },
    { href: "/app/breathing", label: "Box Breathing", icon: Wind },
    { href: "/app/routines", label: "Life Systems", icon: Layers },
    { href: "/app/coach", label: "AI Study Coach", icon: MessageSquare },
    { href: "/app/analytics", label: "Analitik Belajar", icon: BarChart2 },
  ];

  const renderLink = (item: {
    href: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    exact?: boolean;
    forceActive?: boolean;
    compact?: boolean;
  }) => {
    const Icon = item.icon;
    const isActive =
      item.forceActive ??
      (item.exact
        ? pathname === item.href
        : pathname === item.href || pathname.startsWith(`${item.href}/`));

    return (
      <Link
        key={item.href}
        href={item.href}
        className={cn(
          "group flex items-center gap-2.5 rounded-lg font-medium transition-colors",
          item.compact ? "px-2.5 py-1.5 text-[11.5px]" : "px-3 py-2",
          isActive
            ? "bg-sidebar-primary text-sidebar-primary-foreground font-semibold shadow-2xs"
            : "text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
        )}
      >
        <Icon
          className={cn(
            "shrink-0 transition-colors",
            item.compact ? "h-3.5 w-3.5" : "h-4 w-4",
            isActive
              ? "text-sidebar-primary-foreground"
              : "text-muted-foreground group-hover:text-sidebar-accent-foreground"
          )}
        />
        <span className="truncate">{item.label}</span>
      </Link>
    );
  };

  if (!isAuthenticated) {
    return (
      <nav className={cn("space-y-4 sticky text-xs", isMobile ? "px-1" : "py-4")}>
        <div className="space-y-1">
          <div className="px-3 py-1 font-semibold text-[11px] text-muted-foreground uppercase tracking-wider">
            Orbit Platform
          </div>
          {renderLink({ href: "/", label: "Beranda Orbit", icon: LayoutDashboard, exact: true })}
          {renderLink({ href: "/login", label: "Masuk Akun", icon: Settings, exact: true })}
        </div>
      </nav>
    );
  }

  const { active: activeWorkspaces, archived: archivedWorkspaces } =
    splitActiveAndArchivedWorkspaces(session.workspaces || []);
  const isViewingArchived = Boolean(
    activeWorkspace && archivedWorkspaces.some((ws) => ws.id === activeWorkspace.id)
  );
  const archivedExpanded = showArchived || isViewingArchived;

  const renderWorkspaceEntry = (
    ws: (typeof activeWorkspaces)[number],
    archived = false
  ) => {
    const isSelected = activeWorkspace?.id === ws.id;
    const typeLabels = getWorkspaceTypeLabels(ws.type);
    const navItems = isSelected
      ? getWorkspaceNavItems({
          slug: ws.slug,
          type: ws.type,
          role: ws.role,
          enabledModules: ws.enabledModules,
        })
      : [];

    return (
      <div key={ws.id} className="space-y-0.5">
        <Link
          href={archived ? `/w/${ws.slug}/materials` : `/w/${ws.slug}`}
          className={cn(
            "group flex items-center gap-1.5 px-2 py-1.5 rounded-lg transition-colors",
            isSelected
              ? "bg-sidebar-accent text-sidebar-accent-foreground font-semibold"
              : "text-muted-foreground hover:bg-sidebar-accent/70 hover:text-sidebar-accent-foreground"
          )}
          title={`${ws.name} (${typeLabels.typeLabel}${archived ? " · Arsip" : ""})`}
        >
          {isSelected ? (
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-foreground/80" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground/70" />
          )}
          {archived && <Archive className="h-3 w-3 shrink-0 text-amber-600 dark:text-amber-400" />}
          <span className="truncate flex-1 text-xs">{ws.name}</span>
          <span
            className={cn(
              "text-[9px] font-medium px-1.5 py-0.5 rounded-md border shrink-0 leading-none",
              archived
                ? "border-amber-300/70 text-amber-700 dark:border-amber-800 dark:text-amber-300"
                : "border-sidebar-border text-muted-foreground"
            )}
          >
            {archived
              ? "Arsip"
              : ws.type === "CLASS"
                ? "Kelas"
                : ws.type === "STUDY_GROUP"
                  ? "Kelompok"
                  : ws.type === "DORM"
                    ? "Asrama"
                    : ws.type === "COMMUNITY"
                      ? "Komunitas"
                      : "Umum"}
          </span>
        </Link>

        {isSelected && navItems.length > 0 && (
          <div className="ml-3.5 pl-2.5 border-l border-sidebar-border/90 space-y-0.5 py-0.5">
            {navItems.map((item) => {
              const Icon = WORKSPACE_NAV_ICONS[item.key];
              const forceActive =
                item.key === "settings"
                  ? pathname.startsWith(`/w/${ws.slug}/manage`)
                  : undefined;
              return renderLink({
                href: item.href,
                label: item.label,
                icon: Icon,
                exact: item.exact,
                forceActive,
                compact: true,
              });
            })}
          </div>
        )}
      </div>
    );
  };

  return (
    <nav className={cn("space-y-5 sticky text-xs", isMobile ? "px-1" : "py-4")}>
      <div className="space-y-0.5">
        <div className="px-3 py-1 font-semibold text-[11px] text-muted-foreground uppercase tracking-wider">
          Pribadi
        </div>
        {primaryLinks.map(renderLink)}
      </div>

      <div className="space-y-0.5">
        <div className="px-3 py-1 font-semibold text-[11px] text-muted-foreground uppercase tracking-wider">
          Fokus &amp; Ritme
        </div>
        {focusLinks.map(renderLink)}
      </div>

      <div className="space-y-1.5 pt-2 border-t border-sidebar-border/70">
        <div className="flex items-center justify-between pl-3 pr-1 py-0.5">
          <Link
            href="/app/workspaces"
            className="font-semibold text-[11px] text-muted-foreground uppercase tracking-wider hover:text-foreground transition-colors"
          >
            Ruang Saya
          </Link>
          <div className="flex items-center gap-0.5">
            <JoinWorkspaceByCodeDialog
              triggerLabel=""
              triggerSize="icon"
              triggerVariant="ghost"
              triggerTitle="Gabung via Kode"
              triggerClassName="h-6 w-6 text-muted-foreground hover:text-foreground"
            />
            <CreateWorkspaceDialog
              triggerLabel=""
              triggerSize="icon"
              triggerVariant="ghost"
              triggerTitle="Buat Ruang Baru"
              triggerClassName="h-6 w-6 text-muted-foreground hover:text-foreground"
            />
          </div>
        </div>

        {activeWorkspaces.length === 0 ? (
          <div className="px-3 py-1.5 space-y-1">
            <p className="text-[11px] text-muted-foreground">Belum ada ruang aktif.</p>
            <Link
              href="/app/workspaces"
              className="inline-block text-[11px] font-medium text-foreground underline underline-offset-4 hover:opacity-80"
            >
              Kelola ruang kolaborasi
            </Link>
          </div>
        ) : (
          <div className="space-y-0.5 px-1">
            {activeWorkspaces.map((ws) => renderWorkspaceEntry(ws, false))}
          </div>
        )}

        {archivedWorkspaces.length > 0 && (
          <div className="pt-1.5 px-1 space-y-0.5">
            <button
              type="button"
              onClick={() => setShowArchived((prev) => !prev)}
              className="w-full flex items-center gap-1.5 px-2 py-1 rounded-md text-[11px] font-medium text-muted-foreground hover:text-foreground hover:bg-sidebar-accent/50 transition-colors cursor-pointer"
            >
              {archivedExpanded ? (
                <ChevronDown className="h-3 w-3 shrink-0" />
              ) : (
                <ChevronRight className="h-3 w-3 shrink-0" />
              )}
              <Archive className="h-3 w-3 shrink-0" />
              <span className="truncate">Arsip Ruang ({archivedWorkspaces.length})</span>
            </button>
            {archivedExpanded && (
              <div className="space-y-0.5 pl-1">
                {archivedWorkspaces.map((ws) => renderWorkspaceEntry(ws, true))}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="pt-3 border-t border-sidebar-border/60 px-3 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[10px] text-muted-foreground/75">
        <Link href="/privacy" className="hover:text-foreground transition-colors">
          Privasi
        </Link>
        <span aria-hidden="true">·</span>
        <Link href="/terms" className="hover:text-foreground transition-colors">
          Ketentuan
        </Link>
        <span aria-hidden="true">·</span>
        <Link href="/research" className="hover:text-foreground transition-colors">
          Riset
        </Link>
      </div>
    </nav>
  );
}

export function Sidebar({
  session,
  activeWorkspace,
  collapsed = false,
}: {
  session: CurrentUserSession;
  activeWorkspace?: ActiveWorkspaceHeaderMeta | null;
  collapsed?: boolean;
}) {
  return (
    <aside
      aria-hidden={collapsed || undefined}
      className={cn(
        "hidden md:flex fixed left-0 top-[calc(3.5rem+env(safe-area-inset-top))] bottom-0 z-40 w-64 flex-col border-r border-sidebar-border bg-sidebar pt-4 pr-3 pb-[calc(1rem+env(safe-area-inset-bottom))] pl-[calc(0.75rem+env(safe-area-inset-left))] overflow-y-auto transition-transform duration-200 ease-out",
        collapsed ? "-translate-x-full pointer-events-none" : "translate-x-0"
      )}
    >
      <SidebarNav session={session} activeWorkspace={activeWorkspace} />
    </aside>
  );
}
