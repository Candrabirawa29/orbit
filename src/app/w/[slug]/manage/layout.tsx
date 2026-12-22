import { WorkspaceRole } from "@prisma/client";
import { getValidatedWorkspacePageContext } from "@/lib/auth/workspace-page";
import { WorkspaceManageTabs } from "@/components/workspace/WorkspaceSubnav";

export const dynamic = "force-dynamic";

interface WorkspaceManageLayoutProps {
  children: React.ReactNode;
  params: Promise<{ slug: string }>;
}

export default async function WorkspaceManageLayout({
  children,
  params,
}: WorkspaceManageLayoutProps) {
  const { slug } = await params;
  const ctx = await getValidatedWorkspacePageContext(slug, [
    WorkspaceRole.OWNER,
    WorkspaceRole.ADMIN,
    WorkspaceRole.PJ,
  ]);
  const showAdminTabs =
    ctx.role === WorkspaceRole.OWNER || ctx.role === WorkspaceRole.ADMIN;

  return (
    <div>
      {showAdminTabs && <WorkspaceManageTabs slug={ctx.workspace.slug} />}
      {children}
    </div>
  );
}
