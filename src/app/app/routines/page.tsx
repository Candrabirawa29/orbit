import { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { getRoutineWorkspaceData } from "@/lib/routines/routine-queries";
import { LifeSystemsClient } from "@/components/routines/LifeSystemsClient";
import { Badge } from "@/components/ui/badge";
import { Layers } from "lucide-react";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Life Systems & Daily Templates",
  description:
    "Temukan, simulasikan bentrok jadwal, adopsi, fork, dan eksekusi template sistem rutinitas harian Anda.",
};

export default async function PersonalRoutinesPage() {
  const session = await requireUser();
  const userId = session.user!.id;
  const workspaceData = await getRoutineWorkspaceData(userId);

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12">
      <div className="rounded-2xl border border-border/80 bg-gradient-to-br from-card via-card to-amber-500/[0.06] p-5 shadow-xs">
        <div className="flex items-start gap-3.5">
          <div className="h-10 w-10 rounded-xl bg-amber-500/12 text-amber-600 dark:text-amber-400 ring-1 ring-amber-500/20 flex items-center justify-center shrink-0">
            <Layers className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight text-foreground">
                Life Systems
              </h1>
              <Badge
                variant="outline"
                className="text-[10px] font-semibold border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300"
              >
                Adaptif · Grace-Day
              </Badge>
            </div>
            <p className="text-sm text-muted-foreground mt-0.5">
              Adopsi template rutinitas harian, cek bentrok jadwal otomatis, dan jaga konsistensi dengan mode pemulihan yang realistis.
            </p>
          </div>
        </div>
      </div>

      <LifeSystemsClient
        initialData={workspaceData}
        currentUserId={userId}
        workspaces={session.workspaces.map((w) => ({
          id: w.id,
          name: w.name,
          slug: w.slug,
          role: w.role,
        }))}
      />
    </div>
  );
}
