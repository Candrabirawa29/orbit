"use client";

import * as React from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  AiMemorySection,
  AiUserMemory,
  DEFAULT_MEMORY_SECTION_TEMPLATES,
  createEmptyAiMemory,
  hasAiMemoryContent,
  normalizeAiMemory,
} from "@/lib/analytics/ai-memory";
import {
  Brain,
  Plus,
  Sparkles,
  Trash2,
  X,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";

interface AiMemoryDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialEnabled: boolean;
  initialMemory: AiUserMemory;
  hasChatHistory: boolean;
  onSaved?: (next: { aiMemoryEnabled: boolean; aiMemory: AiUserMemory }) => void;
}

export function AiMemoryDialog({
  open,
  onOpenChange,
  initialEnabled,
  initialMemory,
  hasChatHistory,
  onSaved,
}: AiMemoryDialogProps) {
  const [enabled, setEnabled] = React.useState(initialEnabled);
  const [memory, setMemory] = React.useState<AiUserMemory>(() => normalizeAiMemory(initialMemory));
  const [newItemDrafts, setNewItemDrafts] = React.useState<Record<string, string>>({});
  const [isSaving, setIsSaving] = React.useState(false);
  const [isSummarizing, setIsSummarizing] = React.useState(false);

  React.useEffect(() => {
    if (open) {
      setEnabled(initialEnabled);
      setMemory(normalizeAiMemory(initialMemory));
      setNewItemDrafts({});
    }
  }, [open, initialEnabled, initialMemory]);

  const handleAddItem = (sectionId: string) => {
    const draft = (newItemDrafts[sectionId] || "").trim();
    if (!draft) return;

    setMemory((prev) => ({
      ...prev,
      sections: prev.sections.map((sec) => {
        if (sec.id !== sectionId || sec.items.length >= 10) return sec;
        return {
          ...sec,
          items: [...sec.items, draft.slice(0, 260)],
        };
      }),
    }));
    setNewItemDrafts((prev) => ({ ...prev, [sectionId]: "" }));
  };

  const handleUpdateItem = (sectionId: string, idx: number, value: string) => {
    setMemory((prev) => ({
      ...prev,
      sections: prev.sections.map((sec) => {
        if (sec.id !== sectionId) return sec;
        const nextItems = [...sec.items];
        nextItems[idx] = value;
        return { ...sec, items: nextItems };
      }),
    }));
  };

  const handleRemoveItem = (sectionId: string, idx: number) => {
    setMemory((prev) => ({
      ...prev,
      sections: prev.sections.map((sec) => {
        if (sec.id !== sectionId) return sec;
        return {
          ...sec,
          items: sec.items.filter((_, i) => i !== idx),
        };
      }),
    }));
  };

  const handleUpdateSectionTitle = (sectionId: string, title: string) => {
    setMemory((prev) => ({
      ...prev,
      sections: prev.sections.map((sec) => (sec.id === sectionId ? { ...sec, title } : sec)),
    }));
  };

  const handleAddSection = () => {
    if (memory.sections.length >= 6) {
      toast.info("Maksimal 6 kategori memori.");
      return;
    }
    const newSec: AiMemorySection = {
      id: `custom_${Date.now()}`,
      title: "Catatan Khusus",
      items: [],
    };
    setMemory((prev) => ({
      ...prev,
      sections: [...prev.sections, newSec],
    }));
  };

  const handleRemoveSection = (sectionId: string) => {
    setMemory((prev) => ({
      ...prev,
      sections: prev.sections.filter((sec) => sec.id !== sectionId),
    }));
  };

  const handleSummarizeFromChat = async () => {
    setIsSummarizing(true);
    try {
      const res = await fetch("/api/study-coach/memory", { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Gagal merangkum memori dari obrolan.");
      }
      const next = normalizeAiMemory(data.aiMemory);
      setMemory(next);
      onSaved?.({ aiMemoryEnabled: enabled, aiMemory: next });
      toast.success("Memori berhasil diperbarui dari riwayat chat! Silakan tinjau & sesuaikan.");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Gagal memperbarui memori.");
    } finally {
      setIsSummarizing(false);
    }
  };

  const handleClearAll = async () => {
    if (!confirm("Hapus seluruh Memori AI pribadi Anda?")) return;
    setIsSaving(true);
    try {
      const res = await fetch("/api/study-coach/memory", { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Gagal menghapus memori.");
      }
      const empty = createEmptyAiMemory();
      setMemory(empty);
      onSaved?.({ aiMemoryEnabled: enabled, aiMemory: empty });
      toast.success("Memori AI telah dikosongkan.");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Gagal menghapus memori.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      const cleanedSections = memory.sections
        .map((sec) => ({
          ...sec,
          title: sec.title.trim() || "Catatan",
          items: sec.items.map((item) => item.trim()).filter(Boolean),
        }))
        .filter((sec, i) => sec.items.length > 0 || i < 4);

      const payloadMemory: AiUserMemory = {
        overview: memory.overview.trim().slice(0, 700),
        sections: cleanedSections,
        updatedAt: new Date().toISOString(),
      };

      const res = await fetch("/api/study-coach/memory", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          aiMemoryEnabled: enabled,
          aiMemory: payloadMemory,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Gagal menyimpan memori.");
      }
      const saved = normalizeAiMemory(data.aiMemory);
      onSaved?.({ aiMemoryEnabled: Boolean(data.aiMemoryEnabled), aiMemory: saved });
      toast.success("Memori AI pribadi berhasil disimpan!");
      onOpenChange(false);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Gagal menyimpan memori.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[680px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base font-semibold">
            <Brain className="h-5 w-5 text-primary" />
            Memori Pribadi AI (Lintas Percakapan)
          </DialogTitle>
          <DialogDescription className="text-xs leading-relaxed">
            Ringkasan profil, kebiasaan belajar, dan preferensi Anda (seperti memori di ChatGPT & Gemini). Selalu terbawa di AI Study Analyst, dan dapat Anda ubah atau hapus kapan saja.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSave} className="space-y-4 py-1 text-xs">
          {/* Kontrol Auto-Learn & Quick Actions */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-xl border bg-muted/30">
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={enabled}
                onChange={(e) => setEnabled(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary cursor-pointer"
              />
              <div>
                <div className="font-semibold text-foreground">
                  Pelajari & perbarui memori otomatis dari chat
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Saat aktif, AI otomatis mencatat hal penting tentangmu di latar tanpa memotong kuota pesan.
                </p>
              </div>
            </label>

            <div className="flex items-center gap-1.5 shrink-0">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isSummarizing || !hasChatHistory}
                onClick={handleSummarizeFromChat}
                className="h-8 text-[11px] gap-1.5"
                title={
                  hasChatHistory
                    ? "Ekstrak memori terbaru dari percakapan yang tersimpan"
                    : "Kirim beberapa pesan dulu untuk dirangkum"
                }
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isSummarizing ? "animate-spin" : ""}`} />
                {isSummarizing ? "Merangkum..." : "Perbarui dari Chat"}
              </Button>
              {hasAiMemoryContent(memory) && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={isSaving || isSummarizing}
                  onClick={handleClearAll}
                  className="h-8 text-[11px] text-destructive hover:text-destructive"
                  title="Kosongkan seluruh memori"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              )}
            </div>
          </div>

          {/* Overview (ChatGPT style) */}
          <div className="space-y-1.5 p-3.5 rounded-xl border bg-card">
            <div className="flex items-center justify-between">
              <Label htmlFor="memory-overview" className="font-semibold text-xs flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-primary" />
                Overview (Gambaran Utama)
              </Label>
              <span className="text-[10px] text-muted-foreground font-mono">
                {memory.overview.length}/700
              </span>
            </div>
            <Textarea
              id="memory-overview"
              rows={3}
              maxLength={700}
              value={memory.overview}
              onChange={(e) => setMemory((prev) => ({ ...prev, overview: e.target.value }))}
              placeholder="Ringkasan singkat siapa dirimu, jurusan/target kuliah, dan gaya umpan balik yang kamu suka (mis. hangat namun jujur & spesifik)..."
              className="text-xs resize-none leading-relaxed"
            />
          </div>

          {/* Section Cards (Gemini + ChatGPT style) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-xs text-foreground">
                Kategori Memori Tersimpan
              </span>
              {memory.sections.length < 6 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleAddSection}
                  className="h-7 text-[11px] gap-1"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Tambah Kategori
                </Button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {memory.sections.map((section) => {
                const tpl = DEFAULT_MEMORY_SECTION_TEMPLATES.find((t) => t.id === section.id);
                return (
                  <div
                    key={section.id}
                    className="p-3 rounded-xl border bg-muted/20 flex flex-col gap-2"
                  >
                    <div className="flex items-center gap-1.5">
                      <Input
                        value={section.title}
                        maxLength={60}
                        onChange={(e) => handleUpdateSectionTitle(section.id, e.target.value)}
                        className="h-7 text-xs font-semibold bg-background/80 px-2"
                      />
                      {!tpl && (
                        <button
                          type="button"
                          onClick={() => handleRemoveSection(section.id)}
                          className="p-1 text-muted-foreground hover:text-destructive cursor-pointer"
                          title="Hapus kategori"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    <div className="space-y-1.5 flex-1">
                      {section.items.length === 0 ? (
                        <p className="text-[11px] text-muted-foreground italic py-1">
                          Belum ada catatan. Tambahkan manual atau dari chat.
                        </p>
                      ) : (
                        section.items.map((item, idx) => (
                          <div key={idx} className="flex items-start gap-1">
                            <Textarea
                              value={item}
                              maxLength={260}
                              rows={2}
                              onChange={(e) => handleUpdateItem(section.id, idx, e.target.value)}
                              className="text-[11px] min-h-[42px] py-1.5 px-2 resize-none bg-background/90 leading-snug"
                            />
                            <button
                              type="button"
                              onClick={() => handleRemoveItem(section.id, idx)}
                              className="p-1 text-muted-foreground hover:text-destructive shrink-0 mt-1 cursor-pointer"
                              title="Hapus poin ini"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))
                      )}
                    </div>

                    {section.items.length < 10 && (
                      <div className="flex items-center gap-1 pt-1 border-t">
                        <Input
                          value={newItemDrafts[section.id] || ""}
                          maxLength={260}
                          onChange={(e) =>
                            setNewItemDrafts((prev) => ({
                              ...prev,
                              [section.id]: e.target.value,
                            }))
                          }
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              handleAddItem(section.id);
                            }
                          }}
                          placeholder={tpl?.placeholder || "Tambah poin memori baru..."}
                          className="h-7 text-[11px] bg-background"
                        />
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => handleAddItem(section.id)}
                          className="h-7 px-2 text-[11px] shrink-0"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              className="text-xs"
            >
              Batal
            </Button>
            <Button type="submit" size="sm" disabled={isSaving || isSummarizing} className="text-xs">
              {isSaving ? "Menyimpan..." : "Simpan Memori"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
