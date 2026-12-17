import { z } from "zod";
import { isSafeHttpsUrl } from "../validations";
import { LIMITS } from "../limits";

export const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;

export function isSafeInternalPath(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 260) return false;
  if (!trimmed.startsWith("/")) return false;
  if (trimmed.startsWith("//") || trimmed.startsWith("/\\")) return false;
  if (/[\r\n\t\0]/.test(trimmed)) return false;
  return true;
}

export function isSafeSiteHref(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("/")) return isSafeInternalPath(trimmed);
  return isSafeHttpsUrl(trimmed);
}

export const safeSiteHrefSchema = z
  .string()
  .trim()
  .min(1, "Tautan wajib diisi")
  .max(300, "Tautan terlalu panjang")
  .refine(isSafeSiteHref, {
    message:
      "Tautan harus berupa path internal (mis. /register) atau URL HTTPS publik valid (https://...). Skema berbahaya dan localhost ditolak.",
  });

export const safeOptionalAssetUrlSchema = z
  .string()
  .trim()
  .max(300)
  .refine((val) => val === "" || isSafeInternalPath(val) || isSafeHttpsUrl(val), {
    message: "URL aset harus berupa path lokal valid (/...) atau URL HTTPS publik.",
  })
  .default("");

export const adminReasonSchema = z
  .string()
  .trim()
  .min(5, "Alasan tindakan administratif wajib diisi minimal 5 karakter.")
  .max(500, "Alasan maksimal 500 karakter.");

export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(2, "Slug minimal 2 karakter")
  .max(60, "Slug maksimal 60 karakter")
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug hanya boleh huruf kecil, angka, dan tanda hubung (-).");

export const ALLOWED_BLOCK_ICONS = [
  "timer",
  "wind",
  "layers",
  "book",
  "brain",
  "shield",
  "users",
  "sparkles",
  "check",
  "compass",
] as const;

export type AllowedBlockIcon = (typeof ALLOWED_BLOCK_ICONS)[number];

export const THEME_PRESET_KEYS = [
  "notion",
  "minimal",
  "warm_editorial",
  "academic",
  "productivity",
  "community",
] as const;
export type ThemePresetKey = (typeof THEME_PRESET_KEYS)[number];

export const FONT_FAMILY_KEYS = ["geist", "inter", "plus_jakarta"] as const;
export type FontFamilyKey = (typeof FONT_FAMILY_KEYS)[number];

export const RADIUS_SCALE_KEYS = ["sharp", "default", "rounded"] as const;
export type RadiusScaleKey = (typeof RADIUS_SCALE_KEYS)[number];

export const COLOR_MODE_KEYS = ["system", "light", "dark"] as const;
export type ColorModeKey = (typeof COLOR_MODE_KEYS)[number];

export const siteThemeTokensSchema = z.object({
  appName: z.string().trim().min(2, "Nama platform minimal 2 karakter").max(40),
  tagline: z.string().trim().min(4).max(160),
  footerText: z.string().trim().min(4).max(180),
  logoUrl: safeOptionalAssetUrlSchema,
  faviconUrl: safeOptionalAssetUrlSchema,
  primaryHex: z.string().trim().regex(HEX_COLOR_REGEX, "Warna utama harus format hex #RRGGBB"),
  accentHex: z.string().trim().regex(HEX_COLOR_REGEX, "Warna aksen harus format hex #RRGGBB"),
  fontFamily: z.enum(FONT_FAMILY_KEYS).default("geist"),
  radiusScale: z.enum(RADIUS_SCALE_KEYS).default("default"),
  defaultColorMode: z.enum(COLOR_MODE_KEYS).default("system"),
  presetKey: z.enum(THEME_PRESET_KEYS).default("notion"),
});

export type SiteThemeTokens = z.infer<typeof siteThemeTokensSchema>;

export const ctaLinkSchema = z.object({
  label: z.string().trim().min(1).max(48),
  href: safeSiteHrefSchema,
});

export const heroBlockSchema = z.object({
  id: z.string().trim().min(1).max(64),
  type: z.literal("hero"),
  visible: z.boolean().default(true),
  props: z.object({
    badge: z.string().trim().max(80).optional().default(""),
    title: z.string().trim().min(3).max(160),
    subtitle: z.string().trim().min(5).max(400),
    primaryCta: ctaLinkSchema,
    secondaryCta: ctaLinkSchema.optional().nullable(),
    alignment: z.enum(["left", "center"]).default("center"),
  }),
});

export const bannerBlockSchema = z.object({
  id: z.string().trim().min(1).max(64),
  type: z.literal("banner"),
  visible: z.boolean().default(true),
  props: z.object({
    tone: z.enum(["info", "accent", "warning"]).default("info"),
    text: z.string().trim().min(3).max(240),
    linkLabel: z.string().trim().max(40).optional().default(""),
    linkHref: z
      .string()
      .trim()
      .max(300)
      .refine((v) => v === "" || isSafeSiteHref(v), "Tautan banner tidak valid")
      .optional()
      .default(""),
  }),
});

export const featureGridBlockSchema = z.object({
  id: z.string().trim().min(1).max(64),
  type: z.literal("feature_grid"),
  visible: z.boolean().default(true),
  props: z.object({
    heading: z.string().trim().min(2).max(120),
    subheading: z.string().trim().max(260).optional().default(""),
    columns: z.union([z.literal(2), z.literal(3)]).default(3),
    items: z
      .array(
        z.object({
          icon: z.enum(ALLOWED_BLOCK_ICONS).default("sparkles"),
          title: z.string().trim().min(2).max(80),
          description: z.string().trim().min(4).max(260),
        })
      )
      .min(1)
      .max(9),
  }),
});

export const statsBlockSchema = z.object({
  id: z.string().trim().min(1).max(64),
  type: z.literal("stats"),
  visible: z.boolean().default(true),
  props: z.object({
    heading: z.string().trim().max(120).optional().default(""),
    items: z
      .array(
        z.object({
          label: z.string().trim().min(2).max(60),
          value: z.string().trim().min(1).max(32),
          source: z.enum(["static", "live_users", "live_workspaces", "live_focus_hours"]).default("static"),
        })
      )
      .min(1)
      .max(4),
  }),
});

export const faqBlockSchema = z.object({
  id: z.string().trim().min(1).max(64),
  type: z.literal("faq"),
  visible: z.boolean().default(true),
  props: z.object({
    heading: z.string().trim().min(2).max(120),
    items: z
      .array(
        z.object({
          question: z.string().trim().min(4).max(180),
          answer: z.string().trim().min(4).max(800),
        })
      )
      .min(1)
      .max(12),
  }),
});

export const ctaBlockSchema = z.object({
  id: z.string().trim().min(1).max(64),
  type: z.literal("cta"),
  visible: z.boolean().default(true),
  props: z.object({
    title: z.string().trim().min(3).max(140),
    subtitle: z.string().trim().max(300).optional().default(""),
    button: ctaLinkSchema,
    tone: z.enum(["default", "accent"]).default("default"),
  }),
});

export const siteBlockSchema = z.discriminatedUnion("type", [
  heroBlockSchema,
  bannerBlockSchema,
  featureGridBlockSchema,
  statsBlockSchema,
  faqBlockSchema,
  ctaBlockSchema,
]);

export type SiteBlock = z.infer<typeof siteBlockSchema>;

export const sitePageBlocksSchema = z.array(siteBlockSchema).min(1, "Minimal 1 blok konten").max(20);

export const siteNavigationItemSchema = z.object({
  id: z.string().trim().min(1).max(64),
  label: z.string().trim().min(1).max(40),
  href: safeSiteHrefSchema,
  external: z.boolean().default(false),
  visibility: z.enum(["ALL", "GUEST_ONLY", "AUTH_ONLY"]).default("ALL"),
  order: z.number().int().min(0).max(100),
});

export type SiteNavigationItem = z.infer<typeof siteNavigationItemSchema>;

export const siteNavigationListSchema = z.array(siteNavigationItemSchema).max(12);

export const platformQuotaLimitsSchema = z.object({
  aiDailyLimit: z.coerce.number().int().min(1).max(200),
  aiPerMinuteLimit: z.coerce.number().int().min(1).max(30),
  maxOwnedWorkspaces: z.coerce.number().int().min(1).max(50),
  maxMembersPerWorkspace: z.coerce.number().int().min(5).max(500),
  // Hard safety ceiling: tidak pernah boleh melampaui batas aman DB <= 1 MB/file & <= 50 MB global
  dbBackupMaxFileBytes: z.coerce
    .number()
    .int()
    .min(64 * 1024)
    .max(LIMITS.DB_BACKUP_MAX_FILE_BYTES, "Cadangan DB per file dilarang melebihi 1 MB (1.048.576 bytes)."),
  dbBackupMaxGlobalBytes: z.coerce
    .number()
    .int()
    .min(1 * 1024 * 1024)
    .max(LIMITS.DB_BACKUP_MAX_GLOBAL_BYTES, "Cadangan DB global dilarang melebihi 50 MB."),
});

export type PlatformQuotaLimits = z.infer<typeof platformQuotaLimitsSchema>;

export const CMS_CATEGORIES = ["LEGAL", "RESEARCH", "GUIDE", "CHANGELOG", "INFO"] as const;
export type CmsCategory = (typeof CMS_CATEGORIES)[number];

export const cmsDocumentSaveSchema = z.object({
  slug: slugSchema,
  title: z.string().trim().min(2, "Judul dokumen minimal 2 karakter").max(160),
  category: z.enum(CMS_CATEGORIES).default("INFO"),
  seoDescription: z.string().trim().max(260).optional().default(""),
  note: z.string().trim().max(300).optional().default(""),
});

/**
 * Validasi & sanitasi rekursif node ProseMirror untuk CMS agar tidak pernah menyimpan
 * link berbahaya (`javascript:`, `data:`, `localhost`) atau atribut HTML mentah.
 */
export function validateSafeProseMirrorTree(node: unknown): { ok: boolean; error?: string } {
  if (!node || typeof node !== "object") {
    return { ok: false, error: "Struktur dokumen CMS harus berupa objek ProseMirror JSON." };
  }
  const obj = node as Record<string, unknown>;
  if (typeof obj.type !== "string" || !obj.type.trim()) {
    return { ok: false, error: "Setiap node CMS wajib memiliki field `type`." };
  }

  if (Array.isArray(obj.marks)) {
    for (const mark of obj.marks) {
      if (mark && typeof mark === "object") {
        const m = mark as Record<string, unknown>;
        if (m.type === "link" && m.attrs && typeof m.attrs === "object") {
          const href = (m.attrs as Record<string, unknown>).href;
          if (typeof href === "string" && !isSafeSiteHref(href)) {
            return {
              ok: false,
              error: `Tautan tidak aman terdeteksi pada dokumen CMS: ${href}`,
            };
          }
        }
      }
    }
  }

  if (obj.type === "image" && obj.attrs && typeof obj.attrs === "object") {
    const src = (obj.attrs as Record<string, unknown>).src;
    if (typeof src === "string" && src.trim() && !isSafeInternalPath(src) && !isSafeHttpsUrl(src)) {
      return {
        ok: false,
        error: `Sumber gambar CMS wajib HTTPS publik atau aset internal valid: ${src}`,
      };
    }
  }

  if (Array.isArray(obj.content)) {
    for (const child of obj.content) {
      const check = validateSafeProseMirrorTree(child);
      if (!check.ok) return check;
    }
  }

  return { ok: true };
}

export function extractPlainTextFromProseMirror(node: unknown): string {
  if (!node || typeof node !== "object") return "";
  const obj = node as Record<string, unknown>;
  const parts: string[] = [];
  if (typeof obj.text === "string") {
    parts.push(obj.text);
  }
  if (Array.isArray(obj.content)) {
    for (const child of obj.content) {
      const sub = extractPlainTextFromProseMirror(child);
      if (sub) parts.push(sub);
    }
  }
  return parts.join(" ").replace(/\s+/g, " ").trim();
}
