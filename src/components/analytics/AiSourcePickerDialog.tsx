"use client";

import * as React from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  BookOpen,
  FileText,
  GraduationCap,
  MessageSquare,
  Search,
  Check,
} from "lucide-react";
import type { AiSelectableSourceCatalog, AiThreadSourceType } from "@/types/analytics";

export interface SelectedAiSource {
  sourceType: AiThreadSourceType;
  materialId?: string | null;
  courseId?: string | null;
  documentId?: string | null;
  label?: string | null;
  subLabel?: string | null;
  hasCachedText?: boolean;
}

interface AiSourcePickerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sources: AiSelectableSourceCatalog;
  currentSource: SelectedAiSource | null;
  onSelect: (source: SelectedAiSource) => void;
}

type SourceTab = "MATERIAL" | "COURSE" | "DOCUMENT";

export function AiSourcePickerDialog({
  open,
  onOpenChange,
  sources,
  currentSource,
  onSelect,
}: AiSourcePickerDialogProps) {
  const [tab, setTab] = React.useState<SourceTab>("MATERIAL");
  const [search, setSearch] = React.useState("");

  React.useEffect(() => {
    if (open) {
      setSearch("");
      if (currentSource?.sourceType === "COURSE") setTab("COURSE");
      else if (currentSource?.sourceType === "DOCUMENT") setTab("DOCUMENT");
      else setTab("MATERIAL");
    }
  }, [open, currentSource?.sourceType]);

  const query = search.trim().toLowerCase();

  const filteredMaterials = React.useMemo(() => {
    if (!query) return sources.materials;
    return sources.materials.filter(
      (m) =>
        m.title.toLowerCase().includes(query) ||
        (m.courseName || "").toLowerCase().includes(query) ||
        (m.topicTitle || "").toLowerCase().includes(query) ||
        m.workspaceName.toLowerCase().includes(query)
    );
  }, [sources.materials, query]);

  const filteredCourses = React.useMemo(() => {
    if (!query) return sources.courses;
    return sources.courses.filter(
      (c) =>
        c.name.toLowerCase().includes(query) ||
        (c.code || "").toLowerCase().includes(query) ||
        c.workspaceName.toLowerCase().includes(query) ||
        (c.termLabel || "").toLowerCase().includes(query)
    );
  }, [sources.courses, query]);

  const filteredDocuments = React.useMemo(() => {
    if (!query) return sources.documents;
    return sources.documents.filter(
      (d) =>
        d.title.toLowerCase().includes(query) ||
        (d.courseName || "").toLowerCase().includes(query)
    );
  }, [sources.documents, query]);

  const choose = (source: SelectedAiSource) => {
    onSelect(source);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg p-0 gap-0 overflow-hidden">
        <DialogHeader className="px-5 pt-5 pb-3 border-b border-border/70">
          <DialogTitle className="text-base font-semibold">
            Pilih Sumber Obrolan
          </DialogTitle>
        </DialogHeader>

        <div className="px-5 pt-3.5 pb-3 space-y-3 border-b border-border/60">
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari materi, mata kuliah, atau catatan..."
              className="pl-8 h-9 text-xs"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto">
            {(
              [
                { id: "MATERIAL", label: `Materi (${sources.materials.length})`, icon: FileText },
                { id: "COURSE", label: `Mata Kuliah (${sources.courses.length})`, icon: GraduationCap },
                { id: "DOCUMENT", label: `Catatan (${sources.documents.length})`, icon: BookOpen },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium whitespace-nowrap transition cursor-pointer ${
                    active
                      ? "border-foreground bg-foreground text-background"
                      : "border-border bg-transparent text-muted-foreground hover:text-foreground hover:bg-muted/50"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="max-h-[340px] overflow-y-auto px-3 py-2 space-y-1">
          {tab === "MATERIAL" &&
            (filteredMaterials.length === 0 ? (
              <p className="py-10 text-center text-xs text-muted-foreground">
                Tidak ada materi yang cocok.
              </p>
            ) : (
              filteredMaterials.map((m) => {
                const isSelected =
                  currentSource?.sourceType === "MATERIAL" &&
                  currentSource.materialId === m.id;
                const sub = [m.courseName || m.workspaceName, m.topicTitle, m.materialType]
                  .filter(Boolean)
                  .join(" · ");
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() =>
                      choose({
                        sourceType: "MATERIAL",
                        materialId: m.id,
                        label: m.title,
                        subLabel: sub,
                        hasCachedText: m.hasCachedText,
                      })
                    }
                    className={`w-full flex items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left transition cursor-pointer ${
                      isSelected ? "bg-muted" : "hover:bg-muted/60"
                    }`}
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <FileText className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-foreground truncate">
                          {m.title}
                        </div>
                        <div className="text-[11px] text-muted-foreground truncate">
                          {sub}
                        </div>
                      </div>
                    </div>
                    {isSelected && <Check className="h-4 w-4 text-foreground shrink-0" />}
                  </button>
                );
              })
            ))}

          {tab === "COURSE" &&
            (filteredCourses.length === 0 ? (
              <p className="py-10 text-center text-xs text-muted-foreground">
                Tidak ada mata kuliah yang cocok.
              </p>
            ) : (
              filteredCourses.map((c) => {
                const isSelected =
                  currentSource?.sourceType === "COURSE" && currentSource.courseId === c.id;
                const sub = [
                  c.workspaceName,
                  c.termLabel || null,
                  `${c.materialsCount} materi`,
                  c.isArchived ? "Arsip" : null,
                ]
                  .filter(Boolean)
                  .join(" · ");
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() =>
                      choose({
                        sourceType: "COURSE",
                        courseId: c.id,
                        label: c.name,
                        subLabel: sub,
                      })
                    }
                    className={`w-full flex items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left transition cursor-pointer ${
                      isSelected ? "bg-muted" : "hover:bg-muted/60"
                    }`}
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <GraduationCap className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-foreground truncate">
                          {c.name}
                          {c.code ? ` (${c.code})` : ""}
                        </div>
                        <div className="text-[11px] text-muted-foreground truncate">
                          {sub}
                        </div>
                      </div>
                    </div>
                    {isSelected && <Check className="h-4 w-4 text-foreground shrink-0" />}
                  </button>
                );
              })
            ))}

          {tab === "DOCUMENT" &&
            (filteredDocuments.length === 0 ? (
              <p className="py-10 text-center text-xs text-muted-foreground">
                Tidak ada catatan yang cocok.
              </p>
            ) : (
              filteredDocuments.map((d) => {
                const isSelected =
                  currentSource?.sourceType === "DOCUMENT" &&
                  currentSource.documentId === d.id;
                const sub = [d.courseName || "Ruang Pengetahuan", d.type, `${d.wordCount} kata`]
                  .filter(Boolean)
                  .join(" · ");
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() =>
                      choose({
                        sourceType: "DOCUMENT",
                        documentId: d.id,
                        label: d.title,
                        subLabel: sub,
                      })
                    }
                    className={`w-full flex items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left transition cursor-pointer ${
                      isSelected ? "bg-muted" : "hover:bg-muted/60"
                    }`}
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <BookOpen className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-foreground truncate">
                          {d.title}
                        </div>
                        <div className="text-[11px] text-muted-foreground truncate">
                          {sub}
                        </div>
                      </div>
                    </div>
                    {isSelected && <Check className="h-4 w-4 text-foreground shrink-0" />}
                  </button>
                );
              })
            ))}
        </div>

        <div className="flex items-center justify-between gap-2 px-5 py-3 border-t border-border/70 bg-muted/20">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => choose({ sourceType: "GENERAL" })}
            className="h-8 text-xs gap-1.5 text-muted-foreground hover:text-foreground"
          >
            <MessageSquare className="h-3.5 w-3.5" />
            <span>Umum (Tanpa Sumber)</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            className="h-8 text-xs"
          >
            Tutup
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
