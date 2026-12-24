"use client";

import Link from "next/link";
import { Archive, Layers } from "lucide-react";
import {
  buildMaterialsSwitcherWorkspaces,
  type MaterialsSwitcherWorkspaceInput,
} from "@/lib/courses/materials-hub-logic";
import { cn } from "@/lib/utils";

interface WorkspaceMaterialsScopeBarProps {
  workspaces: readonly MaterialsSwitcherWorkspaceInput[];
  currentWorkspaceId: string;
}

export function WorkspaceMaterialsScopeBar({
  workspaces,
  currentWorkspaceId,
}: WorkspaceMaterialsScopeBarProps) {
  if (workspaces.length === 0) return null;

  const { active, archived } = buildMaterialsSwitcherWorkspaces(workspaces);

  return (
    <div
      role="navigation"
      aria-label="Pindah jadwal dan materi antar ruang"
      className="flex items-center gap-1 overflow-x-auto rounded-xl border border-border/60 bg-muted/40 p-1"
    >
      <Link
        href="/app/materials"
        className="inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-background/70 hover:text-foreground whitespace-nowrap"
      >
        <Layers className="h-3.5 w-3.5 shrink-0" />
        <span>Semua &amp; Pribadi</span>
      </Link>

      {active.length > 0 && (
        <span className="mx-0.5 h-4 w-px shrink-0 bg-border/80" aria-hidden="true" />
      )}

      {active.map((ws) => {
        const isCurrent = ws.id === currentWorkspaceId;
        return (
          <Link
            key={ws.id}
            href={`/w/${ws.slug}/materials`}
            aria-current={isCurrent ? "page" : undefined}
            className={cn(
              "inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs transition-colors whitespace-nowrap",
              isCurrent
                ? "bg-background font-semibold text-foreground shadow-2xs"
                : "font-medium text-muted-foreground hover:bg-background/70 hover:text-foreground"
            )}
          >
            <span className="max-w-[160px] truncate">{ws.name}</span>
          </Link>
        );
      })}

      {archived.length > 0 && (
        <>
          <span className="mx-0.5 h-4 w-px shrink-0 bg-border/80" aria-hidden="true" />
          {archived.map((ws) => {
            const isCurrent = ws.id === currentWorkspaceId;
            return (
              <Link
                key={ws.id}
                href={`/w/${ws.slug}/materials`}
                aria-current={isCurrent ? "page" : undefined}
                className={cn(
                  "inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs transition-colors whitespace-nowrap",
                  isCurrent
                    ? "bg-background font-semibold text-foreground shadow-2xs"
                    : "font-medium text-muted-foreground/80 hover:bg-background/70 hover:text-foreground"
                )}
              >
                <Archive className="h-3 w-3 shrink-0" />
                <span className="max-w-[150px] truncate">{ws.name}</span>
              </Link>
            );
          })}
        </>
      )}
    </div>
  );
}
