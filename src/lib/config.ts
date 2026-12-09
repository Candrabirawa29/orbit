/**
 * Konfigurasi Terpusat Aplikasi Orbit
 */
export const siteConfig = {
  name: process.env.NEXT_PUBLIC_APP_NAME || "Orbit",
  title: "Platform Produktivitas Belajar & Kolaborasi Multi-Ruang",
  description:
    "Platform belajar mandiri berbasis riset (Ruang Fokus, Box Breathing, Life Systems, Kamus Leitner, Knowledge Space, AI Coach) dan ruang kolaborasi privat.",
  footerText: "Orbit • Platform Produktivitas Belajar & Kolaborasi",
  publicSchedule: {
    showLecturer: false,
    showRoom: false,
  },
};

export type SiteConfig = typeof siteConfig;
