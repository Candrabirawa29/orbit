import {
  PlatformRole,
  StudyShareMode,
  WorkspaceJoinPolicy,
  WorkspaceRole,
  WorkspaceType,
} from "@prisma/client";

export interface AuthenticatedUserIdentity {
  id: string;
  email: string;
}

export interface AuthenticatedProfile {
  id: string;
  email: string;
  name: string | null;
  avatarUrl: string | null;
  platformRole: PlatformRole;
  mustChangePassword: boolean;
  isActive: boolean;
  activatedAt?: Date | null;
  deletedAt?: Date | null;
}

export interface WorkspaceSummary {
  id: string;
  name: string;
  slug: string;
  type: WorkspaceType;
  enabledModules?: unknown;
  isPublic: boolean;
  role: WorkspaceRole;
  studyShareMode: StudyShareMode;
  includeInSchedule?: boolean;
  archivedAt?: Date | null;
  archivedByMemberAt?: Date | null;
}

/**
 * Layer A: Global account session without any single-tenant default workspace.
 * Works seamlessly when `workspaces` is empty (0 memberships).
 */
export interface CurrentUserSession {
  user: AuthenticatedUserIdentity | null;
  profile: AuthenticatedProfile | null;
  workspaces: WorkspaceSummary[];
}

export interface WorkspaceSnapshot {
  id: string;
  name: string;
  slug: string;
  type: WorkspaceType;
  enabledModules?: unknown;
  isPublic: boolean;
  joinPolicy: WorkspaceJoinPolicy;
  archivedAt: Date | null;
  deletedAt?: Date | null;
}

export interface WorkspaceMembershipSnapshot {
  id: string;
  workspaceId: string;
  profileId: string;
  role: WorkspaceRole;
  studyShareMode: StudyShareMode;
  includeInSchedule?: boolean;
  archivedByMemberAt?: Date | null;
}

/**
 * Layer B: Explicit workspace-scoped session validated per request/mutation.
 */
export interface WorkspaceContext {
  user: AuthenticatedUserIdentity;
  profile: AuthenticatedProfile;
  workspace: Omit<WorkspaceSnapshot, "deletedAt">;
  membership: WorkspaceMembershipSnapshot;
  role: WorkspaceRole;
  assignedCourseIds: string[];
}

export const WORKSPACE_ROLE_RANK: Record<WorkspaceRole, number> = {
  MEMBER: 1,
  PJ: 2,
  ADMIN: 3,
  OWNER: 4,
};

export type WorkspaceAccessErrorCode =
  | "UNAUTHENTICATED"
  | "ACCOUNT_INACTIVE"
  | "WORKSPACE_NOT_FOUND"
  | "NOT_A_MEMBER"
  | "FORBIDDEN_ROLE";

export class WorkspaceAccessError extends Error {
  readonly code: WorkspaceAccessErrorCode;

  constructor(code: WorkspaceAccessErrorCode, message: string) {
    super(message);
    this.name = "WorkspaceAccessError";
    this.code = code;
  }
}

export function hasWorkspaceRole(
  role: WorkspaceRole,
  allowedRoles?: readonly WorkspaceRole[]
): boolean {
  if (!allowedRoles || allowedRoles.length === 0) return true;
  return allowedRoles.includes(role);
}

export function hasWorkspaceRoleAtLeast(
  role: WorkspaceRole,
  minimumRole: WorkspaceRole
): boolean {
  return WORKSPACE_ROLE_RANK[role] >= WORKSPACE_ROLE_RANK[minimumRole];
}

/**
 * Pure validation core for Layer B workspace access.
 * Shared across `requireWorkspaceContext` and unit/IDOR tests without DB coupling.
 */
export function resolveWorkspaceAccess(params: {
  session: CurrentUserSession;
  workspace: WorkspaceSnapshot | null;
  membership: WorkspaceMembershipSnapshot | null;
  allowedRoles?: readonly WorkspaceRole[];
  assignedCourseIds?: string[];
}): WorkspaceContext {
  const { session, workspace, membership, allowedRoles, assignedCourseIds = [] } = params;

  if (!session.user || !session.profile) {
    throw new WorkspaceAccessError("UNAUTHENTICATED", "Anda harus login untuk mengakses ruang ini.");
  }

  if (!session.profile.isActive || session.profile.deletedAt) {
    throw new WorkspaceAccessError("ACCOUNT_INACTIVE", "Akun tidak aktif atau sedang dalam proses penghapusan.");
  }

  // Uniform error for missing, deleted, or non-member workspace prevents slug enumeration.
  if (!workspace || workspace.deletedAt) {
    throw new WorkspaceAccessError(
      "WORKSPACE_NOT_FOUND",
      "Ruang tidak ditemukan atau Anda tidak memiliki akses."
    );
  }

  if (
    !membership ||
    membership.workspaceId !== workspace.id ||
    membership.profileId !== session.profile.id
  ) {
    throw new WorkspaceAccessError(
      "NOT_A_MEMBER",
      "Ruang tidak ditemukan atau Anda tidak memiliki akses."
    );
  }

  if (!hasWorkspaceRole(membership.role, allowedRoles)) {
    throw new WorkspaceAccessError(
      "FORBIDDEN_ROLE",
      "Akses ditolak: peran Anda di ruang ini tidak mencukupi."
    );
  }

  return {
    user: session.user,
    profile: session.profile,
    workspace: {
      id: workspace.id,
      name: workspace.name,
      slug: workspace.slug,
      type: workspace.type,
      enabledModules: workspace.enabledModules,
      isPublic: workspace.isPublic,
      joinPolicy: workspace.joinPolicy,
      archivedAt: workspace.archivedAt,
    },
    membership,
    role: membership.role,
    assignedCourseIds,
  };
}
