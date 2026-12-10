import { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ReportStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requirePlatformPermission } from "@/lib/platform/auth";
import { hasPlatformPermission, PLATFORM_ROLE_META } from "@/lib/platform/permissions";
import { getPlatformFeatureFlagsMap } from "@/lib/platform/config-loader";
import { LIMITS } from "@/lib/limits";
import { formatWib } from "@/lib/datetime";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Activity,
  Building2,
  Database,
  FileText,
  Flag,
  Paintbrush,
  ShieldCheck,
  Sliders,
  Timer,
  Users,
} from "lucide-react";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Platform Control Center",
  description: "Pusat kendali agregat ekosistem platform Orbit.",
};

function formatMb(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function getSevenDaysAgoDate(): Date {
  return new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
}

export default async function AdminOverviewPage() {
  let session;
  try {
    session = await requirePlatformPermission("platform.overview.read");
  } catch {
    redirect("/app");
  }

  const role = session.profile!.platformRole;
  const sevenDaysAgo = getSevenDaysAgoDate();

  const [
    totalUsers,
    activeUsers7d,
    staffCount,
    totalWorkspaces,
    publicWorkspaces,
    openReports,
    focusAgg,
    backupBlobAgg,
    recentAudits,
    flagsMap,
  ] = await Promise.all([
    prisma.profile.count({ where: { deletedAt: null } }),
    prisma.profile.count({
      where: {
        deletedAt: null,
        isActive: true,
        updatedAt: { gte: sevenDaysAgo },
      },
    }),
    prisma.profile.count({
      where: {
        deletedAt: null,
        isActive: true,
        platformRole: { not: "USER" },
      },
    }),
    prisma.workspace.count({ where: { deletedAt: null } }),
    prisma.workspace.count({
      where: { deletedAt: null, archivedAt: null, isPublic: true },
    }),
    prisma.contentReport.count({ where: { status: ReportStatus.OPEN } }),
    prisma.focusSession.aggregate({
      where: { status: { in: ["COMPLETED", "STOPPED_EARLY"] } },
      _sum: { accumulatedSec: true },
      _count: { id: true },
    }),
    prisma.fileBackupBlob.aggregate({
      _sum: { byteSize: true },
      _count: { id: true },
    }),
    prisma.platformAuditLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 8,
      include: {
        actor: { select: { name: true, email: true, platformRole: true } },
      },
    }),
    getPlatformFeatureFlagsMap(),
  ]);

  const totalFocusHours = Math.round(((focusAgg._sum.accumulatedSec ?? 0) / 3600) * 10) / 10;
  const backupBytes = backupBlobAgg._sum.byteSize ?? 0;
  const backupPct = Math.min(100, Math.round((backupBytes / LIMITS.DB_BACKUP_MAX_GLOBAL_BYTES) * 100));
  const maintenanceEnabled = flagsMap["maintenance_mode"]?.enabled ?? false;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b pb-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
            Ringkasan Ekosistem Platform
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
            Metrik kesehatan platform bersifat agregat anonim — tanpa akses ke catatan belajar atau
            konten privat pengguna.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="outline" className={PLATFORM_ROLE_META[role].badgeClass}>
            {PLATFORM_ROLE_META[role].label}
          </Badge>
          <Badge variant={maintenanceEnabled ? "destructive" : "secondary"} className="text-xs">
            {maintenanceEnabled ? "Maintenance Mode: ON" : "Layanan Normal"}
          </Badge>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="pb-2 flex flex-row items-center justify-between">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Total Pengguna
            </CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalUsers.toLocaleString("id-ID")}</div>
            <p className="text-[11px] text-muted-foreground mt-1">
              {activeUsers7d} aktif 7 hari terakhir · {staffCount} staff platform
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2 flex flex-row items-center justify-between">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Ruang &amp; Komunitas
            </CardTitle>
            <Building2 className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalWorkspaces.toLocaleString("id-ID")}</div>
            <p className="text-[11px] text-muted-foreground mt-1">
              {publicWorkspaces} ruang berstatus publik (opt-in)
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2 flex flex-row items-center justify-between">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Produktivitas Agregat
            </CardTitle>
            <Timer className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalFocusHours.toLocaleString("id-ID")} jam</div>
            <p className="text-[11px] text-muted-foreground mt-1">
              {(focusAgg._count.id ?? 0).toLocaleString("id-ID")} sesi fokus selesai
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2 flex flex-row items-center justify-between">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Laporan Terbuka
            </CardTitle>
            <Flag className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{openReports}</div>
            <p className="text-[11px] text-muted-foreground mt-1">
              Antrean moderasi konten menunggu tinjauan
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Infrastructure Safety + Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-1">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <Database className="h-4 w-4 text-muted-foreground" />
              Batas Darurat FileBackupBlob
            </CardTitle>
            <CardDescription className="text-xs">
              Hard ceiling DB fallback: maks 1 MB/file &amp; 50 MB global.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-baseline justify-between text-xs">
              <span className="font-semibold">{formatMb(backupBytes)}</span>
              <span className="text-muted-foreground">
                dari {formatMb(LIMITS.DB_BACKUP_MAX_GLOBAL_BYTES)} ({backupPct}%)
              </span>
            </div>
            <div className="h-2 rounded-full bg-muted overflow-hidden">
              <div
                className="h-full rounded-full bg-foreground transition-all"
                style={{ width: `${backupPct}%` }}
              />
            </div>
            <p className="text-[11px] text-muted-foreground">
              {backupBlobAgg._count.id} berkas tersimpan di cadangan darurat.
            </p>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              Modul Kendali Cepat
            </CardTitle>
            <CardDescription className="text-xs">
              Hanya modul sesuai izin peran Anda yang dapat diakses dan dimodifikasi.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {hasPlatformPermission(role, "platform.site.edit_draft") && (
              <Link href="/admin/builder">
                <Button variant="outline" className="w-full justify-start gap-2 h-10 text-xs">
                  <Paintbrush className="h-4 w-4" />
                  Website Builder &amp; Tema Visual
                </Button>
              </Link>
            )}
            {hasPlatformPermission(role, "platform.cms.edit") && (
              <Link href="/admin/cms">
                <Button variant="outline" className="w-full justify-start gap-2 h-10 text-xs">
                  <FileText className="h-4 w-4" />
                  CMS Halaman Global (Tiptap)
                </Button>
              </Link>
            )}
            {hasPlatformPermission(role, "platform.flags.write") && (
              <Link href="/admin/features">
                <Button variant="outline" className="w-full justify-start gap-2 h-10 text-xs">
                  <Sliders className="h-4 w-4" />
                  Feature Flags, Kuota &amp; Maintenance
                </Button>
              </Link>
            )}
            {hasPlatformPermission(role, "platform.users.read") && (
              <Link href="/admin/users">
                <Button variant="outline" className="w-full justify-start gap-2 h-10 text-xs">
                  <Users className="h-4 w-4" />
                  Kelola Pengguna &amp; Peran Staff
                </Button>
              </Link>
            )}
            {hasPlatformPermission(role, "platform.workspaces.read") && (
              <Link href="/admin/workspaces">
                <Button variant="outline" className="w-full justify-start gap-2 h-10 text-xs">
                  <Building2 className="h-4 w-4" />
                  Moderasi Ruang &amp; Komunitas
                </Button>
              </Link>
            )}
            {hasPlatformPermission(role, "platform.audit.read") && (
              <Link href="/admin/system-logs">
                <Button variant="outline" className="w-full justify-start gap-2 h-10 text-xs">
                  <Activity className="h-4 w-4" />
                  Audit Log &amp; System Events
                </Button>
              </Link>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Recent Platform Audit Logs */}
      <Card>
        <CardHeader className="pb-2 flex flex-row items-center justify-between gap-2">
          <div>
            <CardTitle className="text-sm font-semibold">Aktivitas Administratif Terbaru</CardTitle>
            <CardDescription className="text-xs">
              Catatan immutable dari tindakan pengelola platform terbaru.
            </CardDescription>
          </div>
          {hasPlatformPermission(role, "platform.audit.read") && (
            <Link href="/admin/system-logs">
              <Button variant="ghost" size="sm" className="text-xs">
                Lihat Semua
              </Button>
            </Link>
          )}
        </CardHeader>
        <CardContent className="p-0 divide-y text-xs">
          {recentAudits.length === 0 ? (
            <div className="p-6 text-center text-muted-foreground">
              Belum ada aktivitas administratif yang tercatat.
            </div>
          ) : (
            recentAudits.map((log) => (
              <div key={log.id} className="px-5 py-3 flex flex-wrap items-center justify-between gap-2">
                <div className="space-y-0.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline" className="text-[10px] font-mono">
                      {log.action}
                    </Badge>
                    <span className="font-medium">
                      {log.targetType}
                      {log.targetId ? ` · ${log.targetId.slice(0, 12)}` : ""}
                    </span>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    Oleh: {log.actor?.email || "Mantan Pengelola"}
                    {log.reason ? ` — "${log.reason}"` : ""}
                  </p>
                </div>
                <span className="text-[11px] text-muted-foreground shrink-0">
                  {formatWib(log.createdAt, "datetime-short")}
                </span>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
