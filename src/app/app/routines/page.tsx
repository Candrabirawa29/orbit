import { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { getRoutineWorkspaceData } from "@/lib/routines/routine-queries";
import { LifeSystemsClient } from "@/components/routines/LifeSystemsClient";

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
  );
}
