import { Metadata } from "next";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requirePlatformPermission } from "@/lib/platform/auth";
import { hasPlatformPermission } from "@/lib/platform/permissions";
import { DEFAULT_FEATURE_FLAGS } from "@/lib/platform/defaults";
import {
  getEffectivePlatformQuotaLimits,
  getPlatformFeatureFlagsMap,
} from "@/lib/platform/config-loader";
import { AdminFeaturesClient } from "@/components/admin/AdminFeaturesClient";
import { Sliders } from "lucide-react";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Feature Flags & Kuota Platform",
  description: "Kelola sakelar fitur global, kuota aman, dan override per ruang belajar.",
};

export default async function AdminFeaturesPage() {
  let session;
  try {
    session = await requirePlatformPermission("platform.flags.write");
  } catch {
    redirect("/admin");
  }

  const [flagsMap, quotaLimits, overrides, workspaces] = await Promise.all([
    getPlatformFeatureFlagsMap(),
    getEffectivePlatformQuotaLimits(),
    prisma.workspaceFeatureOverride.findMany({
      orderBy: { updatedAt: "desc" },
      include: {
        workspace: { select: { name: true, slug: true } },
      },
    }),
    prisma.workspace.findMany({
      where: { deletedAt: null, archivedAt: null },
      orderBy: { name: "asc" },
      take: 100,
      select: { id: true, name: true, slug: true },
    }),
  ]);

  const role = session.profile!.platformRole;

  return (
    <div className="space-y-6">
      <div className="border-b pb-4">
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight flex items-center gap-2">
          <Sliders className="h-5 w-5 text-purple-600" />
          Feature Flags, Kuota &amp; Maintenance
        </h1>
        <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
          Kendali terpusat tanpa ubah source code dengan prioritas override ruang dan batas aman DB
          yang tidak bisa dilanggar.
        </p>
      </div>

      <AdminFeaturesClient
        flags={DEFAULT_FEATURE_FLAGS.map((def) => ({
          key: def.key,
          label: def.label,
          description: flagsMap[def.key]?.description || def.description,
          enabled: flagsMap[def.key]?.enabled ?? def.defaultEnabled,
          scope: flagsMap[def.key]?.scope ?? def.scope,
          danger: def.danger,
        }))}
        quotaLimits={quotaLimits}
        overrides={overrides.map((ov) => ({
          id: ov.id,
          workspaceId: ov.workspaceId,
          workspaceName: ov.workspace.name,
          workspaceSlug: ov.workspace.slug,
          featureKey: ov.featureKey,
          enabled: ov.enabled,
        }))}
        workspaces={workspaces}
        canToggleMaintenance={hasPlatformPermission(role, "platform.maintenance.toggle")}
        canEditQuotas={hasPlatformPermission(role, "platform.settings.write")}
      />
    </div>
  );
}
