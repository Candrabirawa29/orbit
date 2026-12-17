"use client";

import * as React from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { registerAction } from "@/actions/auth";
import { isPasswordFullyCompliant } from "@/lib/auth/password-rules";
import { PasswordRequirements } from "@/components/auth/PasswordRequirements";
import { GoogleOAuthButton } from "@/components/auth/GoogleOAuthButton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import { AlertCircle, ArrowLeft, CheckCircle2, Loader2, Lock, Mail, User } from "lucide-react";
import { toast } from "sonner";

function RegisterForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextParam = searchParams.get("next") || "";

  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!isPasswordFullyCompliant(password)) {
      setErrorMessage("Kata sandi belum memenuhi semua kriteria kekuatan di bawah.");
      return;
    }

    if (password !== confirmPassword) {
      setErrorMessage("Konfirmasi kata sandi tidak cocok.");
      return;
    }

    setIsSubmitting(true);
    try {
      const formData = new FormData();
      formData.set("name", name.trim());
      formData.set("email", email.trim().toLowerCase());
      formData.set("password", password);
      formData.set("confirmPassword", confirmPassword);
      if (nextParam) {
        formData.set("next", nextParam);
      }

      const result = await registerAction(null, formData);
      if (!result.success) {
        const msg = result.error || "Gagal mendaftar.";
        setErrorMessage(msg);
        toast.error(msg);
      } else if (result.requiresEmailVerification) {
        setSuccessMessage(
          result.message ||
            "Tautan verifikasi email telah dikirim. Silakan cek kotak masuk email Anda."
        );
        toast.success("Cek email Anda untuk verifikasi.");
      } else if (result.redirectTo) {
        toast.success("Akun berhasil dibuat! Mengalihkan ke Orbit...");
        router.push(result.redirectTo);
        router.refresh();
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Terjadi kesalahan sistem.";
      setErrorMessage(msg);
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Card className="rounded-2xl shadow-sm border border-border/80 bg-card">
      <CardHeader className="space-y-1.5 text-center pb-4 pt-6">
        <Image
          src="/icon-192.png"
          alt="Logo Orbit"
          width={52}
          height={52}
          unoptimized
          priority
          className="mx-auto h-13 w-13 rounded-full object-contain mb-2"
        />
        <CardTitle className="text-xl font-bold tracking-tight">Buat Akun Orbit</CardTitle>
        <CardDescription className="text-xs leading-relaxed">
          Akses langsung Ruang Fokus, Box Breathing, Rutinitas, Knowledge Space, dan AI Coach — tanpa perlu bergabung ke ruang apa pun.
        </CardDescription>
      </CardHeader>

      <form onSubmit={handleSubmit}>
        <CardContent className="space-y-3.5 text-xs">
          {errorMessage && (
            <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-lg text-red-600 dark:text-red-400 text-xs flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span className="leading-relaxed">{errorMessage}</span>
            </div>
          )}

          {successMessage && (
            <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-lg text-emerald-700 dark:text-emerald-300 text-xs flex items-start gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
              <div className="space-y-1.5">
                <p className="leading-relaxed font-medium">{successMessage}</p>
                <Link
                  href="/verify-email"
                  className="inline-block underline underline-offset-2 font-semibold"
                >
                  Lihat panduan verifikasi email
                </Link>
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="reg-name" className="text-xs font-medium">
              Nama Tampilan
            </Label>
            <div className="relative">
              <User className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                id="reg-name"
                type="text"
                placeholder="Nama lengkap atau panggilan"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="pl-9 h-9 text-xs"
                required
                minLength={2}
                maxLength={80}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="reg-email" className="text-xs font-medium">
              Alamat Email
            </Label>
            <div className="relative">
              <Mail className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                id="reg-email"
                type="email"
                placeholder="nama@gmail.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="pl-9 h-9 text-xs"
                required
              />
            </div>
            <p className="text-[11px] text-muted-foreground">
              Gunakan email pribadi aktif. Alamat dummy seperti <span className="font-mono">tes1@...</span> ditolak sistem verifikasi.
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="reg-password" className="text-xs font-medium">
              Kata Sandi
            </Label>
            <PasswordInput
              id="reg-password"
              leftIcon={<Lock className="h-4 w-4" />}
              placeholder="Minimal 8 karakter, huruf besar, kecil, angka"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="h-9 text-xs"
              required
            />
            <PasswordRequirements password={password} className="mt-1.5" />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="reg-confirm" className="text-xs font-medium">
              Konfirmasi Kata Sandi
            </Label>
            <PasswordInput
              id="reg-confirm"
              leftIcon={<Lock className="h-4 w-4" />}
              placeholder="Ulangi kata sandi"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="h-9 text-xs"
              required
            />
          </div>

          <p className="text-[11px] text-muted-foreground leading-relaxed">
            Dengan mendaftar, Anda menyetujui{" "}
            <Link href="/terms" className="underline hover:text-foreground">
              Ketentuan Etika Layanan
            </Link>{" "}
            dan memahami{" "}
            <Link href="/privacy" className="underline hover:text-foreground">
              Kebijakan Privasi
            </Link>{" "}
            Orbit.
          </p>
        </CardContent>

        <CardFooter className="pt-2 flex flex-col gap-3">
          <Button
            type="submit"
            disabled={isSubmitting}
            className="w-full h-9 text-xs font-medium gap-1.5"
          >
            {isSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {isSubmitting ? "Membuat Akun..." : "Daftar Sekarang"}
          </Button>
          <div className="relative w-full">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t" />
            </div>
            <div className="relative flex justify-center text-[10px] uppercase">
              <span className="bg-card px-2 text-muted-foreground">atau</span>
            </div>
          </div>
          <GoogleOAuthButton
            mode="register"
            nextPath={nextParam}
            onError={setErrorMessage}
            disabled={isSubmitting}
          />
          <p className="text-[11px] text-center text-muted-foreground">
            Sudah punya akun?{" "}
            <Link
              href={nextParam ? `/login?next=${encodeURIComponent(nextParam)}` : "/login"}
              className="font-medium text-primary hover:underline underline-offset-2"
            >
              Masuk di sini
            </Link>
          </p>
        </CardFooter>
      </form>
    </Card>
  );
}

export default function RegisterPage() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-background p-4">
      <div className="w-full max-w-[420px] space-y-4">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Kembali ke Beranda
        </Link>

        <React.Suspense fallback={<div className="h-80 rounded-xl border bg-card animate-pulse" />}>
          <RegisterForm />
        </React.Suspense>
      </div>
    </div>
  );
}
