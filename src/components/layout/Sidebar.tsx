"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CurrentUserSession } from "@/lib/auth/session";
import { getWorkspaceTypeLabels } from "@/lib/workspace-labels";
import { isPlatformStaffRole } from "@/lib/platform/permissions";
import { WorkspaceRole } from "@prisma/client";
import { cn } from "@/lib/utils";
import {
  Activity,
  BarChart2,
  BookA,
  BookOpen,
  CheckSquare,
  LayoutDashboard,
  Layers,
  ListTodo,
  Megaphone,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Timer,
  Users,
  Wind,
} from "lucide-react";
import { ActiveWorkspaceHeaderMeta, WorkspaceSwitcher } from "./WorkspaceSwitcher";

interface SidebarNavProps {
  session: CurrentUserSession;
  activeWorkspace?: ActiveWorkspaceHeaderMeta | null;
  isMobile?: boolean;
}

export function SidebarNav({
  session,
  activeWorkspace,
  isMobile = false,
}: SidebarNavProps) {
  const pathname = usePathname();
  const isAuthenticated = Boolean(session.user && session.profile);

  const personalLinks = [
    { href: "/app", label: "Beranda Pribadi", icon: LayoutDashboard, exact: true, accent: "text-primary" },
    { href: "/app/tasks", label: "Tugas Saya", icon: ListTodo, accent: "text-amber-600 dark:text-amber-400" },
    { href: "/app/focus", label: "Ruang Fokus", icon: Timer, accent: "text-indigo-600 dark:text-indigo-400" },
    { href: "/app/breathing", label: "Box Breathing", icon: Wind, accent: "text-sky-600 dark:text-sky-400" },
    { href: "/app/routines", label: "Life Systems", icon: Layers, accent: "text-orange-600 dark:text-orange-400" },
    { href: "/app/analytics", label: "Analitik & AI Coach", icon: BarChart2, accent: "text-violet-600 dark:text-violet-400" },
    { href: "/app/knowledge", label: "Knowledge & Kamus", icon: BookA, accent: "text-emerald-600 dark:text-emerald-400" },
    { href: "/app/settings", label: "Profil & Privasi", icon: Settings, accent: "text-muted-foreground" },
  ];

  const renderLink = (item: {
    href: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    exact?: boolean;
    accent?: string;
  }) => {
    const Icon = item.icon;
    const isActive = item.exact
      ? pathname === item.href
      : pathname === item.href || pathname.startsWith(`${item.href}/`);
    return (
      <Link
        key={item.href}
        href={item.href}
        className={cn(
          "group flex items-center gap-2.5 px-3 py-2 rounded-lg font-medium transition-all",
          isActive
            ? "bg-primary/10 text-primary font-semibold ring-1 ring-primary/15 shadow-2xs dark:bg-primary/15 dark:ring-primary/25"
            : "text-muted-foreground hover:bg-muted/70 hover:text-foreground"
        )}
      >
        <Icon
          className={cn(
            "h-4 w-4 shrink-0 transition-colors",
            isActive ? "text-primary" : item.accent || "text-muted-foreground group-hover:text-foreground"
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

  const wsBase = activeWorkspace ? `/w/${activeWorkspace.slug}` : null;
  const wsLabels = activeWorkspace ? getWorkspaceTypeLabels(activeWorkspace.type) : null;
  const wsRole = activeWorkspace?.role;
  const canManageContent =
    wsRole === WorkspaceRole.OWNER ||
    wsRole === WorkspaceRole.ADMIN ||
    wsRole === WorkspaceRole.PJ;
  const canAdminWorkspace =
    wsRole === WorkspaceRole.OWNER || wsRole === WorkspaceRole.ADMIN;

  const workspaceMemberLinks = wsBase
    ? [
        { href: wsBase, label: "Beranda Ruang", icon: LayoutDashboard, exact: true },
        { href: `${wsBase}/tasks`, label: "Tugas Ruang", icon: CheckSquare },
        {
          href: `${wsBase}/materials`,
          label: wsLabels?.courseLabelPlural || "Topik & Materi",
          icon: BookOpen,
        },
        { href: `${wsBase}/announcements`, label: "Pengumuman", icon: Megaphone },
        { href: `${wsBase}/knowledge`, label: "Knowledge Ruang", icon: BookA },
      ]
    : [];

  const workspaceManageLinks = wsBase
    ? [
        ...(canManageContent
          ? [
              { href: `${wsBase}/manage/tasks`, label: "Kelola Tugas", icon: CheckSquare },
              { href: `${wsBase}/manage/materials`, label: "Kelola Materi", icon: BookOpen },
              {
                href: `${wsBase}/manage/announcements`,
                label: "Kelola Pengumuman",
                icon: Megaphone,
              },
            ]
          : []),
        ...(canAdminWorkspace
          ? [
              { href: `${wsBase}/manage/members`, label: "Anggota & Peran", icon: Users },
              {
                href: `${wsBase}/manage/study-analytics`,
                label: "Analitik Belajar Ruang",
                icon: Activity,
              },
              { href: `${wsBase}/manage/audit`, label: "Log Audit Ruang", icon: ShieldCheck },
              { href: `${wsBase}/manage/settings`, label: "Pengaturan Ruang", icon: Settings },
            ]
          : []),
      ]
    : [];

  return (
    <nav className={cn("space-y-5 sticky text-xs", isMobile ? "px-1" : "py-4")}>
      <WorkspaceSwitcher session={session} activeWorkspace={activeWorkspace} />

      {activeWorkspace && workspaceMemberLinks.length > 0 && (
        <div className="space-y-1">
          <div className="px-3 py-1 font-semibold text-[11px] text-muted-foreground uppercase tracking-wider truncate">
            {activeWorkspace.name}
          </div>
          {workspaceMemberLinks.map(renderLink)}
        </div>
      )}

      {activeWorkspace && workspaceManageLinks.length > 0 && (
        <div className="space-y-1 pt-2 border-t">
          <div className="px-3 py-1 font-semibold text-[11px] text-muted-foreground uppercase tracking-wider">
            Kelola Ruang ({wsRole})
          </div>
          {workspaceManageLinks.map(renderLink)}
        </div>
      )}

      <div className={cn("space-y-1", activeWorkspace ? "pt-2 border-t" : "")}>
        <div className="px-3 py-1 font-semibold text-[11px] text-muted-foreground uppercase tracking-wider">
          Alat Pribadi
        </div>
        {personalLinks.map(renderLink)}
      </div>

      {isPlatformStaffRole(session.profile?.platformRole) && (
        <div className="space-y-1 pt-2 border-t">
          <div className="px-3 py-1 font-semibold text-[11px] text-muted-foreground uppercase tracking-wider">
            Platform Control
          </div>
          {renderLink({ href: "/admin", label: "Control Center", icon: ShieldAlert })}
        </div>
      )}
    </nav>
  );
}

export function Sidebar({
  session,
  activeWorkspace,
}: {
  session: CurrentUserSession;
  activeWorkspace?: ActiveWorkspaceHeaderMeta | null;
}) {
  return (
    <aside className="hidden md:flex fixed left-0 top-[calc(3.5rem+env(safe-area-inset-top))] bottom-0 z-40 w-64 flex-col border-r border-sidebar-border bg-sidebar pt-4 pr-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pl-[calc(1rem+env(safe-area-inset-left))] overflow-y-auto">
      <SidebarNav session={session} activeWorkspace={activeWorkspace} />
    </aside>
  );
}
