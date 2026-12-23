import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

interface WorkspaceSchedulePageProps {
  params: Promise<{ slug: string }>;
}

export default async function WorkspaceSchedulePage({
  params,
}: WorkspaceSchedulePageProps) {
  const { slug } = await params;
  redirect(`/w/${slug}/materials`);
}
