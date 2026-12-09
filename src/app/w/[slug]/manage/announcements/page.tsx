import { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { WorkspaceRole } from "@prisma/client";
import { getValidatedWorkspacePageContext } from "@/lib/auth/workspace-page";
import { AnnouncementList } from "@/components/announcements/AnnouncementList";
import { CreateAnnouncementDialog } from "@/components/announcements/CreateAnnouncementDialog";
import { Megaphone } from "lucide-react";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Kelola Pengumuman Ruang",
};

interface ManageAnnouncementsPageProps {
  params: Promise<{ slug: string }>;
}

export default async function WorkspaceManageAnnouncementsPage({
  params,
}: ManageAnnouncementsPageProps) {
  const { slug } = await params;
  const ctx = await getValidatedWorkspacePageContext(slug, [
    WorkspaceRole.OWNER,
    WorkspaceRole.ADMIN,
    WorkspaceRole.PJ,
  ]);

  const rows = await prisma.announcement.findMany({
    where: {
      workspaceId: ctx.workspace.id,
      deletedAt: null,
    },
    include: {
      createdBy: { select: { id: true, name: true } },
    },
    orderBy: [{ isPinned: "desc" }, { publishedAt: "desc" }],
  });

  const announcements = rows.map((a) => ({
    ...a,
    createdBy: a.createdBy ?? { id: "", name: "Mantan anggota" },
  }));

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight flex items-center gap-2">
            <Megaphone className="h-5 w-5 text-primary" />
            Kelola Pengumuman — {ctx.workspace.name}
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Atur pengumuman internal anggota maupun pengumuman bertanda PUBLIC.
          </p>
        </div>
        <CreateAnnouncementDialog workspaceId={ctx.workspace.id} />
      </div>

      <AnnouncementList context={ctx} announcements={announcements} />
    </div>
  );
}
