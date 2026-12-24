"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  CalendarPlus,
  Check,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import type { CalendarFeedScope } from "@/lib/calendar/ics";

interface FeedUrls {
  httpsUrl: string;
  webcalUrl: string;
  googleSubscribeUrl: string;
}

interface CalendarExportMenuProps {
  workspaceId?: string;
}

const SCOPE_OPTIONS: Array<{ value: CalendarFeedScope; label: string }> = [
  { value: "all", label: "Semua (Tugas + Jadwal)" },
  { value: "tasks", label: "Tugas Saja" },
  { value: "schedules", label: "Jadwal Kuliah Saja" },
];

export function CalendarExportMenu({ workspaceId }: CalendarExportMenuProps) {
  const [open, setOpen] = React.useState(false);
  const [scope, setScope] = React.useState<CalendarFeedScope>("all");
  const [token, setToken] = React.useState<string | null>(null);
  const [urls, setUrls] = React.useState<FeedUrls | null>(null);
  const [isLoading, setIsLoading] = React.useState(false);
  const [copied, setCopied] = React.useState(false);

  const downloadQs = workspaceId ? `&workspaceId=${encodeURIComponent(workspaceId)}` : "";

  const callTokenApi = React.useCallback(
    async (action: "ensure" | "rotate" | "revoke", targetScope: CalendarFeedScope) => {
      setIsLoading(true);
      try {
        const res = await fetch("/api/calendar/feed-token", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action, scope: targetScope }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || "Gagal menyiapkan link sinkronisasi kalender.");
        }
        setToken(data.token ?? null);
        setUrls(data.urls ?? null);
        if (action === "rotate") {
          toast.success("Link kalender diperbarui. Link lama tidak berlaku lagi.");
        } else if (action === "revoke") {
          toast.success("Link langganan kalender dinonaktifkan.");
        }
      } catch (err: unknown) {
        toast.error(
          err instanceof Error ? err.message : "Gagal menyiapkan link sinkronisasi."
        );
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  React.useEffect(() => {
    if (open && !token && !isLoading) {
      void callTokenApi("ensure", scope);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const handleScopeChange = (nextScope: CalendarFeedScope) => {
    setScope(nextScope);
    if (token) {
      void callTokenApi("ensure", nextScope);
    }
  };

  const handleCopy = async () => {
    if (!urls?.httpsUrl) return;
    try {
      await navigator.clipboard.writeText(urls.httpsUrl);
      setCopied(true);
      toast.success("Link kalender disalin.");
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error("Gagal menyalin link.");
    }
  };

  const handleRotate = () => {
    if (!confirm("Reset link kalender? Google/Apple Calendar yang memakai link lama harus berlangganan ulang.")) {
      return;
    }
    void callTokenApi("rotate", scope);
  };

  const handleRevoke = () => {
    if (!confirm("Nonaktifkan link langganan kalender privat ini?")) {
      return;
    }
    void callTokenApi("revoke", scope);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button
            type="button"
            variant="outline"
            className="h-9 text-xs gap-1.5 px-3"
          >
            <CalendarPlus className="h-3.5 w-3.5" />
            <span>Sinkron Kalender</span>
          </Button>
        }
      />

      <DialogContent className="sm:max-w-lg p-0 gap-0 overflow-hidden">
        <DialogHeader className="px-5 pt-5 pb-3 border-b border-border/70">
          <DialogTitle className="text-base font-semibold">
            Sinkron Kalender Otomatis
          </DialogTitle>
        </DialogHeader>

        <div className="px-5 py-4 space-y-4 text-xs">
          {/* Scope Selector */}
          <div className="flex flex-wrap items-center gap-1.5">
            {SCOPE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => handleScopeChange(opt.value)}
                className={`h-8 rounded-lg border px-2.5 text-xs font-medium transition cursor-pointer ${
                  scope === opt.value
                    ? "border-foreground bg-foreground text-background"
                    : "border-border bg-transparent text-muted-foreground hover:text-foreground hover:bg-muted/50"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {isLoading && !urls ? (
            <div className="flex items-center justify-center gap-2 py-8 text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Menyiapkan link langganan privat...</span>
            </div>
          ) : urls ? (
            <div className="space-y-4">
              {/* Primary 1-Click Subscribe Buttons */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <a
                  href={urls.googleSubscribeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-foreground px-3 text-xs font-medium text-background hover:opacity-90 transition"
                >
                  <span>Hubungkan ke Google Calendar</span>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                </a>

                <a
                  href={urls.webcalUrl}
                  className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-border bg-background px-3 text-xs font-medium text-foreground hover:bg-muted/60 transition"
                >
                  <CalendarPlus className="h-3.5 w-3.5 shrink-0" />
                  <span>Apple / Outlook (webcal)</span>
                </a>
              </div>

              <p className="text-[11px] text-muted-foreground leading-relaxed">
                Cukup langganan sekali. Setiap ada tenggat tugas atau jadwal kuliah baru di Orbit,
                kalender eksternal akan ikut menyegarkan secara berkala otomatis.
              </p>

              {/* Manual URL + Privacy Controls */}
              <div className="space-y-2 rounded-xl border border-border/80 bg-muted/25 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-foreground text-[11px]">
                    Link Langganan Privat
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isLoading}
                      onClick={handleRotate}
                      className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground cursor-pointer disabled:opacity-50"
                      title="Buat token baru dan matikan link lama"
                    >
                      <RefreshCw className="h-3 w-3" />
                      <span>Reset</span>
                    </button>
                    <button
                      type="button"
                      disabled={isLoading}
                      onClick={handleRevoke}
                      className="inline-flex items-center gap-1 text-[11px] text-destructive hover:opacity-80 cursor-pointer disabled:opacity-50"
                      title="Nonaktifkan link langganan"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>Matikan</span>
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <Input
                    readOnly
                    value={urls.httpsUrl}
                    className="h-8 text-[11px] font-mono bg-background"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => void handleCopy()}
                    className="h-8 px-2.5 text-[11px] gap-1 shrink-0"
                  >
                    {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copied ? "Disalin" : "Salin"}</span>
                  </Button>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-border p-5 text-center space-y-2.5">
              <p className="text-muted-foreground">
                Link langganan kalender sedang nonaktif.
              </p>
              <Button
                type="button"
                size="sm"
                disabled={isLoading}
                onClick={() => void callTokenApi("ensure", scope)}
                className="h-8 text-xs"
              >
                Aktifkan Link Langganan
              </Button>
            </div>
          )}
        </div>

        {/* Manual One-Time Download Footer */}
        <div className="px-5 py-3 border-t border-border/70 bg-muted/20 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <span className="text-muted-foreground inline-flex items-center gap-1.5">
            <Download className="h-3 w-3" />
            <span>Unduh manual (.ics):</span>
          </span>
          <div className="flex items-center gap-3 font-medium">
            <a
              href={`/api/calendar/ics?scope=all${downloadQs}`}
              download
              className="text-foreground hover:underline underline-offset-4"
            >
              Semua
            </a>
            <a
              href={`/api/calendar/ics?scope=tasks${downloadQs}`}
              download
              className="text-foreground hover:underline underline-offset-4"
            >
              Tugas
            </a>
            <a
              href={`/api/calendar/ics?scope=schedules${downloadQs}`}
              download
              className="text-foreground hover:underline underline-offset-4"
            >
              Jadwal
            </a>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
