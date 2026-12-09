import { requireUser } from "@/lib/auth/session";
import { AppShell } from "@/components/layout/AppShell";

export const dynamic = "force-dynamic";

export default async function PersonalAppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await requireUser();
  return <AppShell session={session}>{children}</AppShell>;
}
