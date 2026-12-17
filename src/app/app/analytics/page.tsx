import { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { getStudyAnalyticsDashboard } from "@/actions/analytics";
import { StudyAnalyticsClient } from "@/components/analytics/StudyAnalyticsClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Analitik Belajar | Orbit",
  description:
    "Dashboard analitik pribadi, tren fokus, retensi FSRS, heatmap belajar tahunan, dan refleksi mingguan.",
};

export default async function PersonalAnalyticsPage() {
  await requireUser();
  const initialData = await getStudyAnalyticsDashboard("7d");

  return <StudyAnalyticsClient initialData={initialData} />;
}
