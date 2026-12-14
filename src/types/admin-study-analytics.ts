import { StudyShareMode, WorkspaceRole } from "@prisma/client";

export type AdminStudyPeriod = "7d" | "14d" | "30d" | "90d" | "year";

export interface CohortPrivacyPolicyStatus {
  cohortThreshold: number;
  isCohortSufficient: boolean;
  canDisplayCohortAggregates: boolean;
  isDemoRelaxed: boolean;
}

export interface WorkspaceStudyOverviewKpis {
  workspaceId: string;
  totalMembers: number;
  sharedMembersCount: number;
  hiddenMembersCount: number;
  activeSharedUsers: number;
  totalCompletedSessions: number;
  totalStudyMinutes: number;
  avgMinutesPerSharedUser: number;
  shareParticipationRate: number; // 0 - 100 (%)
  cohortPrivacy: CohortPrivacyPolicyStatus;
  prevPeriod: {
    activeSharedUsers: number;
    totalCompletedSessions: number;
    totalStudyMinutes: number;
    avgMinutesPerSharedUser: number;
  };
  deltas: {
    activeUsersPercent: number | null;
    completedSessionsPercent: number | null;
    studyMinutesPercent: number | null;
    avgMinutesPercent: number | null;
  };
}

export interface WorkspaceActivityTrendPoint {
  dateKey: string;
  label: string;
  totalMinutes: number;
  completedSessions: number;
  previousDateKey?: string;
  previousMinutes?: number;
  previousSessions?: number;
}

export interface WorkspaceMemberStudySummaryRow {
  profileId: string;
  name: string;
  avatarUrl: string | null;
  role: WorkspaceRole;
  studyShareMode: StudyShareMode;
  totalStudyMinutes: number | null;
  completedSessionsCount: number | null;
}

export interface WorkspaceMemberStudySummaryListResponse {
  members: WorkspaceMemberStudySummaryRow[];
  totalCount: number;
  sharedCount: number;
  hiddenCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface WorkspaceStudyAnalyticsDashboardData {
  workspaceId: string;
  filter: AdminStudyPeriod;
  startDateKey: string;
  endDateKey: string;
  overviewKpis: WorkspaceStudyOverviewKpis;
  activityTrends: WorkspaceActivityTrendPoint[];
}
