"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createWorkspaceAction } from "@/actions/workspaces";
import { slugifyWorkspaceName } from "@/lib/workspace-labels";
import { getWorkspaceTypePreset } from "@/lib/workspace-modules";
import { WorkspaceType } from "@prisma/client";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Plus, Lock, Globe } from "lucide-react";

interface CreateWorkspaceDialogProps {
  triggerLabel?: string;
  triggerVariant?: "default" | "outline" | "ghost" | "secondary";
  triggerSize?: "default" | "sm" | "xs" | "icon";
  triggerClassName?: string;
  triggerTitle?: string;
}

export function CreateWorkspaceDialog({
  triggerLabel = "Buat Ruang Belajar",
  triggerVariant = "default",
  triggerSize = "sm",
  triggerClassName,
  triggerTitle,
}: CreateWorkspaceDialogProps) {
  const isIconOnly = triggerSize === "icon" || !triggerLabel;
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugEditedManually, setSlugEditedManually] = useState(false);
  const [type, setType] = useState<WorkspaceType>(WorkspaceType.STUDY_GROUP);
  const [description, setDescription] = useState("");
  const [isPublic, setIsPublic] = useState(false);

  const handleNameChange = (value: string) => {
    setName(value);
    if (!slugEditedManually) {
      setSlug(slugifyWorkspaceName(value));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !slug.trim()) {
      toast.error("Nama dan slug ruang belajar wajib diisi.");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await createWorkspaceAction({
        name: name.trim(),
        slug: slug.trim().toLowerCase(),
        type,
        description: description.trim() || null,
        isPublic,
      });

      if (res.success && res.workspace) {
        toast.success(`Ruang "${res.workspace.name}" berhasil dibuat.`);
        setOpen(false);
        setName("");
        setSlug("");
        setSlugEditedManually(false);
        setDescription("");
        setIsPublic(false);
        router.push(`/w/${res.workspace.slug}`);
        router.refresh();
      }
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : "Gagal membuat ruang belajar.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button
            type="button"
            variant={triggerVariant}
            size={triggerSize}
            title={triggerTitle}
            aria-label={isIconOnly ? triggerTitle || "Buat Ruang Baru" : undefined}
            className={triggerClassName ?? "h-8 text-xs gap-1.5"}
          >
            <Plus className="h-3.5 w-3.5" />
            {!isIconOnly && <span>{triggerLabel}</span>}
          </Button>
        }
      />
      <DialogContent className="sm:max-w-[460px]">
        <DialogHeader>
          <DialogTitle className="text-base">Buat Ruang Belajar Baru</DialogTitle>
          <DialogDescription className="text-xs">
            Ruang belajar bersifat privat secara default. Anda otomatis menjadi Pemilik (OWNER).
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 pt-1">
          <div className="space-y-1.5">
            <Label htmlFor="ws-name" className="text-xs font-medium">
              Nama Ruang Belajar <span className="text-red-500">*</span>
            </Label>
            <Input
              id="ws-name"
              placeholder="Contoh: Kelompok Algoritma Pagi"
              value={name}
              onChange={(e) => handleNameChange(e.target.value)}
              className="h-9 text-xs"
              required
              minLength={3}
              maxLength={80}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="ws-slug" className="text-xs font-medium">
                URL Slug <span className="text-red-500">*</span>
              </Label>
              <Input
                id="ws-slug"
                placeholder="algoritma-pagi"
                value={slug}
                onChange={(e) => {
                  setSlugEditedManually(true);
                  setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""));
                }}
                className="h-9 text-xs font-mono"
                required
                minLength={3}
                maxLength={50}
              />
              <p className="text-[10px] text-muted-foreground font-mono truncate">
                /w/{slug || "slug-anda"}
              </p>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Tipe Ruang</Label>
              <Select value={type} onValueChange={(v) => v && setType(v as WorkspaceType)}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={WorkspaceType.STUDY_GROUP} className="text-xs">
                    Kelompok Belajar
                  </SelectItem>
                  <SelectItem value={WorkspaceType.CLASS} className="text-xs">
                    Kelas / Perkuliahan
                  </SelectItem>
                  <SelectItem value={WorkspaceType.DORM} className="text-xs">
                    Asrama / Pesantren
                  </SelectItem>
                  <SelectItem value={WorkspaceType.COMMUNITY} className="text-xs">
                    Komunitas / Tim Riset
                  </SelectItem>
                  <SelectItem value={WorkspaceType.OTHER} className="text-xs">
                    Lainnya / Umum
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <p className="rounded-lg border border-border/70 bg-muted/30 px-3 py-2 text-[11px] leading-relaxed text-muted-foreground">
            {getWorkspaceTypePreset(type).summary}
          </p>

          <div className="space-y-1.5">
            <Label htmlFor="ws-desc" className="text-xs font-medium">
              Deskripsi Singkat (Opsional)
            </Label>
            <Textarea
              id="ws-desc"
              placeholder="Tujuan belajar, jadwal singkat, atau fokus diskusi ruang ini..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              maxLength={500}
              className="text-xs resize-none"
            />
          </div>

          <div className="rounded-md border p-3 flex items-center justify-between gap-3 bg-muted/20">
            <div className="space-y-0.5">
              <p className="text-xs font-medium flex items-center gap-1.5">
                {isPublic ? (
                  <Globe className="h-3.5 w-3.5 text-emerald-600" />
                ) : (
                  <Lock className="h-3.5 w-3.5 text-muted-foreground" />
                )}
                <span>{isPublic ? "Etalase Publik Aktif" : "Ruang Privat (Default)"}</span>
              </p>
              <p className="text-[11px] text-muted-foreground leading-snug">
                {isPublic
                  ? "Tamu hanya dapat melihat nama, deskripsi, serta pengumuman/materi bertanda PUBLIC."
                  : "Hanya anggota ruang yang dapat membuka dan melihat isi ruang."}
              </p>
            </div>
            <input
              type="checkbox"
              aria-label="Aktifkan halaman publik terbatas"
              checked={isPublic}
              onChange={(e) => setIsPublic(e.target.checked)}
              className="h-4 w-4 accent-primary cursor-pointer"
            />
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="text-xs"
              onClick={() => setOpen(false)}
              disabled={isSubmitting}
            >
              Batal
            </Button>
            <Button type="submit" size="sm" className="text-xs" disabled={isSubmitting}>
              {isSubmitting ? "Membuat..." : "Buat Ruang"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
