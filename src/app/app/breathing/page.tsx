import { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { getOrCreateStudyPreference } from "@/actions/focus";
import { getBreathingOverviewAction } from "@/actions/breathing";
import { BreathingPageClient } from "@/components/breathing/BreathingPageClient";
import { Badge } from "@/components/ui/badge";
import { Wind } from "lucide-react";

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
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      <div className="rounded-2xl border border-border/80 bg-gradient-to-br from-card via-card to-sky-500/[0.06] p-5 shadow-xs">
        <div className="flex items-start gap-3.5">
          <div className="h-10 w-10 rounded-xl bg-sky-500/12 text-sky-600 dark:text-sky-400 ring-1 ring-sky-500/20 flex items-center justify-center shrink-0">
            <Wind className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight text-foreground">
                Box Breathing &amp; Pemulihan Fokus
              </h1>
              <Badge
                variant="outline"
                className="text-[10px] font-semibold border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300"
              >
                Regulasi Fisiologis
              </Badge>
            </div>
            <p className="text-sm text-muted-foreground mt-0.5">
              Atur ritme napas 4 fase dengan panduan visual dan audio lembut untuk menurunkan ketegangan sebelum atau di sela belajar.
            </p>
          </div>
        </div>
      </div>

      <BreathingPageClient
        initialVolume={preferences.soundVolume ?? 80}
        initialOverview={overview}
      />
    </div>
  );
}
