import { Metadata } from "next";
import { WorkspaceRole } from "@prisma/client";
import { getValidatedWorkspacePageContext } from "@/lib/auth/workspace-page";
import {
  getWorkspaceMemberStudySummaryList,
  getWorkspaceStudyAnalyticsDashboard,
} from "@/actions/admin-study-analytics";
import { WorkspaceStudyAnalyticsClient } from "@/components/admin-study-analytics/WorkspaceStudyAnalyticsClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Analitik Belajar Ruang",
};

interface ManageStudyAnalyticsPageProps {
  params: Promise<{ slug: string }>;
}

export default async function WorkspaceManageStudyAnalyticsPage({
  params,
}: ManageStudyAnalyticsPageProps) {
  const { slug } = await params;
  const ctx = await getValidatedWorkspacePageContext(slug, [
    WorkspaceRole.OWNER,
    WorkspaceRole.ADMIN,
  ]);

  const [initialDashboard, initialMembersSummary] = await Promise.all([
    getWorkspaceStudyAnalyticsDashboard(ctx.workspace.id, "7d"),
    getWorkspaceMemberStudySummaryList(ctx.workspace.id, {
      page: 1,
      pageSize: 15,
      filter: "7d",
    }),
  ]);

  return (
    <WorkspaceStudyAnalyticsClient
      workspaceId={ctx.workspace.id}
      workspaceName={ctx.workspace.name}
      initialDashboard={initialDashboard}
      initialMembersSummary={initialMembersSummary}
    />
  );
}
