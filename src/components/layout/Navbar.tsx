"use client";

import Link from "next/link";
import Image from "next/image";
import { logoutAction } from "@/actions/auth";
import { CurrentUserSession } from "@/lib/auth/session";
import { getWorkspaceRoleMeta } from "@/lib/workspace-labels";
import { isPlatformStaffRole, PLATFORM_ROLE_META } from "@/lib/platform/permissions";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { LogOut, Menu, PanelLeftClose, PanelLeftOpen, Settings, ShieldAlert } from "lucide-react";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { SidebarNav } from "./Sidebar";
import { ThemeToggle } from "./ThemeToggle";
import { OrbitHelpDrawer } from "./OrbitHelpDrawer";
import { ActiveWorkspaceHeaderMeta } from "./WorkspaceSwitcher";

interface NavbarProps {
  session: CurrentUserSession;
  activeWorkspace?: ActiveWorkspaceHeaderMeta | null;
  sidebarCollapsed?: boolean;
  onToggleSidebar?: () => void;
}

export function Navbar({
  session,
  activeWorkspace,
  sidebarCollapsed = false,
  onToggleSidebar,
}: NavbarProps) {
  const badge = activeWorkspace
    ? getWorkspaceRoleMeta(activeWorkspace.role)
    : session.profile && isPlatformStaffRole(session.profile.platformRole)
      ? {
          label: PLATFORM_ROLE_META[session.profile.platformRole].label.toUpperCase(),
          badgeClass: PLATFORM_ROLE_META[session.profile.platformRole].badgeClass,
        }
      : {
          label: "PRIBADI",
          badgeClass:
            "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700",
        };

  return (
    <header className="sticky top-0 z-40 w-full border-b border-border/80 bg-card/85 backdrop-blur-md supports-[backdrop-filter]:bg-card/75 pt-[env(safe-area-inset-top)]">
      <div className="flex h-14 items-center justify-between px-4 sm:px-6 w-full">
        <div className="flex items-center gap-3">
          <Sheet>
            <SheetTrigger
              render={
                <Button variant="ghost" size="icon" className="md:hidden h-9 w-9">
                  <Menu className="h-5 w-5" />
                  <span className="sr-only">Toggle navigasi</span>
                </Button>
              }
            />
            <SheetContent
              side="left"
              className="p-0 w-72 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] overflow-y-auto"
            >
              <div className="p-4 border-b">
                <div className="flex items-center gap-2 font-semibold">
                  <Image
                    src="/icon-192.png"
                    alt="Logo Orbit"
                    width={36}
                    height={36}
                    unoptimized
                    className="h-9 w-9 rounded-full object-contain shrink-0"
                  />
                  <div>
                    <div className="text-sm font-semibold">Orbit</div>
                    <div className="text-xs text-muted-foreground">Produktivitas & Kolaborasi</div>
                  </div>
                </div>
              </div>
              <div className="p-4">
                <SidebarNav session={session} activeWorkspace={activeWorkspace} isMobile />
              </div>
            </SheetContent>
          </Sheet>

          {onToggleSidebar && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onToggleSidebar}
              className="hidden md:inline-flex h-9 w-9 text-muted-foreground hover:text-foreground"
              aria-label={
                sidebarCollapsed ? "Buka sidebar navigasi" : "Sembunyikan sidebar navigasi"
              }
              title={
                sidebarCollapsed ? "Buka sidebar navigasi" : "Sembunyikan sidebar navigasi"
              }
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </Button>
          )}

          <Link
            href={activeWorkspace ? `/w/${activeWorkspace.slug}` : session.user ? "/app" : "/"}
            className="group flex items-center gap-2.5"
          >
            <Image
              src="/icon-192.png"
              alt="Logo Orbit"
              width={40}
              height={40}
              unoptimized
              className="h-10 w-10 rounded-full object-contain shrink-0 transition-transform duration-150 group-hover:scale-105"
            />
            <div className="hidden sm:block">
              <span className="font-semibold text-sm tracking-tight">Orbit</span>
              <span className="text-xs text-muted-foreground ml-2 hidden md:inline border-l pl-2">
                {activeWorkspace ? activeWorkspace.name : "Area Belajar Pribadi"}
              </span>
            </div>
          </Link>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2.5">
          <OrbitHelpDrawer />
          <ThemeToggle />

          {session.user && session.profile ? (
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button variant="ghost" className="h-9 px-2 gap-2 hover:bg-muted/60">
                    <Avatar className="h-7 w-7 text-xs border">
                      <AvatarImage src={session.profile.avatarUrl || undefined} />
                      <AvatarFallback className="text-[11px] font-semibold bg-primary/12 text-primary">
                        {session.profile.name?.slice(0, 2).toUpperCase() || "OB"}
                      </AvatarFallback>
                    </Avatar>
                    <div className="hidden lg:flex flex-col items-start text-left">
                      <span className="text-xs font-medium leading-none">
                        {session.profile.name || session.profile.email.split("@")[0]}
                      </span>
                      <span className="text-[10px] text-muted-foreground mt-0.5">
                        {session.profile.email}
                      </span>
                    </div>
                    <Badge
                      variant="outline"
                      className={`text-[10px] uppercase font-semibold h-4 px-1.5 ${badge.badgeClass}`}
                    >
                      {badge.label}
                    </Badge>
                  </Button>
                }
              />
              <DropdownMenuContent align="end" className="w-56 text-xs">
                <div className="p-2 border-b">
                  <p className="font-semibold truncate text-xs">
                    {session.profile.name || "Pengguna Orbit"}
                  </p>
                  <p className="text-[11px] text-muted-foreground truncate">
                    {session.profile.email}
                  </p>
                </div>
                <DropdownMenuItem
                  render={
                    <Link href="/app/settings" className="cursor-pointer flex items-center gap-2">
                      <Settings className="h-3.5 w-3.5" />
                      Profil, Privasi & Akun
                    </Link>
                  }
                />
                {isPlatformStaffRole(session.profile.platformRole) && (
                  <DropdownMenuItem
                    render={
                      <Link
                        href="/admin"
                        className="cursor-pointer flex items-center gap-2"
                      >
                        <ShieldAlert className="h-3.5 w-3.5 text-purple-600" />
                        Control Center Platform
                      </Link>
                    }
                  />
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  render={
                    <form action={logoutAction} className="w-full">
                      <button
                        type="submit"
                        className="w-full text-left text-red-600 dark:text-red-400 cursor-pointer flex items-center gap-2"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        Keluar (Log Out)
                      </button>
                    </form>
                  }
                />
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                href="/register"
                className={buttonVariants({
                  variant: "outline",
                  size: "sm",
                  className: "h-8 text-xs font-medium",
                })}
              >
                Daftar
              </Link>
              <Link
                href="/login"
                className={buttonVariants({ size: "sm", className: "h-8 text-xs font-medium" })}
              >
                Masuk
              </Link>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
