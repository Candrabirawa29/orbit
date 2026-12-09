"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { resetPasswordAction } from "@/actions/auth";
import { isPasswordFullyCompliant } from "@/lib/auth/password-rules";
import { PasswordRequirements } from "@/components/auth/PasswordRequirements";
import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ArrowLeft, KeyRound, Loader2, Lock } from "lucide-react";
import { toast } from "sonner";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [newPassword, setNewPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!isPasswordFullyCompliant(newPassword)) {
      setErrorMessage("Kata sandi baru belum memenuhi kriteria keamanan.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setErrorMessage("Konfirmasi kata sandi baru tidak cocok.");
      return;
    }

    setIsSubmitting(true);
    try {
      const formData = new FormData();
      formData.set("newPassword", newPassword);
      formData.set("confirmPassword", confirmPassword);

      const res = await resetPasswordAction(null, formData);
      if (!res.success) {
        const msg = res.error || "Gagal mengatur ulang kata sandi.";
        setErrorMessage(msg);
        toast.error(msg);
      } else {
        toast.success("Kata sandi berhasil diperbarui!");
        router.push(res.redirectTo || "/app");
        router.refresh();
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Terjadi kesalahan sistem.";
      setErrorMessage(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-muted/20 p-4">
      <div className="w-full max-w-md space-y-4">
        <Link
          href="/login"
          className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Kembali ke Halaman Masuk
        </Link>

        <Card className="shadow-sm border">
          <CardHeader className="space-y-1 text-center pb-4">
            <div className="mx-auto h-10 w-10 rounded-full bg-primary/10 text-primary flex items-center justify-center mb-1">
              <KeyRound className="h-5 w-5" />
            </div>
            <CardTitle className="text-lg font-bold tracking-tight">Atur Kata Sandi Baru</CardTitle>
            <CardDescription className="text-xs">
              Buat kata sandi baru yang kuat untuk memulihkan akses akun Orbit Anda.
            </CardDescription>
          </CardHeader>

          <form onSubmit={handleSubmit}>
            <CardContent className="space-y-3.5 text-xs">
              {errorMessage && (
                <div className="p-3 bg-red-500/10 border border-red-500/30 rounded text-red-600 dark:text-red-400 text-xs">
                  {errorMessage}
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="reset-pass" className="text-xs font-medium">
                  Kata Sandi Baru
                </Label>
                <PasswordInput
                  id="reset-pass"
                  leftIcon={<Lock className="h-4 w-4" />}
                  placeholder="Minimal 8 karakter, huruf besar, kecil, angka"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="h-9 text-xs"
                  required
                />
                <PasswordRequirements password={newPassword} className="mt-1.5" />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="reset-confirm" className="text-xs font-medium">
                  Konfirmasi Kata Sandi Baru
                </Label>
                <PasswordInput
                  id="reset-confirm"
                  leftIcon={<Lock className="h-4 w-4" />}
                  placeholder="Ulangi kata sandi baru"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="h-9 text-xs"
                  required
                />
              </div>
            </CardContent>

            <CardFooter className="pt-2">
              <Button
                type="submit"
                disabled={isSubmitting}
                className="w-full h-9 text-xs font-medium gap-1.5"
              >
                {isSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {isSubmitting ? "Menyimpan..." : "Simpan Kata Sandi Baru"}
              </Button>
            </CardFooter>
          </form>
        </Card>
      </div>
    </div>
  );
}
