"use client";

import * as React from "react";
import { ReportTargetType } from "@prisma/client";
import { createContentReportAction } from "@/actions/reports";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Flag, Loader2 } from "lucide-react";
import { toast } from "sonner";

const REPORT_REASON_OPTIONS = [
  "Konten Tidak Pantas / SARA / Ujaran Kebencian",
  "Pelanggaran Hak Cipta / Plagiarisme Akademik",
  "Tautan Berbahaya / Phishing / Spam",
  "Informasi Menyesatkan / Hoaks",
  "Pelanggaran Privasi / Data Pribadi",
  "Lainnya",
];

interface ReportContentButtonProps {
  workspaceId?: string | null;
  targetType: ReportTargetType;
  targetId: string;
  targetTitle?: string;
  compact?: boolean;
}

export function ReportContentButton({
  workspaceId,
  targetType,
  targetId,
  targetTitle,
  compact = true,
}: ReportContentButtonProps) {
  const [open, setOpen] = React.useState(false);
  const [reason, setReason] = React.useState(REPORT_REASON_OPTIONS[0]);
  const [details, setDetails] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await createContentReportAction({
        workspaceId: workspaceId ?? null,
        targetType,
        targetId,
        reason,
        details: details.trim() || null,
      });
      toast.success(res.message);
      setOpen(false);
      setDetails("");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Gagal mengirim laporan.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          compact ? (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-muted-foreground hover:text-amber-600 shrink-0"
              title="Laporkan konten"
            >
              <Flag className="h-3.5 w-3.5" />
              <span className="sr-only">Laporkan konten</span>
            </Button>
          ) : (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 text-[11px] text-muted-foreground hover:text-amber-600 gap-1"
            >
              <Flag className="h-3 w-3" />
              Laporkan
            </Button>
          )
        }
      />
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-base flex items-center gap-2">
            <Flag className="h-4 w-4 text-amber-600" />
            Laporkan Pelanggaran Konten
          </DialogTitle>
          <DialogDescription className="text-xs leading-relaxed">
            Kirim laporan etika atau keamanan digital untuk{" "}
            <strong>{targetTitle || "konten ini"}</strong>. Identitas pelapor tercatat aman bagi
            pengelola moderasi.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div className="space-y-1.5">
            <Label className="text-xs">Kategori Pelanggaran</Label>
            <Select value={reason} onValueChange={(v) => v && setReason(v)}>
              <SelectTrigger className="h-9 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {REPORT_REASON_OPTIONS.map((opt) => (
                  <SelectItem key={opt} value={opt} className="text-xs">
                    {opt}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="report-details" className="text-xs">
              Catatan Tambahan (Opsional)
            </Label>
            <Textarea
              id="report-details"
              rows={3}
              maxLength={1000}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Jelaskan konteks atau bagian mana yang melanggar etika / keamanan..."
              className="text-xs"
            />
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setOpen(false)}
              className="h-8 text-xs"
            >
              Batal
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={submitting}
              className="h-8 text-xs gap-1.5"
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Kirim Laporan
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
