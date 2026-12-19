import { Metadata } from "next";
import "katex/dist/katex.min.css";
import { requireUser } from "@/lib/auth/session";
import { getAiCoachWorkspaceData } from "@/actions/analytics";
import { StudyCoachChat } from "@/components/analytics/StudyCoachChat";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "AI Study Coach | Orbit",
  description:
    "Ruang diskusi belajar mandiri berbasis Mode Sokratik, catatan pribadi opt-in, dan evaluasi pola belajar.",
};

export default async function PersonalAiCoachPage() {
  await requireUser();
  const data = await getAiCoachWorkspaceData();

  return (
    <StudyCoachChat
      userName={data.userName}
      preferences={data.preferences}
      initialHistory={data.aiChatHistory}
      initialQuota={data.aiQuota}
    />
  );
}
