"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { WorkspaceRole, WorkspaceType } from "@prisma/client";
import { getWorkspaceTypeLabels } from "@/lib/workspace-labels";
import { getWorkspaceManageTabs, getWorkspaceNavItems } from "@/lib/workspace-modules";
import { cn } from "@/lib/utils";
import { Archive } from "lucide-react";

interface WorkspaceMobileTabsProps {
  slug: string;
  type: WorkspaceType;
  role: WorkspaceRole;
  workspaceName: string;
  enabledModules?: unknown;
  isArchived?: boolean;
}

export function WorkspaceMobileTabs({
  slug,
  type,
  role,
  workspaceName,
  enabledModules,
  isArchived = false,
}: WorkspaceMobileTabsProps) {
  const pathname = usePathname();
  const labels = getWorkspaceTypeLabels(type);
  const items = getWorkspaceNavItems({ slug, type, role, enabledModules });

  return (
    <div className="md:hidden mb-4 space-y-2 border-b border-border/70 pb-3">
      <div className="flex items-center justify-between gap-2 min-w-0">
        <span className="text-xs font-semibold text-foreground truncate">{workspaceName}</span>
        <span
          className={cn(
            "shrink-0 inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-medium",
            isArchived
              ? "border-amber-300 text-amber-700 dark:border-amber-800 dark:text-amber-300"
              : "border-border text-muted-foreground"
          )}
        >
          {isArchived && <Archive className="h-3 w-3" />}
          {isArchived ? "Arsip" : labels.typeLabel}
        </span>
      </div>

      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 -mx-1 px-1">
        {items.map((item) => {
          const isActive =
            item.key === "settings"
              ? pathname.startsWith(`/w/${slug}/manage`)
              : item.exact
                ? pathname === item.href
                : pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "shrink-0 inline-flex items-center h-8 px-3 rounded-lg text-xs font-medium transition-colors border",
                isActive
                  ? "bg-foreground text-background border-foreground"
                  : "bg-card text-muted-foreground border-border/80 hover:text-foreground hover:bg-muted/60"
              )}
            >
              {item.label}
            </Link>
          );
        })}
      </div>
    </div>
  );
}

export function WorkspaceManageTabs({ slug }: { slug: string }) {
  const pathname = usePathname();
  const tabs = getWorkspaceManageTabs(slug);

  return (
    <div className="mb-5 border-b border-border/70 overflow-x-auto">
      <nav aria-label="Pengaturan ruang" className="flex items-center gap-1 -mb-px min-w-max">
        {tabs.map((tab) => {
          const isActive = pathname === tab.href || pathname.startsWith(`${tab.href}/`);
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={cn(
                "inline-flex items-center h-9 px-3 text-xs font-medium border-b-2 transition-colors whitespace-nowrap",
                isActive
                  ? "border-foreground text-foreground font-semibold"
                  : "border-transparent text-muted-foreground hover:text-foreground hover:border-border"
              )}
            >
              {tab.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
