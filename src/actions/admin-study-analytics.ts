"use server";

import { WorkspaceRole } from "@prisma/client";
import { requireWorkspaceContext } from "@/lib/auth/session";
import { canViewWorkspaceStudyAnalytics } from "@/lib/auth/rbac";
import {
  getAdminPeriodDates,
  getWorkspaceActivityTrends,
  getWorkspaceMemberStudySummaryList as fetchWorkspaceMemberStudySummaryList,
  getWorkspaceStudyOverviewKpis,
} from "@/lib/analytics/admin-study-queries";
import {
  AdminStudyPeriod,
  WorkspaceMemberStudySummaryListResponse,
  WorkspaceStudyAnalyticsDashboardData,
} from "@/types/admin-study-analytics";
import { wibDayKey } from "@/lib/datetime";

/**
 * Server Action: Mengambil ringkasan analitik belajar ruang (khusus OWNER & ADMIN ruang).
 * Ketat 2-level privasi: hanya mengagregasikan total menit & jumlah sesi dari anggota
 * dengan `studyShareMode = SHARED` untuk `workspaceId` ini.
 */
export async function getWorkspaceStudyAnalyticsDashboard(
  workspaceId: string,
  filter: AdminStudyPeriod = "7d"
): Promise<WorkspaceStudyAnalyticsDashboardData> {
  const ctx = await requireWorkspaceContext(workspaceId, [
    WorkspaceRole.OWNER,
    WorkspaceRole.ADMIN,
  ]);
  if (!canViewWorkspaceStudyAnalytics(ctx)) {
    throw new Error("Akses ditolak: Hanya Pemilik atau Admin ruang yang dapat melihat analitik ruang.");
  }

  const todayKey = wibDayKey(new Date());
  const { currentStartKey, currentEndKey, prevStartKey, prevEndKey } =
    getAdminPeriodDates(filter, todayKey);

  const [overviewKpis, activityTrends] = await Promise.all([
    getWorkspaceStudyOverviewKpis(
      ctx.workspace.id,
      currentStartKey,
      currentEndKey,
      prevStartKey,
      prevEndKey
    ),
    getWorkspaceActivityTrends(
      ctx.workspace.id,
      currentStartKey,
      currentEndKey,
      prevStartKey,
      prevEndKey
    ),
  ]);

  return {
    workspaceId: ctx.workspace.id,
    filter,
    startDateKey: currentStartKey,
    endDateKey: currentEndKey,
    overviewKpis,
    activityTrends,
  };
}

/**
 * Server Action: Mengambil daftar ringkasan partisipasi belajar anggota ruang.
 * Anggota `HIDDEN` selalu dikembalikan dengan nilai tersembunyi (`null`).
 */
export async function getWorkspaceMemberStudySummaryList(
  workspaceId: string,
  params: {
    page: number;
    pageSize: number;
    search?: string;
    sortBy?: "duration" | "sessions" | "name";
    sortOrder?: "asc" | "desc";
    filter: AdminStudyPeriod;
  }
): Promise<WorkspaceMemberStudySummaryListResponse> {
  const ctx = await requireWorkspaceContext(workspaceId, [
    WorkspaceRole.OWNER,
    WorkspaceRole.ADMIN,
  ]);
  if (!canViewWorkspaceStudyAnalytics(ctx)) {
    throw new Error("Akses ditolak: Hanya Pemilik atau Admin ruang yang dapat melihat analitik ruang.");
  }

  const todayKey = wibDayKey(new Date());
  const { currentStartKey, currentEndKey } = getAdminPeriodDates(
    params.filter,
    todayKey
  );

  return fetchWorkspaceMemberStudySummaryList({
    workspaceId: ctx.workspace.id,
    page: params.page,
    pageSize: params.pageSize,
    search: params.search,
    sortBy: params.sortBy,
    sortOrder: params.sortOrder,
    startDateKey: currentStartKey,
    endDateKey: currentEndKey,
  });
}
