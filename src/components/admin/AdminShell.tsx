"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { PlatformRole } from "@prisma/client";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Building2,
  FileText,
  Flag,
  LayoutDashboard,
  Menu,
  Paintbrush,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import {
  hasPlatformPermission,
  PLATFORM_ROLE_META,
  type PlatformPermission,
} from "@/lib/platform/permissions";
import type { PlatformMfaStatus } from "@/lib/platform/auth";
import { cn } from "@/lib/utils";

interface AdminShellProps {
  children: React.ReactNode;
  user: {
    id: string;
    name: string | null;
    email: string;
    platformRole: PlatformRole;
  };
  mfa: PlatformMfaStatus;
  maintenanceMode: boolean;
}

interface AdminNavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  permission: PlatformPermission;
  exact?: boolean;
}

const ADMIN_NAV_ITEMS: AdminNavItem[] = [
  {
    href: "/admin",
    label: "Ringkasan Platform",
    icon: LayoutDashboard,
    permission: "platform.overview.read",
    exact: true,
  },
  {
    href: "/admin/users",
    label: "Pengguna & Peran",
    icon: Users,
    permission: "platform.users.read",
  },
  {
    href: "/admin/workspaces",
    label: "Ruang & Komunitas",
    icon: Building2,
    permission: "platform.workspaces.read",
  },
  {
    href: "/admin/reports",
    label: "Antrean Moderasi",
    icon: Flag,
    permission: "platform.reports.review",
  },
  {
    href: "/admin/features",
    label: "Feature Flags & Kuota",
    icon: Sliders,
    permission: "platform.flags.write",
  },
  {
    href: "/admin/builder",
    label: "Website Builder",
    icon: Paintbrush,
    permission: "platform.site.edit_draft",
  },
  {
    href: "/admin/cms",
    label: "CMS Halaman Global",
    icon: FileText,
    permission: "platform.cms.edit",
  },
  {
    href: "/admin/system-logs",
    label: "Audit & Log Sistem",
    icon: Activity,
    permission: "platform.audit.read",
  },
];

function AdminSidebarLinks({
  role,
  pathname,
}: {
  role: PlatformRole;
  pathname: string;
}) {
  const allowedItems = ADMIN_NAV_ITEMS.filter((item) =>
    hasPlatformPermission(role, item.permission)
  );

  return (
    <nav className="space-y-1">
      <div className="px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
        Platform Control Center
      </div>
      {allowedItems.map((item) => {
        const Icon = item.icon;
        const active = item.exact
          ? pathname === item.href
          : pathname === item.href || pathname.startsWith(`${item.href}/`);

        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors",
              active
                ? "bg-foreground text-background"
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
            )}
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span className="truncate">{item.label}</span>
          </Link>
        );
      })}

      <div className="pt-4 mt-4 border-t space-y-1">
        <Link
          href="/app"
          className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" />
          <span>Kembali ke Area Pribadi (/app)</span>
        </Link>
      </div>
    </nav>
  );
}

export function AdminShell({
  children,
  user,
  mfa,
  maintenanceMode,
}: AdminShellProps) {
  const pathname = usePathname();
  const roleMeta = PLATFORM_ROLE_META[user.platformRole];
  const needsMfaWarning = mfa.currentLevel !== "aal2";

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur">
        <div className="flex h-14 items-center justify-between gap-3 px-4 sm:px-6 max-w-7xl mx-auto">
          <div className="flex items-center gap-2.5 min-w-0">
            <Sheet>
              <SheetTrigger
                render={
                  <Button variant="ghost" size="icon" className="md:hidden h-9 w-9">
                    <Menu className="h-5 w-5" />
                    <span className="sr-only">Menu Pengelola</span>
                  </Button>
                }
              />
              <SheetContent side="left" className="w-72 p-4">
                <div className="pb-3 mb-3 border-b">
                  <p className="text-sm font-bold">Orbit Control Center</p>
                  <p className="text-[11px] text-muted-foreground">
                    Mode Pengelola Platform
                  </p>
                </div>
                <AdminSidebarLinks role={user.platformRole} pathname={pathname} />
              </SheetContent>
            </Sheet>

            <Link href="/admin" className="flex items-center gap-2 min-w-0">
              <div className="h-8 w-8 rounded-lg bg-purple-600/15 border border-purple-500/30 flex items-center justify-center shrink-0">
                <ShieldAlert className="h-4 w-4 text-purple-600 dark:text-purple-400" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold tracking-tight truncate">
                    Orbit Control Center
                  </span>
                  <Badge
                    variant="outline"
                    className={cn("text-[10px] font-semibold uppercase hidden sm:inline-flex", roleMeta.badgeClass)}
                  >
                    {roleMeta.label}
                  </Badge>
                </div>
                <p className="text-[11px] text-muted-foreground hidden sm:block">
                  Mode Pengelola Platform — Setiap aksi tercatat di Audit Log
                </p>
              </div>
            </Link>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {maintenanceMode && (
              <Badge variant="destructive" className="text-[10px] gap-1">
                <AlertTriangle className="h-3 w-3" />
                Maintenance Aktif
              </Badge>
            )}
            <ThemeToggle />
            <Link href="/app">
              <Button variant="outline" size="sm" className="h-8 text-xs gap-1.5">
                <ArrowLeft className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Keluar Mode Admin</span>
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <div className="flex-1 flex max-w-7xl w-full mx-auto">
        <aside className="hidden md:block w-64 shrink-0 border-r px-3 py-5">
          <div className="sticky top-20 space-y-4">
            <AdminSidebarLinks role={user.platformRole} pathname={pathname} />
            <div className="rounded-xl border bg-muted/30 p-3 space-y-1.5 text-[11px]">
              <div className="font-semibold text-foreground flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                Operator Aktif
              </div>
              <p className="text-muted-foreground truncate">{user.name || "Pengelola"}</p>
              <p className="text-muted-foreground truncate font-mono text-[10px]">{user.email}</p>
            </div>
          </div>
        </aside>

        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 space-y-6">
          {needsMfaWarning && (
            <div className="rounded-xl border border-amber-300/70 bg-amber-50/70 dark:border-amber-900/70 dark:bg-amber-950/30 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-start gap-2.5 text-amber-950 dark:text-amber-100">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                <div>
                  <span className="font-semibold">Peringatan Keamanan Sesi (AAL1): </span>
                  {mfa.hasTotpFactor
                    ? "Akun Anda sudah memiliki TOTP terdaftar, namun sesi saat ini belum terverifikasi AAL2."
                    : "Disarankan mengaktifkan MFA TOTP untuk akun pengelola platform guna mencegah eskalasi sesi."}
                </div>
              </div>
              <Badge variant="outline" className="text-[10px] font-mono">
                MFA: {mfa.currentLevel ?? "aal1"}
              </Badge>
            </div>
          )}

          {children}
        </main>
      </div>
    </div>
  );
}
