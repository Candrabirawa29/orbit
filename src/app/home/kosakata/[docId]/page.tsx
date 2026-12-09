import { redirect } from "next/navigation";

export default async function LegacyDocRedirect({ params }: { params: Promise<{ docId: string }> }) {
  const { docId } = await params;
  redirect(`/app/knowledge/${docId}`);
}

