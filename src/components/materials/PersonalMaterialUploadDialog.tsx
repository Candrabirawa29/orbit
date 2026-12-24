"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { MaterialType } from "@prisma/client";
import {
  createPersonalMaterialAction,
  getPersonalMaterialSignatureAction,
} from "@/actions/personal-materials";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { FileUp, Link2, Loader2, Upload } from "lucide-react";
import { toast } from "sonner";

export interface PersonalMaterialCourseOption {
  id: string;
  name: string;
  code?: string | null;
  kind?: "REGULAR" | "EXTRA";
}

interface PersonalMaterialUploadDialogProps {
  courses: PersonalMaterialCourseOption[];
  usedBytes: number;
  limitBytes: number;
  defaultCourseId?: string | null;
  triggerLabel?: string;
}

function formatMb(bytes: number): string {
  return (Math.max(0, bytes) / (1024 * 1024)).toFixed(1);
}

export function PersonalMaterialUploadDialog({
  courses,
  usedBytes,
  limitBytes,
  defaultCourseId = null,
  triggerLabel = "Materi Pribadi",
}: PersonalMaterialUploadDialogProps) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [uploadMode, setUploadMode] = React.useState<"file" | "link">("file");
  const [title, setTitle] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [courseId, setCourseId] = React.useState<string>(defaultCourseId || "none");
  const [materialType, setMaterialType] = React.useState<MaterialType>(MaterialType.PDF);
  const [externalUrl, setExternalUrl] = React.useState("");
  const [file, setFile] = React.useState<File | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [progressText, setProgressText] = React.useState("");

  React.useEffect(() => {
    if (open) {
      setCourseId(defaultCourseId || "none");
    }
  }, [open, defaultCourseId]);

  const usedPercent =
    limitBytes > 0 ? Math.min(100, Math.round((usedBytes / limitBytes) * 100)) : 0;

  const resetForm = () => {
    setTitle("");
    setDescription("");
    setExternalUrl("");
    setFile(null);
    setMaterialType(MaterialType.PDF);
    setProgressText("");
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0] || null;
    if (!selected) {
      setFile(null);
      return;
    }
    if (selected.size > 10 * 1024 * 1024) {
      toast.error("Ukuran file melebihi batas maksimal 10 MB.");
      e.target.value = "";
      setFile(null);
      return;
    }
    setFile(selected);
    const ext = selected.name.split(".").pop()?.toLowerCase();
    if (ext === "pdf") setMaterialType(MaterialType.PDF);
    else if (ext === "doc" || ext === "docx") setMaterialType(MaterialType.DOC);
    else if (ext === "ppt" || ext === "pptx") setMaterialType(MaterialType.PPT);
    else setMaterialType(MaterialType.NOTES);

    if (!title.trim()) {
      setTitle(selected.name.replace(/\.[^/.]+$/, ""));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || title.trim().length < 3) {
      toast.error("Judul materi minimal 3 karakter.");
      return;
    }

    const resolvedCourseId = courseId === "none" ? null : courseId;

    if (uploadMode === "link" && !externalUrl.trim()) {
      toast.error("Masukkan tautan URL https:// yang valid.");
      return;
    }

    if (uploadMode === "file" && !file) {
      toast.error("Pilih berkas terlebih dahulu.");
      return;
    }

    setIsSubmitting(true);
    try {
      if (uploadMode === "file" && file) {
        setProgressText("Meminta izin upload ke Cloudinary...");
        const sig = await getPersonalMaterialSignatureAction();

        if (!sig.cloudName || !sig.apiKey) {
          throw new Error("Penyimpanan berkas belum dikonfigurasi. Gunakan mode Tautan HTTPS.");
        }

        setProgressText("Mengunggah berkas pribadi...");
        const formData = new FormData();
        formData.append("file", file);
        formData.append("api_key", sig.apiKey);
        formData.append("timestamp", sig.timestamp.toString());
        formData.append("signature", sig.signature);
        formData.append("folder", sig.folder);
        if (sig.uploadPreset) formData.append("upload_preset", sig.uploadPreset);
        if (sig.allowedFormats) formData.append("allowed_formats", sig.allowedFormats);

        const cldRes = await fetch(
          `https://api.cloudinary.com/v1_1/${sig.cloudName}/auto/upload`,
          {
            method: "POST",
            body: formData,
          }
        );

        if (!cldRes.ok) {
          const errBody = await cldRes.json().catch(() => ({}));
          throw new Error(errBody.error?.message || "Gagal mengunggah berkas ke Cloudinary.");
        }

        const cldJson = await cldRes.json();
        setProgressText("Memverifikasi & menyimpan materi...");

        await createPersonalMaterialAction({
          title: title.trim(),
          description: description.trim() || null,
          courseId: resolvedCourseId,
          materialType,
          provider: "CLOUDINARY",
          fileUrl: cldJson.secure_url,
          publicId: cldJson.public_id,
          fileName: file.name,
          fileSize: file.size,
        });
      } else {
        setProgressText("Menyimpan tautan materi...");
        await createPersonalMaterialAction({
          title: title.trim(),
          description: description.trim() || null,
          courseId: resolvedCourseId,
          materialType: MaterialType.LINK,
          provider: "EXTERNAL",
          externalUrl: externalUrl.trim(),
        });
      }

      toast.success("Materi pribadi berhasil ditambahkan.");
      resetForm();
      setOpen(false);
      router.refresh();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Gagal menambahkan materi pribadi.");
    } finally {
      setIsSubmitting(false);
      setProgressText("");
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) resetForm();
      }}
    >
      <DialogTrigger
        render={
          <Button size="sm" className="h-9 gap-1.5 rounded-lg text-xs cursor-pointer">
            <Upload className="h-3.5 w-3.5" />
            <span>{triggerLabel}</span>
          </Button>
        }
      />

      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-base font-semibold">
            Tambah Materi Pribadi
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5 rounded-lg border border-border/70 bg-muted/30 p-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Kuota Penyimpanan Pribadi</span>
              <span className="font-mono font-medium text-foreground">
                {formatMb(usedBytes)} / {formatMb(limitBytes)} MB
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-primary transition-all"
                style={{ width: `${usedPercent}%` }}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-border/70 bg-muted/30 p-1">
            <button
              type="button"
              onClick={() => setUploadMode("file")}
              className={`flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                uploadMode === "file"
                  ? "bg-background text-foreground shadow-2xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <FileUp className="h-3.5 w-3.5" />
              <span>Unggah Berkas</span>
            </button>
            <button
              type="button"
              onClick={() => setUploadMode("link")}
              className={`flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                uploadMode === "link"
                  ? "bg-background text-foreground shadow-2xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Link2 className="h-3.5 w-3.5" />
              <span>Tautan HTTPS</span>
            </button>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="pm-title" className="text-xs font-medium">
              Judul Materi
            </Label>
            <Input
              id="pm-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: Ringkasan Bab 3 Rangkaian Op-Amp"
              className="h-9 text-xs"
              maxLength={150}
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="pm-course" className="text-xs font-medium">
              Mata Kuliah / Topik (Opsional)
            </Label>
            <Select
              value={courseId}
              onValueChange={(val) => setCourseId(val || "none")}
            >
              <SelectTrigger id="pm-course" className="h-9 text-xs cursor-pointer">
                <SelectValue placeholder="Pilih topik atau mata kuliah" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none" className="text-xs">
                  Umum / Tanpa Topik
                </SelectItem>
                {courses.map((c) => (
                  <SelectItem key={c.id} value={c.id} className="text-xs">
                    {c.name}
                    {c.code ? ` (${c.code})` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {uploadMode === "file" ? (
            <div className="space-y-1.5">
              <Label htmlFor="pm-file" className="text-xs font-medium">
                Berkas (maks. 10 MB — PDF, DOC/X, PPT/X, TXT, Gambar)
              </Label>
              <Input
                id="pm-file"
                type="file"
                onChange={handleFileChange}
                accept=".pdf,.doc,.docx,.ppt,.pptx,.txt,.png,.jpg,.jpeg,.webp,.gif"
                className="h-9 text-xs cursor-pointer"
                required
              />
            </div>
          ) : (
            <div className="space-y-1.5">
              <Label htmlFor="pm-url" className="text-xs font-medium">
                Tautan Eksternal (wajib https://)
              </Label>
              <Input
                id="pm-url"
                type="url"
                value={externalUrl}
                onChange={(e) => setExternalUrl(e.target.value)}
                placeholder="https://drive.google.com/..."
                className="h-9 text-xs"
                required
              />
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="pm-desc" className="text-xs font-medium">
              Catatan Singkat (Opsional)
            </Label>
            <Textarea
              id="pm-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Konteks singkat atau bagian penting yang perlu dibaca ulang..."
              className="min-h-[70px] text-xs"
              maxLength={1000}
            />
          </div>

          {progressText && (
            <p className="text-[11px] text-muted-foreground">{progressText}</p>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setOpen(false)}
              disabled={isSubmitting}
              className="h-9 text-xs cursor-pointer"
            >
              Batal
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={isSubmitting}
              className="h-9 gap-1.5 text-xs cursor-pointer"
            >
              {isSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>Simpan Materi</span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
