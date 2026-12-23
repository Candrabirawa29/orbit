import { Metadata } from "next";
import "katex/dist/katex.min.css";
import { requireUser } from "@/lib/auth/session";
import { getAiCoachWorkspaceData } from "@/actions/analytics";
import { StudyCoachChat } from "@/components/analytics/StudyCoachChat";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "AI Study Coach | Orbit",
  description:
    "Ruang diskusi belajar mandiri berbasis Mode Sokratik, sumber materi mata kuliah spesifik, catatan pribadi opt-in, dan evaluasi pola belajar.",
};

interface PersonalAiCoachPageProps {
  searchParams: Promise<{
    threadId?: string;
    materialId?: string;
    courseId?: string;
    documentId?: string;
  }>;
}

export default async function PersonalAiCoachPage({ searchParams }: PersonalAiCoachPageProps) {
  await requireUser();
  const resolved = await searchParams;
  const data = await getAiCoachWorkspaceData({
    threadId: resolved.threadId,
    materialId: resolved.materialId,
    courseId: resolved.courseId,
    documentId: resolved.documentId,
  });

  return (
    <StudyCoachChat
      userName={data.userName}
      preferences={data.preferences}
      initialHistory={data.aiChatHistory}
      initialQuota={data.aiQuota}
      initialThreads={data.threads}
      initialActiveThreadId={data.activeThreadId}
      initialDraftSources={data.initialDraftSources}
      initialSources={data.sources}
    />
  );
}
