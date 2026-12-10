"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { EditorContent, useEditor } from "@tiptap/react";
import { toast } from "sonner";
import {
  publishCmsDocumentAction,
  saveCmsDocumentDraftAction,
} from "@/actions/platform-admin";
import { CMS_CATEGORIES, type CmsCategory } from "@/lib/platform/schemas";
import { createKnowledgeEditorExtensions } from "@/components/knowledge/KnowledgeEditorExtensions";
import { EditorToolbar } from "@/components/knowledge/EditorToolbar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ExternalLink, FileText, History, Plus, Rocket, Save } from "lucide-react";

export interface CmsDocView {
  slug: string;
  title: string;
  category: CmsCategory;
  seoDescription: string;
  isPublished: boolean;
  publishedVersion: number | null;
  draftContent: Record<string, unknown>;
  revisions: {
    id: string;
    version: number;
    note: string | null;
    createdAtLabel: string;
    authorEmail: string | null;
  }[];
}

interface AdminCmsClientProps {
  documents: CmsDocView[];
  canPublish: boolean;
}

function createStarterDoc(title: string): Record<string, unknown> {
  return {
    type: "doc",
    content: [
      {
        type: "heading",
        attrs: { level: 1 },
        content: [{ type: "text", text: title }],
      },
      {
        type: "paragraph",
        content: [
          {
            type: "text",
            text: "Tulis konten resmi halaman global platform di sini. Perubahan draft tersimpan terpisah hingga Anda menekan tombol Publikasikan.",
          },
        ],
      },
    ],
  };
}

export function AdminCmsClient({ documents, canPublish }: AdminCmsClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [selectedSlug, setSelectedSlug] = useState(documents[0]?.slug ?? "about");
  const activeDoc = documents.find((d) => d.slug === selectedSlug) ?? documents[0];

  const [title, setTitle] = useState(activeDoc?.title ?? "Tentang Orbit");
  const [category, setCategory] = useState<CmsCategory>(activeDoc?.category ?? "INFO");
  const [seoDescription, setSeoDescription] = useState(activeDoc?.seoDescription ?? "");
  const [imageDialogOpen, setImageDialogOpen] = useState(false);

  // Create New CMS Slug Modal
  const [newDocOpen, setNewDocOpen] = useState(false);
  const [newSlug, setNewSlug] = useState("");
  const [newTitle, setNewTitle] = useState("");
  const [newCategory, setNewCategory] = useState<CmsCategory>("INFO");

  // Publish Modal
  const [publishOpen, setPublishOpen] = useState(false);
  const [reason, setReason] = useState("");

  const extensions = useMemo(
    () =>
      createKnowledgeEditorExtensions(
        "Tulis konten dokumen platform (About, FAQ, Changelog, Privasi, Ketentuan)..."
      ),
    []
  );

  const editor = useEditor({
    immediatelyRender: false,
    extensions,
    content: activeDoc?.draftContent ?? createStarterDoc(title),
    editorProps: {
      attributes: {
        class:
          "prose prose-slate dark:prose-invert max-w-none min-h-[340px] px-4 py-4 focus:outline-none prose-headings:scroll-mt-20 prose-a:text-indigo-600 dark:prose-a:text-indigo-400",
      },
    },
  });

  function switchDocument(slug: string) {
    setSelectedSlug(slug);
    const next = documents.find((d) => d.slug === slug);
    if (!next) return;
    setTitle(next.title);
    setCategory(next.category);
    setSeoDescription(next.seoDescription);
    editor?.commands.setContent(next.draftContent);
  }

  function handleSaveDraft() {
    if (!editor) return;
    startTransition(async () => {
      try {
        await saveCmsDocumentDraftAction({
          slug: selectedSlug,
          title,
          category,
          seoDescription,
          content: editor.getJSON(),
        });
        toast.success(`Draft CMS "/p/${selectedSlug}" berhasil disimpan.`);
        router.refresh();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Gagal menyimpan draft CMS.");
      }
    });
  }

  function handleCreateNewSlug() {
    const cleanSlug = newSlug.trim().toLowerCase();
    const cleanTitle = newTitle.trim();
    if (!cleanSlug || !cleanTitle) {
      toast.error("Slug dan judul wajib diisi.");
      return;
    }

    startTransition(async () => {
      try {
        const starter = createStarterDoc(cleanTitle);
        await saveCmsDocumentDraftAction({
          slug: cleanSlug,
          title: cleanTitle,
          category: newCategory,
          seoDescription: "",
          content: starter,
          note: "Inisialisasi dokumen CMS baru",
        });
        toast.success(`Dokumen CMS baru "/p/${cleanSlug}" dibuat sebagai draft.`);
        setNewDocOpen(false);
        setNewSlug("");
        setNewTitle("");
        setSelectedSlug(cleanSlug);
        setTitle(cleanTitle);
        setCategory(newCategory);
        setSeoDescription("");
        editor?.commands.setContent(starter);
        router.refresh();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Gagal membuat dokumen CMS.");
      }
    });
  }

  function handlePublish() {
    if (!editor) return;
    if (reason.trim().length < 5) {
      toast.error("Alasan publikasi CMS wajib minimal 5 karakter.");
      return;
    }

    startTransition(async () => {
      try {
        const res = await publishCmsDocumentAction({
          slug: selectedSlug,
          title,
          category,
          seoDescription,
          content: editor.getJSON(),
          reason: reason.trim(),
        });
        toast.success(`Dokumen /p/${selectedSlug} v${res.version} berhasil dipublikasikan!`);
        setPublishOpen(false);
        setReason("");
        router.refresh();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Gagal mempublikasikan dokumen CMS.");
      }
    });
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Left sidebar: CMS document list */}
      <div className="lg:col-span-4 space-y-4">
        <Card>
          <CardHeader className="pb-2 flex flex-row items-center justify-between gap-2">
            <div>
              <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Dokumen Platform ({documents.length})
              </CardTitle>
              <CardDescription className="text-[11px]">
                Tersimpan terisolasi di <span className="font-mono">site_cms_documents</span>.
              </CardDescription>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 text-[11px] gap-1"
              onClick={() => setNewDocOpen(true)}
            >
              <Plus className="h-3 w-3" />
              Baru
            </Button>
          </CardHeader>
          <CardContent className="p-2 space-y-1">
            {documents.map((doc) => {
              const active = doc.slug === selectedSlug;
              return (
                <button
                  key={doc.slug}
                  type="button"
                  onClick={() => switchDocument(doc.slug)}
                  className={`w-full text-left rounded-lg px-3 py-2.5 transition-colors flex items-center justify-between gap-2 ${
                    active ? "bg-foreground text-background" : "hover:bg-muted"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold truncate">{doc.title}</div>
                    <div
                      className={`text-[10px] font-mono truncate ${
                        active ? "text-background/75" : "text-muted-foreground"
                      }`}
                    >
                      /p/{doc.slug} · {doc.category}
                    </div>
                  </div>
                  <Badge
                    variant={doc.isPublished ? "secondary" : "outline"}
                    className="text-[10px] shrink-0"
                  >
                    {doc.isPublished ? `v${doc.publishedVersion}` : "Draft"}
                  </Badge>
                </button>
              );
            })}
          </CardContent>
        </Card>

        {activeDoc && activeDoc.revisions.length > 0 && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-xs font-semibold flex items-center gap-1.5">
                <History className="h-3.5 w-3.5" />
                Riwayat Revisi ({activeDoc.revisions.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0 divide-y text-xs">
              {activeDoc.revisions.map((rev) => (
                <div key={rev.id} className="px-4 py-2.5 space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold">v{rev.version}</span>
                    <span className="text-[10px] text-muted-foreground">{rev.createdAtLabel}</span>
                  </div>
                  <p className="text-[11px] text-muted-foreground truncate">
                    {rev.note || "Tanpa catatan"} · {rev.authorEmail || "Pengelola"}
                  </p>
                </div>
              ))}
            </CardContent>
          </Card>
        )}
      </div>

      {/* Right panel: Tiptap Editor */}
      <div className="lg:col-span-8 space-y-4">
        <Card>
          <CardHeader className="pb-3 flex flex-wrap flex-row items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-purple-600" />
              <span className="text-sm font-semibold">Editor: /p/{selectedSlug}</span>
              {activeDoc?.isPublished && (
                <Link href={`/p/${selectedSlug}`} target="_blank">
                  <Button type="button" variant="ghost" size="sm" className="h-7 text-[11px] gap-1">
                    <ExternalLink className="h-3 w-3" />
                    Lihat Live
                  </Button>
                </Link>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isPending}
                className="h-8 text-xs gap-1.5"
                onClick={handleSaveDraft}
              >
                <Save className="h-3.5 w-3.5" />
                Simpan Draft
              </Button>
              {canPublish && (
                <Button
                  type="button"
                  size="sm"
                  disabled={isPending}
                  className="h-8 text-xs gap-1.5"
                  onClick={() => {
                    setReason("");
                    setPublishOpen(true);
                  }}
                >
                  <Rocket className="h-3.5 w-3.5" />
                  Publikasikan
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2 space-y-1">
                <Label className="text-xs">Judul Dokumen</Label>
                <Input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Kategori</Label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as CmsCategory)}
                  className="w-full h-9 rounded-md border bg-background px-2.5 text-xs"
                >
                  {CMS_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-3 space-y-1">
                <Label className="text-xs">Ringkasan SEO (Opsional)</Label>
                <Input
                  value={seoDescription}
                  onChange={(e) => setSeoDescription(e.target.value)}
                  placeholder="Deskripsi singkat halaman untuk metadata pencarian..."
                  className="h-9 text-xs"
                />
              </div>
            </div>

            <div className="rounded-xl border overflow-hidden bg-background">
              <div className="border-b bg-muted/30 p-1.5">
                <EditorToolbar
                  editor={editor}
                  imageDialogOpen={imageDialogOpen}
                  onImageDialogOpenChange={setImageDialogOpen}
                />
              </div>
              <EditorContent editor={editor} />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Create New CMS Doc Modal */}
      <Dialog open={newDocOpen} onOpenChange={setNewDocOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base">Buat Dokumen CMS Global Baru</DialogTitle>
            <DialogDescription className="text-xs">
              Dokumen CMS tersimpan terisolasi dari catatan belajar pengguna dan akan terbit di{" "}
              <span className="font-mono">/p/[slug]</span>.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="space-y-1">
              <Label className="text-xs">Slug URL</Label>
              <Input
                value={newSlug}
                onChange={(e) => setNewSlug(e.target.value)}
                placeholder="contoh: panduan-pengguna"
                className="h-9 text-xs font-mono"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Judul Dokumen</Label>
              <Input
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Panduan Pengguna Orbit"
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Kategori</Label>
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as CmsCategory)}
                className="w-full h-9 rounded-md border bg-background px-2.5 text-xs"
              >
                {CMS_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setNewDocOpen(false)}>
              Batal
            </Button>
            <Button size="sm" disabled={isPending} onClick={handleCreateNewSlug}>
              {isPending ? "Membuat..." : "Buat Dokumen"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Publish Confirm Modal */}
      <Dialog open={publishOpen} onOpenChange={setPublishOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base">Publikasikan Dokumen /p/{selectedSlug}</DialogTitle>
            <DialogDescription className="text-xs">
              Semua tautan &amp; gambar akan divalidasi secara ketat (hanya HTTPS publik / path
              internal) sebelum dipublikasikan dan dicatat di Platform Audit Log.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label className="text-xs">Catatan Audit Publikasi (Wajib, min. 5 karakter)</Label>
            <Textarea
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Contoh: Pembaruan dokumen panduan privasi dan rilis fitur terbaru."
              className="text-xs"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setPublishOpen(false)}>
              Batal
            </Button>
            <Button size="sm" disabled={isPending} onClick={handlePublish}>
              {isPending ? "Mempublikasikan..." : "Publikasikan Sekarang"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
