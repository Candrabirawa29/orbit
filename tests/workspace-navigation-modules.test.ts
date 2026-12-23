import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { WorkspaceRole, WorkspaceType } from "@prisma/client";
import {
  getWorkspaceManageTabs,
  getWorkspaceNavItems,
  getWorkspaceTypePreset,
  normalizeEnabledModules,
  resolveWorkspaceModules,
  splitActiveAndArchivedWorkspaces,
  workspaceHasModule,
} from "../src/lib/workspace-modules";

const ROOT = process.cwd();

function readRepoFile(rel: string): string {
  return fs.readFileSync(path.join(ROOT, rel), "utf8");
}

describe("Workspace Modules, Read-Only Archive & Unified Navigation", () => {
  test("1. Preset modul membedakan CLASS/DORM (berjadwal) dari STUDY_GROUP/COMMUNITY/OTHER", () => {
    assert.strictEqual(workspaceHasModule(WorkspaceType.CLASS, "schedule"), true);
    assert.strictEqual(workspaceHasModule(WorkspaceType.DORM, "schedule"), true);
    assert.strictEqual(workspaceHasModule(WorkspaceType.STUDY_GROUP, "schedule"), false);
    assert.strictEqual(workspaceHasModule(WorkspaceType.COMMUNITY, "schedule"), false);
    assert.strictEqual(workspaceHasModule(WorkspaceType.OTHER, "schedule"), false);

    assert.strictEqual(workspaceHasModule(WorkspaceType.CLASS, "goalCheckIns"), false);
    assert.strictEqual(workspaceHasModule(WorkspaceType.STUDY_GROUP, "goalCheckIns"), true);
    assert.strictEqual(workspaceHasModule(WorkspaceType.COMMUNITY, "goalCheckIns"), true);
    assert.strictEqual(workspaceHasModule(WorkspaceType.DORM, "goalCheckIns"), true);

    assert.strictEqual(
      getWorkspaceTypePreset(WorkspaceType.CLASS).showTodayScheduleOnPersonalHome,
      true
    );
    assert.strictEqual(
      getWorkspaceTypePreset(WorkspaceType.STUDY_GROUP).showTodayScheduleOnPersonalHome,
      false
    );
  });

  test("2. getWorkspaceNavItems menghapus duplikasi Kelola dan membatasi Pengaturan untuk OWNER/ADMIN", () => {
    const ownerClassNav = getWorkspaceNavItems({
      slug: "if-2b",
      type: WorkspaceType.CLASS,
      role: WorkspaceRole.OWNER,
    });
    assert.deepStrictEqual(
      ownerClassNav.map((i) => i.key),
      ["home", "materials", "tasks", "announcements", "knowledge", "settings"]
    );
    assert.ok(!ownerClassNav.some((i) => i.href.includes("/manage/tasks")));
    assert.ok(!ownerClassNav.some((i) => i.href.includes("/manage/materials")));
    assert.ok(!ownerClassNav.some((i) => i.href.includes("/manage/announcements")));
    assert.strictEqual(
      ownerClassNav.filter((i) => i.href === "/w/if-2b/manage/settings").length,
      1
    );

    const memberGroupNav = getWorkspaceNavItems({
      slug: "tim-pkwn",
      type: WorkspaceType.STUDY_GROUP,
      role: WorkspaceRole.MEMBER,
    });
    assert.deepStrictEqual(
      memberGroupNav.map((i) => i.key),
      ["home", "tasks", "materials", "knowledge", "announcements"]
    );
    assert.ok(!memberGroupNav.some((i) => i.href.endsWith("/schedule")));
    assert.ok(!memberGroupNav.some((i) => i.key === "settings"));

    const pjNav = getWorkspaceNavItems({
      slug: "if-2b",
      type: WorkspaceType.CLASS,
      role: WorkspaceRole.PJ,
    });
    assert.ok(!pjNav.some((i) => i.key === "settings"));

    assert.strictEqual(getWorkspaceManageTabs("if-2b").length, 4);
  });

  test("3. splitActiveAndArchivedWorkspaces memisahkan ruang aktif, arsip ruang, dan arsip pribadi member", () => {
    const items = [
      { id: "1", name: "Kelas Aktif", archivedAt: null, archivedByMemberAt: null },
      { id: "2", name: "Kelas Lalu", archivedAt: new Date("2026-06-01T00:00:00Z") },
      { id: "3", name: "Kelompok Riset" },
      { id: "4", name: "Kelas Lama (Arsip Saya)", archivedAt: null, archivedByMemberAt: new Date("2026-12-23T00:00:00Z") },
    ];
    const result = splitActiveAndArchivedWorkspaces(items);
    assert.deepStrictEqual(
      result.active.map((x) => x.id),
      ["1", "3"]
    );
    assert.deepStrictEqual(
      result.archived.map((x) => x.id),
      ["2", "4"]
    );

    const actionsSrc = readRepoFile("src/actions/workspaces.ts");
    const memberDashSrc = readRepoFile("src/components/dashboard/MemberDashboard.tsx");
    const hubSrc = readRepoFile("src/app/app/workspaces/page.tsx");
    assert.ok(actionsSrc.includes("export async function archiveWorkspaceForSelfAction"));
    assert.ok(actionsSrc.includes("export async function unarchiveWorkspaceForSelfAction"));
    assert.ok(memberDashSrc.includes("WorkspaceMemberMenu"));
    assert.ok(hubSrc.includes("WorkspaceMemberMenu"));
  });

  test("4. unarchiveWorkspaceAction dan deleteWorkspaceAction tidak terblokir assertCanMutateWorkspace", () => {
    const src = readRepoFile("src/actions/workspaces.ts");
    const unarchiveBlock = src.slice(
      src.indexOf("export async function unarchiveWorkspaceAction"),
      src.indexOf("export async function deleteWorkspaceAction")
    );
    const deleteBlock = src.slice(
      src.indexOf("export async function deleteWorkspaceAction"),
      src.indexOf("export async function leaveWorkspaceAction")
    );

    assert.ok(
      !unarchiveBlock.includes("assertCanMutateWorkspace("),
      "unarchiveWorkspaceAction tidak boleh ditolak ketika workspace sudah archived"
    );
    assert.ok(
      !deleteBlock.includes("assertCanMutateWorkspace("),
      "deleteWorkspaceAction tidak boleh ditolak ketika workspace sudah archived"
    );
    assert.ok(
      src.includes("archivedAt: null"),
      "createWorkspaceAction harus menghitung kuota ruang aktif saja (archivedAt: null)"
    );
  });

  test("5. MobileBottomNav konsisten 5 tab tetap menuju /app/workspaces & CourseCardGrid mendukung arsip matkul reguler", () => {
    const mobileNav = readRepoFile("src/components/layout/MobileBottomNav.tsx");
    assert.ok(mobileNav.includes('href: "/app/workspaces"'));
    assert.ok(mobileNav.includes('label: "Ruang"'));
    assert.ok(
      !mobileNav.includes("const wsBase ="),
      "MobileBottomNav tidak boleh mengubah target tombol secara diam-diam saat masuk ruang"
    );

    const courseGrid = readRepoFile("src/components/courses/CourseCardGrid.tsx");
    assert.ok(courseGrid.includes("archivedRegularCourses"));
    assert.ok(courseGrid.includes("archivedRegularByTerm"));
    assert.ok(courseGrid.includes("Arsipkan {labels.courseLabel}"));
    assert.ok(courseGrid.includes("isWorkspaceArchived"));
  });

  test("6. Custom enabledModules menimpa preset default dan mendukung modul routines", () => {
    assert.strictEqual(workspaceHasModule(WorkspaceType.DORM, "routines"), true);
    assert.strictEqual(workspaceHasModule(WorkspaceType.COMMUNITY, "routines"), true);
    assert.strictEqual(workspaceHasModule(WorkspaceType.CLASS, "routines"), false);

    assert.deepStrictEqual(normalizeEnabledModules(["invalid", "tasks", "tasks", "routines"]), [
      "tasks",
      "routines",
    ]);
    assert.strictEqual(normalizeEnabledModules([]), null);
    assert.deepStrictEqual(
      resolveWorkspaceModules(WorkspaceType.CLASS, ["materials", "routines"]),
      ["materials", "routines"]
    );

    const customClassNav = getWorkspaceNavItems({
      slug: "if-2b",
      type: WorkspaceType.CLASS,
      role: WorkspaceRole.MEMBER,
      enabledModules: ["materials", "routines"],
    });
    assert.deepStrictEqual(
      customClassNav.map((i) => i.key),
      ["home", "materials", "routines"]
    );

    const customCommunityNav = getWorkspaceNavItems({
      slug: "klub-baca",
      type: WorkspaceType.COMMUNITY,
      role: WorkspaceRole.ADMIN,
      enabledModules: ["announcements", "knowledge"],
    });
    assert.deepStrictEqual(
      customCommunityNav.map((i) => i.key),
      ["home", "announcements", "knowledge", "settings"]
    );
  });

  test("7. CourseDetailTabs mengunci read-only saat arsip & menyediakan Buat Catatan; SharedDocument & Actions lengkap", () => {
    const detailTabs = readRepoFile("src/components/courses/CourseDetailTabs.tsx");
    assert.ok(detailTabs.includes("isWorkspaceArchived"));
    assert.ok(detailTabs.includes("createPersonalNoteFromMaterialAction"));
    assert.ok(detailTabs.includes("Buat Catatan"));

    const sharedDoc = readRepoFile("src/components/knowledge/SharedDocumentViewClient.tsx");
    assert.ok(sharedDoc.includes("importSharedDocumentRecallCardsAction"));
    assert.ok(sharedDoc.includes("Kartu Recall"));

    const wsActions = readRepoFile("src/actions/workspaces.ts");
    assert.ok(wsActions.includes("toggleWorkspaceScheduleSyncAction"));

    const knowledgeActions = readRepoFile("src/actions/knowledge.ts");
    assert.ok(knowledgeActions.includes("createPersonalNoteFromMaterialAction"));
    assert.ok(knowledgeActions.includes("importSharedDocumentRecallCardsAction"));
  });
});
