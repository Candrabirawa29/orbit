import { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { getOrCreateStudyPreference } from "@/actions/focus";
import { getBreathingOverviewAction } from "@/actions/breathing";
import { BreathingPageClient } from "@/components/breathing/BreathingPageClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Box Breathing & Relaksasi",
  description:
    "Latihan pernapasan Box Breathing terpandu untuk menenangkan pikiran sebelum belajar, saat jeda Pomodoro, atau saat stres tugas.",
};

export default async function PersonalBreathingPage() {
  const session = await requireUser();
  const userId = session.user!.id;

  const [preferences, overview] = await Promise.all([
    getOrCreateStudyPreference(userId),
    getBreathingOverviewAction(12),
  ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-border/70 pb-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Box Breathing &amp; Pemulihan Fokus
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Atur ritme napas terpandu untuk menurunkan ketegangan sebelum atau di sela belajar.
          </p>
        </div>
      </div>

      <BreathingPageClient
        initialVolume={preferences.soundVolume ?? 80}
        initialOverview={overview}
      />
    </div>
  );
}
