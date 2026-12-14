import Link from "next/link";
import { Metadata } from "next";
import { siteConfig } from "@/lib/config";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  BookOpen,
  Brain,
  Clock,
  Compass,
  ShieldCheck,
  Sparkles,
  Wind,
} from "lucide-react";

export const metadata: Metadata = {
  title: `Landasan Riset & Metodologi — ${siteConfig.name}`,
  description:
    "Korelasi fitur Orbit dengan literatur ilmiah peer-reviewed (learning science, psikologi kognitif, regulasi diri, AI pendidikan, dan privasi digital) beserta batasan empirisnya.",
};

interface ResearchModuleItem {
  module: string;
  pillar: string;
  evidenceStrength: string;
  rationale: string;
  inAppImplementation: string;
  citations: string[];
  limitations: string;
  icon: typeof Brain;
}

const RESEARCH_MODULES: ResearchModuleItem[] = [
  {
    module: "Active Recall & Penjadwalan Spaced Repetition FSRS",
    pillar: "Retensi Jangka Panjang & Retrieval Practice (LM-07..09, LM-12)",
    evidenceStrength: "Bukti Sangat Kuat",
    rationale:
      "Pemanggilan aktif (active recall) disertai umpan balik korektif dan pengulangan berjarak adaptif secara konsisten mengungguli membaca ulang atau menyorot pasif. Model FSRS (Difficulty–Stability–Retrievability) menyesuaikan interval ulang tiap kartu secara lebih efisien dibanding kotak Leitner statis.",
    inAppImplementation:
      "Engine FSRS-4.5 murni di Kamus & Flashcard (/app/glossary), modal Active Recall-first (jawaban tersembunyi dulu → 4 rating FSRS), dan Knowledge Mastery Tracking berbasis retrievability nyata.",
    citations: [
      "Rowland (2014) — meta-analisis 159 effect sizes: testing effect g = 0,50 (jeda ≥ 24 jam g = 0,69).",
      "Adesope et al. (2017) — 118 studi: practice testing g = 0,61 terhadap retensi belajar.",
      "Yang et al. (2021) — meta-analisis kelas nyata: g = 0,50 dengan syarat umpan balik korektif.",
      "Cepeda et al. (2006) — 317 eksperimen: efek konsisten distributed practice terhadap retensi jangka panjang.",
      "Latimier et al. (2021) — efek aditif spaced retrieval g = 1,01.",
      "Ye, Su & Cao (2022, KDD) — FSRS (D-S-R) menurunkan beban review ~12,6% dibanding SM-2/Leitner untuk retensi setara.",
      "Flanigan et al. (2024) — revisi catatan aktif meningkatkan performa belajar (g = 0,248).",
    ],
    limitations:
      "Penilaian mandiri (self-rating) tetap berisiko overconfidence tanpa tes tunda objektif; retensi jangka panjang (≥ 14–30 hari) pada pengguna nyata Orbit masih akan diuji pada tahap evaluasi lapangan.",
    icon: Brain,
  },
  {
    module: "Mesin Fokus Adaptif (Pomodoro, Flowtime & Jeda Proporsional)",
    pillar: "Regulasi Kognitif, Pemulihan Atensi & Manajemen Beban (FP-01..05, WB-07)",
    evidenceStrength: "Bukti Moderat–Kuat",
    rationale:
      "Jeda terstruktur menurunkan kelelahan belajar, namun memaksakan blok 25/5 secara kaku dapat memotong aliran konsentrasi pada tugas analitis berat dan mempercepat kelelahan dibanding ritme swa-atur (Flowtime). Jeda mikro (≤ 10 menit) memulihkan vigor, sedangkan tugas berat membutuhkan jeda > 10 menit dengan detachment non-layar.",
    inAppImplementation:
      "Ruang Fokus (/app/focus) menyediakan Pomodoro, Flowtime (Adaptif), dan Stopwatch dengan saran jeda proporsional Work-Rest (5/8/12/18 menit), persistensi break lintas tab, serta audio ambient sintetis non-lirik (default hening).",
    citations: [
      "Biwer et al. (2023) — jeda belajar sistematis menurunkan kelelahan dibanding belajar tanpa struktur jeda.",
      "Smits et al. (2025, N = 94) — Pomodoro 25/5 kaku meningkatkan kelelahan lebih cepat dibanding Flowtime/swa-atur tanpa keunggulan hasil.",
      "Albulescu et al. (2022, 22 sampel, N = 2.335) — micro-breaks ≤ 10 menit menaikkan vigor (d = 0,36) & menekan kelelahan (d = 0,35), tetapi tugas berat memerlukan jeda > 10 menit.",
      "Bennett et al. (2018) — psychological detachment selama jeda krusial bagi pemulihan kognitif.",
      "Vasilev et al. (2018, 65 studi) — musik berlirik & percakapan mengganggu pemahaman bacaan (d = −0,19).",
    ],
    limitations:
      "Bukti empiris Flowtime saat ini masih terbatas pada sesi pendek (2 jam); klaim siklus ultradian 90 menit universal sengaja ditolak karena dukungan empirisnya lemah.",
    icon: Clock,
  },
  {
    module: "Regulasi Napas Terpandu (Cyclic Sighing, Slow 6 BPM & Box Breathing)",
    pillar: "Regulasi Otonom & Keamanan Non-Medis (WB-01..03, WB-06)",
    evidenceStrength: "Bukti Moderat–Kuat",
    rationale:
      "Pernapasan lambat (~6 napas/menit) dan embusan panjang (Cyclic Sighing) tanpa menahan napas lama menunjukkan profil perbaikan mood, penurunan laju napas, dan peningkatan HRV vagal yang lebih aman serta unggul dibanding menahan napas kaku pada Box Breathing.",
    inAppImplementation:
      "Studio Napas (/app/breathing) menempatkan Cyclic Sighing (tanpa tahan napas) sebagai preset default #1, Slow 6 BPM (4-0-6-0) sebagai opsi #2, Box Breathing sebagai opsi #3, disertai peringatan non-medis & kontraindikasi tahan napas.",
    citations: [
      "Balban et al. (2023, RCT 28 hari, N = 108) — Cyclic Sighing mengungguli Box Breathing dan Mindfulness pada perbaikan mood & penurunan laju napas.",
      "Laborde et al. (2022, 223 studi) — pernapasan lambat ~6 bpm secara konsisten meningkatkan aktivitas vagal / HRV.",
      "Fincham et al. (2023, 12 RCT stres, N = 785) — intervensi breathwork menurunkan stres swa-lapor (g = −0,35).",
      "Marchant et al. (2025) — pola 6 bpm lebih baik untuk HRV dibanding box breathing serta menyoroti risiko over/under-breathing.",
    ],
    limitations:
      "Alat ini bersifat non-medis dan bukan pengganti layanan klinis. Penilaian mood sebelum–sesudah sesi tunggal rentan bias ekspektasi, sehingga check-in kesiapan dipisahkan secara opt-in di balik feature flag.",
    icon: Wind,
  },
  {
    module: "Analitik Berorientasi Hasil, Kebiasaan Bertahap & Weekly SRL Review",
    pillar: "Metakognisi, Pembentukan Kebiasaan & Self-Regulated Learning (AN-01..09, FP-07..08)",
    evidenceStrength: "Bukti Kuat",
    rationale:
      "Durasi jam duduk mentah berkorelasi sangat lemah terhadap nilai akademik. Sebaliknya, umpan balik metakognitif berbasis hasil (retensi recall & penyelesaian tugas), refleksi SRL mingguan, rencana If–Then, serta konsistensi toleran tanpa hukuman streak rapuh jauh lebih menentukan keberlanjutan belajar.",
    inAppImplementation:
      "Strip metrik hasil di /app/analytics (Retensi FSRS, Penyelesaian Tugas, Konsistensi Mingguan Toleran), Weekly Learning Review terpadu, starter kebiasaan dipangkas ke 3 kebiasaan inti + peringatan overload (> 5 kebiasaan), dan toleransi grace-day.",
    citations: [
      "Credé & Kuncel (2008) — durasi waktu belajar mentah berkorelasi sangat lemah terhadap nilai mata kuliah (r = 0,01) dan IPK (r = 0,12–0,19).",
      "Lally et al. (2010) & Singh et al. (2024) — pembentukan otomatisitas kebiasaan membutuhkan median 59–66 hari (rentang 18–254 hari); absen 1 hari tidak menghancurkan kurva kebiasaan.",
      "Silverman & Barasch (2023) — streak kaku yang patah memicu penghentian total (abandonment) kecuali tersedia mekanisme toleransi/pemulihan.",
      "Gollwitzer & Sheeran (2006, 94 studi) — Implementation Intentions (If–Then) berdampak kuat pada pencapaian target (d = 0,65) dan proteksi distraksi (d = 0,77).",
      "Harkin et al. (2016, 138 studi) & Matcha et al. (2020) — pemantauan progres & analitik belajar efektif hanya bila terikat pada siklus refleksi SRL (ES = 0,69).",
    ],
    limitations:
      "Korelasi antara metrik dalam aplikasi Orbit dan capaian ujian aktual mahasiswa perlu divalidasi melalui studi kohort longitudinal pada Fase 3.",
    icon: BarChart3,
  },
  {
    module: "AI Study Coach Berpagar Sokratik & Tenant-Scoped RAG",
    pillar: "Pendampingan AI Bertanggung Jawab & Anti-Offloading Kognitif (AI-01..05)",
    evidenceStrength: "Bukti Kuat (Risiko Tinggi Tanpa Pagar)",
    rationale:
      "Akses chatbot AI generatif tanpa pagar pedagogis memang mempercepat penyelesaian latihan, tetapi menurunkan performa ujian mandiri dan memicu kemalasan metakognitif. Tutor AI yang menahan jawaban langsung, memberi petunjuk bertahap (Socratic scaffolding), dan berpijak pada materi terverifikasi menjaga proses berpikir mandiri.",
    inAppImplementation:
      "Toggle Mode Socratic pada AI Study Coach (/app/analytics), retrieval catatan terisolasi tenant (isDocumentAccessibleForAi — wajib aiConsent & hanya dokumen milik sendiri/ruang aktif), serta larangan diagnosis medis atau auto-ringkas pasif.",
    citations: [
      "Bastani et al. (2025, PNAS, N ≈ 1.000) — GPT tanpa pagar menaikkan skor latihan +48% tetapi menurunkan nilai ujian mandiri −17%; versi GPT Tutor berpagar mencegah erosi nilai ujian.",
      "Kestin et al. (2025, Scientific Reports, RCT Harvard) — tutor AI berpagar pedagogi (langkah bertahap + menahan jawaban langsung) mencapai > 2× median gain belajar jangka pendek.",
      "Fan et al. (2025, BJET, N = 117) — penggunaan AI tanpa pagar memicu metacognitive laziness & ketergantungan kognitif.",
      "Swacha & Gracel (2025) — pendekatan RAG menekan halusinasi faktual namun tetap memerlukan pengawasan terhadap kegagalan retrieval.",
    ],
    limitations:
      "Keunggulan tutor Sokratik pada studi Harvard baru terukur pada post-test jangka pendek; akurasi jawaban RAG tetap bergantung pada kelengkapan catatan pengguna dan tidak menggantikan verifikasi dosen.",
    icon: Sparkles,
  },
  {
    module: "Kolaborasi Terstruktur, Privasi k-Anonymity & Kewarganegaraan Digital",
    pillar: "Pembelajaran Kooperatif, Etika Analitik & UU PDP (SC-03, SC-05, EXT-04)",
    evidenceStrength: "Bukti Kuat",
    rationale:
      "Pembelajaran kooperatif meningkatkan prestasi ketika memiliki tujuan kolektif dan akuntabilitas individu dalam lingkungan aman secara psikologis, sedangkan leaderboard jam belajar kompetitif justru merusak motivasi intrinsik. Analitik kohort wajib menerapkan k-anonymity untuk mencegah pengawasan koersif terhadap individu.",
    inAppImplementation:
      "Check-In Target Mingguan Opt-In di ruang belajar (/w/[slug]) tanpa leaderboard menit, privasi default StudyShareMode.HIDDEN, penghapusan tabel menit per-nama anggota + ambang k-anonymity n ≥ 15 di analitik ruang, isolasi RLS 100% tabel public, serta mekanisme ContentReport.",
    citations: [
      "Kyndt et al. (2013) — meta-analisis cooperative learning: ES = 0,54 untuk prestasi ketika ada tujuan bersama & akuntabilitas individu.",
      "Hanus & Fox (2015) — gamifikasi kompetitif & leaderboard kaku menurunkan motivasi intrinsik pelajar.",
      "Sailer & Homner (2020) — kolaborasi berbasis tujuan bersama lebih stabil motivasinya dibanding kompetisi peringkat individu.",
      "Frazier et al. (2017) — psychological safety menjadi prasyarat efektivitas kerja sama kelompok.",
      "Gursoy et al. (2017) — k-anonymity & prinsip privasi analitik pendidikan untuk mencegah re-identitas dan surveillance koersif.",
      "UU No. 27 Tahun 2022 tentang Pelindungan Data Pribadi (UU PDP) — persetujuan eksplisit, minimisasi data, dan hak penghapusan.",
    ],
    limitations:
      "Ambang k-anonymity n ≥ 15 menuntut jumlah peserta ruang yang cukup sebelum agregat tampil (dilonggarkan hanya lewat ENABLE_DEMO_OVERRIDE di lingkungan demo non-produksi dengan banner transparan).",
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
              Audit Literatur · 210 Sumber &amp; 24 Studi Kunci
            </Badge>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
            Landasan Riset &amp; Korelasi Fitur Orbit
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
            Halaman ini mendokumentasikan pemetaan arsitektur Orbit terhadap literatur ilmiah
            peer-reviewed lintas ilmu kognitif, regulasi diri (SRL), psikofisiologi pernapasan,
            AI pendidikan, dan privasi analitik — termasuk batasan empiris yang memandu keputusan
            desain produk.
          </p>
        </div>

        {/* Catatan Integritas Ilmiah */}
        <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-4 text-xs text-amber-950 dark:text-amber-200 flex items-start gap-2.5">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
          <div className="space-y-1 leading-relaxed">
            <p className="font-semibold">Transparansi Klaim &amp; Integritas Literatur</p>
            <p className="text-[11px] opacity-90">
              Sitasi di bawah membenarkan <em>rasional mekanisme desain</em>, bukan klaim bahwa
              aplikasi Orbit telah menuntaskan uji RCT longitudinal berskala besar. Publikasi yang
              berstatus ditarik (<em>retracted</em>, mis. Wang &amp; Fan 2025) serta mitos populer
              tanpa bukti kuat (siklus ultradian 90 menit kaku, Eisenhower Matrix universal) sengaja
              dikeluarkan dari dasar desain Orbit.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4">
          {RESEARCH_MODULES.map((item, index) => {
            const Icon = item.icon;
            return (
              <Card key={item.module} className="bg-card">
                <CardHeader className="pb-2">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="h-8 w-8 rounded-md bg-primary/10 text-primary flex items-center justify-center shrink-0">
                        <Icon className="h-4 w-4" />
                      </div>
                      <div>
                        <CardTitle className="text-sm font-semibold">
                          {index + 1}. {item.module}
                        </CardTitle>
                        <CardDescription className="text-xs">{item.pillar}</CardDescription>
                      </div>
                    </div>
                    <Badge variant="secondary" className="text-[10px]">
                      {item.evidenceStrength}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 text-xs">
                  <p className="text-muted-foreground leading-relaxed">
                    <strong className="text-foreground">Rasional Ilmiah:</strong> {item.rationale}
                  </p>
                  <p className="text-muted-foreground leading-relaxed">
                    <strong className="text-foreground">Implementasi di Orbit:</strong>{" "}
                    {item.inAppImplementation}
                  </p>

                  <div className="p-3 rounded-lg border bg-muted/20 space-y-1.5">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-foreground">
                      <BookOpen className="h-3.5 w-3.5 text-primary shrink-0" />
                      Referensi Peer-Reviewed Utama
                    </div>
                    <ul className="list-disc list-inside space-y-1 text-[11px] text-muted-foreground leading-relaxed">
                      {item.citations.map((cite) => (
                        <li key={cite}>{cite}</li>
                      ))}
                    </ul>
                  </div>

                  <p className="text-[11px] text-muted-foreground/90 leading-relaxed border-t pt-2">
                    <strong className="text-foreground">Batasan &amp; Catatan Kritis:</strong>{" "}
                    {item.limitations}
                  </p>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>
    </div>
  );
}
