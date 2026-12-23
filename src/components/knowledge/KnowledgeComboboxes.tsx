"use client";

import React, { useMemo, useState } from "react";
import {
  BookOpen,
  Check,
  ChevronDown,
  FolderOpen,
  FolderPlus,
  Loader2,
  Plus,
  Tag,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  filterFocusCourses,
  type SearchableCourse,
} from "@/lib/focus/context-search";
import type {
  DocumentFolderDto,
  DocumentTagDto,
} from "@/lib/knowledge/knowledge-queries";

export interface KnowledgeLinkOption {
  id: string;
  label: string;
  subLabel?: string | null;
  badge?: string | null;
}

export function filterNamedItems<T extends { label?: string; name?: string; subLabel?: string | null }>(
  items: T[],
  query: string
): T[] {
  const q = query.trim().toLowerCase();
  if (!q) return items;
  return items.filter((item) => {
    const primary = (item.label ?? item.name ?? "").toLowerCase();
    const secondary = (item.subLabel ?? "").toLowerCase();
    return primary.includes(q) || secondary.includes(q);
  });
}

interface CourseSearchComboboxProps {
  courses: SearchableCourse[];
  value: string;
  onChange: (courseId: string) => void;
  emptyLabel?: string;
  className?: string;
  onRequestCreateTopic?: (prefillName: string) => void;
}

export function CourseSearchCombobox({
  courses,
  value,
  onChange,
  emptyLabel = "Semua Mata Kuliah",
  className = "w-full sm:w-52",
  onRequestCreateTopic,
}: CourseSearchComboboxProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const selected = useMemo(
    () => courses.find((c) => c.id === value) ?? null,
    [courses, value]
  );

  const filtered = useMemo(
    () => filterFocusCourses(courses, query),
    [courses, query]
  );

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setQuery("");
      }}
    >
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant="outline"
            size="sm"
            className={`h-9 justify-between gap-1.5 px-3 text-xs font-normal ${className}`}
          >
            <span className="flex min-w-0 items-center gap-1.5">
              <BookOpen className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              <span className="truncate">
                {selected
                  ? `${selected.code ? `${selected.code} · ` : ""}${selected.name}`
                  : emptyLabel}
              </span>
            </span>
            <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-50" />
          </Button>
        }
      />
      <PopoverContent align="start" className="w-72 overflow-hidden p-0 gap-0">
        <Command shouldFilter={false}>
          <CommandInput
            autoFocus
            value={query}
            onValueChange={setQuery}
            placeholder="Cari mata kuliah, kode, atau topik..."
            className="h-8 text-xs"
          />
          <CommandList className="max-h-64">
            {!query.trim() && (
              <CommandGroup>
                <CommandItem
                  value="__all__"
                  onSelect={() => {
                    onChange("");
                    setOpen(false);
                  }}
                  className="cursor-pointer justify-between text-xs"
                >
                  <span className="truncate">{emptyLabel}</span>
                  {!value && <Check className="h-3.5 w-3.5 text-primary" />}
                </CommandItem>
              </CommandGroup>
            )}

            {filtered.regular.length > 0 && (
              <CommandGroup heading="Mata Kuliah">
                {filtered.regular.map((c) => (
                  <CommandItem
                    key={c.id}
                    value={c.id}
                    onSelect={() => {
                      onChange(c.id);
                      setOpen(false);
                    }}
                    className="cursor-pointer justify-between text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span className="truncate">{c.name}</span>
                      {c.code && (
                        <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                          {c.code}
                        </span>
                      )}
                    </div>
                    {value === c.id && (
                      <Check className="h-3.5 w-3.5 shrink-0 text-primary" />
                    )}
                  </CommandItem>
                ))}
              </CommandGroup>
            )}

            {filtered.extra.length > 0 && (
              <CommandGroup heading="Belajar Mandiri">
                {filtered.extra.map((c) => (
                  <CommandItem
                    key={c.id}
                    value={c.id}
                    onSelect={() => {
                      onChange(c.id);
                      setOpen(false);
                    }}
                    className="cursor-pointer justify-between text-xs"
                  >
                    <span className="truncate">{c.name}</span>
                    {value === c.id && (
                      <Check className="h-3.5 w-3.5 shrink-0 text-primary" />
                    )}
                  </CommandItem>
                ))}
              </CommandGroup>
            )}

            {filtered.totalMatches === 0 && (
              <div className="px-3 py-5 text-center text-xs text-muted-foreground">
                Tidak ada mata kuliah yang cocok dengan &ldquo;{query.trim()}&rdquo;.
              </div>
            )}
          </CommandList>

          {onRequestCreateTopic && (
            <div className="border-t p-1">
              <button
                type="button"
                onClick={() => {
                  const prefill = filtered.totalMatches === 0 ? query.trim() : "";
                  setOpen(false);
                  onRequestCreateTopic(prefill);
                }}
                className="w-full flex items-center gap-1.5 px-2 py-1.5 rounded-md text-xs text-primary font-medium hover:bg-muted transition-colors cursor-pointer text-left"
              >
                <Plus className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">
                  {filtered.totalMatches === 0 && query.trim()
                    ? `Tambah "${query.trim()}"`
                    : "Tambah topik belajar mandiri"}
                </span>
              </button>
            </div>
          )}
        </Command>
      </PopoverContent>
    </Popover>
  );
}

interface FolderSearchComboboxProps {
  folders: DocumentFolderDto[];
  value: string;
  onChange: (folderId: string) => void;
  emptyLabel?: string;
  onCreateFolder?: (name: string) => Promise<DocumentFolderDto | null>;
  className?: string;
}

export function FolderSearchCombobox({
  folders,
  value,
  onChange,
  emptyLabel = "Semua Folder",
  onCreateFolder,
  className = "w-full sm:w-44",
}: FolderSearchComboboxProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);

  const selected = useMemo(
    () => folders.find((f) => f.id === value) ?? null,
    [folders, value]
  );

  const filtered = useMemo(
    () => filterNamedItems(folders, query),
    [folders, query]
  );

  const trimmedQuery = query.trim();
  const exactExists = folders.some(
    (f) => f.name.toLowerCase() === trimmedQuery.toLowerCase()
  );

  const handleQuickCreate = async () => {
    if (!onCreateFolder || !trimmedQuery || creating) return;
    setCreating(true);
    try {
      const created = await onCreateFolder(trimmedQuery);
      if (created) {
        onChange(created.id);
        setOpen(false);
      }
    } finally {
      setCreating(false);
    }
  };

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setQuery("");
      }}
    >
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant="outline"
            size="sm"
            className={`h-9 justify-between gap-1.5 px-3 text-xs font-normal ${className}`}
          >
            <span className="flex min-w-0 items-center gap-1.5">
              <FolderOpen className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              <span className="truncate">
                {selected ? selected.name : emptyLabel}
              </span>
            </span>
            <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-50" />
          </Button>
        }
      />
      <PopoverContent align="start" className="w-64 overflow-hidden p-0 gap-0">
        <Command shouldFilter={false}>
          <CommandInput
            autoFocus
            value={query}
            onValueChange={setQuery}
            placeholder="Cari atau buat folder..."
            className="h-8 text-xs"
          />
          <CommandList className="max-h-60">
            {!trimmedQuery && (
              <CommandGroup>
                <CommandItem
                  value="__all__"
                  onSelect={() => {
                    onChange("");
                    setOpen(false);
                  }}
                  className="cursor-pointer justify-between text-xs"
                >
                  <span className="truncate">{emptyLabel}</span>
                  {!value && <Check className="h-3.5 w-3.5 text-primary" />}
                </CommandItem>
              </CommandGroup>
            )}

            {filtered.length > 0 && (
              <CommandGroup heading="Folder">
                {filtered.map((f) => (
                  <CommandItem
                    key={f.id}
                    value={f.id}
                    onSelect={() => {
                      onChange(f.id);
                      setOpen(false);
                    }}
                    className="cursor-pointer justify-between text-xs"
                  >
                    <span className="truncate">{f.name}</span>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <span className="text-[10px] text-muted-foreground">
                        {f.documentCount}
                      </span>
                      {value === f.id && (
                        <Check className="h-3.5 w-3.5 text-primary" />
                      )}
                    </div>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}

            {filtered.length === 0 && !trimmedQuery && (
              <div className="px-3 py-4 text-center text-xs text-muted-foreground">
                Belum ada folder.
              </div>
            )}

            {onCreateFolder && trimmedQuery && !exactExists && (
              <CommandGroup>
                <CommandItem
                  value={`__create_${trimmedQuery}`}
                  onSelect={() => void handleQuickCreate()}
                  className="cursor-pointer text-xs font-medium text-primary"
                >
                  {creating ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <FolderPlus className="h-3.5 w-3.5" />
                  )}
                  <span className="truncate">
                    Buat folder &ldquo;{trimmedQuery}&rdquo;
                  </span>
                </CommandItem>
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

interface TagSearchComboboxProps {
  tags: DocumentTagDto[];
  value: string;
  onChange: (tagName: string) => void;
  className?: string;
}

export function TagSearchCombobox({
  tags,
  value,
  onChange,
  className = "w-full sm:w-40",
}: TagSearchComboboxProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => filterNamedItems(tags, query), [tags, query]);

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setQuery("");
      }}
    >
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant="outline"
            size="sm"
            className={`h-9 justify-between gap-1.5 px-3 text-xs font-normal ${className}`}
          >
            <span className="flex min-w-0 items-center gap-1.5">
              <Tag className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              <span className="truncate">{value ? `#${value}` : "Semua Tag"}</span>
            </span>
            <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-50" />
          </Button>
        }
      />
      <PopoverContent align="start" className="w-56 overflow-hidden p-0 gap-0">
        <Command shouldFilter={false}>
          <CommandInput
            autoFocus
            value={query}
            onValueChange={setQuery}
            placeholder="Cari tag..."
            className="h-8 text-xs"
          />
          <CommandList className="max-h-56">
            {!query.trim() && (
              <CommandGroup>
                <CommandItem
                  value="__all__"
                  onSelect={() => {
                    onChange("");
                    setOpen(false);
                  }}
                  className="cursor-pointer justify-between text-xs"
                >
                  <span>Semua Tag</span>
                  {!value && <Check className="h-3.5 w-3.5 text-primary" />}
                </CommandItem>
              </CommandGroup>
            )}

            {filtered.length > 0 ? (
              <CommandGroup heading="Tag">
                {filtered.map((t) => (
                  <CommandItem
                    key={t.id}
                    value={t.name}
                    onSelect={() => {
                      onChange(t.name);
                      setOpen(false);
                    }}
                    className="cursor-pointer justify-between text-xs"
                  >
                    <span className="truncate">#{t.name}</span>
                    {value === t.name && (
                      <Check className="h-3.5 w-3.5 text-primary" />
                    )}
                  </CommandItem>
                ))}
              </CommandGroup>
            ) : (
              <div className="px-3 py-4 text-center text-xs text-muted-foreground">
                Tag tidak ditemukan.
              </div>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

interface KnowledgeLinkComboboxProps {
  options: KnowledgeLinkOption[];
  triggerLabel: string;
  searchPlaceholder: string;
  emptyText: string;
  disabled?: boolean;
  onSelect: (id: string) => Promise<void> | void;
}

export function KnowledgeLinkCombobox({
  options,
  triggerLabel,
  searchPlaceholder,
  emptyText,
  disabled = false,
  onSelect,
}: KnowledgeLinkComboboxProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const filtered = useMemo(
    () => filterNamedItems(options, query),
    [options, query]
  );

  const handlePick = async (id: string) => {
    setBusyId(id);
    try {
      await onSelect(id);
      setOpen(false);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setQuery("");
      }}
    >
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disabled || options.length === 0}
            className="h-8 w-full justify-between px-2.5 text-xs font-normal"
          >
            <span className="flex items-center gap-1.5 truncate">
              <Plus className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              <span className="truncate">
                {options.length === 0 ? emptyText : triggerLabel}
              </span>
            </span>
            <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-50" />
          </Button>
        }
      />
      <PopoverContent align="end" className="w-72 overflow-hidden p-0 gap-0">
        <Command shouldFilter={false}>
          <CommandInput
            autoFocus
            value={query}
            onValueChange={setQuery}
            placeholder={searchPlaceholder}
            className="h-8 text-xs"
          />
          <CommandList className="max-h-64">
            {filtered.length > 0 ? (
              <CommandGroup>
                {filtered.map((opt) => (
                  <CommandItem
                    key={opt.id}
                    value={opt.id}
                    onSelect={() => void handlePick(opt.id)}
                    className="cursor-pointer items-start justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium">{opt.label}</div>
                      {opt.subLabel && (
                        <div className="truncate text-[10px] text-muted-foreground">
                          {opt.subLabel}
                        </div>
                      )}
                    </div>
                    {busyId === opt.id ? (
                      <Loader2 className="mt-0.5 h-3.5 w-3.5 shrink-0 animate-spin" />
                    ) : opt.badge ? (
                      <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                        {opt.badge}
                      </span>
                    ) : null}
                  </CommandItem>
                ))}
              </CommandGroup>
            ) : (
              <div className="px-3 py-5 text-center text-xs text-muted-foreground">
                Tidak ada hasil untuk &ldquo;{query.trim()}&rdquo;.
              </div>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
