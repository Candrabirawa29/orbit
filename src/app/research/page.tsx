import Link from "next/link";
import { Metadata } from "next";
import { siteConfig } from "@/lib/config";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ArrowLeft, BookOpen, Brain, Clock, Compass, Layers, ShieldCheck, Wind } from "lucide-react";

export const metadata: Metadata = {
  title: `Landasan Riset & Metodologi — ${siteConfig.name}`,
  description:
    "Arsitektur landasan ilmiah setiap modul produktivitas belajar di Orbit dan status kurasi literatur riset.",
};

const RESEARCH_SLOTS = [
  {
    module: "Ruang Fokus (Pomodoro & Stopwatch)",
    pillar: "Regulasi Kognitif & Manajemen Beban Perhatian",
    hypothesis:
      "Pemisahan interval fokus terstruktur dari jeda pemulihan membantu menjaga atensi berkelanjutan sekaligus mencegah kelelahan mental saat sesi studi panjang.",
    metricsInApp: "Durasi fokus terukur, rasio penyelesaian sesi, dan catatan refleksi privat.",
    icon: Clock,
  },
  {
    module: "Regulasi Napas (Cyclic Sighing, Slow 6 BPM & Box Breathing)",
    pillar: "Regulasi Stres & Kesiapan Emosional Pra-Belajar",
    hypothesis:
      "Latihan pernapasan berirama lambat dan embusan panjang (termasuk Cyclic Sighing dan Slow 6 BPM tanpa tahan napas) membantu menurunkan ketegangan sebelum atau di sela sesi belajar.",
    metricsInApp: "Jumlah siklus selesai, durasi, serta refleksi suasana hati sebelum/sesudah.",
    icon: Wind,
  },
  {
    module: "Kamus Belajar & Pengulangan Berjarak (Leitner -> FSRS)",
    pillar: "Retensi Jangka Panjang & Active Recall",
    hypothesis:
      "Pengulangan berjarak adaptif (spaced repetition & active recall) memaksimalkan konsolidasi memori aktif dibanding membaca ulang secara pasif.",
    metricsInApp: "Kotak penguasaan Leitner saat ini (menuju penjadwalan FSRS pada Fase 1), jadwal tinjauan berikutnya, dan tautan ke catatan.",
    icon: Brain,
  },
  {
    module: "Life Systems & Simulasi Jadwal",
    pillar: "Implementation Intentions & Pembentukan Kebiasaan",
    hypothesis:
      "Menambatkan niat belajar pada blok waktu spesifik harian yang bebas bentrok dengan jadwal wajib meningkatkan konsistensi perilaku jangka panjang.",
    metricsInApp: "Ketercapaian log harian, target hari aktif mingguan, dan deteksi bentrok jadwal.",
    icon: Layers,
  },
  {
    module: "Kolaborasi Privat & Kewarganegaraan Digital",
    pillar: "Kepercayaan Sosial, Otonomi Pelajar, & UU PDP",
    hypothesis:
      "Pembelajaran kolaboratif tumbuh lebih sehat ketika peserta memiliki kontrol atas privasi studinya (StudyShareMode default HIDDEN) dan mekanisme akuntabilitas etis.",
    metricsInApp: "Persetujuan berbagi belajar eksplisit opt-in, log audit ruang, dan ContentReport.",
    icon: ShieldCheck,
  },
];

export default function ResearchMethodologyPage() {
  return (
    <div className="min-h-screen bg-background py-10 px-4 sm:px-6">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <Link href="/" className="inline-flex items-center gap-1.5 hover:text-foreground">
            <ArrowLeft className="h-3.5 w-3.5" />
            Kembali ke Beranda
          </Link>
          <div className="flex items-center gap-3">
            <Link href="/privacy" className="hover:text-foreground underline underline-offset-4">
              Kebijakan Privasi
            </Link>
            <Link href="/terms" className="hover:text-foreground underline underline-offset-4">
              Ketentuan &amp; Etika
            </Link>
          </div>
        </div>

        <div className="space-y-3 border-b pb-5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className="text-[11px] gap-1">
              <Compass className="h-3 w-3 text-primary" />
              Metodologi Berbasis Bukti
            </Badge>
            <Badge
              variant="outline"
              className="text-[11px] border-emerald-500/40 text-emerald-700 dark:text-emerald-300"
            >
              Audit Literatur &amp; Peta Kesenjangan Aktif
            </Badge>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
            Landasan Riset &amp; Korelasi Fitur Orbit
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
            Halaman ini mendokumentasikan rasional desain dari lima modul inti Orbit beserta
            kesenjangan implementasi yang sedang diselaraskan secara bertahap berdasarkan kajian
            literatur learning science, psikologi kognitif, dan privasi digital.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4">
          {RESEARCH_SLOTS.map((slot, index) => {
            const Icon = slot.icon;
            return (
              <Card key={slot.module} className="bg-card">
                <CardHeader className="pb-2">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="h-8 w-8 rounded-md bg-primary/10 text-primary flex items-center justify-center shrink-0">
                        <Icon className="h-4 w-4" />
                      </div>
                      <div>
                        <CardTitle className="text-sm font-semibold">
                          {index + 1}. {slot.module}
                        </CardTitle>
                        <CardDescription className="text-xs">{slot.pillar}</CardDescription>
                      </div>
                    </div>
                    <Badge variant="secondary" className="text-[10px]">
                      Slot Referensi Jurnal
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-2.5 text-xs">
                  <p className="text-muted-foreground leading-relaxed">
                    <strong className="text-foreground">Hipotesis &amp; Rasional Desain:</strong>{" "}
                    {slot.hypothesis}
                  </p>
                  <p className="text-muted-foreground leading-relaxed">
                    <strong className="text-foreground">Instrumen di Dalam Aplikasi:</strong>{" "}
                    {slot.metricsInApp}
                  </p>
                  <div className="p-2.5 rounded border border-dashed bg-muted/20 text-[11px] text-muted-foreground flex items-center gap-2">
                    <BookOpen className="h-3.5 w-3.5 shrink-0 text-primary" />
                    <span>
                      <strong>Status Validasi:</strong> Rasional modul telah dipetakan terhadap
                      literatur ilmiah; validasi hasil belajar longitudinal disiapkan pada fase
                      evaluasi lapangan.
                    </span>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>
    </div>
  );
}
