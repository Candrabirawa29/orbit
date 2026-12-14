"use client";

import * as React from "react";
import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { GatedExperimentsPayload } from "@/types/analytics";
import {
  evaluateStudyReadinessCheckIn,
  ReadinessLevel,
} from "@/lib/experiments/readiness-checkin-logic";
import { CalendarClock, FlaskConical, Network, Sparkles } from "lucide-react";

interface GatedExperimentsPanelProps {
  experiments?: GatedExperimentsPayload;
}

export function GatedExperimentsPanel({ experiments }: GatedExperimentsPanelProps) {
  const [readiness, setReadiness] = React.useState<ReadinessLevel | null>(null);

  if (
    !experiments ||
    (!experiments.knowledgeLinksEnabled &&
      !experiments.adaptivePlannerEnabled &&
      !experiments.readinessCheckInEnabled)
  ) {
    return null;
  }

  const readinessRec = readiness ? evaluateStudyReadinessCheckIn(readiness) : null;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <FlaskConical className="h-3.5 w-3.5 text-primary" />
        <span className="font-semibold text-foreground">Modul Eksperimen Riset Aktif</span>
        <Badge variant="outline" className="text-[10px]">
          Feature-Flag Gated
        </Badge>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {experiments.readinessCheckInEnabled && (
          <Card className="border bg-card/95 shadow-xs">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-primary" />
                Check-In Kesiapan Belajar (WB-06 · Opt-In)
              </CardTitle>
              <CardDescription className="text-xs">
                Pilih tingkat energi/kesiapan belajar saat ini (1–5) untuk saran ritme sesi.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="flex items-center gap-1.5">
                {([1, 2, 3, 4, 5] as ReadinessLevel[]).map((lvl) => (
                  <Button
                    key={lvl}
                    type="button"
                    size="sm"
                    variant={readiness === lvl ? "default" : "outline"}
                    className="h-8 w-9 p-0 font-mono text-xs"
                    onClick={() => setReadiness(lvl)}
                  >
                    {lvl}
                  </Button>
                ))}
              </div>
              {readinessRec && (
                <div className="rounded-lg border bg-muted/20 p-3 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-foreground">{readinessRec.label}</span>
                    <Badge variant="secondary" className="text-[10px]">
                      ~{readinessRec.suggestedMinutes} mnt
                    </Badge>
                  </div>
                  <p className="text-muted-foreground leading-relaxed">{readinessRec.guidance}</p>
                  <p className="text-[10px] text-muted-foreground/80 italic pt-1">
                    {readinessRec.nonMedicalNotice}
                  </p>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {experiments.adaptivePlannerEnabled && experiments.adaptivePlan && (
          <Card className="border bg-card/95 shadow-xs">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <CalendarClock className="h-4 w-4 text-primary" />
                Saran Perencana Adaptif (TP-09/10)
              </CardTitle>
              <CardDescription className="text-xs">
                Kapasitas harian historis: <strong>{experiments.adaptivePlan.dailyCapacityMinutes} mnt</strong>{" "}
                (saran read-only, tidak menimpa jadwal Anda).
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              {experiments.adaptivePlan.overloadAdvice && (
                <p className="rounded-md border border-amber-500/40 bg-amber-500/10 p-2 text-[11px] text-amber-800 dark:text-amber-200">
                  {experiments.adaptivePlan.overloadAdvice}
                </p>
              )}
              {experiments.adaptivePlan.suggestions.length === 0 ? (
                <p className="text-muted-foreground">Belum ada tugas aktif dengan tenggat.</p>
              ) : (
                experiments.adaptivePlan.suggestions.map((s) => (
                  <div
                    key={s.taskId}
                    className="flex items-center justify-between gap-2 rounded-md border p-2 bg-muted/15"
                  >
                    <div className="min-w-0">
                      <p className="font-medium truncate">{s.taskTitle}</p>
                      <p className="text-[10px] text-muted-foreground">
                        {s.suggestedBlocks} blok ({s.suggestedMinutes} mnt)
                        {s.daysRemaining !== null ? ` · H-${Math.max(0, s.daysRemaining)}` : ""}
                      </p>
                    </div>
                    <Badge variant="outline" className="text-[10px] shrink-0">
                      {s.urgencyTag}
                    </Badge>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        )}

        {experiments.knowledgeLinksEnabled && experiments.knowledgeMap && (
          <Card className="border bg-card/95 shadow-xs lg:col-span-2">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <Network className="h-4 w-4 text-primary" />
                Peta Tautan Pengetahuan Ringan (LM-10/11)
              </CardTitle>
              <CardDescription className="text-xs">
                {experiments.knowledgeMap.totalDocuments} dokumen ·{" "}
                {experiments.knowledgeMap.totalDocLinks} tautan antar-dokumen ·{" "}
                {experiments.knowledgeMap.totalTermLinks} tautan istilah FSRS.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="space-y-1.5">
                <p className="font-semibold text-foreground">Konsep Pusat (Hub Terbanyak)</p>
                {experiments.knowledgeMap.topHubNodes.length === 0 ? (
                  <p className="text-muted-foreground">Belum ada tautan antar-catatan.</p>
                ) : (
                  experiments.knowledgeMap.topHubNodes.map((n) => (
                    <Link
                      key={n.id}
                      href={`/app/knowledge/${n.id}`}
                      className="flex items-center justify-between rounded border p-2 hover:bg-muted/30"
                    >
                      <span className="truncate font-medium">{n.title}</span>
                      <Badge variant="secondary" className="text-[10px]">
                        {n.totalConnections} tautan
                      </Badge>
                    </Link>
                  ))
                )}
              </div>
              <div className="space-y-1.5">
                <p className="font-semibold text-foreground">Catatan Belum Tertaut (Orphan)</p>
                {experiments.knowledgeMap.orphanDocuments.length === 0 ? (
                  <p className="text-muted-foreground">Seluruh catatan sudah terhubung.</p>
                ) : (
                  experiments.knowledgeMap.orphanDocuments.map((o) => (
                    <Link
                      key={o.id}
                      href={`/app/knowledge/${o.id}`}
                      className="block truncate rounded border border-dashed p-2 text-muted-foreground hover:text-foreground"
                    >
                      {o.title}
                    </Link>
                  ))
                )}
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
