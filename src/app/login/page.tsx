"use client";

import * as React from "react";
import Link from "next/link";
import Image from "next/image";
import { useSearchParams, useRouter } from "next/navigation";
import { loginAction } from "@/actions/auth";
import { createClient } from "@/lib/supabase/client";
import { mapAuthCallbackErrorMessage } from "@/lib/auth/auth-errors";
import { GoogleOAuthButton } from "@/components/auth/GoogleOAuthButton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Lock, Mail, Loader2, ArrowLeft, ShieldCheck, AlertCircle } from "lucide-react";
import { toast } from "sonner";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const errorParam = searchParams.get("error");
  const errorDescParam = searchParams.get("error_description");
  const isDeactivatedError = errorParam === "deactivated";
  const nextParam = searchParams.get("next") || "";

  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(() =>
    mapAuthCallbackErrorMessage(errorParam, errorDescParam)
  );

  // Jika dialihkan karena dinonaktifkan, bersihkan sesi Supabase lokal
  React.useEffect(() => {
    if (isDeactivatedError) {
      const supabase = createClient();
      supabase.auth.signOut().catch(() => {});
    }
  }, [isDeactivatedError]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setIsSubmitting(true);

    try {
      const formData = new FormData();
      formData.set("email", email.trim().toLowerCase());
      formData.set("password", password);
      if (nextParam) {
        formData.set("next", nextParam);
      }

      const result = await loginAction(null, formData);

      if (!result.success) {
        setErrorMessage(result.error || "Gagal masuk. Periksa kembali email dan password Anda.");
        toast.error(result.error || "Gagal masuk.");
      } else if (result.redirectTo) {
        toast.success("Login berhasil! Mengalihkan...");
        router.push(result.redirectTo);
        router.refresh();
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Terjadi kesalahan pada sistem.";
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
        <CardTitle className="text-xl font-bold tracking-tight">Masuk ke Orbit</CardTitle>
        <CardDescription className="text-xs leading-relaxed">
          Masuk ke akun Orbit Anda untuk mengakses alat belajar dan ruang kolaborasi.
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

          <div className="space-y-1.5">
            <Label htmlFor="email" className="text-xs font-medium">
              Alamat Email
            </Label>
            <div className="relative">
              <Mail className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                id="email"
                type="email"
                placeholder="nama@gmail.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="pl-9 h-9 text-xs"
                required
                autoFocus
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="password" className="text-xs font-medium">
                Kata Sandi
              </Label>
              <Link
                href="/forgot-password"
                className="text-[11px] text-primary hover:underline underline-offset-2"
              >
                Lupa kata sandi?
              </Link>
            </div>
            <PasswordInput
              id="password"
              leftIcon={<Lock className="h-4 w-4" />}
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="h-9 text-xs"
              required
            />
          </div>

          <div className="p-2.5 rounded-lg bg-muted/40 border text-[11px] text-muted-foreground space-y-1">
            <div className="font-semibold text-foreground flex items-center gap-1">
              <ShieldCheck className="h-3.5 w-3.5 text-primary" />
              Akses Mandiri Orbit
            </div>
            <p>
              Belum punya akun? Anda dapat mendaftar gratis tanpa perlu persetujuan admin untuk memakai alat belajar pribadi.
            </p>
          </div>
        </CardContent>

        <CardFooter className="pt-2 flex flex-col gap-3">
          <Button
            type="submit"
            disabled={isSubmitting}
            className="w-full h-9 text-xs font-medium gap-1.5"
          >
            {isSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {isSubmitting ? "Memverifikasi..." : "Masuk"}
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
            mode="login"
            nextPath={nextParam}
            onError={setErrorMessage}
            disabled={isSubmitting}
          />
          <p className="text-[11px] text-center text-muted-foreground">
            Baru di Orbit?{" "}
            <Link
              href={nextParam ? `/register?next=${encodeURIComponent(nextParam)}` : "/register"}
              className="font-medium text-primary hover:underline underline-offset-2"
            >
              Daftar akun baru
            </Link>
          </p>
        </CardFooter>
      </form>
    </Card>
  );
}

export default function LoginPage() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-background p-4">
      <div className="w-full max-w-[400px] space-y-4">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Kembali ke Portal Publik
        </Link>

        <React.Suspense fallback={<div className="h-64 rounded-xl border bg-card animate-pulse" />}>
          <LoginForm />
        </React.Suspense>

        <p className="text-center text-[11px] text-muted-foreground">
          Orbit • Platform Produktivitas Belajar & Kolaborasi
        </p>
      </div>
    </div>
  );
}
