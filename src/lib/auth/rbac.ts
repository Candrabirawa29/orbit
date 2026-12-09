import { CourseKind, CourseScope, WorkspaceRole } from "@prisma/client";
import { WorkspaceContext } from "./workspace-access";

export type CoursePermissionInput = {
  id?: string;
  workspaceId?: string | null;
  kind?: CourseKind | "REGULAR" | "EXTRA" | null;
  scope?: CourseScope | "PRIVATE" | "WORKSPACE" | null;
  ownerId?: string | null;
};

function matchesWorkspace(
  entityWorkspaceId: string | null | undefined,
  ctx: WorkspaceContext
): boolean {
  if (!entityWorkspaceId) return false;
  return entityWorkspaceId === ctx.workspace.id;
}

function isWorkspaceAdminOrOwner(role: WorkspaceRole): boolean {
  return role === WorkspaceRole.OWNER || role === WorkspaceRole.ADMIN;
}

function isAssignedCoursePJ(courseId: string | null | undefined, ctx: WorkspaceContext): boolean {
  if (!courseId) return true;
  return ctx.assignedCourseIds.includes(courseId);
}

/**
 * Checks permission for purely personal (`EXTRA` + `PRIVATE`) courses usable with 0 workspaces.
 */
export function canManagePersonalCourse(
  userId: string | null | undefined,
  course?: CoursePermissionInput | null
): boolean {
  if (!userId || !course) return false;
  return (
    course.kind === "EXTRA" &&
    (course.scope === "PRIVATE" || !course.workspaceId) &&
    course.ownerId === userId
  );
}

export function canManageWorkspaceSettings(ctx: WorkspaceContext): boolean {
  return isWorkspaceAdminOrOwner(ctx.role);
}

export function canTransferOwnership(ctx: WorkspaceContext): boolean {
  return ctx.role === WorkspaceRole.OWNER;
}

export function canDeleteOrArchiveWorkspace(ctx: WorkspaceContext): boolean {
  return ctx.role === WorkspaceRole.OWNER;
}

export function canManageMembers(ctx: WorkspaceContext): boolean {
  return isWorkspaceAdminOrOwner(ctx.role);
}

/**
 * Enforces OWNER > ADMIN > PJ > MEMBER governance hierarchy:
 * - OWNER cannot be demoted or arbitrarily replaced via role update (requires explicit ownership transfer).
 * - ADMIN can only manage PJ and MEMBER, and cannot alter OWNER or other ADMINs.
 */
export function canChangeMemberRole(
  ctx: WorkspaceContext,
  targetUserId: string,
  targetCurrentRole: WorkspaceRole,
  nextRole: WorkspaceRole
): boolean {
  if (!isWorkspaceAdminOrOwner(ctx.role)) return false;
  if (targetUserId === ctx.user.id) return false;
  if (targetCurrentRole === WorkspaceRole.OWNER || nextRole === WorkspaceRole.OWNER) {
    return false;
  }
  if (ctx.role === WorkspaceRole.OWNER) return true;
  return (
    (targetCurrentRole === WorkspaceRole.PJ || targetCurrentRole === WorkspaceRole.MEMBER) &&
    (nextRole === WorkspaceRole.PJ || nextRole === WorkspaceRole.MEMBER)
  );
}

export function canRemoveWorkspaceMember(
  ctx: WorkspaceContext,
  targetUserId: string,
  targetCurrentRole: WorkspaceRole
): boolean {
  if (!isWorkspaceAdminOrOwner(ctx.role)) return false;
  if (targetUserId === ctx.user.id) return false;
  if (targetCurrentRole === WorkspaceRole.OWNER) return false;
  if (ctx.role === WorkspaceRole.OWNER) return true;
  return targetCurrentRole === WorkspaceRole.PJ || targetCurrentRole === WorkspaceRole.MEMBER;
}

export function canLeaveWorkspace(ctx: WorkspaceContext): boolean {
  return ctx.role !== WorkspaceRole.OWNER;
}

export function canViewWorkspaceStudyAnalytics(ctx: WorkspaceContext): boolean {
  return isWorkspaceAdminOrOwner(ctx.role);
}

export function canViewAuditLog(ctx: WorkspaceContext): boolean {
  return isWorkspaceAdminOrOwner(ctx.role);
}

export function canCreateCourse(ctx: WorkspaceContext): boolean {
  return (
    ctx.role === WorkspaceRole.OWNER ||
    ctx.role === WorkspaceRole.ADMIN ||
    ctx.role === WorkspaceRole.PJ
  );
}

export function canDeleteCourse(
  ctx: WorkspaceContext,
  course?: CoursePermissionInput | null
): boolean {
  if (canManagePersonalCourse(ctx.user.id, course)) return true;
  if (course && course.workspaceId !== undefined && !matchesWorkspace(course.workspaceId, ctx)) {
    return false;
  }
  return isWorkspaceAdminOrOwner(ctx.role);
}

export function canManageCourse(
  ctx: WorkspaceContext,
  course?: CoursePermissionInput | null
): boolean {
  if (course && course.scope === "PRIVATE" && course.kind === "EXTRA") {
    return course.ownerId === ctx.user.id;
  }
  if (course?.workspaceId && !matchesWorkspace(course.workspaceId, ctx)) {
    return false;
  }
  if (isWorkspaceAdminOrOwner(ctx.role)) return true;
  if (ctx.role === WorkspaceRole.PJ) {
    return isAssignedCoursePJ(course?.id, ctx);
  }
  return false;
}

export function canArchiveCourse(
  ctx: WorkspaceContext,
  course?: CoursePermissionInput | null
): boolean {
  if (canManagePersonalCourse(ctx.user.id, course)) return true;
  if (course?.workspaceId && !matchesWorkspace(course.workspaceId, ctx)) {
    return false;
  }
  return isWorkspaceAdminOrOwner(ctx.role);
}

export function canCreateTask(ctx: WorkspaceContext): boolean {
  return Boolean(ctx.user.id && ctx.membership.workspaceId === ctx.workspace.id);
}

export function canEditTask(
  task: { workspaceId?: string | null; courseId?: string | null; createdById?: string | null },
  ctx: WorkspaceContext
): boolean {
  if (task.workspaceId !== undefined && !matchesWorkspace(task.workspaceId, ctx)) {
    return false;
  }
  return Boolean(ctx.user.id);
}

export function canDeleteTask(
  task: { workspaceId?: string | null; courseId?: string | null; createdById?: string | null },
  ctx: WorkspaceContext
): boolean {
  if (task.workspaceId !== undefined && !matchesWorkspace(task.workspaceId, ctx)) {
    return false;
  }
  if (isWorkspaceAdminOrOwner(ctx.role)) return true;
  if (task.createdById && ctx.user.id === task.createdById) return true;
  if (ctx.role === WorkspaceRole.PJ) {
    return isAssignedCoursePJ(task.courseId, ctx);
  }
  return false;
}

export function canUploadMaterial(
  ctx: WorkspaceContext,
  course?: CoursePermissionInput | null
): boolean {
  if (course && course.kind === "EXTRA" && course.scope === "PRIVATE") {
    return course.ownerId === ctx.user.id;
  }
  if (course?.workspaceId && !matchesWorkspace(course.workspaceId, ctx)) {
    return false;
  }
  if (isWorkspaceAdminOrOwner(ctx.role)) return true;
  if (ctx.role === WorkspaceRole.PJ) {
    return isAssignedCoursePJ(course?.id, ctx);
  }
  return false;
}

export function canManageMaterial(
  material: {
    workspaceId?: string | null;
    courseId?: string | null;
    uploadedById?: string | null;
    course?: CoursePermissionInput | null;
  },
  ctx: WorkspaceContext
): boolean {
  if (material.course && material.course.kind === "EXTRA" && material.course.scope === "PRIVATE") {
    return material.course.ownerId === ctx.user.id;
  }
  const effectiveWsId = material.workspaceId ?? material.course?.workspaceId;
  if (effectiveWsId !== undefined && !matchesWorkspace(effectiveWsId, ctx)) {
    return false;
  }
  if (isWorkspaceAdminOrOwner(ctx.role)) return true;
  if (material.uploadedById && ctx.user.id === material.uploadedById) return true;
  if (ctx.role === WorkspaceRole.PJ) {
    return isAssignedCoursePJ(material.courseId, ctx);
  }
  return false;
}

export function canManageTopic(
  ctx: WorkspaceContext,
  course?: CoursePermissionInput | null
): boolean {
  if (course && course.kind === "EXTRA" && course.scope === "PRIVATE") {
    return course.ownerId === ctx.user.id;
  }
  if (course?.workspaceId && !matchesWorkspace(course.workspaceId, ctx)) {
    return false;
  }
  if (isWorkspaceAdminOrOwner(ctx.role)) return true;
  if (ctx.role === WorkspaceRole.PJ) {
    return isAssignedCoursePJ(course?.id, ctx);
  }
  return false;
}

export function canCreateAnnouncement(ctx: WorkspaceContext): boolean {
  return (
    isWorkspaceAdminOrOwner(ctx.role) || ctx.role === WorkspaceRole.PJ
  );
}

export function canManageAnnouncement(
  announcement: { workspaceId?: string | null; createdById?: string | null },
  ctx: WorkspaceContext
): boolean {
  if (announcement.workspaceId !== undefined && !matchesWorkspace(announcement.workspaceId, ctx)) {
    return false;
  }
  if (isWorkspaceAdminOrOwner(ctx.role)) return true;
  if (
    ctx.role === WorkspaceRole.PJ &&
    announcement.createdById &&
    ctx.user.id === announcement.createdById
  ) {
    return true;
  }
  return false;
}
