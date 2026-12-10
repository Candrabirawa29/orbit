import { redirect } from "next/navigation";
import { getPlatformMfaStatus, requireAnyPlatformStaff } from "@/lib/platform/auth";
import { isPlatformFeatureEnabled } from "@/lib/platform/config-loader";
import { AdminShell } from "@/components/admin/AdminShell";

export const dynamic = "force-dynamic";

export default async function AdminLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  let session;
  try {
    session = await requireAnyPlatformStaff();
  } catch {
    redirect("/app");
  }

  const [mfa, maintenanceMode] = await Promise.all([
    getPlatformMfaStatus(),
    isPlatformFeatureEnabled("maintenance_mode"),
  ]);

  return (
    <AdminShell
      user={{
        id: session.profile!.id,
        name: session.profile!.name,
        email: session.profile!.email,
        platformRole: session.profile!.platformRole,
      }}
      mfa={mfa}
      maintenanceMode={maintenanceMode}
    >
      {children}
    </AdminShell>
  );
}
