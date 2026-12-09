import { Metadata } from "next";
import Link from "next/link";
import { getCurrentSession } from "@/lib/auth/session";
import { siteConfig } from "@/lib/config";
import { Navbar } from "@/components/layout/Navbar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  ArrowRight,
  BarChart2,
  BookA,
  CheckCircle2,
  FolderKanban,
  Layers,
  Lock,
  ShieldCheck,
  Sparkles,
  Timer,
  Wind,
} from "lucide-react";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `${siteConfig.name} — ${siteConfig.title}`,
  description: siteConfig.description,
};

const FEATURES = [
  {
    title: "Ruang Fokus Pomodoro",
    desc: "Timer fokus & stopwatch dengan pencatatan sesi pribadi yang terpisah dari grup.",
    icon: Timer,
  },
  {
    title: "Box Breathing 4 Fase",
    desc: "Regulasi stres visual & audio sebelum maupun di jeda sesi belajar.",
    icon: Wind,
  },
  {
    title: "Life Systems & Habit",
    desc: "Template rutinitas harian adaptif yang memeriksa bentrok jadwal ruang belajar.",
    icon: Layers,
  },
  {
    title: "Knowledge Space & Leitner",
    desc: "Catatan kaya Markdown/LaTeX tertaut ke kamus spaced-repetition.",
    icon: BookA,
  },
  {
    title: "Analitik & AI Study Coach",
    desc: "Metrik belajar pribadi, heatmap aktivitas, dan mentor studi AI terkendali.",
    icon: BarChart2,
  },
  {
    title: "Ruang Kolaborasi Privat",
    desc: "Multi-ruang dengan kontrol privasi StudyShareMode opt-in dan RBAC berjenjang.",
    icon: FolderKanban,
  },
];

export default async function LandingPage() {
  const session = await getCurrentSession();
  const isLoggedIn = Boolean(session.user && session.profile);

  return (
    <div className="min-h-screen flex flex-col bg-background overflow-x-clip">
      <Navbar session={session} />

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-10 sm:py-16 space-y-14">
        <section className="text-center max-w-3xl mx-auto space-y-5">
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Badge variant="outline" className="text-[11px] gap-1 px-2.5 py-0.5">
              <Sparkles className="h-3 w-3 text-primary" />
              Personal-First · Multi-Workspace
            </Badge>
            <Badge variant="outline" className="text-[11px] gap-1 px-2.5 py-0.5">
              <ShieldCheck className="h-3 w-3 text-emerald-600" />
              Privasi Terbawa Sejak Awal
            </Badge>
          </div>

          <h1 className="text-3xl sm:text-5xl font-bold tracking-tight leading-tight">
            Produktivitas Belajar Mandiri &amp; Ruang Kolaborasi Privat
          </h1>
          <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
            {siteConfig.description} Mulai memakai seluruh alat belajar di{" "}
            <span className="font-mono text-xs bg-muted px-1.5 py-0.5 rounded">/app</span> kapan
            saja tanpa wajib bergabung ke kelas, lalu buat atau ikuti ruang belajar bila dibutuhkan.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            {isLoggedIn ? (
              <Link href="/app">
                <Button size="default" className="gap-2 text-xs sm:text-sm">
                  Buka Area Belajar Saya (/app)
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
            ) : (
              <>
                <Link href="/register">
                  <Button size="default" className="gap-2 text-xs sm:text-sm">
                    Mulai Gratis (/app)
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
                <Link href="/login">
                  <Button size="default" variant="outline" className="text-xs sm:text-sm">
                    Masuk
                  </Button>
                </Link>
              </>
            )}
            <Link href="/research">
              <Button size="default" variant="ghost" className="text-xs sm:text-sm text-muted-foreground">
                Landasan Riset Ilmiah
              </Button>
            </Link>
          </div>
        </section>

        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {FEATURES.map((feat) => {
            const Icon = feat.icon;
            return (
              <Card key={feat.title} className="bg-card">
                <CardHeader className="pb-2">
                  <div className="h-8 w-8 rounded-md bg-primary/10 text-primary flex items-center justify-center mb-2">
                    <Icon className="h-4 w-4" />
                  </div>
                  <CardTitle className="text-sm font-semibold">{feat.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <CardDescription className="text-xs leading-relaxed">
                    {feat.desc}
                  </CardDescription>
                </CardContent>
              </Card>
            );
          })}
        </section>

        <section className="rounded-xl border bg-muted/20 p-6 sm:p-8 grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold flex items-center gap-1.5">
              <Lock className="h-4 w-4 text-primary" />
              Privat Secara Default
            </p>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Setiap ruang baru disetel <span className="font-mono">isPublic = false</span> dan
              statistik belajar anggota berstatus <span className="font-mono">HIDDEN</span> secara
              default.
            </p>
          </div>
          <div className="space-y-1.5">
            <p className="text-xs font-semibold flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              Berfungsi Tanpa Workspace
            </p>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Seluruh 5 modul produktivitas dan AI Study Coach berjalan penuh walau Anda memiliki 0
              ruang kolaborasi.
            </p>
          </div>
          <div className="space-y-1.5">
            <p className="text-xs font-semibold flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-primary" />
              Keamanan &amp; Akuntabilitas
            </p>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Isolasi multi-ruang ketat di server dan PostgreSQL RLS, validasi tautan{" "}
              <span className="font-mono">https://</span>, dan log audit terpisah per ruang.
            </p>
          </div>
        </section>
      </main>

      <footer className="border-t py-5 px-4 text-center text-[11px] text-muted-foreground bg-muted/10 space-y-2">
        <div className="flex flex-wrap items-center justify-center gap-4">
          <Link href="/privacy" className="hover:text-foreground underline underline-offset-4">
            Kebijakan Privasi
          </Link>
          <Link href="/terms" className="hover:text-foreground underline underline-offset-4">
            Ketentuan &amp; Etika PKWN
          </Link>
          <Link href="/research" className="hover:text-foreground underline underline-offset-4">
            Landasan Riset &amp; Metodologi
          </Link>
        </div>
        <p>{siteConfig.footerText}</p>
      </footer>
    </div>
  );
}
