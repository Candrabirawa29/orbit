import { cache } from "react";
import { redirect } from "next/navigation";
import {
  AnnouncementVisibility,
  CourseKind,
  MaterialVisibility,
  PlatformRole,
  WorkspaceRole,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { createClient } from "@/lib/supabase/server";
import {
  CurrentUserSession,
  WorkspaceAccessError,
  WorkspaceContext,
  WorkspaceSummary,
  resolveWorkspaceAccess,
} from "./workspace-access";

export * from "./workspace-access";

function toEmptySession(): CurrentUserSession {
  return {
    user: null,
    profile: null,
    workspaces: [],
  };
}

/**
 * Resolves Layer A global session for the current authenticated user.
 * Returns `workspaces: []` cleanly when the user has 0 workspace memberships.
 */
export const getCurrentSession = cache(async (): Promise<CurrentUserSession> => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user || !user.email) {
    return toEmptySession();
  }

  const normalizedEmail = user.email.trim().toLowerCase();
  const memberSelect = {
    include: {
      memberships: {
        where: {
          workspace: {
            deletedAt: null,
          },
        },
        orderBy: {
          joinedAt: "asc" as const,
        },
        include: {
          workspace: {
            select: {
              id: true,
              name: true,
              slug: true,
              type: true,
              enabledModules: true,
              isPublic: true,
              archivedAt: true,
            },
          },
        },
      },
    },
  };

  let profile = await prisma.profile.findUnique({
    where: { id: user.id },
    ...memberSelect,
  });

  if (!profile) {
    profile = await prisma.profile.findUnique({
      where: { email: normalizedEmail },
      ...memberSelect,
    });
  }

  // Provision brand-new Orbit profile with 0 forced workspace memberships.
  if (!profile) {
    const bootstrapEmail = process.env.BOOTSTRAP_SUPERADMIN_EMAIL?.trim().toLowerCase();
    const isBootstrapSuperadmin = Boolean(bootstrapEmail && normalizedEmail === bootstrapEmail);
    const derivedName =
      typeof user.user_metadata?.full_name === "string" && user.user_metadata.full_name.trim()
        ? user.user_metadata.full_name.trim()
        : normalizedEmail.split("@")[0].replace(/[._]/g, " ");

    profile = await prisma.profile.create({
      data: {
        id: user.id,
        email: normalizedEmail,
        name: derivedName,
        platformRole: isBootstrapSuperadmin ? PlatformRole.SUPERADMIN : PlatformRole.USER,
        mustChangePassword: false,
        isActive: true,
        activatedAt: new Date(),
      },
      ...memberSelect,
    });
  }

  if (!profile.isActive || profile.deletedAt) {
    return {
      user: null,
      profile: {
        id: profile.id,
        email: profile.email,
        name: profile.name,
        avatarUrl: profile.avatarUrl,
        platformRole: profile.platformRole,
        mustChangePassword: profile.mustChangePassword,
        isActive: false,
        activatedAt: profile.activatedAt,
        deletedAt: profile.deletedAt,
      },
      workspaces: [],
    };
  }

  const workspaces: WorkspaceSummary[] = profile.memberships.map((m) => ({
    id: m.workspace.id,
    name: m.workspace.name,
    slug: m.workspace.slug,
    type: m.workspace.type,
    enabledModules: m.workspace.enabledModules,
    isPublic: m.workspace.isPublic,
    role: m.role,
    studyShareMode: m.studyShareMode,
    includeInSchedule: m.includeInSchedule,
    archivedAt: m.workspace.archivedAt,
    archivedByMemberAt: m.archivedByMemberAt,
  }));

  return {
    user: {
      id: profile.id,
      email: profile.email,
    },
    profile: {
      id: profile.id,
      email: profile.email,
      name: profile.name,
      avatarUrl: profile.avatarUrl,
      platformRole: profile.platformRole,
      mustChangePassword: profile.mustChangePassword,
      isActive: profile.isActive,
      activatedAt: profile.activatedAt,
      deletedAt: profile.deletedAt,
    },
    workspaces,
  };
});

/**
 * Requires an active authenticated user (redirects otherwise).
 * Personal tools under `/app/*` rely on this and must work with 0 workspaces.
 */
export const requireUser = cache(async (): Promise<CurrentUserSession> => {
  const session = await getCurrentSession();
  if (!session.profile) {
    redirect("/login");
  }

  if (!session.profile.isActive || session.profile.deletedAt || !session.user) {
    redirect("/login?error=deactivated");
  }

  if (session.profile.mustChangePassword) {
    redirect("/change-password");
  }

  return session;
});

const loadWorkspaceAccessData = cache(async (normalizedTarget: string) => {
  const session = await requireUser();
  if (!session.user || !session.profile) {
    throw new WorkspaceAccessError("UNAUTHENTICATED", "Anda harus login.");
  }

  const workspace = await prisma.workspace.findFirst({
    where: {
      OR: [{ id: normalizedTarget }, { slug: normalizedTarget }],
      deletedAt: null,
    },
    select: {
      id: true,
      name: true,
      slug: true,
      type: true,
      enabledModules: true,
      isPublic: true,
      joinPolicy: true,
      archivedAt: true,
      deletedAt: true,
    },
  });

  if (!workspace) {
    return {
      session,
      workspace: null,
      membership: null,
      assignedCourseIds: [] as string[],
    };
  }

  const [membership, pjAssignments] = await Promise.all([
    prisma.workspaceMember.findUnique({
      where: {
        workspaceId_profileId: {
          workspaceId: workspace.id,
          profileId: session.profile.id,
        },
      },
      select: {
        id: true,
        workspaceId: true,
        profileId: true,
        role: true,
        studyShareMode: true,
        includeInSchedule: true,
        archivedByMemberAt: true,
      },
    }),
    prisma.coursePJ.findMany({
      where: {
        userId: session.profile.id,
        course: {
          workspaceId: workspace.id,
          kind: CourseKind.REGULAR,
          archivedAt: null,
          deletedAt: null,
        },
      },
      select: {
        courseId: true,
      },
    }),
  ]);

  return {
    session,
    workspace,
    membership,
    assignedCourseIds: pjAssignments.map((item) => item.courseId),
  };
});

/**
 * Layer B: Validates access to an explicit workspace (`id` or `slug`) for the active user.
 * Never reads global workspace cookies or falls back to the first membership.
 */
export async function requireWorkspaceContext(
  workspaceIdOrSlug: string,
  allowedRoles?: readonly WorkspaceRole[]
): Promise<WorkspaceContext> {
  const normalizedTarget = workspaceIdOrSlug?.trim();
  if (!normalizedTarget) {
    throw new WorkspaceAccessError(
      "WORKSPACE_NOT_FOUND",
      "Identitas ruang belajar wajib disertakan."
    );
  }

  const data = await loadWorkspaceAccessData(normalizedTarget);
  return resolveWorkspaceAccess({
    session: data.session,
    workspace: data.workspace,
    membership: data.membership,
    allowedRoles,
    assignedCourseIds: data.assignedCourseIds,
  });
}

/**
 * Verifies global PlatformRole (SUPERADMIN / MODERATOR) strictly separate from WorkspaceRole.
 */
export async function requirePlatformRole(
  allowedRoles: readonly PlatformRole[]
): Promise<CurrentUserSession> {
  const session = await requireUser();
  if (!session.profile || !allowedRoles.includes(session.profile.platformRole)) {
    throw new Error("Akses ditolak: Anda tidak memiliki otoritas pengelola platform.");
  }
  return session;
}

/**
 * Fetches safe read-only preview for a public workspace (`/w/[slug]`).
 * Strictly rejects `isPublic === false` and omits tasks, schedules, and member lists.
 */
export const getPublicWorkspacePreview = cache(async (slug: string) => {
  const cleanSlug = slug.trim();
  if (!cleanSlug) return null;

  const workspace = await prisma.workspace.findFirst({
    where: {
      slug: cleanSlug,
      isPublic: true,
      deletedAt: null,
      archivedAt: null,
    },
    select: {
      id: true,
      name: true,
      slug: true,
      type: true,
      description: true,
      announcements: {
        where: {
          visibility: AnnouncementVisibility.PUBLIC,
          deletedAt: null,
        },
        orderBy: [{ isPinned: "desc" }, { publishedAt: "desc" }],
        take: 10,
        select: {
          id: true,
          title: true,
          content: true,
          isPinned: true,
          publishedAt: true,
        },
      },
      materials: {
        where: {
          visibility: MaterialVisibility.PUBLIC,
          deletedAt: null,
          course: {
            deletedAt: null,
            archivedAt: null,
          },
        },
        orderBy: { createdAt: "desc" },
        take: 15,
        select: {
          id: true,
          title: true,
          description: true,
          materialType: true,
          provider: true,
          externalUrl: true,
          fileUrl: true,
          fileName: true,
          createdAt: true,
          course: {
            select: {
              id: true,
              name: true,
              code: true,
            },
          },
        },
      },
    },
  });

  return workspace;
});

/**
 * Guards account-level mutations for authenticated personal tool routes (`/app/*`).
 */
export function assertCanMutate(session: CurrentUserSession) {
  if (!session.user || !session.profile || !session.profile.isActive || session.profile.deletedAt) {
    throw new Error("Aksi ditolak: Akun Anda tidak aktif atau tidak memiliki sesi valid.");
  }
}

/**
 * Guards workspace mutations against inactive accounts or archived workspaces.
 */
export function assertCanMutateWorkspace(ctx: WorkspaceContext) {
  if (!ctx.profile.isActive || ctx.profile.deletedAt) {
    throw new Error("Aksi ditolak: Akun Anda tidak aktif.");
  }
  if (ctx.workspace.archivedAt) {
    throw new Error("Aksi ditolak: Ruang belajar ini telah diarsipkan (read-only).");
  }
}
