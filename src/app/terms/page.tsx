import Link from "next/link";
import { Metadata } from "next";
import { siteConfig } from "@/lib/config";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ArrowLeft, BookCheck, Flag, Scale, ShieldAlert } from "lucide-react";

export const metadata: Metadata = {
  title: `Ketentuan Layanan & Etika PKWN — ${siteConfig.name}`,
  description:
    "Pedoman hak, kewajiban, integritas akademik, dan kewarganegaraan digital bagi pengguna Orbit.",
};

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-background py-10 px-4 sm:px-6">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <Link href="/" className="inline-flex items-center gap-1.5 hover:text-foreground">
            <ArrowLeft className="h-3.5 w-3.5" />
            Kembali ke Beranda
          </Link>
          <div className="flex items-center gap-3">
            <Link href="/privacy" className="hover:text-foreground underline underline-offset-4">
              Kebijakan Privasi
            </Link>
            <Link href="/research" className="hover:text-foreground underline underline-offset-4">
              Landasan Riset
            </Link>
          </div>
        </div>

        <div className="space-y-2 border-b pb-5">
          <p className="text-xs font-medium text-primary uppercase tracking-wider">
            Pilar Kewarganegaraan Digital (PKWN)
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
            Ketentuan Layanan &amp; Etika Kolaborasi
          </h1>
          <p className="text-xs text-muted-foreground">
            Aturan bersama agar setiap ruang belajar di Orbit tetap aman, setara, berintegritas,
            dan menghormati hak setiap anggota.
          </p>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <BookCheck className="h-4 w-4 text-primary" />
                1. Integritas Akademik &amp; Penggunaan AI yang Bertanggung Jawab
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground space-y-2 leading-relaxed">
              <p>
                Orbit dibangun untuk membantu pemahaman konsep, pencatatan pengetahuan, dan
                manajemen waktu secara mandiri. Pengelola AI Study Coach dirancang sebagai mentor
                refleksi belajar — bukan alat kecurangan ujian atau pabrikasi karya tulis.
              </p>
              <p>
                Saat membagikan catatan atau materi ke ruang kolaborasi, pengguna wajib mencantumkan
                atribusi sumber asli dan menghormati hak kekayaan intelektual dosen maupun penulis.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-amber-600" />
                2. Perilaku yang Dilarang di Ruang Kolaborasi
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground space-y-1.5 leading-relaxed">
              <ul className="list-disc pl-5 space-y-1">
                <li>
                  Menyebarkan ujaran kebencian, perundungan (*cyberbullying*), diskriminasi SARA, atau
                  pelecehan terhadap sesama pelajar/anggota.
                </li>
                <li>
                  Menyebarkan tautan berbahaya, skema phishing, malware, atau konten privat orang
                  lain (*doxxing*) — semua tautan eksternal wajib menggunakan protokol{" "}
                  <span className="font-mono">https://</span> publik yang sah.
                </li>
                <li>
                  Mengunggah berkas bajakan berhak cipta tanpa izin atau spam yang mengganggu proses
                  belajar bersama.
                </li>
              </ul>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <Scale className="h-4 w-4 text-primary" />
                3. Tata Kelola Ruang &amp; Tanggung Jawab Pemilik
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground space-y-2 leading-relaxed">
              <p>
                Pemilik (<span className="font-mono">OWNER</span>) dan Admin ruang bertanggung jawab
                menjaga ketertiban ruangnya melalui kebijakan undangan (<span className="font-mono">joinPolicy</span>),
                kurasi konten <span className="font-mono">PUBLIC</span>, serta penanganan laporan.
              </p>
              <p>
                Batas penggunaan standar platform (maksimal 5 ruang aktif per pemilik dan 50 anggota
                per ruang) diterapkan agar kolaborasi tetap sehat, terukur, dan hemat sumber daya.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <Flag className="h-4 w-4 text-primary" />
                4. Mekanisme Pelaporan &amp; Keberatan
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground leading-relaxed">
              Setiap pengguna berhak melaporkan pelanggaran melalui tombol{" "}
              <strong>Laporkan</strong> yang tersedia pada materi, pengumuman, maupun etalase ruang
              publik. Pengurus ruang dapat meninjau, menandai selesai, atau menurunkan konten yang
              terbukti melanggar aturan bersama ini.
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
