import { describe, test } from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import { MaterialProvider, MaterialType, WorkspaceType } from "@prisma/client";
import {
  buildMaterialsSwitcherWorkspaces,
  filterHubCourses,
  filterHubPersonalMaterials,
  filterHubSchedules,
  paginateItems,
  type HubCourseItem,
  type HubPersonalMaterialItem,
  type HubScheduleItem,
} from "../src/lib/courses/materials-hub-logic";

function readRepoFile(relPath: string): string {
  return fs.readFileSync(path.join(process.cwd(), relPath), "utf8");
}

const sampleCourses: HubCourseItem[] = [
  {
    id: "c-1b-eldas",
    name: "Elektronika Dasar",
    code: "B-503",
    description: null,
    lecturer: "Dosen A",
    termLabel: "Semester 1",
    kind: "REGULAR",
    scope: "WORKSPACE",
    archivedAt: null,
    workspaceId: "ws-1b",
    workspaceSlug: "1-b",
    workspaceName: "1-B",
    workspaceArchived: false,
    materialCount: 3,
    taskCount: 2,
  },
  {
    id: "c-grp-proj",
    name: "Praktik Op-Amp",
    code: null,
    description: "Kelompok praktikum",
    lecturer: null,
    termLabel: null,
    kind: "REGULAR",
    scope: "WORKSPACE",
    archivedAt: null,
    workspaceId: "ws-grp",
    workspaceSlug: "praktik-opamp",
    workspaceName: "Praktik-Eldas",
    workspaceArchived: false,
    materialCount: 1,
    taskCount: 1,
  },
  {
    id: "c-personal-1",
    name: "Riset PKWN",
    code: null,
    description: "Belajar mandiri",
    lecturer: null,
    termLabel: null,
    kind: "EXTRA",
    scope: "PRIVATE",
    archivedAt: null,
    workspaceId: null,
    workspaceSlug: null,
    workspaceName: null,
    workspaceArchived: false,
    materialCount: 2,
    taskCount: 0,
  },
  {
    id: "c-archived",
    name: "Kalkulus Dasar",
    code: "M-101",
    description: null,
    lecturer: null,
    termLabel: "Semester 0",
    kind: "REGULAR",
    scope: "WORKSPACE",
    archivedAt: "2026-06-01T00:00:00.000Z",
    workspaceId: "ws-old",
    workspaceSlug: "2-a",
    workspaceName: "2 A",
    workspaceArchived: true,
    materialCount: 4,
    taskCount: 0,
  },
];

const sampleSchedules: HubScheduleItem[] = [
  {
    id: "s-1",
    courseId: "c-1b-eldas",
    dayOfWeek: 1,
    startMinute: 480,
    endMinute: 580,
    room: "A-412",
    workspaceId: "ws-1b",
    workspaceSlug: "1-b",
    workspaceName: "1-B",
    course: { id: "c-1b-eldas", name: "Elektronika Dasar", code: "B-503", lecturer: "Dosen A" },
  },
  {
    id: "s-2",
    courseId: "c-dorm-1",
    dayOfWeek: 3,
    startMinute: 1140,
    endMinute: 1200,
    room: "Aula",
    workspaceId: "ws-dorm",
    workspaceSlug: "asrama",
    workspaceName: "Asrama Sains",
    course: { id: "c-dorm-1", name: "Kajian Adab", code: null, lecturer: null },
  },
];

const sampleMaterials: HubPersonalMaterialItem[] = [
  {
    id: "m-1",
    title: "Ringkasan Dioda",
    description: "Bab 2",
    materialType: MaterialType.PDF,
    provider: MaterialProvider.CLOUDINARY,
    fileUrl: "https://res.cloudinary.com/demo/diode.pdf",
    fileName: "diode.pdf",
    fileSize: 102400,
    externalUrl: null,
    createdAt: "2026-12-20T00:00:00.000Z",
    courseId: "c-1b-eldas",
    courseName: "Elektronika Dasar",
    courseCode: "B-503",
    courseWorkspaceId: "ws-1b",
  },
  {
    id: "m-2",
    title: "Draft Jurnal FSRS",
    description: "Referensi utama",
    materialType: MaterialType.LINK,
    provider: MaterialProvider.EXTERNAL,
    fileUrl: null,
    fileName: null,
    fileSize: null,
    externalUrl: "https://example.com/fsrs",
    createdAt: "2026-12-21T00:00:00.000Z",
    courseId: "c-personal-1",
    courseName: "Riset PKWN",
    courseCode: null,
    courseWorkspaceId: null,
  },
];

describe("Unified Personal & Cross-Workspace Jadwal & Materi Hub", () => {
  test("1. buildMaterialsSwitcherWorkspaces memisahkan ruang aktif/arsip & mendeteksi modul jadwal", () => {
    const res = buildMaterialsSwitcherWorkspaces([
      { id: "ws-1b", slug: "1-b", name: "1-B", type: WorkspaceType.CLASS },
      { id: "ws-grp", slug: "grp", name: "Kelompok", type: WorkspaceType.STUDY_GROUP },
      {
        id: "ws-old",
        slug: "2-a",
        name: "2 A",
        type: WorkspaceType.CLASS,
        archivedAt: "2026-07-01T00:00:00.000Z",
      },
      {
        id: "ws-mem-arch",
        slug: "old",
        name: "Arsip Pribadi",
        type: WorkspaceType.CLASS,
        archivedByMemberAt: "2026-08-01T00:00:00.000Z",
      },
    ]);

    assert.deepStrictEqual(
      res.active.map((w) => w.id),
      ["ws-1b", "ws-grp"]
    );
    assert.strictEqual(res.active[0].hasSchedule, true);
    assert.strictEqual(res.active[1].hasSchedule, false);
    assert.deepStrictEqual(
      res.archived.map((w) => w.id),
      ["ws-old", "ws-mem-arch"]
    );
  });

  test("2. filterHubSchedules menyaring jadwal sesuai scope ruang/pribadi/arsip", () => {
    assert.strictEqual(filterHubSchedules(sampleSchedules, "all").length, 2);
    assert.strictEqual(filterHubSchedules(sampleSchedules, "personal").length, 0);
    assert.strictEqual(filterHubSchedules(sampleSchedules, "archived").length, 0);
    assert.deepStrictEqual(
      filterHubSchedules(sampleSchedules, "ws-1b").map((s) => s.id),
      ["s-1"]
    );
  });

  test("3. filterHubCourses menyaring aktif, pribadi, spesifik ruang, arsip, dan kata kunci", () => {
    assert.strictEqual(filterHubCourses(sampleCourses, "all").length, 3);
    assert.deepStrictEqual(
      filterHubCourses(sampleCourses, "personal").map((c) => c.id),
      ["c-personal-1"]
    );
    assert.deepStrictEqual(
      filterHubCourses(sampleCourses, "ws-1b").map((c) => c.id),
      ["c-1b-eldas"]
    );
    assert.deepStrictEqual(
      filterHubCourses(sampleCourses, "archived").map((c) => c.id),
      ["c-archived"]
    );
    assert.deepStrictEqual(
      filterHubCourses(sampleCourses, "all", "op-amp").map((c) => c.id),
      ["c-grp-proj"]
    );
  });

  test("4. filterHubPersonalMaterials menyaring berdasarkan scope, topik, dan query", () => {
    assert.strictEqual(filterHubPersonalMaterials(sampleMaterials, "all").length, 2);
    assert.strictEqual(filterHubPersonalMaterials(sampleMaterials, "archived").length, 0);
    assert.deepStrictEqual(
      filterHubPersonalMaterials(sampleMaterials, "ws-1b").map((m) => m.id),
      ["m-1"]
    );
    assert.deepStrictEqual(
      filterHubPersonalMaterials(sampleMaterials, "personal", "c-personal-1").map((m) => m.id),
      ["m-2"]
    );
    assert.deepStrictEqual(
      filterHubPersonalMaterials(sampleMaterials, "all", null, "dioda").map((m) => m.id),
      ["m-1"]
    );
  });

  test("5. paginateItems melakukan slicing dan clamping halaman dengan aman", () => {
    const items = Array.from({ length: 25 }, (_, i) => i + 1);
    const p1 = paginateItems(items, 1, 10);
    assert.strictEqual(p1.totalPages, 3);
    assert.strictEqual(p1.items.length, 10);
    assert.strictEqual(p1.items[0], 1);

    const pClamped = paginateItems(items, 99, 10);
    assert.strictEqual(pClamped.page, 3);
    assert.deepStrictEqual(pClamped.items, [21, 22, 23, 24, 25]);
  });

  test("6. Kontrak integrasi Sidebar, /app/materials (0-workspace safe), dan switcher di /w/[slug]/materials", () => {
    const sidebar = readRepoFile("src/components/layout/Sidebar.tsx");
    assert.ok(sidebar.includes('"/app/materials"'), "Sidebar pribadi wajib memuat link /app/materials");

    const personalPage = readRepoFile("src/app/app/materials/page.tsx");
    assert.ok(personalPage.includes("requireUser()"), "/app/materials wajib memakai requireUser()");
    assert.ok(
      !personalPage.includes("requireWorkspaceContext"),
      "/app/materials tidak boleh wajib terikat 1 ruang agar aman untuk user 0 ruang"
    );

    const workspacePage = readRepoFile("src/app/w/[slug]/materials/page.tsx");
    assert.ok(
      workspacePage.includes("WorkspaceMaterialsScopeBar"),
      "/w/[slug]/materials wajib merender WorkspaceMaterialsScopeBar"
    );

    const hubClient = readRepoFile("src/components/courses/PersonalMaterialsHubClient.tsx");
    assert.ok(
      hubClient.includes("PaginationBar"),
      "PersonalMaterialsHubClient wajib merender PaginationBar"
    );
  });
});
