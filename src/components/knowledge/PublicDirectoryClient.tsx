"use client";

import React, { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  BookOpen,
  Copy,
  Eye,
  GitFork,
  Globe,
  LogIn,
  Search,
  User,
  X,
} from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DOCUMENT_TYPE_MAP,
  DOCUMENT_TYPE_OPTIONS,
  type StudyDocumentType,
} from "@/lib/knowledge/knowledge-logic";
import type { StudyDocumentCardDto } from "@/lib/knowledge/knowledge-queries";
import { PaginationBar } from "@/components/ui/pagination-bar";

interface PublicDirectoryClientProps {
  items: StudyDocumentCardDto[];
  total: number;
  page?: number;
  totalPages?: number;
  pageSize?: number;
  courses: { id: string; name: string; code: string | null }[];
  isLoggedIn: boolean;
  initialQuery: {
    search: string;
    type: string;
    courseId: string;
    sort: string;
  };
}

export function PublicDirectoryClient({
  items,
  total,
  page = 1,
  totalPages = 1,
  pageSize = 12,
  courses,
  isLoggedIn,
  initialQuery,
}: PublicDirectoryClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [search, setSearch] = useState(initialQuery.search);
  const [type, setType] = useState(initialQuery.type || "ALL");
  const [courseId, setCourseId] = useState(initialQuery.courseId || "ALL");
  const [sort, setSort] = useState(initialQuery.sort || "recent");

  const applyFilters = (next: {
    search?: string;
    type?: string;
    courseId?: string;
    sort?: string;
    page?: number;
  }) => {
    const q = next.search !== undefined ? next.search : search;
    const t = next.type !== undefined ? next.type : type;
    const c = next.courseId !== undefined ? next.courseId : courseId;
    const s = next.sort !== undefined ? next.sort : sort;
    const p = next.page !== undefined ? next.page : 1;

    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    if (t && t !== "ALL") params.set("type", t);
    if (c && c !== "ALL") params.set("courseId", c);
    if (s && s !== "recent") params.set("sort", s);
    if (p > 1) params.set("page", String(p));

    const qs = params.toString();
    startTransition(() => {
      router.replace(qs ? `/knowledge?${qs}` : "/knowledge");
    });
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      if (search !== initialQuery.search) {
        applyFilters({ search });
      }
    }, 320);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Header */}
      <header className="border-b border-border bg-card/80 backdrop-blur-xs">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition hover:text-foreground"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Beranda</span>
            </Link>
            <div>
              <div className="flex items-center gap-2">
                <Globe className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <h1 className="text-lg font-bold tracking-tight">
                  Perpustakaan Pengetahuan Publik Orbit
                </h1>
              </div>
              <p className="text-xs text-muted-foreground">
                Kumpulan catatan, ringkasan, dan cheat sheet terkurasi yang disetujui moderator.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isLoggedIn ? (
              <Link
                href="/app/knowledge"
                className="inline-flex h-9 items-center gap-2 rounded-lg bg-primary px-3.5 text-xs font-semibold text-primary-foreground transition hover:opacity-90"
              >
                <BookOpen className="h-3.5 w-3.5" />
                <span>Ruang Pengetahuanku</span>
              </Link>
            ) : (
              <Link
                href="/login?redirect=/knowledge"
                className="inline-flex h-9 items-center gap-2 rounded-lg bg-primary px-3.5 text-xs font-semibold text-primary-foreground transition hover:opacity-90"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>Masuk untuk Menyalin</span>
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
        {/* Filters */}
        <div className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari judul, ringkasan, isi, atau penulis..."
              className="h-9 w-full rounded-lg border border-border bg-background pr-8 pl-9 text-sm focus:border-primary focus:outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  applyFilters({ search: "" });
                }}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={type}
              onValueChange={(val) => {
                const nextType = val || "ALL";
                setType(nextType);
                applyFilters({ type: nextType });
              }}
            >
              <SelectTrigger className="h-9 w-[150px] text-xs">
                <SelectValue placeholder="Semua Tipe" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Semua Tipe</SelectItem>
                {DOCUMENT_TYPE_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={courseId}
              onValueChange={(val) => {
                const nextCourse = val || "ALL";
                setCourseId(nextCourse);
                applyFilters({ courseId: nextCourse });
              }}
            >
              <SelectTrigger className="h-9 w-[180px] text-xs">
                <SelectValue placeholder="Semua Mata Kuliah" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Semua Mata Kuliah</SelectItem>
                {courses.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.code ? `${c.code} · ` : ""}
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={sort}
              onValueChange={(val) => {
                const nextSort = val || "recent";
                setSort(nextSort);
                applyFilters({ sort: nextSort });
              }}
            >
              <SelectTrigger className="h-9 w-[145px] text-xs">
                <SelectValue placeholder="Urutkan" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="recent">Terbaru</SelectItem>
                <SelectItem value="popular">Paling Banyak Dilihat</SelectItem>
                <SelectItem value="copied">Paling Banyak Disalin</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Status Count */}
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>
            Menampilkan <strong className="text-foreground">{items.length}</strong> dari{" "}
            <strong className="text-foreground">{total}</strong> catatan publik
          </span>
          {isPending && <span>Memuat...</span>}
        </div>

        {/* Grid */}
        {items.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border bg-card/50 px-6 py-16 text-center">
            <Globe className="mx-auto mb-3 h-10 w-10 text-muted-foreground/50" />
            <h2 className="text-sm font-semibold text-foreground">
              Belum ada catatan publik yang cocok
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Coba ubah kata kunci atau filter di atas.
            </p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((item) => {
              const typeCfg = DOCUMENT_TYPE_MAP[item.type as StudyDocumentType];
              const targetUrl = item.shareSlug ? `/knowledge/${item.shareSlug}` : `/knowledge/${item.id}`;
              return (
                <Link
                  key={item.id}
                  href={targetUrl}
                  className="group flex flex-col justify-between rounded-2xl border border-border bg-card p-5 transition hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-sm"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-medium text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                        {typeCfg?.label ?? item.type}
                      </span>
                      {item.forkedFrom && (
                        <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                          <GitFork className="h-3 w-3" />
                          Adaptasi
                        </span>
                      )}
                    </div>

                    <h2 className="line-clamp-2 text-base font-semibold tracking-tight text-foreground group-hover:text-indigo-600 dark:group-hover:text-indigo-400">
                      {item.title}
                    </h2>

                    {item.excerpt && (
                      <p className="line-clamp-3 text-xs leading-relaxed text-muted-foreground">
                        {item.excerpt}
                      </p>
                    )}

                    {item.course && (
                      <div className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400">
                        {item.course.code ? `${item.course.code} · ` : ""}
                        {item.course.name}
                      </div>
                    )}
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-border/60 pt-3 text-[11px] text-muted-foreground">
                    <span className="inline-flex items-center gap-1 truncate font-medium text-foreground/85">
                      <User className="h-3 w-3 shrink-0" />
                      <span className="truncate">{item.owner.name}</span>
                    </span>
                    <div className="flex shrink-0 items-center gap-2.5">
                      <span className="inline-flex items-center gap-1">
                        <Eye className="h-3 w-3" />
                        {item.viewCount}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Copy className="h-3 w-3" />
                        {item.copyCount}
                      </span>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}

        <PaginationBar
          page={page}
          totalPages={totalPages}
          totalItems={total}
          pageSize={pageSize}
          itemLabel="dokumen publik"
          disabled={isPending}
          onPageChange={(nextPage) => {
            applyFilters({ page: nextPage });
            if (typeof window !== "undefined") {
              window.scrollTo({ top: 0, behavior: "smooth" });
            }
          }}
        />
      </main>
    </div>
  );
}
