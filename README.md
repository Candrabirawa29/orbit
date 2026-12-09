# Orbit

Platform produktivitas belajar berbasis riset dan kolaborasi multi-ruang (*Personal-First, Workspace-Optional*).

## Pilar Utama

- **Alat Belajar Pribadi Independen (`/app/*`):** Ruang Fokus (Pomodoro & Stopwatch), Box Breathing, Life Systems & Rutinitas, Kamus Istilah Leitner, Knowledge Space (Tiptap), Analitik Belajar, serta AI Study Coach — berfungsi penuh tanpa harus bergabung ke workspace mana pun.
- **Kolaborasi Multi-Workspace Privat (`/w/[slug]/*`):** Mendukung tipe ruang `CLASS`, `STUDY_GROUP`, `DORM`, `COMMUNITY`, dan `OTHER` dengan isolasi data ketat per workspace (`requireWorkspaceContext`) dan default privat (`isPublic = false`).
- **Privasi & Kewarganegaraan Digital:** Kontrol berbagi analitik belajar 2 tingkat (`HIDDEN` default / `SHARED`), validasi URL eksternal ketat (`https://`-only), RLS PostgreSQL 100% tabel, serta penghapusan akun aman.

## Persiapan Pengembangan Lokal

1. Salin berkas contoh environment:
   ```bash
   cp .env.example .env.local
   cp .env.example .env
   ```
2. Isi variabel Supabase, PostgreSQL, Cloudinary, dan AI provider pada `.env.local` dan `.env`.
3. Jalankan perintah pengembangan:
   ```bash
   npm install
   npm run dev
   ```

## Verifikasi Kualitas

```bash
npm run lint
npm test
npm run build
```
