import type { CSSProperties } from "react";
import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { ThemeProvider } from "@/components/theme-provider";
import {
  buildThemeCssVariables,
  getPublishedSiteTheme,
} from "@/lib/platform/config-loader";
import "katex/dist/katex.min.css";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0a0a" },
  ],
};

export async function generateMetadata(): Promise<Metadata> {
  const theme = await getPublishedSiteTheme();
  return {
    title: {
      default: `${theme.appName} — ${theme.tagline}`,
      template: `%s | ${theme.appName}`,
    },
    description:
      "Platform produktivitas belajar berbasis riset dan kolaborasi multi-ruang privat.",
    applicationName: theme.appName,
    appleWebApp: {
      capable: true,
      title: theme.appName,
      statusBarStyle: "default",
    },
    icons: {
      icon: [
        { url: theme.faviconUrl || "/icon-192.png", sizes: "192x192", type: "image/png" },
        { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
      ],
      apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
    },
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const theme = await getPublishedSiteTheme();
  const cssVars = buildThemeCssVariables(theme) as CSSProperties;

  return (
    <html
      lang="id"
      suppressHydrationWarning
      style={cssVars}
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-background text-foreground selection:bg-zinc-800 selection:text-white dark:selection:bg-zinc-200 dark:selection:text-zinc-900 font-sans">
        <ThemeProvider attribute="class" defaultTheme={theme.defaultColorMode} enableSystem>
          {children}
          <Toaster position="top-right" richColors />
        </ThemeProvider>
      </body>
    </html>
  );
}
