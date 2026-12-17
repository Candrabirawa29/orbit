import { siteConfig } from "../config";
import { LIMITS } from "../limits";
import type {
  CmsCategory,
  PlatformQuotaLimits,
  SiteBlock,
  SiteNavigationItem,
  SiteThemeTokens,
  ThemePresetKey,
} from "./schemas";

export const THEME_PRESETS: Record<
  ThemePresetKey,
  {
    name: string;
    badge: string;
    description: string;
    swatches: [string, string, string];
    tokens: Pick<
      SiteThemeTokens,
      "primaryHex" | "accentHex" | "fontFamily" | "radiusScale" | "presetKey"
    >;
  }
> = {
  notion: {
    name: "Notion Editorial",
    badge: "Default",
    description: "Kanvas putih bersih (#FFFFFF / #FCFCFC), kartu tajam, dan tinta gelap netral — tenang, editorial, bebas kesan 'biru AI'.",
    swatches: ["#ffffff", "#f4f4f5", "#191919"],
    tokens: {
      primaryHex: "#191919",
      accentHex: "#2f3437",
      fontFamily: "geist",
      radiusScale: "default",
      presetKey: "notion",
    },
  },
  minimal: {
    name: "ChatGPT / Vercel Mono",
    badge: "Monokrom",
    description: "Kontras hitam-putih murni ultra-tajam seperti ChatGPT & Vercel tanpa distraksi warna.",
    swatches: ["#ffffff", "#f4f4f5", "#09090b"],
    tokens: {
      primaryHex: "#09090b",
      accentHex: "#27272a",
      fontFamily: "geist",
      radiusScale: "default",
      presetKey: "minimal",
    },
  },
  warm_editorial: {
    name: "Warm Paper (Claude)",
    badge: "Hangat",
    description: "Nuansa kertas krem lembut (#FAF8F5) dengan tinta espresso & aksen terakota halus untuk baca panjang.",
    swatches: ["#faf8f5", "#ffffff", "#b45309"],
    tokens: {
      primaryHex: "#292524",
      accentHex: "#c2410c",
      fontFamily: "geist",
      radiusScale: "default",
      presetKey: "warm_editorial",
    },
  },
  academic: {
    name: "Academic Forest",
    badge: "Akademik",
    description: "Nuansa akademik tenang bernuansa hijau-teal gelap dan sudut tegas terstruktur.",
    swatches: ["#f6f8f7", "#ffffff", "#0f766e"],
    tokens: {
      primaryHex: "#0f766e",
      accentHex: "#115e59",
      fontFamily: "inter",
      radiusScale: "sharp",
      presetKey: "academic",
    },
  },
  productivity: {
    name: "Linear Indigo",
    badge: "Tech SaaS",
    description: "Kanvas slate sejuk dengan aksen Indigo untuk perbandingan gaya SaaS modern.",
    swatches: ["#f8f9fc", "#ffffff", "#4f46e5"],
    tokens: {
      primaryHex: "#4f46e5",
      accentHex: "#4338ca",
      fontFamily: "geist",
      radiusScale: "default",
      presetKey: "productivity",
    },
  },
  community: {
    name: "Soft Violet",
    badge: "Komunitas",
    description: "Nuansa kolaboratif ramah dengan sudut membulat lembut dan aksen violet.",
    swatches: ["#faf9fc", "#ffffff", "#6d28d9"],
    tokens: {
      primaryHex: "#6d28d9",
      accentHex: "#7c3aed",
      fontFamily: "plus_jakarta",
      radiusScale: "rounded",
      presetKey: "community",
    },
  },
};

export const DEFAULT_THEME_TOKENS: SiteThemeTokens = {
  appName: siteConfig.name,
  tagline: siteConfig.title,
  footerText: siteConfig.footerText,
  logoUrl: "/icon-192.png",
  faviconUrl: "/icon-192.png",
  primaryHex: THEME_PRESETS.notion.tokens.primaryHex,
  accentHex: THEME_PRESETS.notion.tokens.accentHex,
  fontFamily: THEME_PRESETS.notion.tokens.fontFamily,
  radiusScale: THEME_PRESETS.notion.tokens.radiusScale,
  defaultColorMode: "system",
  presetKey: "notion",
};

export const DEFAULT_HOME_BLOCKS: SiteBlock[] = [
  {
    id: "hero-main",
    type: "hero",
    visible: true,
    props: {
      badge: "Berbasis Riset Kognitif & Privasi Terbawa Sejak Awal",
      title: "Produktivitas Belajar Mandiri & Ruang Kolaborasi Privat",
      subtitle:
        "Mulai memakai seluruh alat belajar pribadi di /app kapan saja tanpa wajib bergabung ke kelas, lalu buat atau ikuti ruang kolaborasi privat bila dibutuhkan.",
      primaryCta: { label: "Mulai Gratis (/app)", href: "/register" },
      secondaryCta: { label: "Landasan Riset Ilmiah", href: "/research" },
      alignment: "center",
    },
  },
  {
    id: "features-core",
    type: "feature_grid",
    visible: true,
    props: {
      heading: "Ekosistem Belajar Terintegrasi",
      subheading: "Alat belajar pribadi berjalan penuh bahkan dengan 0 ruang kolaborasi.",
      columns: 3,
      items: [
        {
          icon: "timer",
          title: "Ruang Fokus & Tugas Pribadi",
          description:
            "Pomodoro & Stopwatch terhubung ke daftar tugas mandiri maupun ruang kolaborasi dengan catatan privat.",
        },
        {
          icon: "wind",
          title: "Regulasi Napas Terpandu",
          description:
            "Latihan Cyclic Sighing, Slow 6 BPM, dan Box Breathing untuk menurunkan ketegangan pra-belajar (non-medis).",
        },
        {
          icon: "layers",
          title: "Life Systems & Rutinitas",
          description:
            "Adopsi template kebiasaan harian terverifikasi otomatis dari sesi fokus dan pernapasan.",
        },
        {
          icon: "book",
          title: "Knowledge Space & Kamus Belajar",
          description:
            "Catatan Markdown/Tiptap, backlink antar-konsep, dan flashcard pengulangan berjarak pribadi.",
        },
        {
          icon: "brain",
          title: "Analitik & AI Study Coach",
          description:
            "Heatmap konsistensi WIB, evaluasi target mingguan, dan mentor AI berbasis data belajar Anda.",
        },
        {
          icon: "users",
          title: "Ruang Kolaborasi Multi-Tenant",
          description:
            "Privat secara default dengan pembagian peran OWNER, ADMIN, PJ, MEMBER serta berbagi progres opt-in.",
        },
      ],
    },
  },
  {
    id: "stats-live",
    type: "stats",
    visible: true,
    props: {
      heading: "Ekosistem Orbit Secara Agregat",
      items: [
        { label: "Pengguna Terdaftar", value: "0", source: "live_users" },
        { label: "Ruang Belajar Aktif", value: "0", source: "live_workspaces" },
        { label: "Jam Fokus Tercatat", value: "0", source: "live_focus_hours" },
        { label: "Isolasi Tabel RLS", value: "100%", source: "static" },
      ],
    },
  },
  {
    id: "faq-core",
    type: "faq",
    visible: true,
    props: {
      heading: "Pertanyaan yang Sering Diajukan",
      items: [
        {
          question: "Apakah saya harus bergabung ke kelas atau komunitas untuk memakai Orbit?",
          answer:
            "Tidak. Seluruh alat belajar pribadi (/app/tasks, /app/focus, /app/breathing, /app/routines, /app/knowledge, /app/glossary, /app/analytics) berjalan 100% mandiri walau Anda memiliki 0 ruang.",
        },
        {
          question: "Apakah catatan fokus pribadi saya bisa dibaca admin ruang?",
          answer:
            "Tidak pernah. StudyShareMode default adalah HIDDEN. Bahkan saat diaktifkan ke SHARED, pengurus ruang hanya melihat total menit dan jumlah sesi dalam ruang tersebut tanpa FocusSession.note.",
        },
      ],
    },
  },
  {
    id: "cta-bottom",
    type: "cta",
    visible: true,
    props: {
      title: "Siap Membangun Kebiasaan Belajar yang Lebih Terukur?",
      subtitle: "Daftar gratis dalam hitungan detik dan mulai sesi fokus pertama Anda.",
      button: { label: "Buat Akun Orbit", href: "/register" },
      tone: "accent",
    },
  },
];

export const DEFAULT_HEADER_NAV: SiteNavigationItem[] = [
  { id: "nav-research", label: "Landasan Riset", href: "/research", external: false, visibility: "ALL", order: 1 },
  { id: "nav-privacy", label: "Privasi", href: "/privacy", external: false, visibility: "ALL", order: 2 },
  { id: "nav-terms", label: "Ketentuan", href: "/terms", external: false, visibility: "ALL", order: 3 },
];

export const DEFAULT_FOOTER_NAV: SiteNavigationItem[] = [
  { id: "foot-privacy", label: "Kebijakan Privasi", href: "/privacy", external: false, visibility: "ALL", order: 1 },
  { id: "foot-terms", label: "Ketentuan & Etika", href: "/terms", external: false, visibility: "ALL", order: 2 },
  { id: "foot-research", label: "Landasan Riset", href: "/research", external: false, visibility: "ALL", order: 3 },
];

export interface DefaultFeatureFlagSpec {
  key: string;
  label: string;
  description: string;
  defaultEnabled: boolean;
  scope: "ALL" | "STAFF_ONLY" | "ALLOWLIST";
  danger?: boolean;
}

export const DEFAULT_FEATURE_FLAGS: readonly DefaultFeatureFlagSpec[] = [
  {
    key: "ai_coach",
    label: "AI Study Coach",
    description: "Mengaktifkan layanan asisten belajar AI bagi pengguna login.",
    defaultEnabled: true,
    scope: "ALL",
  },
  {
    key: "google_oauth",
    label: "Login & Daftar dengan Google",
    description: "Menampilkan opsi autentikasi OAuth Google di halaman login & registrasi.",
    defaultEnabled: true,
    scope: "ALL",
  },
  {
    key: "public_workspace_showcase",
    label: "Etalase Ruang Publik (/w/[slug])",
    description: "Mengizinkan ruang bertanda isPublic=true menampilkan pengumuman & materi PUBLIC.",
    defaultEnabled: true,
    scope: "ALL",
  },
  {
    key: "personal_tasks",
    label: "Tugas Pribadi Mandiri (/app/tasks)",
    description: "Mengizinkan pengguna mengelola tugas pribadi independen tanpa keanggotaan ruang.",
    defaultEnabled: true,
    scope: "ALL",
  },
  {
    key: "emergency_db_backup",
    label: "Cadangan Darurat Upload DB (<= 1 MB)",
    description: "Jalur fallback darurat saat Cloudinary bermasalah dengan batas keras <= 1 MB/file.",
    defaultEnabled: true,
    scope: "ALL",
  },
  {
    key: "maintenance_mode",
    label: "Maintenance Mode Platform",
    description:
      "Menampilkan halaman pemeliharaan untuk pengunjung umum & /app. Rute /login dan /admin tetap terbuka agar pengelola tidak terkunci.",
    defaultEnabled: false,
    scope: "ALL",
    danger: true,
  },
  {
    key: "exp_knowledge_links",
    label: "Eksperimen: Knowledge Links & Concept Map (LM-10/11)",
    description:
      "Menampilkan peta tautan eksplisit antar-StudyDocument dan istilah FSRS tanpa graf berat.",
    defaultEnabled: false,
    scope: "ALL",
  },
  {
    key: "exp_adaptive_planner",
    label: "Eksperimen: Adaptive Study Planner (TP-09/10)",
    description:
      "Menyusun saran alokasi blok belajar berbasis deadline & kapasitas fokus historis (tanpa auto-overwrite jadwal).",
    defaultEnabled: false,
    scope: "ALL",
  },
  {
    key: "exp_readiness_checkin",
    label: "Eksperimen: Brief Study Readiness Check-in (WB-06)",
    description:
      "Check-in kesiapan belajar opt-in (1–5) non-diagnostik sebelum sesi berat untuk menyesuaikan ritme fokus.",
    defaultEnabled: false,
    scope: "ALL",
  },
] as const;

export const DEFAULT_QUOTA_LIMITS: PlatformQuotaLimits = {
  aiDailyLimit: LIMITS.AI_DAILY_LIMIT,
  aiPerMinuteLimit: LIMITS.AI_PER_MINUTE_LIMIT,
  maxOwnedWorkspaces: LIMITS.MAX_OWNED_WORKSPACES,
  maxMembersPerWorkspace: LIMITS.MAX_MEMBERS_PER_WORKSPACE,
  dbBackupMaxFileBytes: LIMITS.DB_BACKUP_MAX_FILE_BYTES,
  dbBackupMaxGlobalBytes: LIMITS.DB_BACKUP_MAX_GLOBAL_BYTES,
};

export const DEFAULT_CMS_DOCUMENTS: {
  slug: string;
  title: string;
  category: CmsCategory;
  seoDescription: string;
}[] = [
  {
    slug: "about",
    title: "Tentang Orbit",
    category: "INFO",
    seoDescription: "Mengenal visi platform produktivitas belajar mandiri dan ruang kolaborasi privat Orbit.",
  },
  {
    slug: "faq",
    title: "Pusat Bantuan & FAQ",
    category: "GUIDE",
    seoDescription: "Jawaban atas pertanyaan umum terkait alat belajar pribadi, ruang kolaborasi, dan privasi data.",
  },
  {
    slug: "changelog",
    title: "Catatan Pembaruan (Changelog)",
    category: "CHANGELOG",
    seoDescription: "Riwayat rilis fitur dan peningkatan keamanan platform Orbit.",
  },
  {
    slug: "privacy",
    title: "Kebijakan Privasi Platform",
    category: "LEGAL",
    seoDescription: "Transparansi tata kelola data pribadi dan prinsip Privacy by Design di Orbit.",
  },
  {
    slug: "terms",
    title: "Ketentuan & Etika Layanan",
    category: "LEGAL",
    seoDescription: "Pedoman penggunaan etis dan kewarganegaraan digital di Orbit.",
  },
  {
    slug: "research",
    title: "Landasan Riset & Metodologi",
    category: "RESEARCH",
    seoDescription: "Dokumentasi kajian ilmiah yang mendasari 5 alat belajar pribadi Orbit.",
  },
];
