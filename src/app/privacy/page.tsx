import Link from "next/link";
import { Metadata } from "next";
import { siteConfig } from "@/lib/config";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ArrowLeft, Database, EyeOff, KeyRound, Lock, ShieldCheck } from "lucide-react";

export const metadata: Metadata = {
  title: `Kebijakan Privasi — ${siteConfig.name}`,
  description:
    "Transparansi pengelolaan data pribadi, prinsip Privacy by Design, dan hak subjek data digital di Orbit.",
};

export default function PrivacyPolicyPage() {
  return (
    <div className="min-h-screen bg-background py-10 px-4 sm:px-6">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <Link href="/" className="inline-flex items-center gap-1.5 hover:text-foreground">
            <ArrowLeft className="h-3.5 w-3.5" />
            Kembali ke Beranda
          </Link>
          <div className="flex items-center gap-3">
            <Link href="/terms" className="hover:text-foreground underline underline-offset-4">
              Ketentuan &amp; Etika
            </Link>
            <Link href="/research" className="hover:text-foreground underline underline-offset-4">
              Landasan Riset
            </Link>
          </div>
        </div>

        <div className="space-y-2 border-b pb-5">
          <p className="text-xs font-medium text-primary uppercase tracking-wider">
            Kewarganegaraan Digital &amp; Perlindungan Data
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Kebijakan Privasi Orbit</h1>
          <p className="text-xs text-muted-foreground">
            Diperbarui Desember 2026 · Dirancang selaras dengan prinsip minimisasi data dan kontrol
            mandiri subjek data (UU No. 27 Tahun 2022 tentang Perlindungan Data Pribadi).
          </p>
        </div>

        <div className="space-y-4 text-xs sm:text-sm leading-relaxed">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <Database className="h-4 w-4 text-primary" />
                1. Data yang Kami Simpan &amp; Tujuannya
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground space-y-2 leading-relaxed">
              <p>
                <strong>Data Identitas Akun:</strong> Email dan nama tampilan untuk autentikasi
                mandiri serta penampilan atribusi kolaborasi di ruang belajar.
              </p>
              <p>
                <strong>Data Belajar Pribadi (Area /app):</strong> Sesi fokus Pomodoro/Stopwatch
                beserta catatan sesi (<span className="font-mono">FocusSession.note</span>), sesi Box
                Breathing, rutinitas harian, kamus Leitner, dan dokumen Knowledge Space Anda.
              </p>
              <p>
                <strong>Data Kolaborasi Ruang (Opsional):</strong> Hanya tersimpan bila Anda
                membuat atau bergabung ke ruang belajar (<span className="font-mono">/w/[slug]</span>)
                untuk mata kuliah, materi, pengumuman, serta progres tugas.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <EyeOff className="h-4 w-4 text-emerald-600" />
                2. Privasi Terbawa Sejak Desain (Privacy by Design)
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground space-y-2 leading-relaxed">
              <p>
                <strong>Ruang Privat Default:</strong> Setiap ruang kolaborasi baru bernilai{" "}
                <span className="font-mono">isPublic = false</span>. Halaman publik terbatas hanya
                menampilkan informasi yang secara eksplisit bertanda <span className="font-mono">PUBLIC</span>{" "}
                tanpa pernah membuka daftar anggota, tugas, atau statistik fokus.
              </p>
              <p>
                <strong>Anti-Pengawasan Belajar (StudyShareMode = HIDDEN):</strong> Secara default,
                pengurus ruang tidak melihat metrik fokus anggota. Jika Anda memilih mengubah status
                ke <span className="font-mono">SHARED</span> untuk satu ruang tertentu, pengurus
                hanya melihat agregat total menit dan jumlah sesi di ruang itu saja — tanpa jadwal
                per jam, sesi ruang lain, sesi pribadi, maupun catatan sesi pribadi Anda.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <Lock className="h-4 w-4 text-primary" />
                3. Pemrosesan Layanan Pihak Ketiga &amp; AI Study Coach
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground space-y-2 leading-relaxed">
              <p>
                Orbit menggunakan <strong>Supabase</strong> (autentikasi &amp; basis data PostgreSQL
                berlapis Row-Level Security), <strong>Vercel</strong> (hosting aplikasi), serta{" "}
                <strong>Cloudinary / Supabase Storage</strong> untuk lampiran materi berformat dan
                berukuran terverifikasi.
              </p>
              <p>
                Fitur <strong>AI Study Coach</strong> bersifat opsional (<span className="font-mono">aiConsent</span>):
                pesan hanya dikirim ke penyedia AI (Google Gemini, Groq, atau OpenRouter) ketika
                Anda menyetujui penggunaannya dan tidak pernah dipakai untuk melacak aktivitas di luar
                percakapan belajar. Orbit tidak memasang pelacak iklan maupun cookie periklanan.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-primary" />
                4. Hak Ekspor &amp; Penghapusan Akun Mandiri
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground space-y-2 leading-relaxed">
              <p>
                Melalui menu{" "}
                <Link href="/app/settings" className="text-primary underline underline-offset-2">
                  Pengaturan &amp; Privasi (/app/settings)
                </Link>
                , Anda berhak:
              </p>
              <ul className="list-disc pl-5 space-y-1">
                <li>
                  <strong>Mengunduh Arsip JSON:</strong> Mengekspor seluruh data pribadi Anda secara
                  mandiri (maksimal 1x setiap 24 jam).
                </li>
                <li>
                  <strong>Menghapus Akun dalam 2 Mode:</strong> Menghapus akun pribadi sambil
                  mempertahankan materi/tugas ruang secara anonim (<span className="font-mono">&quot;Mantan anggota&quot;</span>),
                  atau menonaktifkan serta menyembunyikan kontribusi dengan masa tenggang 30 hari.
                </li>
              </ul>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-primary" />
                5. Pelaporan &amp; Akuntabilitas Komunitas
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground leading-relaxed">
              Anggota dapat melaporkan materi atau pengumuman yang melanggar privasi, hak cipta,
              atau etika komunitas melalui tombol <strong>Laporkan</strong>. Setiap laporan dicatat
              dalam log moderasi agar dapat ditindaklanjuti secara adil oleh pengurus ruang.
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
