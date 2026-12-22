"use client";

import Link from "next/link";
import { CurrentUserSession, WorkspaceSummary } from "@/lib/auth/session";
import { getWorkspaceRoleMeta, getWorkspaceTypeLabels } from "@/lib/workspace-labels";
import { WorkspaceRole, WorkspaceType } from "@prisma/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ChevronsUpDown, Home, FolderKanban, Check } from "lucide-react";
import { CreateWorkspaceDialog } from "./CreateWorkspaceDialog";
import { JoinWorkspaceByCodeDialog } from "./JoinWorkspaceByCodeDialog";

export interface ActiveWorkspaceHeaderMeta {
  id: string;
  name: string;
  slug: string;
  type: WorkspaceType;
  role: WorkspaceRole;
  enabledModules?: unknown;
  archivedAt?: string | null;
}

interface WorkspaceSwitcherProps {
  session: CurrentUserSession;
  activeWorkspace?: ActiveWorkspaceHeaderMeta | null;
}

export function WorkspaceSwitcher({ session, activeWorkspace }: WorkspaceSwitcherProps) {
  const workspaces: WorkspaceSummary[] = session.workspaces || [];

  return (
    <div className="space-y-2 pb-3 border-b">
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              type="button"
              variant="outline"
              className="w-full justify-between h-auto py-2 px-2.5 text-left font-normal bg-muted/20 hover:bg-muted/40"
            >
              <div className="min-w-0 flex-1 pr-1.5">
                <div className="flex items-center gap-1.5">
                  {activeWorkspace ? (
                    <FolderKanban className="h-3.5 w-3.5 text-primary shrink-0" />
                  ) : (
                    <Home className="h-3.5 w-3.5 text-primary shrink-0" />
                  )}
                  <span className="text-xs font-semibold truncate">
                    {activeWorkspace ? activeWorkspace.name : "Area Pribadi"}
                  </span>
                </div>
                <p className="text-[10px] text-muted-foreground truncate mt-0.5 pl-5">
                  {activeWorkspace
                    ? `${getWorkspaceTypeLabels(activeWorkspace.type).typeLabel} • ${activeWorkspace.role}`
                    : `${workspaces.length} ruang tergabung`}
                </p>
              </div>
              <ChevronsUpDown className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
            </Button>
          }
        />
        <DropdownMenuContent align="start" className="w-60 text-xs">
          <DropdownMenuItem
            render={
              <Link href="/app" className="flex items-center justify-between w-full cursor-pointer">
                <span className="flex items-center gap-2 font-medium">
                  <Home className="h-3.5 w-3.5" />
                  Area Pribadi (/app)
                </span>
                {!activeWorkspace && <Check className="h-3.5 w-3.5 text-primary" />}
              </Link>
            }
          />
          <DropdownMenuSeparator />
          <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Ruang Belajar Saya ({workspaces.length})
          </div>
          {workspaces.length === 0 ? (
            <div className="px-2 py-2 text-[11px] text-muted-foreground">
              Anda belum bergabung ke ruang belajar mana pun.
            </div>
          ) : (
            workspaces.map((ws) => {
              const isSelected = activeWorkspace?.id === ws.id;
              const roleMeta = getWorkspaceRoleMeta(ws.role);
              return (
                <DropdownMenuItem
                  key={ws.id}
                  render={
                    <Link
                      href={`/w/${ws.slug}`}
                      className="flex items-center justify-between gap-2 w-full cursor-pointer"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="font-medium truncate text-xs">{ws.name}</div>
                        <div className="text-[10px] text-muted-foreground truncate">
                          /w/{ws.slug}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <Badge
                          variant="outline"
                          className={`text-[9px] h-4 px-1 ${roleMeta.badgeClass}`}
                        >
                          {roleMeta.label}
                        </Badge>
                        {isSelected && <Check className="h-3 w-3 text-primary" />}
                      </div>
                    </Link>
                  }
                />
              );
            })
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <div className="space-y-1.5">
        <CreateWorkspaceDialog
          triggerLabel={workspaces.length === 0 ? "Buat Ruang Pertama" : "Buat Ruang Baru"}
          triggerVariant="outline"
          triggerSize="xs"
          triggerClassName="w-full h-7 text-[11px] gap-1 justify-center"
        />
        <JoinWorkspaceByCodeDialog
          triggerLabel="Gabung via Kode"
          triggerVariant="ghost"
          triggerSize="xs"
          triggerClassName="w-full h-7 text-[11px] gap-1 justify-center text-muted-foreground hover:text-foreground"
        />
      </div>
    </div>
  );
}
