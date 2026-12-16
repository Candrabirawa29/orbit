"use client";

import * as React from "react";
import Link from "next/link";
import { getStudyAnalyticsDashboard } from "@/actions/analytics";
import { StudyAnalyticsDashboardData } from "@/types/analytics";
import { StudyKpiCards } from "@/components/analytics/StudyKpiCards";
import { StudyContributionHeatmap } from "@/components/analytics/StudyContributionHeatmap";
import { StudyTrendAreaChart } from "@/components/analytics/StudyTrendAreaChart";
import { StudyHourDayMatrix } from "@/components/analytics/StudyHourDayMatrix";
import { StudySubjectTaskDistribution } from "@/components/analytics/StudySubjectTaskDistribution";
import { StudyCoachChat } from "@/components/analytics/StudyCoachChat";
import { WeeklyLearningReviewCard } from "@/components/analytics/WeeklyLearningReviewCard";
import { GatedExperimentsPanel } from "@/components/analytics/GatedExperimentsPanel";
import { FocusPreferenceDialog } from "@/components/focus/FocusPreferenceDialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  BarChart3,
  Sparkles,
  Settings,
  Lock,
  Brain,
  CheckSquare,
} from "lucide-react";

interface StudyAnalyticsClientProps {
  initialData: StudyAnalyticsDashboardData;
}

export function StudyAnalyticsClient({ initialData }: StudyAnalyticsClientProps) {
  const [data, setData] = React.useState<StudyAnalyticsDashboardData>(initialData);
  const [filter, setFilter] = React.useState<"7d" | "30d" | "year">(initialData.filter);
  const [isPending, startTransition] = React.useTransition();
  const [isPreferenceOpen, setIsPreferenceOpen] = React.useState(false);
  const [activeTab, setActiveTab] = React.useState<"dashboard" | "coach">("dashboard");

  const handleFilterChange = (newFilter: "7d" | "30d" | "year") => {
    if (newFilter === filter) return;
    setFilter(newFilter);
    startTransition(async () => {
      const updated = await getStudyAnalyticsDashboard(newFilter);
      setData(updated);
    });
  };

  const handlePreferencesUpdated = () => {
    startTransition(async () => {
      const updated = await getStudyAnalyticsDashboard(filter);
      setData(updated);
    });
  };

  const periodLabel = React.useMemo(() => {
    if (filter === "7d") return "7 hari terakhir";
    if (filter === "30d") return "30 hari terakhir";
    return "1 tahun ini";
  }, [filter]);

  // Transform trendChartData for StudyTrendAreaChart
  const areaChartData = React.useMemo(() => {
    return data.trendChartData.map((d) => ({
      dateKey: d.date,
      label: d.label,
      minutes: d.minutes,
      sessions: d.sessionCount,
      previousDateKey: d.previousDate,
      previousMinutes: d.previousMinutes ?? 0,
      previousSessions: d.previousSessionCount ?? 0,
    }));
  }, [data.trendChartData]);

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      {/* Top Header: Title, Privacy Note & Global Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
              <BarChart3 className="h-6 w-6 text-primary" />
              Study Intelligence & Analitik
            </h1>
            <Badge variant="outline" className="text-xs flex items-center gap-1 font-normal text-muted-foreground">
              <Lock className="h-3 w-3 text-muted-foreground" />
              Pribadi
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            Data belajar, streak, dan skor konsistensi ini bersifat pribadi dan hanya dapat diakses oleh Anda.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {/* Filter Period Buttons */}
          <div className="inline-flex rounded-lg border bg-muted/40 p-0.5 text-xs">
            <button
              onClick={() => handleFilterChange("7d")}
              className={`px-3 py-1.5 rounded-md font-medium transition-colors cursor-pointer ${
                filter === "7d"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              7 hari terakhir
            </button>
            <button
              onClick={() => handleFilterChange("30d")}
              className={`px-3 py-1.5 rounded-md font-medium transition-colors cursor-pointer ${
                filter === "30d"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              30 hari terakhir
            </button>
            <button
              onClick={() => handleFilterChange("year")}
              className={`px-3 py-1.5 rounded-md font-medium transition-colors cursor-pointer ${
                filter === "year"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              1 tahun ini
            </button>
          </div>

          {/* Preferences Button */}
          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsPreferenceOpen(true)}
            className="h-8 gap-1.5 text-xs"
          >
            <Settings className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Target & AI</span>
          </Button>
        </div>
      </div>

      {/* Main Mode Tabs: Dashboard Analitik vs AI Study Coach */}
      <div className="flex items-center gap-2 border-b">
        <button
          onClick={() => setActiveTab("dashboard")}
          className={`pb-2.5 px-3 text-sm font-semibold border-b-2 transition-colors cursor-pointer flex items-center gap-2 ${
            activeTab === "dashboard"
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <BarChart3 className="h-4 w-4" />
          Dashboard Metrik & Visualisasi
        </button>
        <button
          onClick={() => setActiveTab("coach")}
          className={`pb-2.5 px-3 text-sm font-semibold border-b-2 transition-colors cursor-pointer flex items-center gap-2 ${
            activeTab === "coach"
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <Sparkles className="h-4 w-4 text-primary" />
          AI Study Analyst
          {data.preferences.aiConsent && (
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          )}
        </button>
      </div>

      {/* Tab 1: Dashboard Metrik & Visualisasi */}
      {activeTab === "dashboard" && (
        <div className={`space-y-6 transition-opacity duration-200 ${isPending ? "opacity-60" : "opacity-100"}`}>
          {/* Outcome-Oriented Summary Strip (Fase 1: Retensi, Penyelesaian Tugas, Konsistensi) */}
          {data.outcomeMetrics && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Card className="border bg-card/95 shadow-xs">
                <CardContent className="p-4 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-medium text-muted-foreground">
                      Retensi Active Recall (FSRS)
                    </p>
                    <p className="text-xl font-bold tabular-nums mt-0.5">
                      {data.outcomeMetrics.activeRecallMastery.avgRetrievabilityPercent}%
                    </p>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      {data.outcomeMetrics.activeRecallMastery.masteredCount}/
                      {data.outcomeMetrics.activeRecallMastery.totalCards} dikuasai ·{" "}
                      <Link href="/app/glossary" className="underline text-primary">
                        {data.outcomeMetrics.activeRecallMastery.dueCount} jatuh tempo
                      </Link>
                    </p>
                  </div>
                  <div className="p-2.5 rounded-xl bg-primary/10 text-primary shrink-0">
                    <Brain className="h-5 w-5" />
                  </div>
                </CardContent>
              </Card>

              <Card className="border bg-card/95 shadow-xs">
                <CardContent className="p-4 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-medium text-muted-foreground">
                      Tingkat Penyelesaian Tugas
                    </p>
                    <p className="text-xl font-bold tabular-nums mt-0.5">
                      {data.outcomeMetrics.taskCompletionRatePercent !== null
                        ? `${data.outcomeMetrics.taskCompletionRatePercent}%`
                        : "—"}
                    </p>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      {data.outcomeMetrics.completedTasksCount} dari{" "}
                      {data.outcomeMetrics.totalTrackedTasksCount} tugas selesai ·{" "}
                      <Link href="/app/tasks" className="underline text-primary">
                        Buka tugas
                      </Link>
                    </p>
                  </div>
                  <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 shrink-0">
                    <CheckSquare className="h-5 w-5" />
                  </div>
                </CardContent>
              </Card>

              <Card className="border bg-card/95 shadow-xs">
                <CardContent className="p-4 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-medium text-muted-foreground">
                      Konsistensi Mingguan Toleran
                    </p>
                    <p className="text-xl font-bold tabular-nums mt-0.5">
                      {data.kpi.consistency.score}/100
                    </p>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      {data.kpi.consistency.activeDaysInWeek}/{data.preferences.activeDaysTarget}{" "}
                      hari aktif · target {data.kpi.weeklyTargetMin} mnt/mgg
                    </p>
                  </div>
                  <div className="p-2.5 rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-400 shrink-0">
                    <BarChart3 className="h-5 w-5" />
                  </div>
                </CardContent>
              </Card>
            </div>
          )}

          {/* KPI Cards */}
          <StudyKpiCards
            todayMinutes={data.kpi.todayMinutes}
            thisWeekMinutes={data.kpi.thisWeekMinutes}
            thisMonthMinutes={data.kpi.thisMonthMinutes}
            weeklyTargetMinutes={data.kpi.weeklyTargetMin}
            showTargetRemaining={data.preferences.showTargetRemaining ?? true}
            consistency={data.kpi.consistency}
            trend={data.kpi.trend}
            startedSessionsCount={data.kpi.completion.startedCount}
            completedSessionsCount={data.kpi.completion.completedCount}
            completionRatio={data.kpi.completion.completionRatio}
            currentStreakDays={data.kpi.streak.currentStreakDays}
            filterPeriodLabel={periodLabel}
          />

          {/* Area Chart: Tren Fokus Harian */}
          <StudyTrendAreaChart data={areaChartData} periodLabel={periodLabel} />

          {/* Annual Contribution Heatmap (GitHub style 7x53 pure CSS grid) */}
          <StudyContributionHeatmap
            dataMap={data.heatmapDataMap}
            currentStreak={data.kpi.streak.currentStreakDays}
            longestStreak={data.kpi.streak.longestStreakDays}
          />

          {/* Matrix Jam x Hari (Waktu Mulai Belajar) */}
          <StudyHourDayMatrix matrixData={data.hourDayMatrix} />

          {/* Subject & Task Distribution */}
          <StudySubjectTaskDistribution
            courseData={data.courses}
            taskData={data.taskData}
          />

          {/* Modul Eksperimen Riset (Feature-Flag Gated) */}
          <GatedExperimentsPanel experiments={data.experiments} />

          {/* Weekly Learning Review & Refleksi Terpadu (AN-08 / TP-12) */}
          {data.currentWeekStartKey && (
            <WeeklyLearningReviewCard
              weekStartKey={data.currentWeekStartKey}
              initialReview={data.currentWeeklyReview ?? null}
              weeklySnapshot={{
                thisWeekMinutes: data.kpi.thisWeekMinutes,
                taskCompletionRatePercent: data.outcomeMetrics?.taskCompletionRatePercent ?? null,
                avgRetrievabilityPercent:
                  data.outcomeMetrics?.activeRecallMastery.avgRetrievabilityPercent ?? 0,
              }}
            />
          )}
        </div>
      )}

      {/* Tab 2: AI Study Coach */}
      {activeTab === "coach" && (
        <div className="space-y-4">
          <StudyCoachChat
            preferences={data.preferences}
            initialHistory={data.aiChatHistory}
            initialQuota={data.aiQuota}
            onPreferencesUpdated={handlePreferencesUpdated}
          />
        </div>
      )}

      {/* Preferences Dialog */}
      <FocusPreferenceDialog
        open={isPreferenceOpen}
        onOpenChange={setIsPreferenceOpen}
        onSaved={handlePreferencesUpdated}
        suggestedWeeklyTargetMin={data.suggestedWeeklyTargetMin}
      />
    </div>
  );
}
