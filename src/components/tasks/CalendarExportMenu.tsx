"use client";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { CalendarDays, CalendarPlus, CheckSquare } from "lucide-react";

interface CalendarExportMenuProps {
  workspaceId?: string;
}

export function CalendarExportMenu({ workspaceId }: CalendarExportMenuProps) {
  const qs = workspaceId ? `&workspaceId=${encodeURIComponent(workspaceId)}` : "";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            variant="outline"
            className="h-9 text-xs gap-1.5 px-3"
          >
            <CalendarPlus className="h-3.5 w-3.5" />
            <span>Ekspor Kalender</span>
          </Button>
        }
      />
      <DropdownMenuContent align="end" className="w-60 text-xs">
        <DropdownMenuItem
          render={
            <a
              href={`/api/calendar/ics?scope=all${qs}`}
              download
              className="flex items-center gap-2 cursor-pointer"
            >
              <CalendarPlus className="h-3.5 w-3.5 text-muted-foreground" />
              <span>Tugas &amp; Jadwal Kuliah (.ics)</span>
            </a>
          }
        />
        <DropdownMenuItem
          render={
            <a
              href={`/api/calendar/ics?scope=tasks${qs}`}
              download
              className="flex items-center gap-2 cursor-pointer"
            >
              <CheckSquare className="h-3.5 w-3.5 text-muted-foreground" />
              <span>Tenggat Tugas Saja (.ics)</span>
            </a>
          }
        />
        <DropdownMenuItem
          render={
            <a
              href={`/api/calendar/ics?scope=schedules${qs}`}
              download
              className="flex items-center gap-2 cursor-pointer"
            >
              <CalendarDays className="h-3.5 w-3.5 text-muted-foreground" />
              <span>Jadwal Kuliah Saja (.ics)</span>
            </a>
          }
        />
        <DropdownMenuSeparator />
        <div className="px-2 py-1.5 text-[10px] text-muted-foreground leading-relaxed">
          Kompatibel dengan Google, Apple &amp; Outlook Calendar.
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
