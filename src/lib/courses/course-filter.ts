import { CourseKind, CourseScope, Prisma } from "@prisma/client";
import { CurrentUserSession } from "@/lib/auth/session";

export interface VisibleCoursesOptions {
  includeArchived?: boolean;
  onlyArchived?: boolean;
  workspaceId?: string | null;
  allowedWorkspaceIds?: string[];
  personalOnly?: boolean;
  kind?: CourseKind;
}

function extractUserAndWorkspaces(
  sessionOrUser?:
    | CurrentUserSession
    | { id?: string; user?: { id?: string } | null; workspaces?: { id: string }[] }
    | string
    | null
): { userId?: string; workspaceIds: string[] } {
  if (!sessionOrUser) {
    return { userId: undefined, workspaceIds: [] };
  }
  if (typeof sessionOrUser === "string") {
    return { userId: sessionOrUser, workspaceIds: [] };
  }
  const userId =
    "user" in sessionOrUser && sessionOrUser.user
      ? sessionOrUser.user.id
      : "id" in sessionOrUser
      ? sessionOrUser.id
      : undefined;
  const workspaceIds =
    "workspaces" in sessionOrUser && Array.isArray(sessionOrUser.workspaces)
      ? sessionOrUser.workspaces.map((w) => w.id)
      : [];
  return { userId, workspaceIds };
}

/**
 * Helper terpusat untuk menyaring Course yang boleh dilihat oleh user:
 * - Selalu memfilter `deletedAt: null`.
 * - Jika `workspaceId` ditentukan: hanya Course di ruang itu dengan scope `WORKSPACE`
 *   atau milik user (`scope = PRIVATE`, `ownerId = userId`).
 * - Jika `personalOnly` atau user tidak punya ruang: hanya Course pribadi (`kind = EXTRA`, `scope = PRIVATE`, `ownerId = userId`).
 * - Jika mode lintas-ruang (`allowedWorkspaceIds` atau `session.workspaces`): hanya Course pribadi
 *   milik user ATAU Course `WORKSPACE` di ruang yang user menjadi anggotanya.
 */
export function visibleCoursesWhere(
  sessionOrUser?:
    | CurrentUserSession
    | { id?: string; user?: { id?: string } | null; workspaces?: { id: string }[] }
    | string
    | null,
  options: VisibleCoursesOptions = {}
): Prisma.CourseWhereInput {
  const { userId, workspaceIds: sessionWorkspaceIds } =
    extractUserAndWorkspaces(sessionOrUser);
  const allowedWorkspaceIds = options.allowedWorkspaceIds ?? sessionWorkspaceIds;

  const conditions: Prisma.CourseWhereInput[] = [{ deletedAt: null }];

  if (options.onlyArchived) {
    conditions.push({ archivedAt: { not: null } });
  } else if (!options.includeArchived) {
    conditions.push({ archivedAt: null });
  }

  if (options.kind) {
    conditions.push({ kind: options.kind });
  }

  if (options.personalOnly) {
    conditions.push({
      kind: CourseKind.EXTRA,
      scope: CourseScope.PRIVATE,
      ...(userId ? { ownerId: userId } : { id: "__no_user__" }),
    });
  } else if (options.workspaceId) {
    conditions.push({
      workspaceId: options.workspaceId,
      OR: [
        options.onlyArchived
          ? { kind: CourseKind.REGULAR, scope: CourseScope.WORKSPACE }
          : { scope: CourseScope.WORKSPACE },
        ...(userId
          ? [
              options.onlyArchived
                ? { ownerId: userId }
                : { scope: CourseScope.PRIVATE, ownerId: userId },
            ]
          : []),
      ],
    });
  } else {
    const scopeOr: Prisma.CourseWhereInput[] = [];
    if (allowedWorkspaceIds.length > 0) {
      scopeOr.push({
        workspaceId: { in: allowedWorkspaceIds },
        scope: CourseScope.WORKSPACE,
        ...(options.onlyArchived ? { kind: CourseKind.REGULAR } : {}),
      });
    }
    if (userId) {
      scopeOr.push(
        options.onlyArchived
          ? { ownerId: userId }
          : { scope: CourseScope.PRIVATE, ownerId: userId }
      );
    }

    conditions.push(
      scopeOr.length > 0 ? { OR: scopeOr } : { id: "__no_accessible_course__" }
    );
  }

  return conditions.length === 1 ? conditions[0] : { AND: conditions };
}

/**
 * Helper SQL fragment untuk $queryRaw yang menyaring Course:
 * Mematuhi `deletedAt IS NULL`, `archivedAt`, serta isolasi `workspaceId` / `PRIVATE` ownerId.
 */
export function visibleCoursesSql(
  userId?: string | null,
  options: {
    courseAlias?: string;
    includeArchived?: boolean;
    workspaceId?: string | null;
    allowedWorkspaceIds?: string[];
  } = {}
) {
  const alias = options.courseAlias ?? "c";
  const c = Prisma.raw(alias);
  const archivedCondition = options.includeArchived
    ? Prisma.empty
    : Prisma.sql`AND (${c}.id IS NULL OR ${c}."archivedAt" IS NULL)`;

  let scopeCondition: Prisma.Sql;
  if (options.workspaceId) {
    scopeCondition = Prisma.sql`
      ${c}."workspaceId" = ${options.workspaceId} AND (
        ${c}."scope" = 'WORKSPACE' ${
          userId ? Prisma.sql`OR ${c}."ownerId" = ${userId}` : Prisma.empty
        }
      )
    `;
  } else if (options.allowedWorkspaceIds && options.allowedWorkspaceIds.length > 0) {
    scopeCondition = Prisma.sql`
      (
        ${c}."scope" = 'WORKSPACE' AND ${c}."workspaceId" IN (${Prisma.join(
      options.allowedWorkspaceIds
    )})
      ) ${userId ? Prisma.sql`OR (${c}."scope" = 'PRIVATE' AND ${c}."ownerId" = ${userId})` : Prisma.empty}
    `;
  } else if (userId) {
    scopeCondition = Prisma.sql`(${c}."scope" = 'PRIVATE' AND ${c}."ownerId" = ${userId})`;
  } else {
    scopeCondition = Prisma.sql`FALSE`;
  }

  return Prisma.sql`
    AND (
      ${c}.id IS NULL OR (
        ${c}."deletedAt" IS NULL
        AND (${scopeCondition})
      )
    )
    ${archivedCondition}
  `;
}
