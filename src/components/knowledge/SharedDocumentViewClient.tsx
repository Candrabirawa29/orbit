"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  BookOpen,
  Brain,
  Check,
  Clock,
  Copy,
  Edit3,
  Eye,
  GitFork,
  Globe,
  Link2,
  Loader2,
  Share2,
  Sparkles,
  Tag,
  User,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import {
  forkStudyDocumentAction,
  importSharedDocumentRecallCardsAction,
} from "@/actions/knowledge";
import { Button } from "@/components/ui/button";
import { DOCUMENT_TYPE_MAP } from "@/lib/knowledge/knowledge-logic";
import type { StudyDocumentDetailDto } from "@/lib/knowledge/knowledge-queries";
import { KnowledgeReadOnlyViewer } from "./KnowledgeReadOnlyViewer";

interface SharedDocumentViewClientProps {
  doc: StudyDocumentDetailDto;
  mode: "public" | "workspace";
  viewerUserId: string | null;
  workspaceId?: string;
  sharedRecallCardCount?: number;
  backHref: string;
  backLabel: string;
}

export function SharedDocumentViewClient({
  doc,
  mode,
  viewerUserId,
  workspaceId,
  sharedRecallCardCount = 0,
  backHref,
  backLabel,
}: SharedDocumentViewClientProps) {
  const router = useRouter();
  const [forking, setForking] = useState(false);
  const [importingCards, setImportingCards] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const typeInfo = DOCUMENT_TYPE_MAP[doc.type];
  const readingTimeMinutes =
    doc.wordCount > 0 ? Math.max(1, Math.ceil(doc.wordCount / 200)) : 0;
  const isOwner = Boolean(viewerUserId && viewerUserId === doc.owner.id);
  const canFork = Boolean(doc.allowFork || isOwner);
  const canonicalUrl =
    doc.visibility === "PUBLIC" && doc.shareSlug
      ? `/knowledge/${doc.shareSlug}`
      : backHref.startsWith("/w/")
      ? `${backHref.replace(/\/$/, "")}/${doc.id}`
      : `/app/knowledge/${doc.id}`;

  const handleCopyLink = async () => {
    try {
      const origin = typeof window !== "undefined" ? window.location.origin : "";
      await navigator.clipboard.writeText(`${origin}${canonicalUrl}`);
      setCopiedLink(true);
      toast.success("Tautan catatan berhasil disalin.");
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      toast.error("Gagal menyalin tautan.");
    }
  };

  const handleFork = async () => {
    if (!viewerUserId) {
      router.push(`/login?redirect=${encodeURIComponent(canonicalUrl)}`);
      return;
    }
    setForking(true);
    try {
      const res = await forkStudyDocumentAction(doc.id);
      if (!res.success || !res.documentId) {
        toast.error(res.error || "Gagal menyalin dokumen.");
        return;
      }
      toast.success("Disalin ke Ruang Pengetahuanku.");
      router.push(`/app/knowledge/${res.documentId}`);
    } catch {
      toast.error("Terjadi kesalahan saat menyalin dokumen.");
    } finally {
      setForking(false);
    }
  };

  const handleImportCards = async () => {
    if (!workspaceId) return;
    setImportingCards(true);
    try {
      const res = await importSharedDocumentRecallCardsAction(workspaceId, doc.id);
      if (!res.success) {
        toast.error(res.error || "Gagal mengimpor kartu recall.");
        return;
      }
      const imported = res.importedCount ?? 0;
      const skipped = res.skippedCount ?? 0;
      if (imported > 0) {
        toast.success(
          skipped > 0
            ? `${imported} kartu recall diimpor ke FSRS pribadimu (${skipped} sudah ada).`
            : `${imported} kartu recall diimpor ke FSRS pribadimu.`
        );
      } else {
        toast.info("Semua kartu recall dari catatan ini sudah ada di koleksimu.");
      }
    } catch {
      toast.error("Terjadi kesalahan saat mengimpor kartu recall.");
    } finally {
      setImportingCards(false);
    }
  };

  const formattedDate = new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(doc.publishedAt ?? doc.updatedAt));

  return (
    <div className="mx-auto max-w-4xl space-y-5 px-4 py-6 sm:px-6">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href={backHref}
          className="inline-flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium text-muted-foreground transition hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>{backLabel}</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          {doc.visibility === "PUBLIC" ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
              <Globe className="h-3 w-3" />
              {doc.publishStatus === "APPROVED"
                ? "Publik Web"
                : doc.publishStatus === "PENDING"
                ? "Menunggu Moderasi"
                : "Draf Publik"}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-medium text-indigo-700 dark:border-indigo-900/60 dark:bg-indigo-950/40 dark:text-indigo-300">
              <Users className="h-3 w-3" />
              Ruang Belajar
            </span>
          )}

          <Button variant="outline" size="sm" onClick={handleCopyLink} className="gap-1.5">
            {copiedLink ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Share2 className="h-3.5 w-3.5" />}
            <span>{copiedLink ? "Tersalin" : "Salin Tautan"}</span>
          </Button>

          {isOwner && (
            <Link
              href={`/app/knowledge/${doc.id}`}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground transition hover:bg-muted"
            >
              <Edit3 className="h-3.5 w-3.5" />
              <span>Edit Catatan Saya</span>
            </Link>
          )}

          {mode === "workspace" && workspaceId && !isOwner && sharedRecallCardCount > 0 && (
            <Button
              variant="outline"
              size="sm"
              onClick={handleImportCards}
              disabled={importingCards}
              className="gap-1.5"
            >
              {importingCards ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Brain className="h-3.5 w-3.5" />
              )}
              <span>
                {importingCards
                  ? "Mengimpor..."
                  : `Impor ${sharedRecallCardCount} Kartu Recall`}
              </span>
            </Button>
          )}

          {canFork ? (
            <Button size="sm" onClick={handleFork} disabled={forking} className="gap-1.5">
              {forking ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              <span>
                {!viewerUserId
                  ? "Masuk untuk Menyalin"
                  : forking
                  ? "Menyalin..."
                  : "Salin ke Ruang Pengetahuanku"}
              </span>
            </Button>
          ) : (
            <span className="rounded-lg border border-border bg-muted/40 px-2.5 py-1.5 text-[11px] text-muted-foreground">
              Penyalinan dinonaktifkan
            </span>
          )}
        </div>
      </div>

      {/* Pending Banner */}
      {doc.visibility === "PUBLIC" && doc.publishStatus === "PENDING" && (
        <div className="rounded-xl border border-amber-300/70 bg-amber-50/80 px-4 py-3 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/35 dark:text-amber-200">
          Dokumen ini sedang menunggu persetujuan PJ atau Admin sebelum tampil di direktori publik `/knowledge`.
        </div>
      )}

      {/* Main Document Card */}
      <article className="rounded-2xl border border-border bg-card px-6 py-8 shadow-xs sm:px-10">
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-medium text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
            <BookOpen className="h-3 w-3" />
            {typeInfo?.label ?? doc.type}
          </span>
          {doc.course && (
            <span className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/50 px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
              {doc.course.code ? `${doc.course.code} · ` : ""}
              {doc.course.name}
            </span>
          )}
          {doc.tags.map((tag) => (
            <span
              key={tag}
              className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5 text-[11px] text-muted-foreground"
            >
              <Tag className="h-2.5 w-2.5" />#{tag}
            </span>
          ))}
        </div>

        <h1 className="mb-4 text-3xl font-bold tracking-tight text-foreground">{doc.title}</h1>

        {doc.forkedFrom && (
          <div className="mb-4 inline-flex items-center gap-1.5 rounded-lg border border-border bg-muted/40 px-3 py-1.5 text-xs text-muted-foreground">
            <GitFork className="h-3.5 w-3.5 shrink-0" />
            <span>
              Disalin dari <strong className="text-foreground">{doc.forkedFrom.title}</strong> oleh{" "}
              {doc.forkedFrom.authorName}
            </span>
          </div>
        )}

        <div className="mb-6 flex flex-wrap items-center gap-4 border-b border-border/60 pb-4 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
            <User className="h-3.5 w-3.5 text-muted-foreground" />
            {doc.owner.name}
          </span>
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3.5 w-3.5" />
            {doc.wordCount} kata · ~{readingTimeMinutes} mnt baca
          </span>
          <span className="inline-flex items-center gap-1">
            <Eye className="h-3.5 w-3.5" />
            {doc.viewCount} dilihat
          </span>
          <span className="inline-flex items-center gap-1">
            <Copy className="h-3.5 w-3.5" />
            {doc.copyCount} salinan
          </span>
          <span>Diperbarui {formattedDate}</span>
        </div>

        <KnowledgeReadOnlyViewer
          content={
            (doc.content as Record<string, unknown> | null) ?? {
              type: "doc",
              content: [],
            }
          }
          fallbackPlainText={doc.plainText}
        />
      </article>

      {/* Linked Documents Visible to Viewer */}
      {doc.linkedDocuments.length > 0 && (
        <section className="rounded-2xl border border-border bg-card p-5 shadow-xs">
          <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-foreground">
            <Link2 className="h-4 w-4 text-indigo-500" />
            <span>Catatan Terkait yang Dibagikan</span>
          </h2>
          <div className="grid gap-2.5 sm:grid-cols-2">
            {doc.linkedDocuments.map((rel) => {
              const targetHref =
                mode === "public" && rel.visibility === "PUBLIC" && rel.shareSlug
                  ? `/knowledge/${rel.shareSlug}`
                  : backHref.startsWith("/w/")
                  ? `${backHref.replace(/\/$/, "")}/${rel.id}`
                  : `/app/knowledge/${rel.id}`;
              const relType = DOCUMENT_TYPE_MAP[rel.type];
              return (
                <Link
                  key={rel.id}
                  href={targetHref}
                  className="flex items-center justify-between gap-2 rounded-xl border border-border bg-background/60 px-3.5 py-2.5 text-xs transition hover:border-indigo-300 hover:bg-muted/40"
                >
                  <div className="min-w-0">
                    <div className="truncate font-medium text-foreground">{rel.title}</div>
                    <div className="text-[11px] text-muted-foreground">
                      {relType?.label ?? rel.type}
                    </div>
                  </div>
                  <Sparkles className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                </Link>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
