"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { joinWorkspaceByCodeAction } from "@/actions/invites";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { KeyRound, Loader2, LogIn } from "lucide-react";
import { toast } from "sonner";

interface JoinWorkspaceByCodeDialogProps {
  triggerLabel?: string;
  triggerVariant?: "default" | "outline" | "ghost" | "secondary";
  triggerSize?: "default" | "sm" | "xs" | "icon";
  triggerClassName?: string;
  triggerTitle?: string;
}

export function JoinWorkspaceByCodeDialog({
  triggerLabel = "Gabung Kode",
  triggerVariant = "outline",
  triggerSize = "sm",
  triggerClassName,
  triggerTitle,
}: JoinWorkspaceByCodeDialogProps) {
  const isIconOnly = triggerSize === "icon" || !triggerLabel;
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [inputVal, setInputVal] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = inputVal.trim();
    if (!clean) return;

    // Jika pengguna menempelkan URL penuh `/join/<token>`, arahkan langsung ke rute undangan
    const joinMatch = clean.match(/\/join\/([^/?#\s]+)/i);
    if (joinMatch?.[1]) {
      setOpen(false);
      router.push(`/join/${encodeURIComponent(joinMatch[1])}`);
      return;
    }

    setSubmitting(true);
    try {
      const res = await joinWorkspaceByCodeAction(clean);
      setOpen(false);
      setInputVal("");

      if (res.status === "PENDING_APPROVAL") {
        toast.success(
          `Permintaan bergabung ke "${res.workspaceName}" dikirim dan menunggu persetujuan Admin ruang.`
        );
        router.refresh();
      } else {
        toast.success(
          res.status === "ALREADY_MEMBER"
            ? `Anda sudah tergabung di "${res.workspaceName}".`
            : `Berhasil bergabung ke ruang "${res.workspaceName}"!`
        );
        router.push(`/w/${res.workspaceSlug}`);
        router.refresh();
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Kode tidak valid atau ruang tidak ditemukan.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button
            type="button"
            variant={triggerVariant}
            size={triggerSize}
            title={triggerTitle}
            aria-label={isIconOnly ? triggerTitle || "Gabung via Kode" : undefined}
            className={triggerClassName}
          >
            {isIconOnly ? (
              <KeyRound className="h-3.5 w-3.5" />
            ) : (
              <>
                <LogIn className="h-3.5 w-3.5" />
                {triggerLabel}
              </>
            )}
          </Button>
        }
      />
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-base flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-primary" />
            Gabung ke Ruang Belajar
          </DialogTitle>
          <DialogDescription className="text-xs">
            Masukkan kode singkat ruang (contoh: <span className="font-mono">8K4M9P2X</span>) atau
            tempelkan tautan undangan <span className="font-mono">/join/...</span>.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="join-ws-code" className="text-xs">
              Kode atau Tautan Undangan
            </Label>
            <Input
              id="join-ws-code"
              value={inputVal}
              onChange={(e) => setInputVal(e.target.value)}
              placeholder="Contoh: 8K4M9P2X atau https://.../join/..."
              className="h-9 text-xs font-mono"
              required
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
              disabled={submitting || !inputVal.trim()}
              className="h-8 text-xs gap-1.5"
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Gabung Ruang
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
