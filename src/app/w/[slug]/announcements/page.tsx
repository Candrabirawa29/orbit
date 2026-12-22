import { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { getValidatedWorkspacePageContext } from "@/lib/auth/workspace-page";
import { canCreateAnnouncement } from "@/lib/auth/rbac";
import { AnnouncementList } from "@/components/announcements/AnnouncementList";
import { CreateAnnouncementDialog } from "@/components/announcements/CreateAnnouncementDialog";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Pengumuman Ruang",
};

interface WorkspaceAnnouncementsPageProps {
  params: Promise<{ slug: string }>;
}

export default async function WorkspaceAnnouncementsPage({
  params,
}: WorkspaceAnnouncementsPageProps) {
  const { slug } = await params;
  const ctx = await getValidatedWorkspacePageContext(slug);

  const rows = await prisma.announcement.findMany({
    where: {
      workspaceId: ctx.workspace.id,
      deletedAt: null,
    },
    include: {
      createdBy: {
        select: { id: true, name: true },
      },
    },
    orderBy: [{ isPinned: "desc" }, { publishedAt: "desc" }],
  });

  const announcements = rows.map((a) => ({
    ...a,
    createdBy: a.createdBy ?? { id: "", name: "Mantan anggota" },
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-border/70 pb-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Pengumuman — {ctx.workspace.name}
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Informasi resmi dan pemberitahuan penting dari pengurus ruang.
          </p>
        </div>
        {!ctx.workspace.archivedAt && canCreateAnnouncement(ctx) && (
          <CreateAnnouncementDialog workspaceId={ctx.workspace.id} />
        )}
      </div>

      <AnnouncementList context={ctx} announcements={announcements} />
    </div>
  );
}
