import Link from "next/link";
import { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth/session";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CreateWorkspaceDialog } from "@/components/layout/CreateWorkspaceDialog";
import { formatWib } from "@/lib/datetime";
import { CheckSquare, ArrowRight } from "lucide-react";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Tugas Lintas Ruang",
  description: "Ringkasan tugas pribadi Anda dari seluruh ruang belajar yang diikuti di Orbit.",
};

export default async function PersonalCrossWorkspaceTasksPage() {
  const session = await requireUser();
  const userId = session.user!.id;
  const userWorkspaceIds = session.workspaces.map((w) => w.id);

  if (userWorkspaceIds.length === 0) {
    return (
      <div className="space-y-6 max-w-4xl mx-auto">
        <div className="border-b pb-4">
          <h1 className="text-xl font-bold tracking-tight flex items-center gap-2">
            <CheckSquare className="h-5 w-5 text-primary" />
            Tugas Lintas Ruang
          </h1>
          <p className="text-xs text-muted-foreground mt-1">
            Daftar seluruh tugas yang relevan bagi Anda di semua ruang kolaborasi.
          </p>
        </div>

        <Card className="border-dashed bg-muted/10">
          <CardContent className="py-10 flex flex-col items-center text-center space-y-3">
            <CheckSquare className="h-8 w-8 text-muted-foreground/70" />
            <div className="space-y-1 max-w-md">
              <p className="text-sm font-medium">Belum ada tugas kolaborasi</p>
              <p className="text-xs text-muted-foreground">
                Anda saat ini memiliki 0 keanggotaan ruang belajar. Buat ruang baru atau lanjutkan belajar mandiri lewat Ruang Fokus & Knowledge Space.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <CreateWorkspaceDialog />
              <Link href="/app/focus">
                <Button variant="outline" size="sm" className="h-8 text-xs">
                  Buka Ruang Fokus
                </Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const tasks = await prisma.task.findMany({
    where: {
      workspaceId: { in: userWorkspaceIds },
      deletedAt: null,
      OR: [{ targetType: "ALL" }, { assignments: { some: { profileId: userId } } }],
    },
    select: {
      id: true,
      title: true,
      priority: true,
      deadline: true,
      workspace: { select: { id: true, name: true, slug: true } },
      course: { select: { name: true, code: true } },
      progresses: {
        where: { profileId: userId },
        select: { status: true, progress: true },
      },
    },
    orderBy: [{ deadline: "asc" }, { createdAt: "desc" }],
    take: 100,
  });

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div className="border-b pb-4">
        <h1 className="text-xl font-bold tracking-tight flex items-center gap-2">
          <CheckSquare className="h-5 w-5 text-primary" />
          Tugas Lintas Ruang
        </h1>
        <p className="text-xs text-muted-foreground mt-1">
          Gabungan tugas aktif dari {session.workspaces.length} ruang belajar Anda.
        </p>
      </div>

      {tasks.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center text-xs text-muted-foreground">
            Belum ada tugas pada ruang belajar Anda.
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="p-0 divide-y text-xs">
            {tasks.map((task) => {
              const myProgress = task.progresses[0];
              const statusLabel = myProgress?.status || "TODO";
              return (
                <div
                  key={task.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-muted/20 transition-colors"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-sm">{task.title}</span>
                      <Badge variant="outline" className="text-[10px]">
                        {task.priority}
                      </Badge>
                      <Badge variant="secondary" className="text-[10px]">
                        {statusLabel} ({myProgress?.progress ?? 0}%)
                      </Badge>
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      {task.workspace.name} • {task.course?.name || "Umum"}
                      {task.deadline ? ` • Tenggat: ${formatWib(task.deadline, "datetime-short")}` : ""}
                    </p>
                  </div>
                  <Link href={`/w/${task.workspace.slug}/tasks`} className="shrink-0">
                    <Button variant="outline" size="sm" className="h-7 text-xs gap-1">
                      Buka di Ruang <ArrowRight className="h-3 w-3" />
                    </Button>
                  </Link>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
