# DESIGN.md — Orbit Design System & UI/UX Architecture

> **Filosofi Inti:** **Precision Craft & Calm Depth** — terinspirasi dari **Linear** (ketajaman hirarki, kontrol keyboard, surface bertingkat yang berkarakter), **Notion** (modularitas konten & *progressive disclosure*), dan **Raycast** (kecepatan aksi & kepadatan informasi yang bersih).
>
> **Tujuan:** Mengatasi dua tantangan utama Orbit sekaligus:
> 1. **Banyak modul & fitur** (Fokus, Breathing, Routines, Knowledge & FSRS, Tasks, Analytics, AI Coach, Multi-Workspace, Superadmin) tanpa membuat layar terasa penuh sesak.
> 2. **Menghilangkan kesan "terlalu polos"** lewat kedalaman *surface*, aksen warna semantik per domain belajar, dan tipografi berkarakter—tetap tenang untuk sesi belajar panjang, baik di **Desktop** maupun **Mobile / Android PWA**.

---

## 1. Visual Theme & Atmosphere ("Notion Editorial — Bebas Kesan 'Biru AI'")

Orbit mengutamakan ketenangan, kejelasan baca, dan nuansa *human-crafted editorial* (seperti **Notion**, **ChatGPT**, dan **Apple Notes**) — **menghindari tampilan biru/ungu neon generik yang sering terkesan seperti aplikasi AI-generated**, sembari tetap mendukung **6 Preset Tema Live** di Superadmin Website Builder (`/admin/builder` → *Visual Theme & Presets*) untuk kebutuhan uji A/B dan umpan balik pengguna:

1. **Default Preset — `notion` (Notion Editorial):**
   - **Canvas:** Putih bersih netral (`#FCFCFC` / `oklch(0.992 0 0)`), **Card:** Putih murni (`#FFFFFF`), **Sidebar:** Neutral Off-White (`oklch(0.978 0 0)`), **Primary Ink:** Tinta gelap netral (`#191919` di Light, `#F2F2F2` di Dark) — tanpa semburat kuning.
2. **Switchable Live Presets (`data-theme-preset` di `<html>`):**
   - `notion` (*Default*), `minimal` (*ChatGPT / Vercel Monokrom*), `warm_editorial` (*Claude Warm Paper*), `academic` (*Academic Forest Teal*), `productivity` (*Linear Indigo*), dan `community` (*Soft Violet*).
3. **Micro-Depth & Restrained Semantic Accents:**
   - Warna semantik (hijau selesai, amber prioritas, merah tenggat lewat, biru/sky napas) hanya muncul pada **badge status, grafik, dan indikator mikro**, bukan membanjiri tombol atau header utama.

---

## 2. Color Palette & Token Roles (`globals.css` & Theme Engine)

Orbit menggunakan **Tailwind CSS v4** + **CSS Custom Properties (`oklch`)** yang dapat di-override secara dinamis oleh `getPublishedSiteTheme()`.

| Token Role | Light Mode Intent (`notion` Default) | Dark Mode Intent (`notion` Default) | Penggunaan |
| :--- | :--- | :--- | :--- |
| `--background` | Pure Neutral Off-White (`oklch(0.992 0 0)`) | Deep Neutral Charcoal (`oklch(0.155 0 0)`) | Kanvas utama halaman (chroma `0`, tanpa semburat kuning) |
| `--card` | Crisp Pure White (`oklch(1 0 0)`) | Elevated Neutral (`oklch(0.195 0 0)`) | Kartu konten, panel editor, dialog |
| `--muted` | Subtle Neutral Gray (`oklch(0.962 0 0)`) | Muted Charcoal (`oklch(0.245 0 0)`) | Track segmented tab, badge netral, input tray |
| `--primary` | Editorial Ink (`oklch(0.195 0 0)`) | Crisp Off-White (`oklch(0.955 0 0)`) | CTA utama, active indicator, link aksi |
| `--border` | Hairline Neutral (`oklch(0.905 0 0)`) | Subtle Translucent (`oklch(1 0 0 / 11%)`) | Pemisah kartu & section |
| `--destructive` | Crisp Crimson (`oklch(0.577 0.245 27)`) | Soft Coral Red (`oklch(0.70 0.19 22)`) | Hapus permanen, error kritis, over-deadline |

> **Aturan:** Jangan hardcode warna hex sembarangan di komponen. Selalu pakai semantic token (`bg-card`, `text-foreground`, `text-muted-foreground`, `border-border`, `bg-primary/10 text-primary`).

---

## 3. Typography & Hierarchy

Menggunakan **`Geist`** (`--font-sans`) untuk UI dan **`Geist Mono`** (`--font-mono`) untuk angka metrik, timer, shortcut keyboard, dan kode.

| Level | Ukuran & Weight | Tracking / Leading | Penggunaan |
| :--- | :--- | :--- | :--- |
| **Page Title (`h1`)** | `text-2xl font-bold` (24px) | `tracking-tight` | Judul halaman utama (1 per halaman) |
| **Subtitle / Context** | `text-sm text-muted-foreground` (14px) | `mt-0.5` | Penjelasan singkat 1 baris di bawah `h1` |
| **Section Heading (`h2`)** | `text-sm font-semibold` (14px) | `tracking-tight` | Judul blok konten atau panel sidebar |
| **Overline / Group Label** | `text-[11px] font-semibold uppercase` | `tracking-wider text-muted-foreground` | Label grup sidebar, section dropdown, header grup metadata |
| **Card Title** | `text-base font-bold` / `text-sm font-semibold` | `line-clamp-1` atau `line-clamp-2` | Judul dokumen, tugas, atau kartu |
| **Body & Controls** | `text-xs` (12px) atau `text-sm` (14px) | `leading-relaxed` | Teks kartu, tombol kontrol (`h-8`/`h-9`), filter |
| **Tabular Numbers** | `font-mono tabular-nums` | — | Timer Pomodoro, skor FSRS, durasi menit, kuota |

---

## 4. Arsitektur Navigasi untuk Aplikasi Kaya Fitur (3-Tier + Progressive Disclosure)

Karena Orbit memiliki puluhan modul, **jangan pernah menumpuk semua fitur di satu layar atau satu baris tab**. Terapkan aturan **3-Tier Navigation**:

1. **Tier 1 — App Shell (Global):**
   - **Desktop:** Sidebar kiri tetap (`240px`) dengan pemisahan jelas: **Context Switcher** (Area Pribadi vs Ruang Belajar), **Alat Pribadi**, dan **Platform Control** (khusus Superadmin).
   - **Mobile / Android PWA:** Sidebar otomatis berubah menjadi **Top Header ringkas + Slide-over Drawer** + **Bottom Quick Bar** (maksimal 4–5 tujuan utama: Beranda, Tugas, Fokus, Knowledge, Menu Lainnya).
2. **Tier 2 — Page View Switcher (Maksimal 3–4 Tab):**
   - Gunakan **Segmented Control** (`bg-muted/40 p-1 rounded-xl`) untuk memisahkan **mode kerja utama** (contoh di Ruang Pengetahuan: `Catatan` | `Konsep Pengetahuan` | `Kartu Recall` | `Jelajah Ruang`).
   - **Dilarang** mencampur tab level-1 (seperti Kamus atau Jelajah) dengan pill filter tipe dokumen!
3. **Tier 3 — Faceted Filter & Contextual Actions:**
   - Filter sekunder (Tipe Dokumen, Mata Kuliah, Folder, Tag, Urutkan) harus masuk ke **Dropdown / Combobox (`h-9`)**, bukan deretan 10+ tombol pill yang membungkus ke 2–3 baris.
   - Opsi lanjutan/jarang dipakai disembunyikan di balik menu **`...`**, popover **`+ Buat Baru`**, atau panel samping yang bisa ditutup (*collapsible*).

---

## 5. Layout, Spacing & Component Standards

### A. App Shell Container & Page Header Standard (Single-Row Aligned)
- **Single Shell Container (`AppShell.tsx`):** Semua halaman di bawah `/app/*` dan `/w/*` otomatis terbungkus satu kontainer terpusat `mx-auto w-full max-w-6xl` dengan jarak atas & samping identik (`px-4 py-5 sm:px-6 sm:py-6 lg:px-8 lg:py-7`). Halaman tidak boleh menambah `max-w-4xl`/`max-w-7xl` liar atau kartu banner gradient di bagian atas yang menggeser posisi judul.
- Setiap halaman kerja menggunakan header **1 baris bersih** (`flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between`):
  - **Kiri:** `h1` (`text-2xl font-bold tracking-tight text-foreground`, tanpa ikon hiasan yang menggeser rata kiri huruf pertama) + 1 baris deskripsi ringkas (`text-sm text-muted-foreground mt-0.5`).
  - **Kanan:** Tombol aksi utama seragam (`h-9 shrink-0 rounded-lg`) dalam satu baris (tidak boleh turun menjadi 2 baris di desktop).
- **Zero Redundant Counters & Zero In-App Footer:** Jangan menaruh strip angka ringkasan yang menduplikasi hitungan pada tab (misalnya `13 catatan · 12 konsep` di samping tab yang sudah menampilkan angka tersebut). Jangan menaruh marketing `<footer>` di dalam `AppShell.tsx` — link legal (`Privasi · Ketentuan · Riset`) cukup ditaruh halus di bagian bawah `Sidebar.tsx`.
- **Numbered Pagination Wajib:** Setiap daftar, grid, atau tabel yang memiliki batas `take`/`skip` wajib menampilkan `<PaginationBar />` (`1, 2, ..., halaman terakhir`) dan otomatis kembali ke halaman `1` saat filter/tab/pencarian berubah.

### B. Card Anatomy (Clean & Scannable)
- **Container:** `rounded-2xl border border-border bg-card p-4 sm:p-5 transition hover:border-primary/40 hover:shadow-xs`
- **Struktur Maksimal 3 Zona:**
  1. **Top Row:** Badge tipe/status (maks 2 badge) di kiri + quick actions (`Star`, `Archive`, `More`) di kanan.
  2. **Body:** Judul tegas (`line-clamp-2`) + excerpt pendek (`line-clamp-2 text-xs text-muted-foreground`).
  3. **Footer (`border-t border-border/60 pt-3`):** Metadata ringkas (`12 kata · 1 mnt baca`) + 1 tombol aksi kontekstual (misal `3 kartu · Latih`).

### C. Forms, Modals & Editor
- **Primary Modal / Drawer:** Maksimal lebar `sm:max-w-lg` atau `sm:max-w-xl` dengan padding nyaman, shortcut keyboard yang jelas (`Esc` tutup, `Space` buka jawaban, `1–4` rating FSRS).
- **Distraction-Free Mode:** Editor catatan (`/app/knowledge/[id]`) dan Ruang Fokus wajib mendukung mode fokus tanpa distraksi dengan panel metadata kanan yang bisa di-toggle.

---

## 6. Desktop-First & Mobile/Android PWA Readiness

Orbit dirancang **Desktop-First untuk produktivitas intensif**, namun **tetap nyaman dan fungsional di HP / Android PWA**:

1. **Responsive Grid:**
   - Mobile (`< 640px`): `grid-cols-1`, tombol header full-width atau wrap rapi, filter toolbar stack vertikal atau horizontal scroll bersih.
   - Tablet (`640px–1024px`): `grid-cols-2`.
   - Desktop (`>= 1024px`): `grid-cols-3` atau layout 2-kolom (Konten Utama + Inspector Sidebar).
2. **Touch Targets & Ergonomics:**
   - Tombol interaktif di mobile minimal `h-9` (`36px`) atau `h-10` (`40px`) dengan area klik yang aman (`gap-2`), serta memperhatikan `viewportFit: "cover"` (`safe-area-inset-bottom`).
3. **Progressive Feature Density:**
   - Fitur kompleks seperti *Rich Text Editor* dan *Multi-Panel Analytics* dioptimalkan untuk Desktop, sedangkan di Mobile tetap bisa digunakan untuk **baca cepat, cek tugas, jalankan timer fokus, Box Breathing, dan latihan Active Recall (FSRS)**.

---

## 7. Do's and Don'ts (Guardrails untuk Agent & Developer)

- **DO:** Gunakan *segmented tabs* maksimal 3–4 item untuk perpindahan mode utama.
- **DO:** Kelompokkan pembuatan item sejenis ke dalam satu tombol `+ Buat Baru` dengan *section header* di dalam popover.
- **DO:** Gunakan aksen visual yang membawa informasi nyata (badge status/prioritas/jumlah aktif, progress bar progres, indikator FSRS).
- **DO:** Pastikan semua komponen baru responsif di viewport `375px` (HP) maupun `1440px` (Desktop), serta beri jarak `bottom-[calc(4.25rem+env(safe-area-inset-bottom))]` di mobile untuk widget floating agar tidak menimpa `MobileBottomNav`.
- **DON'T:** Jangan menambahkan badge dekoratif statis tanpa status/data nyata (seperti `"Pomodoro & Flowtime"`, `"Regulasi Fisiologis"`, `"Pribadi"`), jangan mengulang angka hitungan tab, dan jangan membuat barisan `> 5` tombol pill filter sekaligus—pakai *Select / Combobox*.
- **DON'T:** Jangan menumpuk tombol aksi di header dengan tinggi atau lebar yang tidak sejajar, dan jangan menambahkan `<footer>` website di dalam `AppShell.tsx`.
- **DON'T:** Jangan membuat halaman terasa "mati/polos" dengan membiarkan semua elemen tanpa hirarki visual, tanpa *empty state* yang membantu, atau tanpa umpan balik hover/aktif (gunakan *optimistic UI* untuk toggle cepat seperti favorit/arsip).
