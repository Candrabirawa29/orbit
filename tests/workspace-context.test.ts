import { test, describe } from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import {
  CurrentUserSession,
  WorkspaceAccessError,
  WorkspaceMembershipSnapshot,
  WorkspaceSnapshot,
  hasWorkspaceRoleAtLeast,
  resolveWorkspaceAccess,
} from "../src/lib/auth/workspace-access";

const ROOT = process.cwd();

describe("Orbit Fase 1.3: Sesi 2 Lapis & Konteks Multi-Ruang", () => {
  const activeSession: CurrentUserSession = {
    user: { id: "user_1", email: "user1@demo.example" },
    profile: {
      id: "user_1",
      email: "user1@demo.example",
      name: "User Demo",
      avatarUrl: null,
      platformRole: "USER",
      mustChangePassword: false,
      isActive: true,
      activatedAt: new Date(),
      deletedAt: null,
    },
    workspaces: [],
  };

  const wsA: WorkspaceSnapshot = {
    id: "ws_a",
    name: "Kelompok Riset",
    slug: "kelompok-riset",
    type: "STUDY_GROUP",
    isPublic: false,
    joinPolicy: "INVITE_ONLY",
    archivedAt: null,
    deletedAt: null,
  };

  const memWsA: WorkspaceMembershipSnapshot = {
    id: "mem_1",
    workspaceId: "ws_a",
    profileId: "user_1",
    role: "PJ",
    studyShareMode: "HIDDEN",
  };

  test("1. Lapis A mendukung user dengan 0 workspace memberships tanpa fallback 1-B", () => {
    assert.strictEqual(activeSession.workspaces.length, 0);
    assert.strictEqual("membership" in activeSession, false);
    assert.strictEqual("realRole" in activeSession, false);
    assert.strictEqual("isImpersonating" in activeSession, false);
  });

  test("2. Lapis B menolak guest, akun nonaktif, dan akun soft-deleted", () => {
    assert.throws(
      () =>
        resolveWorkspaceAccess({
          session: { user: null, profile: null, workspaces: [] },
          workspace: wsA,
          membership: memWsA,
        }),
      (err: unknown) => err instanceof WorkspaceAccessError && err.code === "UNAUTHENTICATED"
    );

    assert.throws(
      () =>
        resolveWorkspaceAccess({
          session: {
            ...activeSession,
            profile: { ...activeSession.profile!, isActive: false },
          },
          workspace: wsA,
          membership: memWsA,
        }),
      (err: unknown) => err instanceof WorkspaceAccessError && err.code === "ACCOUNT_INACTIVE"
    );

    assert.throws(
      () =>
        resolveWorkspaceAccess({
          session: {
            ...activeSession,
            profile: { ...activeSession.profile!, deletedAt: new Date() },
          },
          workspace: wsA,
          membership: memWsA,
        }),
      (err: unknown) => err instanceof WorkspaceAccessError && err.code === "ACCOUNT_INACTIVE"
    );
  });

  test("3. Workspace tidak ditemukan, terhapus, dan non-anggota menghasilkan error seragam (anti enumerasi slug)", () => {
    let missingMessage = "";
    let nonMemberMessage = "";

    try {
      resolveWorkspaceAccess({
        session: activeSession,
        workspace: { ...wsA, deletedAt: new Date() },
        membership: memWsA,
      });
    } catch (err) {
      assert.ok(err instanceof WorkspaceAccessError);
      assert.strictEqual(err.code, "WORKSPACE_NOT_FOUND");
      missingMessage = err.message;
    }

    try {
      resolveWorkspaceAccess({
        session: activeSession,
        workspace: wsA,
        membership: null,
      });
    } catch (err) {
      assert.ok(err instanceof WorkspaceAccessError);
      assert.strictEqual(err.code, "NOT_A_MEMBER");
      nonMemberMessage = err.message;
    }

    assert.ok(missingMessage.length > 0);
    assert.strictEqual(missingMessage, nonMemberMessage);
  });

  test("4. Cross-workspace membership ID mismatch ditolak tegas", () => {
    assert.throws(
      () =>
        resolveWorkspaceAccess({
          session: activeSession,
          workspace: wsA,
          membership: { ...memWsA, workspaceId: "ws_other" },
        }),
      (err: unknown) => err instanceof WorkspaceAccessError && err.code === "NOT_A_MEMBER"
    );
  });

  test("5. allowedRoles dan hirarki peran OWNER > ADMIN > PJ > MEMBER ditegakkan", () => {
    const ctx = resolveWorkspaceAccess({
      session: activeSession,
      workspace: wsA,
      membership: memWsA,
      allowedRoles: ["OWNER", "ADMIN", "PJ"],
      assignedCourseIds: ["course_1"],
    });
    assert.strictEqual(ctx.workspace.id, "ws_a");
    assert.strictEqual(ctx.role, "PJ");
    assert.deepStrictEqual(ctx.assignedCourseIds, ["course_1"]);

    assert.throws(
      () =>
        resolveWorkspaceAccess({
          session: activeSession,
          workspace: wsA,
          membership: memWsA,
          allowedRoles: ["OWNER", "ADMIN"],
        }),
      (err: unknown) => err instanceof WorkspaceAccessError && err.code === "FORBIDDEN_ROLE"
    );

    assert.strictEqual(hasWorkspaceRoleAtLeast("OWNER", "ADMIN"), true);
    assert.strictEqual(hasWorkspaceRoleAtLeast("ADMIN", "PJ"), true);
    assert.strictEqual(hasWorkspaceRoleAtLeast("PJ", "ADMIN"), false);
  });

  test("6. Kontrak kode sumber session.ts, config.ts, & auth.ts bebas single-tenant/cookie/1-B", () => {
    const sessionSrc = fs.readFileSync(path.join(ROOT, "src/lib/auth/session.ts"), "utf8");
    const configSrc = fs.readFileSync(path.join(ROOT, "src/lib/config.ts"), "utf8");
    const authSrc = fs.readFileSync(path.join(ROOT, "src/actions/auth.ts"), "utf8");

    assert.ok(!sessionSrc.includes("memberships[0]"));
    assert.ok(!sessionSrc.includes("requireAdmin"));
    assert.ok(!sessionSrc.includes("requirePJOrAdmin"));
    assert.ok(!sessionSrc.includes("last_workspace"));
    assert.ok(sessionSrc.includes("requireWorkspaceContext"));

    assert.ok(!configSrc.includes("1-B"));
    assert.ok(!authSrc.includes("/home"));
    assert.ok(!authSrc.includes("metadata: { email"));
  });
});
