import { Metadata } from "next";
import { redirect } from "next/navigation";
import { ActivityScope, PlatformRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requirePlatformRole } from "@/lib/auth/session";
import { AppShell } from "@/components/layout/AppShell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatWib } from "@/lib/datetime";
import { ShieldAlert } from "lucide-react";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "System Logs Platform",
  description: "Log error server dan sistem tingkat platform untuk pengelola SUPERADMIN.",
};

export default async function PlatformSystemLogsPage() {
  let session;
  try {
    session = await requirePlatformRole([PlatformRole.SUPERADMIN]);
  } catch {
    redirect("/app");
  }

  const logs = await prisma.activityLog.findMany({
    where: { scope: ActivityScope.SYSTEM },
    orderBy: { createdAt: "desc" },
    take: 100,
    select: {
      id: true,
      action: true,
      entityType: true,
      entityId: true,
      metadata: true,
      createdAt: true,
    },
  });

  return (
    <AppShell session={session}>
      <div className="space-y-6 max-w-5xl mx-auto">
        <div className="border-b pb-4">
          <h1 className="text-xl font-bold tracking-tight flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-purple-600" />
            Platform System Logs
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Terisolasi untuk <span className="font-mono">PlatformRole.SUPERADMIN</span> (scope ={" "}
            <span className="font-mono">SYSTEM</span>).
          </p>
        </div>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">
              100 Kejadian Sistem Terbaru ({logs.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0 divide-y text-xs">
            {logs.length === 0 ? (
              <div className="p-8 text-center text-muted-foreground">
                Belum ada catatan error atau event sistem.
              </div>
            ) : (
              logs.map((log) => (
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
    </AppShell>
  );
}
