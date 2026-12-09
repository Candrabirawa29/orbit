import Link from "next/link";
import { Metadata } from "next";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ArrowLeft, MailCheck } from "lucide-react";

export const metadata: Metadata = {
  title: "Verifikasi Email — Orbit",
};

export default function VerifyEmailPage() {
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

        <Card className="shadow-sm border text-center">
          <CardHeader className="space-y-2 pb-3">
            <div className="mx-auto h-11 w-11 rounded-full bg-primary/10 text-primary flex items-center justify-center">
              <MailCheck className="h-5 w-5" />
            </div>
            <CardTitle className="text-lg font-bold tracking-tight">
              Cek Kotak Masuk Email Anda
            </CardTitle>
            <CardDescription className="text-xs leading-relaxed">
              Kami telah mengirimkan tautan konfirmasi akun ke alamat email yang Anda daftarkan.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground space-y-2 leading-relaxed">
            <p>
              Klik tautan tersebut untuk mengaktifkan akun Orbit Anda dan masuk otomatis ke Area
              Belajar Pribadi.
            </p>
            <p className="text-[11px]">
              Tidak menemukannya di kotak masuk utama? Periksa folder <strong>Spam</strong> atau{" "}
              <strong>Promosi</strong>, lalu tunggu 1–2 menit.
            </p>
          </CardContent>
          <CardFooter className="flex flex-col sm:flex-row gap-2 justify-center pt-2">
            <Link href="/login" className="w-full sm:w-auto">
              <Button className="w-full sm:w-auto h-9 text-xs">Lanjut ke Halaman Masuk</Button>
            </Link>
            <Link href="/forgot-password" className="w-full sm:w-auto">
              <Button variant="outline" className="w-full sm:w-auto h-9 text-xs">
                Lupa Kata Sandi?
              </Button>
            </Link>
          </CardFooter>
        </Card>
      </div>
    </div>
  );
}
