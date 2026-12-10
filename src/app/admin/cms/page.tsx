import { Metadata } from "next";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requirePlatformPermission } from "@/lib/platform/auth";
import { hasPlatformPermission } from "@/lib/platform/permissions";
import { DEFAULT_CMS_DOCUMENTS } from "@/lib/platform/defaults";
import { CMS_CATEGORIES, type CmsCategory } from "@/lib/platform/schemas";
import { formatWib } from "@/lib/datetime";
import { AdminCmsClient, type CmsDocView } from "@/components/admin/AdminCmsClient";
import { FileText } from "lucide-react";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "CMS Halaman Global Platform",
  description:
    "Kelola halaman About, FAQ, Changelog, Privasi, Ketentuan, dan dokumentasi platform secara terisolasi.",
};

function makeStarterProse(title: string, desc: string): Record<string, unknown> {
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
        content: [{ type: "text", text: desc }],
      },
    ],
  };
}

export default async function AdminCmsPage() {
  let session;
  try {
    session = await requirePlatformPermission("platform.cms.edit");
  } catch {
    redirect("/admin");
  }

  const dbDocs = await prisma.siteCmsDocument.findMany({
    orderBy: { slug: "asc" },
    include: {
      revisions: {
        orderBy: { version: "desc" },
        take: 12,
        include: {
          createdBy: { select: { email: true } },
        },
      },
    },
  });

  const bySlug = new Map<string, CmsDocView>();

  for (const def of DEFAULT_CMS_DOCUMENTS) {
    bySlug.set(def.slug, {
      slug: def.slug,
      title: def.title,
      category: def.category,
      seoDescription: def.seoDescription,
      isPublished: false,
      publishedVersion: null,
      draftContent: makeStarterProse(def.title, def.seoDescription),
      revisions: [],
    });
  }

  for (const row of dbDocs) {
    const draftRev =
      row.revisions.find((r) => r.id === row.draftRevisionId) ?? row.revisions[0] ?? null;
    const pubRev = row.revisions.find((r) => r.id === row.publishedRevisionId) ?? null;
    const validCat = CMS_CATEGORIES.includes(row.category as CmsCategory)
      ? (row.category as CmsCategory)
      : "INFO";

    bySlug.set(row.slug, {
      slug: row.slug,
      title: row.title,
      category: validCat,
      seoDescription: row.seoDescription ?? "",
      isPublished: Boolean(pubRev),
      publishedVersion: pubRev?.version ?? null,
      draftContent:
        draftRev && typeof draftRev.content === "object" && draftRev.content !== null
          ? (draftRev.content as Record<string, unknown>)
          : makeStarterProse(row.title, row.seoDescription ?? ""),
      revisions: row.revisions.map((r) => ({
        id: r.id,
        version: r.version,
        note: r.note,
        createdAtLabel: formatWib(r.createdAt, "datetime-short"),
        authorEmail: r.createdBy?.email ?? null,
      })),
    });
  }

  const canPublish = hasPlatformPermission(
    session.profile!.platformRole,
    "platform.cms.publish"
  );

  return (
    <div className="space-y-6">
      <div className="border-b pb-4">
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight flex items-center gap-2">
          <FileText className="h-5 w-5 text-purple-600" />
          Platform Content Management System (CMS)
        </h1>
        <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
          Menggunakan editor Tiptap secara terisolasi di tabel{" "}
          <span className="font-mono">site_cms_documents</span> — tidak pernah bercampur dengan{" "}
          <span className="font-mono">StudyDocument</span> privat milik pengguna.
        </p>
      </div>

      <AdminCmsClient documents={Array.from(bySlug.values())} canPublish={canPublish} />
    </div>
  );
}
