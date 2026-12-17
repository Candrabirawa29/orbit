"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import {
  applyThemePresetAction,
  createSitePageAction,
  publishNavigationAction,
  publishPageAction,
  publishThemeAction,
  rollbackPageRevisionAction,
  saveNavigationDraftAction,
  savePageDraftAction,
  saveThemeDraftAction,
} from "@/actions/platform-admin";
import { THEME_PRESETS } from "@/lib/platform/defaults";
import type {
  ColorModeKey,
  FontFamilyKey,
  RadiusScaleKey,
  SiteBlock,
  SiteNavigationItem,
  SiteThemeTokens,
  ThemePresetKey,
} from "@/lib/platform/schemas";
import { SiteBlockRenderer, type PublicLiveStats } from "@/components/site/SiteBlockRenderer";
import { BlockEditorCard } from "./BlockEditorCard";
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
import {
  ArrowDown,
  ArrowUp,
  Eye,
  ExternalLink,
  History,
  Layout,
  Monitor,
  Navigation,
  Paintbrush,
  Plus,
  Rocket,
  RotateCcw,
  Save,
  ShieldAlert,
  Smartphone,
  Tablet,
  Trash2,
} from "lucide-react";

export interface BuilderPageView {
  slug: string;
  title: string;
  draftBlocks: SiteBlock[];
  publishedRevisionId: string | null;
  revisions: {
    id: string;
    version: number;
    note: string | null;
    createdAtLabel: string;
    authorEmail: string | null;
  }[];
}

interface WebsiteBuilderClientProps {
  initialThemeDraft: SiteThemeTokens;
  themeVersion: number;
  initialHeaderNav: SiteNavigationItem[];
  initialFooterNav: SiteNavigationItem[];
  pages: BuilderPageView[];
  liveStats: PublicLiveStats;
  canPublish: boolean;
}

function createDefaultBlock(type: SiteBlock["type"], suffix: number): SiteBlock {
  const id = `${type}-${suffix}`;
  switch (type) {
    case "hero":
      return {
        id,
        type: "hero",
        visible: true,
        props: {
          badge: "Orbit Platform",
          title: "Judul Hero Baru",
          subtitle: "Ringkasan nilai utama halaman Anda dengan gaya visual yang bersih.",
          primaryCta: { label: "Mulai Sekarang", href: "/register" },
          secondaryCta: { label: "Pelajari Riset", href: "/research" },
          alignment: "center",
        },
      };
    case "banner":
      return {
        id,
        type: "banner",
        visible: true,
        props: {
          tone: "accent",
          text: "Pengumuman penting atau highlight rilis terbaru platform Orbit.",
          linkLabel: "Lihat Changelog",
          linkHref: "/p/changelog",
        },
      };
    case "feature_grid":
      return {
        id,
        type: "feature_grid",
        visible: true,
        props: {
          heading: "Keunggulan Utama",
          subheading: "Sorotan fitur yang membantu produktivitas belajar dan kolaborasi.",
          columns: 3,
          items: [
            {
              icon: "sparkles",
              title: "Terstruktur & Mandiri",
              description: "Dirancang agar langsung bermanfaat tanpa ketergantungan kelas.",
            },
            {
              icon: "shield",
              title: "Privasi Terbawa Sejak Awal",
              description: "Kontrol berbagi progres sepenuhnya berada di tangan pembelajar.",
            },
            {
              icon: "compass",
              title: "Berbasis Riset Kognitif",
              description: "Setiap modul mengikuti prinsip ilmiah manajemen atensi & memori.",
            },
          ],
        },
      };
    case "stats":
      return {
        id,
        type: "stats",
        visible: true,
        props: {
          heading: "Capaian Agregat Platform",
          items: [
            { label: "Pengguna Aktif", value: "0", source: "live_users" },
            { label: "Ruang Belajar", value: "0", source: "live_workspaces" },
            { label: "Total Jam Fokus", value: "0", source: "live_focus_hours" },
          ],
        },
      };
    case "faq":
      return {
        id,
        type: "faq",
        visible: true,
        props: {
          heading: "Pertanyaan Umum",
          items: [
            {
              question: "Bagaimana keamanan data pengguna dijamin?",
              answer:
                "Setiap tabel dilindungi Row Level Security dan pembatasan peran berlapis di sisi server.",
            },
          ],
        },
      };
    case "cta":
      return {
        id,
        type: "cta",
        visible: true,
        props: {
          title: "Mulai Pengalaman Belajar Lebih Terarah",
          subtitle: "Buat akun gratis dalam hitungan detik.",
          button: { label: "Daftar Gratis", href: "/register" },
          tone: "accent",
        },
      };
  }
}

export function WebsiteBuilderClient({
  initialThemeDraft,
  themeVersion,
  initialHeaderNav,
  initialFooterNav,
  pages,
  liveStats,
  canPublish,
}: WebsiteBuilderClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [activeTab, setActiveTab] = useState<"theme" | "pages" | "nav">("pages");

  // 1. Theme state + instant browser preview for A/B feedback
  const [theme, setTheme] = useState<SiteThemeTokens>(initialThemeDraft);
  const [livePreviewPreset, setLivePreviewPreset] = useState<ThemePresetKey | null>(null);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const html = document.documentElement;
    const originalPreset = html.getAttribute("data-theme-preset") || "notion";
    if (livePreviewPreset) {
      html.setAttribute("data-theme-preset", livePreviewPreset);
    }
    return () => {
      if (livePreviewPreset) {
        html.setAttribute("data-theme-preset", originalPreset);
      }
    };
  }, [livePreviewPreset]);

  // 2. Page builder state
  const [selectedSlug, setSelectedSlug] = useState(pages[0]?.slug ?? "home");
  const currentPageObj = pages.find((p) => p.slug === selectedSlug) ?? pages[0];
  const [pageTitle, setPageTitle] = useState(currentPageObj?.title ?? "Beranda");
  const [blocks, setBlocks] = useState<SiteBlock[]>(currentPageObj?.draftBlocks ?? []);
  const [expandedBlockId, setExpandedBlockId] = useState<string | null>(
    currentPageObj?.draftBlocks[0]?.id ?? null
  );
  const [blockCounter, setBlockCounter] = useState(100);
  const [viewport, setViewport] = useState<"desktop" | "tablet" | "mobile">("desktop");
  const [previewPerspective, setPreviewPerspective] = useState<"guest" | "member">("guest");

  // New Page modal
  const [newPageOpen, setNewPageOpen] = useState(false);
  const [newPageSlug, setNewPageSlug] = useState("");
  const [newPageTitle, setNewPageTitle] = useState("");

  // 3. Navigation state
  const [navSlot, setNavSlot] = useState<"HEADER" | "FOOTER">("HEADER");
  const [headerNav, setHeaderNav] = useState<SiteNavigationItem[]>(initialHeaderNav);
  const [footerNav, setFooterNav] = useState<SiteNavigationItem[]>(initialFooterNav);

  // Shared Publish / Rollback reason dialog
  const [publishModal, setPublishModal] = useState<{
    kind: "theme" | "page" | "nav" | "rollback";
    title: string;
    description: string;
    revisionId?: string;
  } | null>(null);
  const [reason, setReason] = useState("");

  function handleSelectPage(slug: string) {
    setSelectedSlug(slug);
    const found = pages.find((p) => p.slug === slug);
    if (found) {
      setPageTitle(found.title);
      setBlocks(found.draftBlocks);
      setExpandedBlockId(found.draftBlocks[0]?.id ?? null);
    }
  }

  function handleSaveThemeDraft() {
    startTransition(async () => {
      try {
        await saveThemeDraftAction(theme);
        toast.success("Draft tema visual tersimpan (belum dipublikasikan).");
        router.refresh();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Gagal menyimpan draft tema.");
      }
    });
  }

  function handleApplyPreset(presetKey: ThemePresetKey) {
    setLivePreviewPreset(presetKey);
    startTransition(async () => {
      try {
        const res = await applyThemePresetAction(presetKey);
        if (res.tokens) setTheme(res.tokens);
        toast.success(`Preset "${THEME_PRESETS[presetKey].name}" diterapkan ke draft & pratinjau langsung.`);
        router.refresh();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Gagal menerapkan preset.");
      }
    });
  }

  function handleCreatePage() {
    startTransition(async () => {
      try {
        const res = await createSitePageAction({
          slug: newPageSlug,
          title: newPageTitle,
        });
        toast.success(`Halaman baru /p/${res.slug} dibuat sebagai draft.`);
        setNewPageOpen(false);
        setNewPageSlug("");
        setNewPageTitle("");
        router.refresh();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Gagal membuat halaman baru.");
      }
    });
  }

  function handleSavePageDraft() {
    startTransition(async () => {
      try {
        await savePageDraftAction({
          slug: selectedSlug,
          title: pageTitle,
          blocks,
        });
        toast.success(`Draft halaman "${selectedSlug}" berhasil disimpan.`);
        router.refresh();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Gagal menyimpan draft halaman.");
      }
    });
  }

  function handleSaveNavDraft() {
    const items = (navSlot === "HEADER" ? headerNav : footerNav).map((item, idx) => ({
      ...item,
      order: idx + 1,
    }));

    startTransition(async () => {
      try {
        await saveNavigationDraftAction(navSlot, items);
        toast.success(`Draft navigasi ${navSlot} tersimpan.`);
        router.refresh();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Gagal menyimpan draft navigasi.");
      }
    });
  }

  function handleConfirmPublishOrRollback() {
    if (!publishModal) return;
    if (reason.trim().length < 5) {
      toast.error("Alasan publikasi/rollback wajib minimal 5 karakter.");
      return;
    }

    startTransition(async () => {
      try {
        if (publishModal.kind === "theme") {
          await saveThemeDraftAction(theme);
          await publishThemeAction(reason.trim());
          toast.success("Tema visual baru resmi dipublikasikan ke seluruh platform!");
        } else if (publishModal.kind === "page") {
          await publishPageAction({
            slug: selectedSlug,
            title: pageTitle,
            blocks,
            reason: reason.trim(),
          });
          toast.success(
            selectedSlug === "home"
              ? "Halaman Beranda (/) berhasil dipublikasikan!"
              : `Halaman /p/${selectedSlug} berhasil dipublikasikan!`
          );
        } else if (publishModal.kind === "nav") {
          const items = (navSlot === "HEADER" ? headerNav : footerNav).map((item, idx) => ({
            ...item,
            order: idx + 1,
          }));
          await saveNavigationDraftAction(navSlot, items);
          await publishNavigationAction(navSlot, reason.trim());
          toast.success(`Navigasi ${navSlot} berhasil dipublikasikan!`);
        } else if (publishModal.kind === "rollback" && publishModal.revisionId) {
          await rollbackPageRevisionAction({
            slug: selectedSlug,
            revisionId: publishModal.revisionId,
            reason: reason.trim(),
          });
          toast.success("Rollback revisi halaman berhasil dipublikasikan!");
        }
        setPublishModal(null);
        setReason("");
        router.refresh();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Gagal memproses publikasi.");
      }
    });
  }

  const activeNavList = navSlot === "HEADER" ? headerNav : footerNav;
  const setActiveNavList = navSlot === "HEADER" ? setHeaderNav : setFooterNav;

  const previewWidthClass =
    viewport === "mobile"
      ? "max-w-[390px]"
      : viewport === "tablet"
        ? "max-w-[768px]"
        : "max-w-full";

  return (
    <div className="space-y-5">
      {/* Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border bg-muted/40 p-1 gap-1">
          <Button
            type="button"
            size="sm"
            variant={activeTab === "pages" ? "default" : "ghost"}
            className="h-8 text-xs gap-1.5"
            onClick={() => setActiveTab("pages")}
          >
            <Layout className="h-3.5 w-3.5" />
            Page Builder (6 Blok)
          </Button>
          <Button
            type="button"
            size="sm"
            variant={activeTab === "theme" ? "default" : "ghost"}
            className="h-8 text-xs gap-1.5"
            onClick={() => setActiveTab("theme")}
          >
            <Paintbrush className="h-3.5 w-3.5" />
            Visual Theme &amp; Presets
          </Button>
          <Button
            type="button"
            size="sm"
            variant={activeTab === "nav" ? "default" : "ghost"}
            className="h-8 text-xs gap-1.5"
            onClick={() => setActiveTab("nav")}
          >
            <Navigation className="h-3.5 w-3.5" />
            Navigation Builder
          </Button>
        </div>

        <Badge variant="outline" className="text-[10px] font-mono">
          Schema-Validated · Zero Raw HTML/JS/CSS
        </Badge>
      </div>

      {/* TAB 1: VISUAL THEME & PRESETS */}
      {activeTab === "theme" && (
        <div className="space-y-5">
          {livePreviewPreset && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/30 bg-primary/8 px-4 py-2.5 text-xs">
              <div className="flex items-center gap-2">
                <Eye className="h-4 w-4 text-primary shrink-0" />
                <span>
                  Mode Pratinjau Langsung aktif:{" "}
                  <strong className="font-semibold text-foreground">
                    {THEME_PRESETS[livePreviewPreset].name}
                  </strong>{" "}
                  (hanya di browser Anda sampai tombol Publikasikan ditekan).
                </span>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 text-[11px]"
                onClick={() => setLivePreviewPreset(null)}
              >
                Reset Pratinjau
              </Button>
            </div>
          )}

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold">
                Preset Identitas Visual ({Object.keys(THEME_PRESETS).length} Pilihan — Live Switchable)
              </CardTitle>
              <CardDescription className="text-xs">
                Bandingkan gaya Notion, ChatGPT/Vercel Monokrom, Warm Paper, Academic Forest, hingga Linear Indigo secara langsung untuk uji feedback pengguna, lalu publikasikan pilihan terbaik. Versi terpublikasi: v{themeVersion}.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {(Object.keys(THEME_PRESETS) as ThemePresetKey[]).map((key) => {
                const preset = THEME_PRESETS[key];
                const isSelected = theme.presetKey === key;
                const isPreviewing = livePreviewPreset === key;
                return (
                  <div
                    key={key}
                    className={`rounded-xl border p-3.5 space-y-3 transition-all ${
                      isPreviewing || isSelected
                        ? "border-primary bg-muted/40 ring-1 ring-primary/20 shadow-xs"
                        : "bg-card hover:border-foreground/30"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-semibold">{preset.name}</span>
                          <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                            {preset.badge}
                          </Badge>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0" title="Kanvas · Kartu · Tinta Utama">
                        {preset.swatches.map((hex, idx) => (
                          <span
                            key={`${key}-sw-${idx}`}
                            className="h-4 w-4 rounded-full border border-border/80"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                    </div>
                    <p className="text-[11px] text-muted-foreground leading-relaxed">
                      {preset.description}
                    </p>
                    <div className="flex items-center gap-1.5 pt-0.5">
                      <Button
                        type="button"
                        size="sm"
                        variant={isPreviewing ? "secondary" : "outline"}
                        className="h-7 px-2.5 text-[11px] gap-1"
                        onClick={() => setLivePreviewPreset(isPreviewing ? null : key)}
                      >
                        <Eye className="h-3 w-3" />
                        <span>{isPreviewing ? "Sedang Dilihat" : "Pratinjau"}</span>
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={isSelected ? "default" : "outline"}
                        disabled={isPending}
                        className="flex-1 h-7 text-[11px]"
                        onClick={() => handleApplyPreset(key)}
                      >
                        {isSelected ? "Aktif di Draft" : "Terapkan ke Draft"}
                      </Button>
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold">Kustomisasi Token &amp; Identitas Brand</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-xs">Nama Platform</Label>
                  <Input
                    value={theme.appName}
                    onChange={(e) => setTheme({ ...theme, appName: e.target.value })}
                    className="h-9 text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Tagline Platform</Label>
                  <Input
                    value={theme.tagline}
                    onChange={(e) => setTheme({ ...theme, tagline: e.target.value })}
                    className="h-9 text-xs"
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label className="text-xs">Teks Footer Global</Label>
                  <Input
                    value={theme.footerText}
                    onChange={(e) => setTheme({ ...theme, footerText: e.target.value })}
                    className="h-9 text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Logo URL (/icon-192.png atau https://...)</Label>
                  <Input
                    value={theme.logoUrl}
                    onChange={(e) => setTheme({ ...theme, logoUrl: e.target.value })}
                    className="h-9 text-xs font-mono"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Favicon URL (/icon-192.png atau https://...)</Label>
                  <Input
                    value={theme.faviconUrl}
                    onChange={(e) => setTheme({ ...theme, faviconUrl: e.target.value })}
                    className="h-9 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 pt-2 border-t">
                <div className="space-y-1.5">
                  <Label className="text-xs">Warna Utama (Hex)</Label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={theme.primaryHex}
                      onChange={(e) => setTheme({ ...theme, primaryHex: e.target.value })}
                      className="h-9 w-10 rounded border bg-transparent cursor-pointer"
                    />
                    <Input
                      value={theme.primaryHex}
                      onChange={(e) => setTheme({ ...theme, primaryHex: e.target.value })}
                      className="h-9 text-xs font-mono"
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Warna Aksen (Hex)</Label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={theme.accentHex}
                      onChange={(e) => setTheme({ ...theme, accentHex: e.target.value })}
                      className="h-9 w-10 rounded border bg-transparent cursor-pointer"
                    />
                    <Input
                      value={theme.accentHex}
                      onChange={(e) => setTheme({ ...theme, accentHex: e.target.value })}
                      className="h-9 text-xs font-mono"
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Tipografi</Label>
                  <select
                    value={theme.fontFamily}
                    onChange={(e) =>
                      setTheme({ ...theme, fontFamily: e.target.value as FontFamilyKey })
                    }
                    className="w-full h-9 rounded-md border bg-background px-2.5 text-xs"
                  >
                    <option value="geist">Geist Sans</option>
                    <option value="inter">Inter</option>
                    <option value="plus_jakarta">Plus Jakarta Sans</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Radius Sudut</Label>
                  <select
                    value={theme.radiusScale}
                    onChange={(e) =>
                      setTheme({ ...theme, radiusScale: e.target.value as RadiusScaleKey })
                    }
                    className="w-full h-9 rounded-md border bg-background px-2.5 text-xs"
                  >
                    <option value="sharp">Tegas (Sharp)</option>
                    <option value="default">Standar (Default)</option>
                    <option value="rounded">Membulat (Rounded)</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Mode Warna Default</Label>
                  <select
                    value={theme.defaultColorMode}
                    onChange={(e) =>
                      setTheme({ ...theme, defaultColorMode: e.target.value as ColorModeKey })
                    }
                    className="w-full h-9 rounded-md border bg-background px-2.5 text-xs"
                  >
                    <option value="system">Ikuti Sistem</option>
                    <option value="light">Terang (Light)</option>
                    <option value="dark">Gelap (Dark)</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isPending}
                  className="text-xs gap-1.5"
                  onClick={handleSaveThemeDraft}
                >
                  <Save className="h-3.5 w-3.5" />
                  Simpan Draft Tema
                </Button>
                {canPublish && (
                  <Button
                    type="button"
                    size="sm"
                    disabled={isPending}
                    className="text-xs gap-1.5"
                    onClick={() => {
                      setReason("");
                      setPublishModal({
                        kind: "theme",
                        title: "Publikasikan Tema Visual Platform",
                        description:
                          "Token warna, nama platform, dan radius baru akan aktif secara global di seluruh website.",
                      });
                    }}
                  >
                    <Rocket className="h-3.5 w-3.5" />
                    Publikasikan Tema
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 2: PAGE BUILDER (6 STRUCTURED BLOCKS + MULTI-VIEWPORT PREVIEW + REVISIONS) */}
      {activeTab === "pages" && (
        <div className="space-y-5">
          {/* Page selector bar */}
          <Card>
            <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <Label className="text-xs font-semibold">Halaman:</Label>
                <select
                  value={selectedSlug}
                  onChange={(e) => handleSelectPage(e.target.value)}
                  className="h-9 rounded-md border bg-background px-3 text-xs font-medium"
                >
                  {pages.map((p) => (
                    <option key={p.slug} value={p.slug}>
                      {p.slug === "home" ? "/ (Beranda Utama)" : `/p/${p.slug}`} — {p.title}
                    </option>
                  ))}
                </select>
                <Input
                  value={pageTitle}
                  onChange={(e) => setPageTitle(e.target.value)}
                  placeholder="Judul halaman"
                  className="h-9 w-48 text-xs"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-9 text-xs gap-1"
                  onClick={() => setNewPageOpen(true)}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Halaman Baru
                </Button>
                <Link
                  href={selectedSlug === "home" ? "/" : `/p/${selectedSlug}`}
                  target="_blank"
                >
                  <Button type="button" size="sm" variant="ghost" className="h-9 text-xs gap-1">
                    <ExternalLink className="h-3.5 w-3.5" />
                    Buka Live
                  </Button>
                </Link>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={isPending}
                  className="h-9 text-xs gap-1.5"
                  onClick={handleSavePageDraft}
                >
                  <Save className="h-3.5 w-3.5" />
                  Simpan Draft
                </Button>
                {canPublish && (
                  <Button
                    type="button"
                    size="sm"
                    disabled={isPending}
                    className="h-9 text-xs gap-1.5"
                    onClick={() => {
                      setReason("");
                      setPublishModal({
                        kind: "page",
                        title: `Publikasikan Halaman "${selectedSlug}"`,
                        description:
                          "Versi revisi baru akan dibuat dan langsung menggantikan tampilan live untuk seluruh pengunjung.",
                      });
                    }}
                  >
                    <Rocket className="h-3.5 w-3.5" />
                    Publikasikan
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            {/* Left column: Block list & controls */}
            <div className="xl:col-span-5 space-y-3">
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Tambah Blok Tervalidasi ({blocks.length}/20)
                  </CardTitle>
                </CardHeader>
                <CardContent className="flex flex-wrap gap-1.5">
                  {(
                    [
                      ["hero", "Hero"],
                      ["banner", "Banner"],
                      ["feature_grid", "Feature Grid"],
                      ["stats", "Stats"],
                      ["faq", "FAQ"],
                      ["cta", "CTA"],
                    ] as const
                  ).map(([type, label]) => (
                    <Button
                      key={type}
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={blocks.length >= 20}
                      className="h-7 text-[11px] gap-1"
                      onClick={() => {
                        const nextCounter = blockCounter + 1;
                        setBlockCounter(nextCounter);
                        const nb = createDefaultBlock(type, nextCounter);
                        setBlocks((prev) => [...prev, nb]);
                        setExpandedBlockId(nb.id);
                      }}
                    >
                      <Plus className="h-3 w-3" />
                      {label}
                    </Button>
                  ))}
                </CardContent>
              </Card>

              <div className="space-y-2.5">
                {blocks.map((block, idx) => (
                  <BlockEditorCard
                    key={block.id}
                    block={block}
                    index={idx}
                    total={blocks.length}
                    expanded={expandedBlockId === block.id}
                    onToggleExpand={() =>
                      setExpandedBlockId((cur) => (cur === block.id ? null : block.id))
                    }
                    onChange={(next) =>
                      setBlocks((prev) => prev.map((b, i) => (i === idx ? next : b)))
                    }
                    onMove={(dir) => {
                      const target = idx + dir;
                      if (target < 0 || target >= blocks.length) return;
                      setBlocks((prev) => {
                        const copy = [...prev];
                        const [moved] = copy.splice(idx, 1);
                        copy.splice(target, 0, moved);
                        return copy;
                      });
                    }}
                    onDelete={() => {
                      if (blocks.length <= 1) return;
                      setBlocks((prev) => prev.filter((_, i) => i !== idx));
                    }}
                  />
                ))}
              </div>

              {/* Revision History */}
              {currentPageObj && currentPageObj.revisions.length > 0 && (
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-xs font-semibold flex items-center gap-1.5">
                      <History className="h-3.5 w-3.5" />
                      Riwayat Revisi &amp; Rollback ({currentPageObj.revisions.length})
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="p-0 divide-y text-xs">
                    {currentPageObj.revisions.map((rev) => {
                      const isLive = rev.id === currentPageObj.publishedRevisionId;
                      return (
                        <div
                          key={rev.id}
                          className="px-4 py-2.5 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono font-semibold">v{rev.version}</span>
                              {isLive && (
                                <Badge variant="default" className="text-[10px]">
                                  Live
                                </Badge>
                              )}
                              <span className="text-[11px] text-muted-foreground truncate">
                                {rev.createdAtLabel}
                              </span>
                            </div>
                            <p className="text-[11px] text-muted-foreground truncate">
                              {rev.note || "Tanpa catatan"} · {rev.authorEmail || "Pengelola"}
                            </p>
                          </div>
                          {canPublish && !isLive && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={isPending}
                              className="h-7 text-[11px] gap-1 shrink-0"
                              onClick={() => {
                                setReason("");
                                setPublishModal({
                                  kind: "rollback",
                                  title: `Rollback ke Revisi v${rev.version}`,
                                  description: `Halaman "${selectedSlug}" akan dikembalikan ke snapshot v${rev.version} dan langsung dipublikasikan.`,
                                  revisionId: rev.id,
                                });
                              }}
                            >
                              <RotateCcw className="h-3 w-3" />
                              Pulihkan
                            </Button>
                          )}
                        </div>
                      );
                    })}
                  </CardContent>
                </Card>
              )}
            </div>

            {/* Right column: Multi-Viewport Live Preview */}
            <div className="xl:col-span-7 space-y-3">
              <Card>
                <CardHeader className="py-3 px-4 border-b flex flex-wrap flex-row items-center justify-between gap-2">
                  <div>
                    <CardTitle className="text-xs font-semibold">
                      Live Preview Draft (Read-Only Layout Preview)
                    </CardTitle>
                    <CardDescription className="text-[11px]">
                      Simulasi tampilan tanpa menyentuh sesi akun pengguna lain (tanpa impersonation).
                    </CardDescription>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex rounded-md border p-0.5">
                      <Button
                        type="button"
                        size="sm"
                        variant={previewPerspective === "guest" ? "default" : "ghost"}
                        className="h-6 px-2 text-[11px]"
                        onClick={() => setPreviewPerspective("guest")}
                      >
                        Guest
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={previewPerspective === "member" ? "default" : "ghost"}
                        className="h-6 px-2 text-[11px]"
                        onClick={() => setPreviewPerspective("member")}
                      >
                        Member
                      </Button>
                    </div>
                    <div className="inline-flex rounded-md border p-0.5">
                      <Button
                        type="button"
                        size="icon"
                        variant={viewport === "desktop" ? "default" : "ghost"}
                        className="h-6 w-7"
                        title="Desktop (100%)"
                        onClick={() => setViewport("desktop")}
                      >
                        <Monitor className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant={viewport === "tablet" ? "default" : "ghost"}
                        className="h-6 w-7"
                        title="Tablet (768px)"
                        onClick={() => setViewport("tablet")}
                      >
                        <Tablet className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant={viewport === "mobile" ? "default" : "ghost"}
                        className="h-6 w-7"
                        title="Mobile (390px)"
                        onClick={() => setViewport("mobile")}
                      >
                        <Smartphone className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="p-4 bg-muted/30 overflow-x-auto">
                  <div
                    className={`mx-auto w-full ${previewWidthClass} rounded-xl border bg-background p-5 sm:p-8 shadow-sm transition-all`}
                  >
                    <SiteBlockRenderer
                      blocks={blocks}
                      theme={theme}
                      liveStats={liveStats}
                      isLoggedIn={previewPerspective === "member"}
                      previewMode
                    />
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: NAVIGATION BUILDER */}
      {activeTab === "nav" && (
        <Card>
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <CardTitle className="text-sm font-semibold">
                  Navigation Builder (Header &amp; Footer Publik)
                </CardTitle>
                <CardDescription className="text-xs">
                  Atur daftar tautan global, urutan tampil, dan visibilitas berdasar status login.
                </CardDescription>
              </div>
              <div className="inline-flex rounded-lg border p-0.5 bg-muted/40">
                <Button
                  type="button"
                  size="sm"
                  variant={navSlot === "HEADER" ? "default" : "ghost"}
                  className="h-7 text-xs"
                  onClick={() => setNavSlot("HEADER")}
                >
                  Header ({headerNav.length})
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={navSlot === "FOOTER" ? "default" : "ghost"}
                  className="h-7 text-xs"
                  onClick={() => setNavSlot("FOOTER")}
                >
                  Footer ({footerNav.length})
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-lg border border-amber-300/70 bg-amber-50/70 dark:border-amber-900 dark:bg-amber-950/30 p-3 flex items-start gap-2 text-xs text-amber-950 dark:text-amber-100">
              <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
              <span>
                <strong>Pengingat Keamanan:</strong> Menyembunyikan menu tidak menggantikan
                authorization route. Seluruh rute privat dan admin tetap diproteksi di sisi server.
              </span>
            </div>

            <div className="space-y-2.5">
              {activeNavList.map((item, idx) => (
                <div
                  key={item.id}
                  className="grid grid-cols-1 md:grid-cols-12 gap-2 p-3 rounded-xl border bg-card items-center"
                >
                  <Input
                    value={item.label}
                    onChange={(e) => {
                      const copy = [...activeNavList];
                      copy[idx] = { ...item, label: e.target.value };
                      setActiveNavList(copy);
                    }}
                    placeholder="Label menu"
                    className="md:col-span-3 h-8 text-xs"
                  />
                  <Input
                    value={item.href}
                    onChange={(e) => {
                      const copy = [...activeNavList];
                      copy[idx] = { ...item, href: e.target.value };
                      setActiveNavList(copy);
                    }}
                    placeholder="/p/about atau https://..."
                    className="md:col-span-4 h-8 text-xs font-mono"
                  />
                  <select
                    value={item.visibility}
                    onChange={(e) => {
                      const copy = [...activeNavList];
                      copy[idx] = {
                        ...item,
                        visibility: e.target.value as "ALL" | "GUEST_ONLY" | "AUTH_ONLY",
                      };
                      setActiveNavList(copy);
                    }}
                    className="md:col-span-2 h-8 rounded-md border bg-background px-2 text-xs"
                  >
                    <option value="ALL">Semua</option>
                    <option value="GUEST_ONLY">Tamu Saja</option>
                    <option value="AUTH_ONLY">Login Saja</option>
                  </select>
                  <label className="md:col-span-1 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                    <input
                      type="checkbox"
                      checked={item.external}
                      onChange={(e) => {
                        const copy = [...activeNavList];
                        copy[idx] = { ...item, external: e.target.checked };
                        setActiveNavList(copy);
                      }}
                    />
                    Tab Baru
                  </label>
                  <div className="md:col-span-2 flex items-center justify-end gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7"
                      disabled={idx === 0}
                      onClick={() => {
                        const copy = [...activeNavList];
                        const [moved] = copy.splice(idx, 1);
                        copy.splice(idx - 1, 0, moved);
                        setActiveNavList(copy);
                      }}
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7"
                      disabled={idx === activeNavList.length - 1}
                      onClick={() => {
                        const copy = [...activeNavList];
                        const [moved] = copy.splice(idx, 1);
                        copy.splice(idx + 1, 0, moved);
                        setActiveNavList(copy);
                      }}
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-red-600"
                      onClick={() =>
                        setActiveNavList(activeNavList.filter((_, i) => i !== idx))
                      }
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={activeNavList.length >= 12}
                className="text-xs gap-1"
                onClick={() => {
                  const nextCounter = blockCounter + 1;
                  setBlockCounter(nextCounter);
                  setActiveNavList([
                    ...activeNavList,
                    {
                      id: `nav-${nextCounter}`,
                      label: "Tautan Baru",
                      href: "/p/about",
                      external: false,
                      visibility: "ALL",
                      order: activeNavList.length + 1,
                    },
                  ]);
                }}
              >
                <Plus className="h-3.5 w-3.5" />
                Tambah Tautan ({activeNavList.length}/12)
              </Button>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={isPending}
                  className="text-xs gap-1.5"
                  onClick={handleSaveNavDraft}
                >
                  <Save className="h-3.5 w-3.5" />
                  Simpan Draft
                </Button>
                {canPublish && (
                  <Button
                    type="button"
                    size="sm"
                    disabled={isPending}
                    className="text-xs gap-1.5"
                    onClick={() => {
                      setReason("");
                      setPublishModal({
                        kind: "nav",
                        title: `Publikasikan Navigasi ${navSlot}`,
                        description:
                          "Susunan tautan navigasi baru akan langsung tampil pada halaman publik.",
                      });
                    }}
                  >
                    <Rocket className="h-3.5 w-3.5" />
                    Publikasikan {navSlot}
                  </Button>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* New Page Modal */}
      <Dialog open={newPageOpen} onOpenChange={setNewPageOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base">Buat Halaman Kustom Baru</DialogTitle>
            <DialogDescription className="text-xs">
              Halaman akan tersedia di rute <span className="font-mono">/p/[slug]</span> setelah
              dipublikasikan.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="space-y-1">
              <Label className="text-xs">Slug URL (huruf kecil, angka, tanda hubung)</Label>
              <Input
                value={newPageSlug}
                onChange={(e) => setNewPageSlug(e.target.value)}
                placeholder="contoh: komunitas-belajar"
                className="h-9 text-xs font-mono"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Judul Halaman</Label>
              <Input
                value={newPageTitle}
                onChange={(e) => setNewPageTitle(e.target.value)}
                placeholder="Komunitas Belajar Orbit"
                className="h-9 text-xs"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setNewPageOpen(false)}>
              Batal
            </Button>
            <Button size="sm" disabled={isPending} onClick={handleCreatePage}>
              {isPending ? "Membuat..." : "Buat Draft Halaman"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Publish / Rollback Confirm Modal */}
      <Dialog
        open={Boolean(publishModal)}
        onOpenChange={(open) => !open && setPublishModal(null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base">{publishModal?.title}</DialogTitle>
            <DialogDescription className="text-xs">{publishModal?.description}</DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label className="text-xs">Catatan Audit Publikasi (Wajib, min. 5 karakter)</Label>
            <Textarea
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Contoh: Pembaruan hero & FAQ beranda untuk peluncuran publik semester baru."
              className="text-xs"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setPublishModal(null)}>
              Batal
            </Button>
            <Button size="sm" disabled={isPending} onClick={handleConfirmPublishOrRollback}>
              {isPending ? "Memproses..." : "Konfirmasi & Publikasikan"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
