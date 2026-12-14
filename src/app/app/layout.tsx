import { requireUser } from "@/lib/auth/session";
import { AppShell } from "@/components/layout/AppShell";
import { MaintenanceNotice } from "@/components/site/MaintenanceNotice";
import {
  getPublishedSiteTheme,
  isPlatformFeatureEnabled,
} from "@/lib/platform/config-loader";
import { isPlatformStaffRole } from "@/lib/platform/permissions";

export const dynamic = "force-dynamic";

export default async function PersonalAppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [session, maintenanceMode, theme] = await Promise.all([
    requireUser(),
    isPlatformFeatureEnabled("maintenance_mode"),
    getPublishedSiteTheme(),
  ]);

  if (maintenanceMode && !isPlatformStaffRole(session.profile?.platformRole)) {
    return <MaintenanceNotice appName={theme.appName} />;
  }

  return <AppShell session={session}>{children}</AppShell>;
}
