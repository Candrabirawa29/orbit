import { z } from "zod";
import {
  AnnouncementVisibility,
  MaterialProvider,
  MaterialType,
  MaterialVisibility,
  ReportTargetType,
  TaskPriority,
  TaskStatus,
  TaskTargetType,
  WorkspaceJoinPolicy,
  WorkspaceRole,
  WorkspaceType,
} from "@prisma/client";

export const loginSchema = z.object({
  email: z.string().email("Format email tidak valid"),
  password: z.string().min(6, "Password minimal 6 karakter"),
});

export const registerSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Nama lengkap minimal 2 karakter")
      .max(80, "Nama lengkap maksimal 80 karakter"),
    email: z.string().trim().toLowerCase().email("Format email tidak valid"),
    password: z
      .string()
      .min(8, "Kata sandi minimal 8 karakter")
      .regex(/[A-Z]/, "Harus mengandung setidaknya 1 huruf besar")
      .regex(/[a-z]/, "Harus mengandung setidaknya 1 huruf kecil")
      .regex(/[0-9]/, "Harus mengandung setidaknya 1 angka"),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Konfirmasi kata sandi tidak cocok",
    path: ["confirmPassword"],
  });

export const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email("Format email tidak valid"),
});

export const createInviteSchema = z.object({
  defaultRole: z
    .enum([WorkspaceRole.ADMIN, WorkspaceRole.PJ, WorkspaceRole.MEMBER])
    .default(WorkspaceRole.MEMBER),
  expiresInDays: z.coerce.number().int().min(1).max(30).default(7),
  maxUses: z.coerce.number().int().min(1).max(200).optional().nullable(),
});

export const joinByCodeSchema = z.object({
  code: z
    .string()
    .trim()
    .min(4, "Kode undangan minimal 4 karakter")
    .max(32, "Kode undangan terlalu panjang"),
});

export const createContentReportSchema = z.object({
  workspaceId: z.string().trim().min(1).optional().nullable(),
  targetType: z.nativeEnum(ReportTargetType),
  targetId: z.string().trim().min(1, "Target laporan tidak valid").max(120),
  reason: z
    .string()
    .trim()
    .min(3, "Alasan laporan minimal 3 karakter")
    .max(120, "Alasan laporan maksimal 120 karakter"),
  details: z.string().trim().max(1000, "Detail laporan maksimal 1000 karakter").optional().nullable(),
});

export const changePasswordSchema = z
  .object({
    newPassword: z
      .string()
      .min(8, "Password baru minimal 8 karakter")
      .regex(/[A-Z]/, "Harus mengandung setidaknya 1 huruf besar")
      .regex(/[a-z]/, "Harus mengandung setidaknya 1 huruf kecil")
      .regex(/[0-9]/, "Harus mengandung setidaknya 1 angka"),
    confirmPassword: z.string(),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "Konfirmasi password baru tidak cocok",
    path: ["confirmPassword"],
  });

const BLOCKED_LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]", "0.0.0.0"]);

function isPrivateOrLocalHostname(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (BLOCKED_LOCAL_HOSTS.has(host)) return true;
  if (host.endsWith(".local") || host.endsWith(".internal")) return true;
  if (/^10\./.test(host) || /^192\.168\./.test(host)) return true;
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(host)) return true;
  if (/^169\.254\./.test(host)) return true;
  return false;
}

export function isSafeHttpsUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return false;
    if (!parsed.hostname || isPrivateOrLocalHostname(parsed.hostname)) return false;
    return true;
  } catch {
    return false;
  }
}

export const strictHttpsUrlSchema = z
  .string()
  .trim()
  .refine((val) => val === "" || isSafeHttpsUrl(val), {
    message: "URL harus menggunakan protokol HTTPS publik yang valid (https://...) dan bukan tautan lokal atau skema berbahaya.",
  })
  .optional()
  .or(z.literal(""));

export const httpsUrlSchema = strictHttpsUrlSchema;

export const createTaskSchema = z.object({
  title: z
    .string()
    .min(3, "Judul tugas minimal 3 karakter")
    .max(200, "Judul tugas maksimal 200 karakter"),
  description: z.string().optional(),
  courseId: z.string().optional().nullable(),
  priority: z.nativeEnum(TaskPriority).default(TaskPriority.MEDIUM),
  deadline: z.string().optional().nullable(),
  targetType: z.nativeEnum(TaskTargetType).default(TaskTargetType.ALL),
  assignees: z.array(z.string()).default([]),
  attachmentUrl: strictHttpsUrlSchema,
  submissionUrl: strictHttpsUrlSchema,
});

export const updateTaskSchema = z.object({
  title: z.string().min(3, "Judul tugas minimal 3 karakter").max(200),
  description: z.string().optional(),
  courseId: z.string().optional().nullable(),
  priority: z.nativeEnum(TaskPriority).default(TaskPriority.MEDIUM),
  deadline: z.string().optional().nullable(),
  targetType: z.nativeEnum(TaskTargetType).default(TaskTargetType.ALL),
  assignees: z.array(z.string()).default([]),
  attachmentUrl: strictHttpsUrlSchema,
  submissionUrl: strictHttpsUrlSchema,
});

export const updateProgressSchema = z.object({
  status: z.nativeEnum(TaskStatus),
  progress: z.coerce.number().min(0).max(100),
  notes: z.string().optional(),
});

export const createCourseSchema = z.object({
  name: z.string().min(2, "Nama mata kuliah minimal 2 karakter").max(100),
  code: z.string().optional().nullable(),
  description: z.string().optional().nullable(),
  lecturer: z.string().optional().nullable(),
  termLabel: z.string().trim().max(60, "Label periode maksimal 60 karakter").optional().nullable(),
});

export const courseScheduleSchema = z.object({
  dayOfWeek: z.coerce.number().min(1).max(7),
  startMinute: z.coerce.number().min(0).max(1439),
  endMinute: z.coerce.number().min(0).max(1439),
  room: z.string().optional().nullable(),
});

export const topicSchema = z.object({
  title: z.string().min(2, "Judul sub-topik minimal 2 karakter").max(150),
  description: z.string().optional().nullable(),
  order: z.coerce.number().default(0),
});

export const createMaterialSchema = z.object({
  title: z.string().min(3, "Judul materi minimal 3 karakter").max(200),
  description: z.string().optional(),
  courseId: z.string().min(1, "Mata kuliah wajib dipilih"),
  topicId: z.string().optional().nullable(),
  materialType: z.nativeEnum(MaterialType).default(MaterialType.PDF),
  provider: z
    .enum([
      MaterialProvider.CLOUDINARY,
      MaterialProvider.SUPABASE_STORAGE,
      MaterialProvider.DB_BACKUP,
      MaterialProvider.EXTERNAL,
    ])
    .default(MaterialProvider.CLOUDINARY),
  fileUrl: z.string().optional().nullable(),
  publicId: z.string().optional().nullable(),
  fileName: z.string().optional().nullable(),
  fileSize: z.coerce.number().optional().nullable(),
  externalUrl: strictHttpsUrlSchema,
  visibility: z.nativeEnum(MaterialVisibility).default(MaterialVisibility.AUTHENTICATED),
});

export const createAnnouncementSchema = z.object({
  title: z.string().min(3, "Judul pengumuman minimal 3 karakter").max(200),
  content: z.string().min(5, "Isi pengumuman minimal 5 karakter"),
  isPinned: z.boolean().default(false),
  visibility: z.nativeEnum(AnnouncementVisibility).default(AnnouncementVisibility.AUTHENTICATED),
});

export const updateMemberRoleSchema = z.object({
  role: z.enum([WorkspaceRole.ADMIN, WorkspaceRole.PJ, WorkspaceRole.MEMBER]),
});

export const createWorkspaceSchema = z.object({
  name: z
    .string()
    .trim()
    .min(3, "Nama ruang minimal 3 karakter")
    .max(80, "Nama ruang maksimal 80 karakter"),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug hanya boleh huruf kecil, angka, dan tanda hubung (-)")
    .min(3, "Slug minimal 3 karakter")
    .max(50, "Slug maksimal 50 karakter"),
  type: z.nativeEnum(WorkspaceType).default(WorkspaceType.STUDY_GROUP),
  description: z.string().trim().max(500).optional().nullable(),
  isPublic: z.boolean().default(false),
});

export const updateWorkspaceSchema = createWorkspaceSchema.partial().extend({
  joinPolicy: z.nativeEnum(WorkspaceJoinPolicy).optional(),
  enabledModules: z
    .array(
      z.enum([
        "schedule",
        "materials",
        "tasks",
        "announcements",
        "knowledge",
        "routines",
        "goalCheckIns",
      ])
    )
    .min(1, "Minimal 1 modul ruang harus aktif.")
    .max(7)
    .nullable()
    .optional(),
});
