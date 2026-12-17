"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CurrentUserSession } from "@/lib/auth/session";
import { cn } from "@/lib/utils";
import {
  BarChart2,
  BookA,
  LayoutDashboard,
  ListTodo,
  Timer,
} from "lucide-react";
import type { ActiveWorkspaceHeaderMeta } from "./WorkspaceSwitcher";

interface MobileBottomNavProps {
  session: CurrentUserSession;
  activeWorkspace?: ActiveWorkspaceHeaderMeta | null;
}

export function MobileBottomNav({ session, activeWorkspace }: MobileBottomNavProps) {
  const pathname = usePathname();
  if (!session.user || !session.profile) return null;

  const wsBase = activeWorkspace ? `/w/${activeWorkspace.slug}` : null;

  const items = wsBase
    ? [
        { href: wsBase, label: "Ruang", icon: LayoutDashboard, exact: true },
        { href: `${wsBase}/tasks`, label: "Tugas", icon: ListTodo },
        { href: "/app/focus", label: "Fokus", icon: Timer },
        { href: `${wsBase}/knowledge`, label: "Catatan", icon: BookA },
        { href: "/app/analytics", label: "Analitik", icon: BarChart2 },
      ]
    : [
        { href: "/app", label: "Beranda", icon: LayoutDashboard, exact: true },
        { href: "/app/tasks", label: "Tugas", icon: ListTodo },
        { href: "/app/focus", label: "Fokus", icon: Timer },
        { href: "/app/knowledge", label: "Catatan", icon: BookA },
        { href: "/app/analytics", label: "Analitik", icon: BarChart2 },
      ];

  return (
    <nav
      aria-label="Navigasi cepat mobile"
      className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-border/80 bg-card/92 backdrop-blur-md pb-[env(safe-area-inset-bottom)] shadow-lg"
    >
      <div className="grid grid-cols-5 h-14 px-1">
        {items.map((item) => {
          const Icon = item.icon;
          const isActive = item.exact
            ? pathname === item.href
            : pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex flex-col items-center justify-center gap-0.5 rounded-lg text-[10px] font-medium transition-colors",
                isActive
                  ? "text-primary font-semibold"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <span
                className={cn(
                  "flex h-7 w-10 items-center justify-center rounded-full transition-colors",
                  isActive ? "bg-primary/12 text-primary" : ""
                )}
              >
                <Icon className="h-4 w-4" />
              </span>
              <span className="truncate leading-none">{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
