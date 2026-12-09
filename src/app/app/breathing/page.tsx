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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
              <Wind className="h-6 w-6 text-primary" />
              Box Breathing &amp; Pemulihan Fokus
            </h1>
            <Badge variant="outline" className="text-[10px]">
              Pribadi
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            Atur ritme napas 4 fase dengan panduan visual dan audio lembut tanpa distraksi.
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
