import { test, describe } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  CurrentUserSession,
  WorkspaceAccessError,
  WorkspaceMembershipSnapshot,
  WorkspaceSnapshot,
  resolveWorkspaceAccess,
} from "../src/lib/auth/workspace-access";
import {
  canChangeMemberRole,
  canDeleteTask,
  canEditTask,
  canManageCourse,
  canManageMembers,
  canManagePersonalCourse,
  canRemoveWorkspaceMember,
  canTransferOwnership,
  canUploadMaterial,
} from "../src/lib/auth/rbac";
import { aggregateSharedWorkspaceStudyRows } from "../src/lib/analytics/admin-study-queries";
import { visibleCoursesWhere } from "../src/lib/courses/course-filter";
import { canViewSharedDocument } from "../src/lib/knowledge/knowledge-logic";
import {
  createMaterialSchema,
  createTaskSchema,
  strictHttpsUrlSchema,
  updateMemberRoleSchema,
  updateWorkspaceSchema,
} from "../src/lib/validations";
import { LIMITS } from "../src/lib/limits";

const ROOT = process.cwd();

function readSrc(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

function makeSession(id: string, email: string, workspaces: CurrentUserSession["workspaces"] = []): CurrentUserSession {
  return {
    user: { id, email },
    profile: {
      id,
      email,
      name: `User ${id}`,
      avatarUrl: null,
      platformRole: "USER",
      mustChangePassword: false,
      isActive: true,
      activatedAt: new Date(),
      deletedAt: null,
    },
    workspaces,
  };
}

const wsA: WorkspaceSnapshot = {
  id: "ws-alpha",
  name: "Kelompok Riset Alpha",
  slug: "riset-alpha",
  type: "STUDY_GROUP",
  isPublic: false,
  joinPolicy: "INVITE_ONLY",
  archivedAt: null,
  deletedAt: null,
};

const wsB: WorkspaceSnapshot = {
  id: "ws-beta",
  name: "Komunitas Beta",
  slug: "komunitas-beta",
  type: "COMMUNITY",
  isPublic: true,
  joinPolicy: "OPEN_CODE",
  archivedAt: null,
  deletedAt: null,
};

describe("Orbit Fase 1.6: Suite 10 Skenario Isolasi IDOR & Privasi Multi-Ruang", () => {
  test("Skenario 1: IDOR Lintas Ruang — Admin WS_B ditolak mengakses mutasi & data milik WS_A", () => {
    const userB = makeSession("user-b", "userb@demo.example", [
      { id: wsB.id, name: wsB.name, slug: wsB.slug, type: wsB.type, role: "ADMIN", studyShareMode: "HIDDEN", isPublic: true },
    ]);
    const membershipBInBeta: WorkspaceMembershipSnapshot = {
      id: "mem-b",
      workspaceId: wsB.id,
      profileId: "user-b",
      role: "ADMIN",
      studyShareMode: "HIDDEN",
    };

    // Jika UserB mencoba menembak WS_A tanpa keanggotaan WS_A
    assert.throws(
      () =>
        resolveWorkspaceAccess({
          session: userB,
          workspace: wsA,
          membership: null,
        }),
      (err: unknown) => err instanceof WorkspaceAccessError && err.code === "NOT_A_MEMBER"
    );

    // Atau jika mencoba memalsukan membership object milik WS_B untuk konteks WS_A
    assert.throws(
      () =>
        resolveWorkspaceAccess({
          session: userB,
          workspace: wsA,
          membership: membershipBInBeta,
        }),
      (err: unknown) => err instanceof WorkspaceAccessError && err.code === "NOT_A_MEMBER"
    );

    // Pastikan seluruh action inti workspace mengikat query DB ke `ctx.workspace.id`
    for (const relPath of [
      "src/actions/courses.ts",
      "src/actions/materials.ts",
      "src/actions/tasks.ts",
      "src/actions/announcements.ts",
    ]) {
      const code = readSrc(relPath);
      assert.match(code, /requireWorkspaceContext/, `${relPath} wajib memanggil requireWorkspaceContext`);
      assert.match(code, /workspaceId:\s*(ctx\.workspace\.id|targetWsId)/, `${relPath} wajib memfilter workspaceId`);
    }
  });

  test("Skenario 2: IDOR Keanggotaan & Promosi Role — ADMIN dilarang mengubah/mengeluarkan OWNER atau promosi ke OWNER", () => {
    const adminSession = makeSession("admin-a", "admin@demo.example");
    const adminCtx = resolveWorkspaceAccess({
      session: adminSession,
      workspace: wsA,
      membership: {
        id: "mem-admin",
        workspaceId: wsA.id,
        profileId: "admin-a",
        role: "ADMIN",
        studyShareMode: "HIDDEN",
      },
    });
    const memberCtx = resolveWorkspaceAccess({
      session: makeSession("member-a", "member@demo.example"),
      workspace: wsA,
      membership: {
        id: "mem-member",
        workspaceId: wsA.id,
        profileId: "member-a",
        role: "MEMBER",
        studyShareMode: "HIDDEN",
      },
    });

    assert.equal(canManageMembers(memberCtx), false);
    assert.equal(canManageMembers(adminCtx), true);

    // ADMIN tidak boleh mengubah OWNER, mempromosikan ke OWNER, atau mengubah diri sendiri
    assert.equal(canChangeMemberRole(adminCtx, "owner-a", "OWNER", "MEMBER"), false);
    assert.equal(canChangeMemberRole(adminCtx, "member-a", "MEMBER", "OWNER"), false);
    assert.equal(canChangeMemberRole(adminCtx, "admin-a", "ADMIN", "PJ"), false);
    assert.equal(canChangeMemberRole(adminCtx, "member-a", "MEMBER", "PJ"), true);

    // ADMIN tidak boleh mengeluarkan OWNER atau dirinya sendiri, serta transfer ownership hanya milik OWNER
    assert.equal(canRemoveWorkspaceMember(adminCtx, "owner-a", "OWNER"), false);
    assert.equal(canRemoveWorkspaceMember(adminCtx, "admin-a", "ADMIN"), false);
    assert.equal(canRemoveWorkspaceMember(adminCtx, "member-a", "MEMBER"), true);
    assert.equal(canTransferOwnership(adminCtx), false);

    // Validasi Zod updateMemberRoleSchema wajib menolak WorkspaceRole.OWNER
    assert.equal(updateMemberRoleSchema.safeParse({ role: "OWNER" }).success, false);
    assert.equal(updateMemberRoleSchema.safeParse({ role: "ADMIN" }).success, true);

    // Server action members wajib mengunci query ke workspaceId_profileId milik ctx.workspace.id
    const membersAction = readSrc("src/actions/members.ts");
    assert.match(membersAction, /workspaceId:\s*ctx\.workspace\.id/);
    assert.match(membersAction, /canChangeMemberRole/);
    assert.match(membersAction, /canRemoveWorkspaceMember/);
  });

  test("Skenario 3: Join Policy, Invite Token Hash, & Kuota Anggota Ruang", () => {
    assert.equal(LIMITS.MAX_MEMBERS_PER_WORKSPACE, 50);
    assert.equal(LIMITS.MAX_OWNED_WORKSPACES, 5);

    assert.equal(updateWorkspaceSchema.safeParse({ joinPolicy: "INVITE_ONLY" }).success, true);
    assert.equal(updateWorkspaceSchema.safeParse({ joinPolicy: "OPEN_CODE" }).success, true);
    assert.equal(updateWorkspaceSchema.safeParse({ joinPolicy: "CODE_WITH_APPROVAL" }).success, true);
    assert.equal(updateWorkspaceSchema.safeParse({ joinPolicy: "ANYONE_FREE" }).success, false);

    const schema = readSrc("prisma/schema.prisma");
    assert.match(schema, /enum WorkspaceJoinPolicy\s*\{[\s\S]*INVITE_ONLY[\s\S]*OPEN_CODE[\s\S]*CODE_WITH_APPROVAL/);
    assert.match(schema, /model WorkspaceInvite\s*\{[\s\S]*tokenHash\s+String\s+@unique[\s\S]*maxUses[\s\S]*expiresAt[\s\S]*revokedAt/);
    assert.match(schema, /model WorkspaceJoinRequest\s*\{[\s\S]*status\s+JoinRequestStatus/);
  });

  test("Skenario 4: Target Tugas Privat (TaskTargetType.SPECIFIC) — Non-Assignee tidak dapat memalsukan progres", () => {
    const memberCtx = resolveWorkspaceAccess({
      session: makeSession("member-c", "c@demo.example"),
      workspace: wsA,
      membership: {
        id: "mem-c",
        workspaceId: wsA.id,
        profileId: "member-c",
        role: "MEMBER",
        studyShareMode: "HIDDEN",
      },
    });
    const pjCtx = resolveWorkspaceAccess({
      session: makeSession("pj-a", "pj@demo.example"),
      workspace: wsA,
      membership: {
        id: "mem-pj",
        workspaceId: wsA.id,
        profileId: "pj-a",
        role: "PJ",
        studyShareMode: "HIDDEN",
      },
      assignedCourseIds: ["course-a"],
    });

    // MEMBER tidak boleh menghapus tugas milik orang lain; PJ/ADMIN/MEMBER tidak boleh lintas workspace atau course lain
    assert.equal(
      canEditTask({ workspaceId: wsB.id, createdById: "user-b", courseId: "course-a" }, memberCtx),
      false
    );
    assert.equal(
      canDeleteTask({ workspaceId: wsA.id, createdById: "user-a", courseId: "course-a" }, memberCtx),
      false
    );
    assert.equal(canManageCourse(pjCtx, { id: "course-other", workspaceId: wsA.id }), false);
    assert.equal(canUploadMaterial(pjCtx, { id: "course-other", workspaceId: wsA.id }), false);
    assert.equal(canUploadMaterial(pjCtx, { id: "course-a", workspaceId: wsA.id }), true);

    // Server action task wajib memblokir assignee non-member serta updateTaskProgressAction bagi non-assignee
    const tasksAction = readSrc("src/actions/tasks.ts");
    assert.match(tasksAction, /Terdapat pengguna yang bukan anggota ruang belajar ini/);
    assert.match(tasksAction, /task\.targetType === TaskTargetType\.SPECIFIC/);
    assert.match(tasksAction, /task\.assignments\.length === 0/);
    assert.match(tasksAction, /Tugas ini tidak ditugaskan kepada Anda/);
  });

  test("Skenario 5: Course Extra Pribadi, onlyArchived, & Isolasi StudyDocument", () => {
    // Course EXTRA pribadi hanya dapat dikelola pemiliknya, bukan Admin/teammates ruang
    const personalExtra = {
      id: "extra-1",
      kind: "EXTRA" as const,
      scope: "PRIVATE" as const,
      workspaceId: null,
      ownerId: "user-a",
    };
    assert.equal(canManagePersonalCourse("user-b", personalExtra), false);
    assert.equal(canManagePersonalCourse("user-a", personalExtra), true);

    // `onlyArchived: true` di ruang belajar harus memfilter `kind: REGULAR` agar EXTRA pribadi tidak bocor
    const archivedWhere = visibleCoursesWhere(
      { user: { id: "admin-a" }, workspaces: [{ id: wsA.id }] },
      { workspaceId: wsA.id, onlyArchived: true }
    );
    const serialized = JSON.stringify(archivedWhere);
    assert.match(serialized, /"kind":"REGULAR"/);
    assert.match(serialized, /"workspaceId":"ws-alpha"/);

    // StudyDocument PRIVATE atau milik ruang lain tidak bisa dibuka user non-anggota
    assert.equal(
      canViewSharedDocument(
        {
          ownerId: "user-a",
          workspaceId: null,
          visibility: "PRIVATE",
          publishStatus: "NONE",
          archivedAt: null,
          deletedAt: null,
        },
        { userId: "admin-a", memberWorkspaceIds: [wsA.id] }
      ),
      false
    );
    assert.equal(
      canViewSharedDocument(
        {
          ownerId: "user-a",
          workspaceId: wsA.id,
          visibility: "WORKSPACE",
          publishStatus: "NONE",
          archivedAt: null,
          deletedAt: null,
        },
        { userId: "user-b", memberWorkspaceIds: [wsB.id] }
      ),
      false
    );
  });

  test("Skenario 6: Etalase Publik Workspace.isPublic — Blokir data privat & ruang non-publik", () => {
    const sessionFile = readSrc("src/lib/auth/session.ts");
    assert.match(sessionFile, /isPublic:\s*true/);
    assert.match(sessionFile, /visibility:\s*AnnouncementVisibility\.PUBLIC/);
    assert.match(sessionFile, /visibility:\s*MaterialVisibility\.PUBLIC/);

    // Pastikan getPublicWorkspacePreview TIDAK pernah mengambil tasks, schedules, members, atau focusSessions
    const previewFnMatch = sessionFile.match(
      /export const getPublicWorkspacePreview[\s\S]*?return workspace;\s*\}\);/
    );
    assert.ok(previewFnMatch, "getPublicWorkspacePreview harus ada");
    const previewBody = previewFnMatch[0];
    assert.equal(/tasks:|schedules:|members:|focusSessions:|studyDocuments:/i.test(previewBody), false);

    // Halaman /w/[slug] wajib mengembalikan notFound() untuk ruang isPublic: false jika non-member
    const wsPage = readSrc("src/app/w/[slug]/page.tsx");
    assert.match(wsPage, /if \(!preview\)\s*\{\s*notFound\(\);/);
  });

  test("Skenario 7: StudyShareMode Opt-in & Isolasi Analitik Lintas Ruang", () => {
    const aggregated = aggregateSharedWorkspaceStudyRows({
      workspaceId: wsA.id,
      members: [
        {
          profileId: "user-shared",
          name: "Shared Member",
          avatarUrl: null,
          role: "MEMBER",
          studyShareMode: "SHARED",
        },
        {
          profileId: "user-hidden",
          name: "Hidden Member",
          avatarUrl: null,
          role: "MEMBER",
          studyShareMode: "HIDDEN",
        },
      ],
      sessions: [
        {
          userId: "user-shared",
          workspaceId: wsA.id,
          status: "COMPLETED",
          accumulatedSec: 1800,
          note: "Catatan sensitif pribadi",
        },
        // Sesi ruang lain (WS_B) wajib terisolasi dari statistik WS_A
        {
          userId: "user-shared",
          workspaceId: wsB.id,
          status: "COMPLETED",
          accumulatedSec: 3600,
          note: "Sesi ruang B",
        },
        // Sesi personal /app/focus (workspaceId: null) wajib terisolasi dari statistik WS_A
        {
          userId: "user-shared",
          workspaceId: null,
          status: "COMPLETED",
          accumulatedSec: 5400,
          note: "Sesi personal solo",
        },
        // User dalam mode HIDDEN tidak boleh dihitung menitnya
        {
          userId: "user-hidden",
          workspaceId: wsA.id,
          status: "COMPLETED",
          accumulatedSec: 7200,
          note: "Sesi hidden",
        },
      ],
    });

    assert.equal(aggregated.sharedCount, 1);
    assert.equal(aggregated.hiddenCount, 1);
    assert.equal(aggregated.totalStudyMinutes, 30);
    assert.equal(aggregated.totalCompletedSessions, 1);

    const hiddenRow = aggregated.rows.find((r) => r.profileId === "user-hidden");
    assert.equal(hiddenRow?.totalStudyMinutes, null);
    assert.equal(hiddenRow?.completedSessionsCount, null);

    // Pastikan default model WorkspaceMember.studyShareMode adalah HIDDEN
    const schema = readSrc("prisma/schema.prisma");
    assert.match(schema, /studyShareMode\s+StudyShareMode\s+@default\(HIDDEN\)/);
  });

  test("Skenario 8: Isolasi Log Audit Ruang vs System Logs Platform SUPERADMIN", () => {
    const wsAuditPage = readSrc("src/app/w/[slug]/manage/audit/page.tsx");
    assert.match(wsAuditPage, /getValidatedWorkspacePageContext\(slug,\s*\[\s*WorkspaceRole\.OWNER,\s*WorkspaceRole\.ADMIN/);
    assert.match(wsAuditPage, /workspaceId:\s*ctx\.workspace\.id/);
    assert.match(wsAuditPage, /scope:\s*ActivityScope\.WORKSPACE/);
    assert.equal(/ActivityScope\.SYSTEM|ActivityScope\.GLOBAL/.test(wsAuditPage), false);

    const sysLogsPage = readSrc("src/app/admin/system-logs/page.tsx");
    assert.match(
      sysLogsPage,
      /requirePlatformRole\(\[PlatformRole\.SUPERADMIN\]\)|requirePlatformPermission\("platform\.audit\.read"\)/
    );
    assert.match(sysLogsPage, /scope:\s*ActivityScope\.SYSTEM/);
  });

  test("Skenario 9: Kemandirian 0-Ruang (/app/*) untuk Alat Fokus & Produktivitas Pribadi", () => {
    const soloSession = makeSession("user-solo", "solo@demo.example", []);
    assert.equal(soloSession.workspaces.length, 0);

    const soloCourses = visibleCoursesWhere("user-solo", { personalOnly: true });
    assert.match(JSON.stringify(soloCourses), /"kind":"EXTRA"/);
    assert.match(JSON.stringify(soloCourses), /"scope":"PRIVATE"/);

    // Seluruh rute personal /app/* harus memakai requireUser / getCurrentSession (Lapis A), BUKAN requireWorkspaceContext
    const personalPages = [
      "src/app/app/page.tsx",
      "src/app/app/focus/page.tsx",
      "src/app/app/breathing/page.tsx",
      "src/app/app/routines/page.tsx",
      "src/app/app/glossary/page.tsx",
      "src/app/app/knowledge/page.tsx",
      "src/app/app/analytics/page.tsx",
    ];
    for (const relPath of personalPages) {
      const code = readSrc(relPath);
      assert.equal(/requireWorkspaceContext|getValidatedWorkspacePageContext/.test(code), false, `${relPath} dilarang bergantung pada workspace wajib`);
    }
  });

  test("Skenario 10: Kepergian Anggota (onDelete: SetNull), Soft-Delete, & Sanitasi URL https://-only", () => {
    // Cek foreign key pembuat konten menggunakan onDelete: SetNull dan kolom deletedAt
    const schema = readSrc("prisma/schema.prisma");
    assert.match(schema, /model Course\s*\{[\s\S]*createdBy\s+Profile\?\s+@relation\([^)]*onDelete:\s*SetNull/);
    assert.match(schema, /model Material\s*\{[\s\S]*uploadedBy\s+Profile\?\s+@relation\([^)]*onDelete:\s*SetNull/);
    assert.match(schema, /model Task\s*\{[\s\S]*createdBy\s+Profile\?\s+@relation\([^)]*onDelete:\s*SetNull/);
    assert.match(schema, /model Announcement\s*\{[\s\S]*createdBy\s+Profile\?\s+@relation\([^)]*onDelete:\s*SetNull/);
    assert.match(schema, /model RoutineTemplate\s*\{[\s\S]*author\s+Profile\?\s+@relation\([^)]*onDelete:\s*SetNull/);

    // Cek URL validation di task & material
    const badUrls = [
      "javascript:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "http://malicious.example/payload.pdf",
      "https://localhost:3000/admin",
      "https://10.0.0.1/internal",
      "https://169.254.169.254/latest/meta-data",
    ];
    for (const bad of badUrls) {
      assert.equal(strictHttpsUrlSchema.safeParse(bad).success, false, `Harus menolak ${bad}`);
      assert.equal(
        createTaskSchema.safeParse({
          title: "Tugas Uji Keamanan URL",
          attachmentUrl: bad,
        }).success,
        false
      );
      assert.equal(
        createMaterialSchema.safeParse({
          title: "Materi Uji Keamanan URL",
          courseId: "course-1",
          externalUrl: bad,
        }).success,
        false
      );
    }

    assert.equal(
      createTaskSchema.safeParse({
        title: "Tugas Valid HTTPS",
        attachmentUrl: "https://arxiv.org/pdf/2401.00001.pdf",
        submissionUrl: "https://classroom.google.com/c/demo",
      }).success,
      true
    );
  });
});
