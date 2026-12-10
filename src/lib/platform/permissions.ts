import { PlatformRole } from "@prisma/client";

export type PlatformPermission =
  | "platform.overview.read"
  | "platform.users.read"
  | "platform.users.manage"
  | "platform.roles.manage"
  | "platform.workspaces.read"
  | "platform.workspaces.moderate"
  | "platform.reports.review"
  | "platform.settings.write"
  | "platform.flags.write"
  | "platform.site.edit_draft"
  | "platform.site.publish"
  | "platform.cms.edit"
  | "platform.cms.publish"
  | "platform.audit.read"
  | "platform.maintenance.toggle";

export const PLATFORM_STAFF_ROLES: readonly PlatformRole[] = [
  PlatformRole.CONTENT_EDITOR,
  PlatformRole.MODERATOR,
  PlatformRole.PLATFORM_ADMIN,
  PlatformRole.SUPERADMIN,
] as const;

const ALL_PERMISSIONS: readonly PlatformPermission[] = [
  "platform.overview.read",
  "platform.users.read",
  "platform.users.manage",
  "platform.roles.manage",
  "platform.workspaces.read",
  "platform.workspaces.moderate",
  "platform.reports.review",
  "platform.settings.write",
  "platform.flags.write",
  "platform.site.edit_draft",
  "platform.site.publish",
  "platform.cms.edit",
  "platform.cms.publish",
  "platform.audit.read",
  "platform.maintenance.toggle",
];

const ROLE_PERMISSION_MAP: Record<PlatformRole, ReadonlySet<PlatformPermission>> = {
  [PlatformRole.USER]: new Set<PlatformPermission>([]),
  [PlatformRole.CONTENT_EDITOR]: new Set<PlatformPermission>([
    "platform.overview.read",
    "platform.site.edit_draft",
    "platform.cms.edit",
  ]),
  [PlatformRole.MODERATOR]: new Set<PlatformPermission>([
    "platform.overview.read",
    "platform.users.read",
    "platform.workspaces.read",
    "platform.workspaces.moderate",
    "platform.reports.review",
  ]),
  [PlatformRole.PLATFORM_ADMIN]: new Set<PlatformPermission>([
    "platform.overview.read",
    "platform.users.read",
    "platform.users.manage",
    "platform.workspaces.read",
    "platform.workspaces.moderate",
    "platform.reports.review",
    "platform.settings.write",
    "platform.flags.write",
    "platform.site.edit_draft",
    "platform.site.publish",
    "platform.cms.edit",
    "platform.cms.publish",
    "platform.audit.read",
  ]),
  [PlatformRole.SUPERADMIN]: new Set<PlatformPermission>(ALL_PERMISSIONS),
};

export function isPlatformStaffRole(role?: PlatformRole | null): boolean {
  if (!role) return false;
  return PLATFORM_STAFF_ROLES.includes(role);
}

export function hasPlatformPermission(
  role: PlatformRole | null | undefined,
  permission: PlatformPermission
): boolean {
  if (!role) return false;
  return ROLE_PERMISSION_MAP[role]?.has(permission) ?? false;
}

export function listPermissionsForRole(role: PlatformRole): PlatformPermission[] {
  return Array.from(ROLE_PERMISSION_MAP[role] ?? []);
}

export interface RoleChangeGuardInput {
  actorId: string;
  actorRole: PlatformRole;
  targetUserId: string;
  targetCurrentRole: PlatformRole;
  nextRole: PlatformRole;
  activeSuperadminCount: number;
}

export function canChangePlatformRole(input: RoleChangeGuardInput): {
  allowed: boolean;
  reason?: string;
} {
  if (!hasPlatformPermission(input.actorRole, "platform.roles.manage")) {
    return { allowed: false, reason: "Hanya SUPERADMIN yang dapat mengubah peran platform." };
  }
  if (input.actorId === input.targetUserId) {
    return {
      allowed: false,
      reason: "Anda tidak dapat mengubah peran platform akun Anda sendiri.",
    };
  }
  if (
    input.targetCurrentRole === PlatformRole.SUPERADMIN &&
    input.nextRole !== PlatformRole.SUPERADMIN &&
    input.activeSuperadminCount <= 1
  ) {
    return {
      allowed: false,
      reason: "Tidak dapat menurunkan SUPERADMIN aktif terakhir di platform.",
    };
  }
  return { allowed: true };
}

export interface UserSuspendGuardInput {
  actorId: string;
  actorRole: PlatformRole;
  targetUserId: string;
  targetCurrentRole: PlatformRole;
  nextIsActive: boolean;
  activeSuperadminCount: number;
}

export function canToggleUserActiveStatus(input: UserSuspendGuardInput): {
  allowed: boolean;
  reason?: string;
} {
  if (!hasPlatformPermission(input.actorRole, "platform.users.manage")) {
    return { allowed: false, reason: "Anda tidak memiliki izin mengelola status pengguna." };
  }
  if (input.actorId === input.targetUserId) {
    return { allowed: false, reason: "Anda tidak dapat menonaktifkan akun Anda sendiri." };
  }
  if (
    (input.targetCurrentRole === PlatformRole.SUPERADMIN ||
      input.targetCurrentRole === PlatformRole.PLATFORM_ADMIN) &&
    input.actorRole !== PlatformRole.SUPERADMIN
  ) {
    return {
      allowed: false,
      reason: "Hanya SUPERADMIN yang dapat mengubah status akun pengelola platform.",
    };
  }
  if (
    !input.nextIsActive &&
    input.targetCurrentRole === PlatformRole.SUPERADMIN &&
    input.activeSuperadminCount <= 1
  ) {
    return {
      allowed: false,
      reason: "Tidak dapat menonaktifkan SUPERADMIN aktif terakhir di platform.",
    };
  }
  return { allowed: true };
}

export const PLATFORM_ROLE_META: Record<
  PlatformRole,
  { label: string; description: string; badgeClass: string }
> = {
  [PlatformRole.USER]: {
    label: "User",
    description: "Pengguna reguler platform & anggota ruang.",
    badgeClass: "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700",
  },
  [PlatformRole.CONTENT_EDITOR]: {
    label: "Content Editor",
    description: "Menyusun draft Website Builder & dokumen CMS platform.",
    badgeClass: "bg-sky-100 text-sky-900 dark:bg-sky-950/60 dark:text-sky-300 border-sky-200 dark:border-sky-900",
  },
  [PlatformRole.MODERATOR]: {
    label: "Moderator",
    description: "Meninjau laporan konten & moderasi etalase publik ruang.",
    badgeClass: "bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200 dark:border-amber-900",
  },
  [PlatformRole.PLATFORM_ADMIN]: {
    label: "Platform Admin",
    description: "Operasional pengguna, ruang, flags, CMS, dan publish website.",
    badgeClass: "bg-indigo-100 text-indigo-900 dark:bg-indigo-950/60 dark:text-indigo-300 border-indigo-200 dark:border-indigo-900",
  },
  [PlatformRole.SUPERADMIN]: {
    label: "Superadmin",
    description: "Kendali penuh ekosistem platform, peran staff, dan maintenance mode.",
    badgeClass: "bg-purple-100 text-purple-900 dark:bg-purple-950/60 dark:text-purple-300 border-purple-200 dark:border-purple-900",
  },
};
