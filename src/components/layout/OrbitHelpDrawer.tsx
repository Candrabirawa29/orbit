"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowRight,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Compass,
  FlaskConical,
  HelpCircle,
  Lightbulb,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  ORBIT_PAGE_GUIDES,
  filterOrbitHelpContent,
  resolvePageGuideByPath,
  type OrbitGuidePageId,
} from "@/lib/help/orbit-guide";

type HelpTab = "guide" | "science";

export function OrbitHelpDrawer() {
  const pathname = usePathname() || "/app";
  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<HelpTab>("guide");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedGuideId, setSelectedGuideId] = useState<OrbitGuidePageId | null>(null);
  const [openFaqIds, setOpenFaqIds] = useState<Record<string, boolean>>({});
  const [openCitationIds, setOpenCitationIds] = useState<Record<string, boolean>>({});
  const [highlightedScienceId, setHighlightedScienceId] = useState<string | null>(null);

  const detectedGuide = useMemo(() => resolvePageGuideByPath(pathname), [pathname]);

  // Reset selected guide override saat pindah halaman
  useEffect(() => {
    setSelectedGuideId(null);
  }, [pathname]);

  // Shortcut keyboard Shift + ? (hanya jika tidak sedang mengetik di input/editor)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "?" || e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable ||
          Boolean(target.closest("[contenteditable='true']")))
      ) {
        return;
      }
      e.preventDefault();
      setOpen((prev) => !prev);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const activeGuide = useMemo(() => {
    if (!selectedGuideId) return detectedGuide;
    return ORBIT_PAGE_GUIDES.find((g) => g.id === selectedGuideId) ?? detectedGuide;
  }, [detectedGuide, selectedGuideId]);

  const { guides: filteredGuides, faqs: filteredFaqs, insights: filteredInsights } = useMemo(
    () => filterOrbitHelpContent(searchQuery),
    [searchQuery]
  );

  const orderedFaqs = useMemo(() => {
    if (searchQuery.trim()) return filteredFaqs;
    return [...filteredFaqs].sort((a, b) => {
      const aRel = a.pageIds.includes(activeGuide.id) ? 1 : 0;
      const bRel = b.pageIds.includes(activeGuide.id) ? 1 : 0;
      return bRel - aRel;
    });
  }, [activeGuide.id, filteredFaqs, searchQuery]);

  const orderedInsights = useMemo(() => {
    if (searchQuery.trim()) return filteredInsights;
    return [...filteredInsights].sort((a, b) => {
      const aRel = activeGuide.relatedScienceIds.includes(a.id) ? 1 : 0;
      const bRel = activeGuide.relatedScienceIds.includes(b.id) ? 1 : 0;
      return bRel - aRel;
    });
  }, [activeGuide.relatedScienceIds, filteredInsights, searchQuery]);

  const toggleFaq = (id: string) => {
    setOpenFaqIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const toggleCitations = (id: string) => {
    setOpenCitationIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const jumpToScienceCard = (scienceId?: string) => {
    setSearchQuery("");
    setActiveTab("science");
    if (scienceId) {
      setHighlightedScienceId(scienceId);
      setOpenCitationIds((prev) => ({ ...prev, [scienceId]: true }));
    }
  };

  const isSearching = searchQuery.trim().length > 0;

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-9 w-9 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/70"
            title="Panduan & Sains Belajar Orbit (Shift + ?)"
            aria-label="Buka Panduan & Sains Orbit"
          >
            <HelpCircle className="h-[18px] w-[18px]" />
          </Button>
        }
      />

      <SheetContent
        side="right"
        className="w-full sm:max-w-[460px] p-0 gap-0 flex flex-col bg-background pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]"
      >
        {/* Sticky Header */}
        <div className="border-b border-border bg-card/80 px-5 pt-5 pb-3.5 space-y-3 shrink-0">
          <SheetHeader className="p-0 pr-7 space-y-1">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 text-primary shrink-0">
                <BookOpen className="h-3.5 w-3.5" />
              </span>
              <SheetTitle className="text-base font-bold tracking-tight">
                Panduan &amp; Sains Orbit
              </SheetTitle>
              <kbd className="hidden sm:inline-flex items-center rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                Shift + ?
              </kbd>
            </div>
            <SheetDescription className="text-xs text-muted-foreground">
              Cara pakai tiap fitur beserta prinsip belajar efektif dari literatur riset.
            </SheetDescription>
          </SheetHeader>

          {/* Instant 0ms Search */}
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari fitur, pertanyaan, atau riset (mis. FSRS, Flowtime, napas)..."
              className="h-9 w-full rounded-lg border border-input bg-background pl-8 pr-8 text-xs text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Bersihkan pencarian"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* 2-Tab Segmented Switcher */}
          <div
            role="tablist"
            aria-label="Mode Panduan Orbit"
            className="grid grid-cols-2 gap-1 rounded-xl border border-border/80 bg-muted/40 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "guide"}
              onClick={() => setActiveTab("guide")}
              className={`inline-flex h-8 items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition ${
                activeTab === "guide"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Compass className="h-3.5 w-3.5" />
              <span>Cara Pakai</span>
              {isSearching && (
                <span className="rounded-full bg-muted px-1.5 text-[10px] font-medium text-muted-foreground">
                  {filteredFaqs.length + filteredGuides.length}
                </span>
              )}
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "science"}
              onClick={() => setActiveTab("science")}
              className={`inline-flex h-8 items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition ${
                activeTab === "science"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <FlaskConical className="h-3.5 w-3.5" />
              <span>Sains Belajar</span>
              <span className="rounded-full bg-muted px-1.5 text-[10px] font-medium text-muted-foreground">
                {filteredInsights.length}
              </span>
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {activeTab === "guide" ? (
            <>
              {/* Context-Aware Guide Card (ketika tidak sedang mencari) */}
              {!isSearching ? (
                <section className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      {selectedGuideId && selectedGuideId !== detectedGuide.id
                        ? `Panduan: ${activeGuide.pageLabel}`
                        : `Sedang Kamu Buka · ${activeGuide.pageLabel}`}
                    </span>
                    {selectedGuideId && selectedGuideId !== detectedGuide.id && (
                      <button
                        type="button"
                        onClick={() => setSelectedGuideId(null)}
                        className="text-[11px] font-medium text-muted-foreground hover:text-foreground underline underline-offset-2"
                      >
                        Kembali ke halaman ini
                      </button>
                    )}
                  </div>

                  <div className="rounded-2xl border border-border bg-card p-4 space-y-3.5 shadow-2xs">
                    <div>
                      <h3 className="text-sm font-bold text-foreground leading-snug">
                        {activeGuide.headline}
                      </h3>
                      <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
                        {activeGuide.summary}
                      </p>
                    </div>

                    <ol className="space-y-2.5">
                      {activeGuide.steps.map((s) => (
                        <li key={s.step} className="flex items-start gap-2.5">
                          <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground font-mono text-[11px] font-bold">
                            {s.step}
                          </span>
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-foreground">{s.title}</p>
                            <p className="mt-0.5 text-[11px] text-muted-foreground leading-relaxed">
                              {s.detail}
                            </p>
                          </div>
                        </li>
                      ))}
                    </ol>

                    {activeGuide.quickTips.length > 0 && (
                      <div className="rounded-xl border border-border/70 bg-muted/35 p-3 space-y-1.5">
                        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-foreground">
                          <Lightbulb className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                          <span>Tips Praktis</span>
                        </div>
                        {activeGuide.quickTips.map((tip, idx) => (
                          <p key={idx} className="text-[11px] text-muted-foreground leading-relaxed">
                            • {tip}
                          </p>
                        ))}
                      </div>
                    )}

                    {activeGuide.relatedScienceIds.length > 0 && (
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3">
                        <button
                          type="button"
                          onClick={() => jumpToScienceCard(activeGuide.relatedScienceIds[0])}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground hover:underline underline-offset-2"
                        >
                          <FlaskConical className="h-3.5 w-3.5 text-primary" />
                          <span>Pelajari riset ilmiah di balik fitur ini</span>
                          <ArrowRight className="h-3 w-3" />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Quick Switcher untuk Intip Panduan Fitur Lain */}
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Lihat Panduan Fitur Lainnya
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {ORBIT_PAGE_GUIDES.map((g) => {
                        const isSelected = activeGuide.id === g.id;
                        return (
                          <button
                            key={g.id}
                            type="button"
                            onClick={() => setSelectedGuideId(g.id)}
                            className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                              isSelected
                                ? "border-primary bg-primary text-primary-foreground"
                                : "border-border bg-card text-muted-foreground hover:text-foreground hover:bg-muted/60"
                            }`}
                          >
                            {g.pageLabel}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </section>
              ) : (
                filteredGuides.length > 0 && (
                  <section className="space-y-2.5">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Panduan Fitur yang Cocok ({filteredGuides.length})
                    </span>
                    <div className="space-y-2">
                      {filteredGuides.map((g) => (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() => {
                            setSelectedGuideId(g.id);
                            setSearchQuery("");
                          }}
                          className="w-full rounded-xl border border-border bg-card p-3 text-left transition hover:border-primary/40 hover:bg-muted/30"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-foreground">
                              {g.pageLabel}
                            </span>
                            <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                          </div>
                          <p className="mt-0.5 text-[11px] text-muted-foreground line-clamp-2">
                            {g.headline}
                          </p>
                        </button>
                      ))}
                    </div>
                  </section>
                )
              )}

              {/* Accordion FAQ */}
              <section className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Yang Sering Ditanyakan ({orderedFaqs.length})
                  </span>
                </div>

                {orderedFaqs.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-border bg-card p-5 text-center space-y-2">
                    <p className="text-xs font-medium text-foreground">
                      Tidak ada FAQ yang cocok untuk &ldquo;{searchQuery}&rdquo;.
                    </p>
                    {filteredInsights.length > 0 && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setActiveTab("science")}
                        className="h-8 text-xs gap-1.5"
                      >
                        <FlaskConical className="h-3.5 w-3.5" />
                        Lihat {filteredInsights.length} hasil di Sains Belajar
                      </Button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {orderedFaqs.map((faq) => {
                      const isExpanded = Boolean(openFaqIds[faq.id]) || isSearching;
                      const isRelevant =
                        !isSearching && faq.pageIds.includes(activeGuide.id);
                      return (
                        <div
                          key={faq.id}
                          className="rounded-xl border border-border bg-card overflow-hidden transition"
                        >
                          <button
                            type="button"
                            onClick={() => toggleFaq(faq.id)}
                            aria-expanded={isExpanded}
                            className="flex w-full items-start justify-between gap-2.5 px-3.5 py-3 text-left hover:bg-muted/40 transition"
                          >
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                                  {faq.category}
                                </span>
                                {isRelevant && (
                                  <span className="rounded bg-amber-500/12 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-300">
                                    Relevan
                                  </span>
                                )}
                              </div>
                              <p className="text-xs font-semibold text-foreground leading-snug">
                                {faq.question}
                              </p>
                            </div>
                            {isExpanded ? (
                              <ChevronUp className="mt-1 h-4 w-4 shrink-0 text-muted-foreground" />
                            ) : (
                              <ChevronDown className="mt-1 h-4 w-4 shrink-0 text-muted-foreground" />
                            )}
                          </button>

                          {isExpanded && (
                            <div className="border-t border-border/60 bg-muted/20 px-3.5 py-3 space-y-2.5">
                              <p className="text-xs text-muted-foreground leading-relaxed">
                                {faq.answer}
                              </p>
                              {faq.actionHref && faq.actionLabel && (
                                <Link
                                  href={faq.actionHref}
                                  onClick={() => setOpen(false)}
                                  className="inline-flex items-center gap-1 text-xs font-semibold text-foreground hover:underline underline-offset-2"
                                >
                                  <span>{faq.actionLabel}</span>
                                  <ArrowRight className="h-3 w-3" />
                                </Link>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </>
          ) : (
            /* Tab 2: Sains Belajar (Micro-Learning Berbasis Jurnal Riset Orbit) */
            <section className="space-y-3">
              <div className="rounded-xl border border-border bg-muted/35 p-3 text-[11px] text-muted-foreground leading-relaxed">
                Setiap modul Orbit diturunkan dari riset <em>learning science</em> &amp; psikologi
                kognitif terpublikasi. Baca ringkasan 20 detik di bawah ini untuk memahami{" "}
                <strong className="text-foreground">mengapa cara belajar ini lebih efektif</strong>.
              </div>

              {orderedInsights.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border bg-card p-6 text-center text-xs text-muted-foreground">
                  Tidak ada topik riset yang cocok untuk &ldquo;{searchQuery}&rdquo;.
                </div>
              ) : (
                <div className="space-y-3">
                  {orderedInsights.map((item) => {
                    const isRelated =
                      !isSearching && activeGuide.relatedScienceIds.includes(item.id);
                    const isHighlighted = highlightedScienceId === item.id;
                    const citationsOpen = Boolean(openCitationIds[item.id]);

                    return (
                      <article
                        key={item.id}
                        className={`rounded-2xl border bg-card p-4 space-y-3 transition ${
                          isHighlighted
                            ? "border-primary shadow-xs"
                            : "border-border hover:border-primary/40"
                        }`}
                      >
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="rounded-md bg-muted px-2 py-0.5 text-[10px] font-semibold text-foreground">
                              {item.featureBadge}
                            </span>
                            <span className="rounded-md bg-emerald-500/12 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                              {item.evidenceStrength}
                            </span>
                            {isRelated && (
                              <span className="rounded-md bg-amber-500/12 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-300">
                                Terkait Halaman Ini
                              </span>
                            )}
                          </div>
                          <h3 className="text-sm font-bold text-foreground leading-snug">
                            {item.title}
                          </h3>
                        </div>

                        {/* Mitos vs Fakta Sains */}
                        <div className="space-y-2 rounded-xl border border-border/70 bg-muted/25 p-3 text-xs">
                          <div className="flex items-start gap-2">
                            <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-rose-500/80" />
                            <p className="text-muted-foreground leading-relaxed">
                              <strong className="text-foreground">Mitos: </strong>
                              {item.myth}
                            </p>
                          </div>
                          <div className="flex items-start gap-2">
                            <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-emerald-500" />
                            <p className="text-foreground/90 leading-relaxed">
                              <strong className="text-foreground">Temuan Sains: </strong>
                              {item.fact}
                            </p>
                          </div>
                        </div>

                        {/* Penerapan di Orbit */}
                        <p className="text-[11px] text-muted-foreground leading-relaxed">
                          <strong className="text-foreground">Di Orbit: </strong>
                          {item.howOrbitApplies}
                        </p>

                        {/* Collapsible Jurnal & Catatan Keterbatasan */}
                        <div className="border-t border-border/60 pt-2.5 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => toggleCitations(item.id)}
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-foreground"
                            >
                              {citationsOpen ? (
                                <ChevronUp className="h-3.5 w-3.5" />
                              ) : (
                                <ChevronDown className="h-3.5 w-3.5" />
                              )}
                              <span>
                                {citationsOpen
                                  ? "Sembunyikan jurnal"
                                  : `Lihat ${item.citations.length} jurnal & batasan`}
                              </span>
                            </button>

                            <Link
                              href={item.featureHref}
                              onClick={() => setOpen(false)}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-foreground hover:underline underline-offset-2"
                            >
                              <span>Coba Fitur</span>
                              <ArrowRight className="h-3 w-3" />
                            </Link>
                          </div>

                          {citationsOpen && (
                            <div className="rounded-lg border border-border/70 bg-muted/30 p-3 space-y-2 text-[11px]">
                              <ul className="space-y-1 text-muted-foreground leading-relaxed">
                                {item.citations.map((cit, idx) => (
                                  <li key={idx}>• {cit}</li>
                                ))}
                              </ul>
                              <p className="border-t border-border/60 pt-2 text-[10px] text-muted-foreground italic">
                                Catatan jujur: {item.honestNote}
                              </p>
                            </div>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          )}
        </div>

        {/* Sticky Footer */}
        <div className="border-t border-border bg-card/80 px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-[11px] shrink-0">
          <Link
            href="/research"
            onClick={() => setOpen(false)}
            className="inline-flex items-center gap-1.5 font-semibold text-foreground hover:underline underline-offset-2"
          >
            <FlaskConical className="h-3.5 w-3.5 text-primary" />
            <span>Daftar Jurnal Lengkap (/research)</span>
          </Link>

          <Link
            href="/app/analytics"
            onClick={() => setOpen(false)}
            className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"
          >
            <Sparkles className="h-3 w-3" />
            <span>Evaluasi personal? AI Coach →</span>
          </Link>
        </div>
      </SheetContent>
    </Sheet>
  );
}
