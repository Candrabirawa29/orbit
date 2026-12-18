"use client";

import React from "react";
import { ChevronLeft, ChevronRight, MoreHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { buildPaginationTokens } from "@/lib/pagination";

interface PaginationBarProps {
  page: number;
  totalPages: number;
  totalItems?: number;
  pageSize?: number;
  itemLabel?: string;
  disabled?: boolean;
  onPageChange: (nextPage: number) => void;
  className?: string;
}

export function PaginationBar({
  page,
  totalPages,
  totalItems,
  pageSize,
  itemLabel = "item",
  disabled = false,
  onPageChange,
  className = "",
}: PaginationBarProps) {
  if (totalPages <= 1) return null;

  const tokens = buildPaginationTokens(page, totalPages);
  const startItem =
    totalItems !== undefined && totalItems > 0 && pageSize
      ? (page - 1) * pageSize + 1
      : null;
  const endItem =
    totalItems !== undefined && totalItems > 0 && pageSize
      ? Math.min(page * pageSize, totalItems)
      : null;

  const goTo = (nextPage: number) => {
    const clamped = Math.min(Math.max(1, nextPage), totalPages);
    if (clamped !== page && !disabled) {
      onPageChange(clamped);
    }
  };

  return (
    <nav
      aria-label="Navigasi halaman"
      className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-border/70 pt-4 text-xs text-muted-foreground ${className}`}
    >
      <div className="font-mono tabular-nums">
        {startItem !== null && endItem !== null && totalItems !== undefined ? (
          <span>
            Menampilkan{" "}
            <strong className="text-foreground">
              {startItem}–{endItem}
            </strong>{" "}
            dari <strong className="text-foreground">{totalItems}</strong> {itemLabel}
          </span>
        ) : (
          <span>
            Halaman <strong className="text-foreground">{page}</strong> dari{" "}
            <strong className="text-foreground">{totalPages}</strong>
            {totalItems !== undefined ? (
              <>
                {" "}
                · <strong className="text-foreground">{totalItems}</strong> {itemLabel}
              </>
            ) : null}
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={page <= 1 || disabled}
          onClick={() => goTo(page - 1)}
          aria-label="Halaman sebelumnya"
          className="h-8 px-2.5 gap-1 text-xs cursor-pointer"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Sebelumnya</span>
        </Button>

        <div className="flex items-center gap-1">
          {tokens.map((token) =>
            typeof token === "number" ? (
              <Button
                key={token}
                type="button"
                variant={token === page ? "default" : "outline"}
                size="sm"
                disabled={disabled}
                aria-current={token === page ? "page" : undefined}
                aria-label={`Halaman ${token}`}
                onClick={() => goTo(token)}
                className="h-8 min-w-8 px-2 font-mono text-xs tabular-nums cursor-pointer"
              >
                {token}
              </Button>
            ) : (
              <span
                key={token}
                aria-hidden="true"
                className="flex h-8 w-6 items-center justify-center text-muted-foreground"
              >
                <MoreHorizontal className="h-3.5 w-3.5" />
              </span>
            )
          )}
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={page >= totalPages || disabled}
          onClick={() => goTo(page + 1)}
          aria-label="Halaman berikutnya"
          className="h-8 px-2.5 gap-1 text-xs cursor-pointer"
        >
          <span className="hidden sm:inline">Berikutnya</span>
          <ChevronRight className="h-3.5 w-3.5" />
        </Button>
      </div>
    </nav>
  );
}
