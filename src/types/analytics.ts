import { StreakResult, ConsistencyScoreResult, TrendAnalysisResult } from "@/lib/analytics/study-metrics";
import { CourseBreakdownRow, TaskBreakdownRow, HourDayMatrixRow } from "@/lib/analytics/study-queries";
import { StudyPreferenceDto } from "@/types/focus";
import type { AiPersonaModeType } from "@/lib/analytics/ai-persona";
import type { BreathingSummaryDto } from "@/lib/focus/breathing-logic";
import type { KnowledgeMasterySummary } from "@/lib/glossary/fsrs";
import type { LightweightKnowledgeMapSummary } from "@/lib/experiments/knowledge-graph-logic";
import type { AdaptiveStudyPlanResult } from "@/lib/experiments/adaptive-planner-logic";

export interface GatedExperimentsPayload {
  knowledgeLinksEnabled: boolean;
  adaptivePlannerEnabled: boolean;
  readinessCheckInEnabled: boolean;
  knowledgeMap: LightweightKnowledgeMapSummary | null;
  adaptivePlan: AdaptiveStudyPlanResult | null;
}

export interface OutcomeMetricsDto {
  activeRecallMastery: KnowledgeMasterySummary;
  completedTasksCount: number;
  totalTrackedTasksCount: number;
  taskCompletionRatePercent: number | null;
}

export interface WeeklyLearningReviewDto {
  id: string;
  weekStartKey: string;
  winsText: string;
  blockersText: string | null;
  nextWeekFocus: string | null;
  confidenceScore: number | null;
  updatedAt: string;
}

export type AiThreadSourceType = "GENERAL" | "MATERIAL" | "COURSE" | "DOCUMENT" | "MULTI";

export interface AiThreadSourceRef {
  type: "MATERIAL" | "COURSE" | "DOCUMENT";
  id: string;
}

export interface AiResolvedSourceItem {
  type: "MATERIAL" | "COURSE" | "DOCUMENT";
  id: string;
  label: string;
  subLabel: string | null;
  hasCachedText?: boolean;
}

export interface AiChatThreadDto {
  id: string;
  title: string;
  sourceType: AiThreadSourceType;
  courseId: string | null;
  materialId: string | null;
  documentId: string | null;
  sourceLabel: string | null;
  sourceSubLabel: string | null;
  sources: AiResolvedSourceItem[];
  messageCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface AiSelectableMaterialOption {
  id: string;
  title: string;
  materialType: string;
  fileName: string | null;
  courseId: string | null;
  courseName: string | null;
  topicTitle: string | null;
  workspaceName: string;
  hasCachedText: boolean;
}

export interface AiSelectableCourseOption {
  id: string;
  name: string;
  code: string | null;
  termLabel: string | null;
  workspaceName: string;
  materialsCount: number;
  isArchived: boolean;
}

export interface AiSelectableDocumentOption {
  id: string;
  title: string;
  type: string;
  courseId: string | null;
  courseName: string | null;
  wordCount: number;
}

export interface AiSelectableSourceCatalog {
  materials: AiSelectableMaterialOption[];
  courses: AiSelectableCourseOption[];
  documents: AiSelectableDocumentOption[];
}

export interface AiChatMessageDto {
  id: string;
  threadId?: string | null;
  role: "user" | "assistant";
  content: string;
  mode: AiPersonaModeType;
  createdAt: string;
}

export interface AiQuotaStatusDto {
  used: number;
  remaining: number | null;
  limit: number | null;
  isUnlimited: boolean;
}

export interface AnalyticsKpis {
  todayMinutes: number;
  thisWeekMinutes: number;
  thisMonthMinutes: number;
  weeklyTargetMin: number;
  streak: StreakResult;
  consistency: ConsistencyScoreResult;
  trend: TrendAnalysisResult;
  completion: {
    startedCount: number;
    completedCount: number;
    stoppedEarlyCount: number;
    completionRatio: number;
  };
  periodComparison: {
    currentMinutes: number;
    previousMinutes: number;
    percentChange: number | null;
  };
  suggestedWeeklyTargetMin?: number | null;
}

export interface TrendChartPoint {
  date: string;
  label: string;
  minutes: number;
  sessionCount: number;
  previousDate?: string;
  previousMinutes?: number;
  previousSessionCount?: number;
}

export interface StudyAnalyticsDashboardData {
  filter: "7d" | "30d" | "year";
  kpi: AnalyticsKpis;
  trendChartData: TrendChartPoint[];
  heatmapDataMap: Record<string, { minutes: number; sessionCount: number }>;
  hourDayMatrix: HourDayMatrixRow[];
  courses: CourseBreakdownRow[];
  taskData: {
    sufficientData: boolean;
    tasks: TaskBreakdownRow[];
    totalTasksCount: number;
  };
  preferences: StudyPreferenceDto;
  suggestedWeeklyTargetMin: number | null;
  aiQuota: AiQuotaStatusDto;
  aiChatHistory: {
    coach: AiChatMessageDto[];
  };
  breathingSummary?: BreathingSummaryDto;
  routineSummary?: {
    activeRoutineTitle: string;
    recoveryMode: boolean;
    todayCompletedCount: number;
    todayTotalCount: number;
    last7DaysCompletionPercent: number;
  } | null;
  outcomeMetrics?: OutcomeMetricsDto;
  currentWeekStartKey?: string;
  currentWeeklyReview?: WeeklyLearningReviewDto | null;
  experiments?: GatedExperimentsPayload;
}
