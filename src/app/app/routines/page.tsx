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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
              <Layers className="h-6 w-6 text-primary" />
              Life Systems
            </h1>
            <Badge variant="outline" className="text-[10px]">
              Pribadi · Adaptif
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            Eksplorasi template rutinitas harian, simulasi bentrok terhadap jadwal ruang belajar Anda, fork, dan jalankan sistem pengembangan diri.
          </p>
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
