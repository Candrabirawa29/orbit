import { Metadata } from "next";
import { redirect } from "next/navigation";
import { ActivityScope } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requirePlatformPermission } from "@/lib/platform/auth";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatWib } from "@/lib/datetime";
import { Activity, ShieldAlert } from "lucide-react";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Audit & System Logs Platform",
  description: "Log audit administratif immutable dan kejadian sistem tingkat platform.",
};

export default async function PlatformSystemLogsPage() {
  try {
    await requirePlatformPermission("platform.audit.read");
  } catch {
    redirect("/admin");
  }

  const [auditLogs, systemLogs] = await Promise.all([
    prisma.platformAuditLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 100,
      include: {
        actor: {
          select: { name: true, email: true, platformRole: true },
        },
      },
    }),
    prisma.activityLog.findMany({
      where: { scope: ActivityScope.SYSTEM },
      orderBy: { createdAt: "desc" },
      take: 80,
      select: {
        id: true,
        action: true,
        entityType: true,
        entityId: true,
        metadata: true,
        createdAt: true,
      },
    }),
  ]);

  return (
    <div className="space-y-6">
      <div className="border-b pb-4">
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight flex items-center gap-2">
          <ShieldAlert className="h-5 w-5 text-purple-600" />
          Audit Log Administratif &amp; System Events
        </h1>
        <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
          Seluruh perubahan peran, moderasi ruang, publish Website Builder/CMS, dan feature flags
          tercatat secara permanen di <span className="font-mono">platform_audit_logs</span>.
        </p>
      </div>

      {/* Platform Audit Logs */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <Activity className="h-4 w-4 text-purple-600" />
            Platform Audit Logs ({auditLogs.length})
          </CardTitle>
          <CardDescription className="text-xs">
            Menampilkan 100 tindakan administratif terbaru beserta alasan operator &amp; snapshot
            perubahan.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0 divide-y text-xs">
          {auditLogs.length === 0 ? (
            <div className="p-8 text-center text-muted-foreground">
              Belum ada catatan audit administratif platform.
            </div>
          ) : (
            auditLogs.map((log) => (
              <div key={log.id} className="p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline" className="text-[10px] font-mono">
                      {log.action}
                    </Badge>
                    <span className="font-semibold">{log.targetType}</span>
                    {log.targetId && (
                      <span className="font-mono text-[11px] text-muted-foreground">
                        #{log.targetId}
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] text-muted-foreground">
                    {formatWib(log.createdAt, "datetime-short")}
                  </span>
                </div>

                <div className="text-[11px] text-muted-foreground">
                  Operator:{" "}
                  <span className="font-medium text-foreground">
                    {log.actor?.name || "Mantan Pengelola"} ({log.actor?.email || "—"})
                  </span>
                  {log.reason && (
                    <span className="ml-2 italic text-foreground/80">&ldquo;{log.reason}&rdquo;</span>
                  )}
                </div>

                {(log.beforeSnapshot !== null || log.afterSnapshot !== null) && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1">
                    {log.beforeSnapshot !== null && (
                      <pre className="text-[10px] text-muted-foreground bg-muted/40 rounded-lg p-2 overflow-x-auto max-h-36">
                        {`BEFORE: ${JSON.stringify(log.beforeSnapshot, null, 2)}`}
                      </pre>
                    )}
                    {log.afterSnapshot !== null && (
                      <pre className="text-[10px] text-muted-foreground bg-muted/40 rounded-lg p-2 overflow-x-auto max-h-36">
                        {`AFTER: ${JSON.stringify(log.afterSnapshot, null, 2)}`}
                      </pre>
                    )}
                  </div>
                )}
              </div>
            ))
          )}
        </CardContent>
      </Card>

      {/* Legacy SYSTEM Activity Logs */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">
            Event Sistem Teknis ({systemLogs.length})
          </CardTitle>
          <CardDescription className="text-xs">
            Log aktivitas ber-scope <span className="font-mono">SYSTEM</span>.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0 divide-y text-xs">
          {systemLogs.length === 0 ? (
            <div className="p-8 text-center text-muted-foreground">
              Belum ada catatan error atau event sistem.
            </div>
          ) : (
            systemLogs.map((log) => (
              <div key={log.id} className="p-4 space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="text-[10px] font-mono">
                      {log.action}
                    </Badge>
                    <span className="font-medium">{log.entityType}</span>
                  </div>
                  <span className="text-[11px] text-muted-foreground">
                    {formatWib(log.createdAt, "datetime-short")}
                  </span>
                </div>
                {log.metadata && (
                  <pre className="text-[11px] text-muted-foreground bg-muted/40 rounded p-2 overflow-x-auto">
                    {log.metadata}
                  </pre>
                )}
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
