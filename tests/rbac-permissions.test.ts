import { test, describe } from "node:test";
import assert from "node:assert";
import {
  canArchiveCourse,
  canChangeMemberRole,
  canCreateAnnouncement,
  canCreateCourse,
  canCreateTask,
  canDeleteCourse,
  canDeleteOrArchiveWorkspace,
  canDeleteTask,
  canEditTask,
  canLeaveWorkspace,
  canManageAnnouncement,
  canManageCourse,
  canManageMaterial,
  canManageMembers,
  canManagePersonalCourse,
  canManageTopic,
  canManageWorkspaceSettings,
  canRemoveWorkspaceMember,
  canTransferOwnership,
  canUploadMaterial,
  canViewAuditLog,
  canViewWorkspaceStudyAnalytics,
} from "../src/lib/auth/rbac";
import { WorkspaceContext } from "../src/lib/auth/workspace-access";

function makeWorkspaceCtx(overrides: {
  userId: string;
  role: "OWNER" | "ADMIN" | "PJ" | "MEMBER";
  workspaceId?: string;
  assignedCourseIds?: string[];
}): WorkspaceContext {
  const workspaceId = overrides.workspaceId ?? "ws_a";
  return {
    user: { id: overrides.userId, email: `${overrides.userId}@demo.example` },
    profile: {
      id: overrides.userId,
      email: `${overrides.userId}@demo.example`,
      name: overrides.userId,
      avatarUrl: null,
      platformRole: "USER",
      mustChangePassword: false,
      isActive: true,
      activatedAt: new Date(),
      deletedAt: null,
    },
    workspace: {
      id: workspaceId,
      name: `Workspace ${workspaceId}`,
      slug: workspaceId,
      type: "STUDY_GROUP",
      isPublic: false,
      joinPolicy: "INVITE_ONLY",
      archivedAt: null,
    },
    membership: {
      id: `mem_${overrides.userId}_${workspaceId}`,
      workspaceId,
      profileId: overrides.userId,
      role: overrides.role,
      studyShareMode: "HIDDEN",
    },
    role: overrides.role,
    assignedCourseIds: overrides.assignedCourseIds ?? [],
  };
}

describe("Orbit Fase 1.3: RBAC Multi-Ruang (OWNER > ADMIN > PJ > MEMBER)", () => {
  const ctxOwner = makeWorkspaceCtx({ userId: "user_owner", role: "OWNER" });
  const ctxAdmin = makeWorkspaceCtx({ userId: "user_admin", role: "ADMIN" });
  const ctxPjA = makeWorkspaceCtx({
    userId: "user_pj_a",
    role: "PJ",
    assignedCourseIds: ["course_a"],
  });
  const ctxPjB = makeWorkspaceCtx({
    userId: "user_pj_b",
    role: "PJ",
    assignedCourseIds: ["course_b"],
  });
  const ctxMember1 = makeWorkspaceCtx({ userId: "user_member_1", role: "MEMBER" });
  const ctxMember2 = makeWorkspaceCtx({ userId: "user_member_2", role: "MEMBER" });
  const ctxOwnerWsB = makeWorkspaceCtx({
    userId: "user_owner",
    role: "OWNER",
    workspaceId: "ws_b",
  });

  const taskCourseA = {
    workspaceId: "ws_a",
    courseId: "course_a",
    createdById: "user_member_1",
  };

  const taskNoCourse = {
    workspaceId: "ws_a",
    courseId: null,
    createdById: "user_member_1",
  };

  const materialCourseA = {
    workspaceId: "ws_a",
    courseId: "course_a",
    uploadedById: "user_pj_a",
    course: { id: "course_a", workspaceId: "ws_a", kind: "REGULAR" as const, scope: "WORKSPACE" as const, ownerId: null },
  };

  describe("1. Governance & OWNER Protection", () => {
    test("OWNER eksklusif bisa transfer ownership & arsip/hapus workspace", () => {
      assert.strictEqual(canTransferOwnership(ctxOwner), true);
      assert.strictEqual(canDeleteOrArchiveWorkspace(ctxOwner), true);
      assert.strictEqual(canTransferOwnership(ctxAdmin), false);
      assert.strictEqual(canDeleteOrArchiveWorkspace(ctxAdmin), false);
      assert.strictEqual(canLeaveWorkspace(ctxOwner), false, "OWNER harus transfer/hapus dulu sebelum keluar");
      assert.strictEqual(canLeaveWorkspace(ctxAdmin), true);
      assert.strictEqual(canLeaveWorkspace(ctxMember1), true);
    });

    test("ADMIN tidak bisa menurunkan atau mengeluarkan OWNER maupun sesama ADMIN", () => {
      assert.strictEqual(canManageMembers(ctxOwner), true);
      assert.strictEqual(canManageMembers(ctxAdmin), true);
      assert.strictEqual(canManageMembers(ctxPjA), false);

      assert.strictEqual(canChangeMemberRole(ctxAdmin, "user_owner", "OWNER", "MEMBER"), false);
      assert.strictEqual(canChangeMemberRole(ctxAdmin, "user_other_admin", "ADMIN", "MEMBER"), false);
      assert.strictEqual(canChangeMemberRole(ctxAdmin, "user_member_1", "MEMBER", "OWNER"), false);
      assert.strictEqual(canChangeMemberRole(ctxAdmin, "user_member_1", "MEMBER", "PJ"), true);

      assert.strictEqual(canChangeMemberRole(ctxOwner, "user_admin", "ADMIN", "MEMBER"), true);
      assert.strictEqual(canChangeMemberRole(ctxOwner, "user_owner", "OWNER", "ADMIN"), false);

      assert.strictEqual(canRemoveWorkspaceMember(ctxAdmin, "user_owner", "OWNER"), false);
      assert.strictEqual(canRemoveWorkspaceMember(ctxAdmin, "user_other_admin", "ADMIN"), false);
      assert.strictEqual(canRemoveWorkspaceMember(ctxAdmin, "user_member_1", "MEMBER"), true);
      assert.strictEqual(canRemoveWorkspaceMember(ctxOwner, "user_admin", "ADMIN"), true);
    });

    test("Analytics, Settings, & Audit Log ruang hanya untuk OWNER dan ADMIN", () => {
      assert.strictEqual(canManageWorkspaceSettings(ctxOwner), true);
      assert.strictEqual(canManageWorkspaceSettings(ctxAdmin), true);
      assert.strictEqual(canManageWorkspaceSettings(ctxPjA), false);
      assert.strictEqual(canViewWorkspaceStudyAnalytics(ctxOwner), true);
      assert.strictEqual(canViewWorkspaceStudyAnalytics(ctxAdmin), true);
      assert.strictEqual(canViewWorkspaceStudyAnalytics(ctxPjA), false);
      assert.strictEqual(canViewAuditLog(ctxAdmin), true);
      assert.strictEqual(canViewAuditLog(ctxMember1), false);
    });
  });

  describe("2. Isolasi Lintas Workspace di Level RBAC", () => {
    test("OWNER di Workspace B tetap ditolak memodifikasi entitas Workspace A", () => {
      const courseA = {
        id: "course_a",
        workspaceId: "ws_a",
        kind: "REGULAR" as const,
        scope: "WORKSPACE" as const,
        ownerId: null,
      };
      assert.strictEqual(canManageCourse(ctxOwnerWsB, courseA), false);
      assert.strictEqual(canDeleteCourse(ctxOwnerWsB, courseA), false);
      assert.strictEqual(canArchiveCourse(ctxOwnerWsB, courseA), false);
      assert.strictEqual(canUploadMaterial(ctxOwnerWsB, courseA), false);
      assert.strictEqual(canManageTopic(ctxOwnerWsB, courseA), false);
      assert.strictEqual(canManageMaterial(materialCourseA, ctxOwnerWsB), false);
      assert.strictEqual(canEditTask(taskCourseA, ctxOwnerWsB), false);
      assert.strictEqual(canDeleteTask(taskCourseA, ctxOwnerWsB), false);
      assert.strictEqual(
        canManageAnnouncement({ workspaceId: "ws_a", createdById: "user_owner" }, ctxOwnerWsB),
        false
      );
    });
  });

  describe("3. Tugas, Materi, Topik, & Pengumuman Workspace", () => {
    test("Task permissions: Anggota ruang aktif bisa buat/edit; hapus hanya Creator/PJ terkait/ADMIN/OWNER", () => {
      assert.strictEqual(canCreateTask(ctxMember1), true);
      assert.strictEqual(canEditTask(taskCourseA, ctxMember2), true);

      assert.strictEqual(canDeleteTask(taskCourseA, ctxMember1), true);
      assert.strictEqual(canDeleteTask(taskCourseA, ctxMember2), false);
      assert.strictEqual(canDeleteTask(taskCourseA, ctxPjA), true);
      assert.strictEqual(canDeleteTask(taskCourseA, ctxPjB), false);
      assert.strictEqual(canDeleteTask(taskNoCourse, ctxPjB), true);
      assert.strictEqual(canDeleteTask(taskCourseA, ctxAdmin), true);
      assert.strictEqual(canDeleteTask(taskCourseA, ctxOwner), true);
    });

    test("Material & Topic permissions: OWNER, ADMIN, atau PJ course terkait", () => {
      const courseA = {
        id: "course_a",
        workspaceId: "ws_a",
        kind: "REGULAR" as const,
        scope: "WORKSPACE" as const,
        ownerId: null,
      };
      assert.strictEqual(canCreateCourse(ctxPjA), true);
      assert.strictEqual(canCreateCourse(ctxMember1), false);
      assert.strictEqual(canUploadMaterial(ctxMember1, courseA), false);
      assert.strictEqual(canUploadMaterial(ctxPjA, courseA), true);
      assert.strictEqual(canUploadMaterial(ctxPjB, courseA), false);
      assert.strictEqual(canUploadMaterial(ctxOwner, courseA), true);

      assert.strictEqual(canManageMaterial(materialCourseA, ctxMember1), false);
      assert.strictEqual(canManageMaterial(materialCourseA, ctxPjA), true);
      assert.strictEqual(canManageMaterial(materialCourseA, ctxPjB), false);
      assert.strictEqual(canManageMaterial(materialCourseA, ctxAdmin), true);

      assert.strictEqual(canManageTopic(ctxMember1, courseA), false);
      assert.strictEqual(canManageTopic(ctxPjA, courseA), true);
      assert.strictEqual(canManageTopic(ctxPjB, courseA), false);
      assert.strictEqual(canManageTopic(ctxOwner, courseA), true);
    });

    test("Announcements permissions: OWNER, ADMIN, dan PJ (creator)", () => {
      assert.strictEqual(canCreateAnnouncement(ctxMember1), false);
      assert.strictEqual(canCreateAnnouncement(ctxPjA), true);
      assert.strictEqual(canCreateAnnouncement(ctxAdmin), true);
      assert.strictEqual(canCreateAnnouncement(ctxOwner), true);

      const annPjA = { workspaceId: "ws_a", createdById: "user_pj_a" };
      assert.strictEqual(canManageAnnouncement(annPjA, ctxMember1), false);
      assert.strictEqual(canManageAnnouncement(annPjA, ctxPjB), false);
      assert.strictEqual(canManageAnnouncement(annPjA, ctxPjA), true);
      assert.strictEqual(canManageAnnouncement(annPjA, ctxAdmin), true);
      assert.strictEqual(canManageAnnouncement(annPjA, ctxOwner), true);
    });
  });

  describe("4. Topik Pribadi Mandiri (0 Workspace)", () => {
    test("EXTRA + PRIVATE course dapat dikelola langsung oleh pemilik tanpa membership ruang", () => {
      const personalCourse = {
        id: "course_extra_1",
        workspaceId: null,
        kind: "EXTRA" as const,
        scope: "PRIVATE" as const,
        ownerId: "user_mandiri",
      };
      assert.strictEqual(canManagePersonalCourse("user_mandiri", personalCourse), true);
      assert.strictEqual(canManagePersonalCourse("user_other", personalCourse), false);
      assert.strictEqual(canManagePersonalCourse(null, personalCourse), false);
    });
  });
});
