import { test, describe } from "node:test";
import assert from "node:assert";
import { visibleCoursesWhere, visibleCoursesSql } from "../src/lib/courses/course-filter";
import { Prisma } from "@prisma/client";
import {
  canManageCourse,
  canArchiveCourse,
  canUploadMaterial,
  canManageTopic,
} from "../src/lib/auth/rbac";
import { CurrentUserSession, WorkspaceContext } from "../src/lib/auth/session";

describe("Fitur Belajar Tambahan (Mata Kuliah Tambahan / Mandiri)", () => {
  const wsSnapshot = {
    id: "ws_1b",
    name: "Kelas 1-B",
    slug: "kelas-1b",
    type: "CLASS" as const,
    isPublic: false,
    joinPolicy: "INVITE_ONLY" as const,
    archivedAt: null,
  };

  const sessionUserA: CurrentUserSession = {
    user: { id: "user_a", email: "usera@example.com" },
    profile: {
      id: "user_a",
      name: "Mahasiswa A",
      email: "usera@example.com",
      avatarUrl: null,
      platformRole: "USER",
      mustChangePassword: false,
      isActive: true,
      activatedAt: new Date(),
    },
    workspaces: [
      {
        id: "ws_1b",
        name: "Kelas 1-B",
        slug: "kelas-1b",
        type: "CLASS",
        isPublic: false,
        role: "MEMBER",
        studyShareMode: "HIDDEN",
      },
    ],
  };

  const sessionUserB: CurrentUserSession = {
    user: { id: "user_b", email: "userb@example.com" },
    profile: {
      id: "user_b",
      name: "Mahasiswa B",
      email: "userb@example.com",
      avatarUrl: null,
      platformRole: "USER",
      mustChangePassword: false,
      isActive: true,
      activatedAt: new Date(),
    },
    workspaces: [
      {
        id: "ws_1b",
        name: "Kelas 1-B",
        slug: "kelas-1b",
        type: "CLASS",
        isPublic: false,
        role: "MEMBER",
        studyShareMode: "HIDDEN",
      },
    ],
  };

  const sessionAdmin: CurrentUserSession = {
    user: { id: "admin_1", email: "admin@example.com" },
    profile: {
      id: "admin_1",
      name: "Admin Kelas",
      email: "admin@example.com",
      avatarUrl: null,
      platformRole: "USER",
      mustChangePassword: false,
      isActive: true,
      activatedAt: new Date(),
    },
    workspaces: [
      {
        id: "ws_1b",
        name: "Kelas 1-B",
        slug: "kelas-1b",
        type: "CLASS",
        isPublic: false,
        role: "ADMIN",
        studyShareMode: "HIDDEN",
      },
    ],
  };

  const ctxUserA: WorkspaceContext = {
    user: sessionUserA.user!,
    profile: sessionUserA.profile!,
    workspace: wsSnapshot,
    membership: {
      id: "mem_a",
      workspaceId: "ws_1b",
      profileId: "user_a",
      role: "MEMBER",
      studyShareMode: "HIDDEN",
    },
    role: "MEMBER",
    assignedCourseIds: [],
  };

  const ctxUserB: WorkspaceContext = {
    user: sessionUserB.user!,
    profile: sessionUserB.profile!,
    workspace: wsSnapshot,
    membership: {
      id: "mem_b",
      workspaceId: "ws_1b",
      profileId: "user_b",
      role: "MEMBER",
      studyShareMode: "HIDDEN",
    },
    role: "MEMBER",
    assignedCourseIds: [],
  };

  const ctxAdmin: WorkspaceContext = {
    user: sessionAdmin.user!,
    profile: sessionAdmin.profile!,
    workspace: wsSnapshot,
    membership: {
      id: "mem_admin",
      workspaceId: "ws_1b",
      profileId: "admin_1",
      role: "ADMIN",
      studyShareMode: "HIDDEN",
    },
    role: "ADMIN",
    assignedCourseIds: [],
  };

  const regularCourse = {
    id: "course_basis_data",
    workspaceId: "ws_1b",
    name: "Basis Data",
    code: "BD101",
    kind: "REGULAR" as const,
    scope: "WORKSPACE" as const,
    ownerId: null,
    archivedAt: null,
    deletedAt: null,
  };

  const extraPrivateCourseUserA = {
    id: "course_extra_user_a",
    workspaceId: "ws_1b",
    name: "Belajar Rust Mandiri",
    code: null,
    kind: "EXTRA" as const,
    scope: "PRIVATE" as const,
    ownerId: "user_a",
    archivedAt: null,
    deletedAt: null,
  };

  const extraPrivateCourseUserB = {
    id: "course_extra_user_b",
    workspaceId: "ws_1b",
    name: "Persiapan Sertifikasi AWS",
    code: null,
    kind: "EXTRA" as const,
    scope: "PRIVATE" as const,
    ownerId: "user_b",
    archivedAt: null,
    deletedAt: null,
  };

  const archivedExtraCourseUserA = {
    id: "course_extra_archived_a",
    workspaceId: "ws_1b",
    name: "Topik Lama Yang Diarsipkan",
    code: null,
    kind: "EXTRA" as const,
    scope: "PRIVATE" as const,
    ownerId: "user_a",
    archivedAt: new Date("2026-10-15T10:00:00Z"),
    deletedAt: null,
  };

  // Helper evaluator untuk menyimulasikan evaluasi kondisi Prisma Where pada objek Course
  function courseMatchesWhere(
    course: {
      id?: string;
      workspaceId?: string | null;
      kind: string;
      scope: string;
      ownerId: string | null;
      archivedAt: Date | null;
      deletedAt?: Date | null;
    },
    whereInput: Prisma.CourseWhereInput
  ): boolean {
    if (whereInput.AND) {
      const andList = Array.isArray(whereInput.AND) ? whereInput.AND : [whereInput.AND];
      if (!andList.every((cond) => courseMatchesWhere(course, cond as Prisma.CourseWhereInput))) {
        return false;
      }
    }
    if (whereInput.OR) {
      const orList = Array.isArray(whereInput.OR) ? whereInput.OR : [whereInput.OR];
      if (!orList.some((cond) => courseMatchesWhere(course, cond as Prisma.CourseWhereInput))) {
        return false;
      }
    }
    if (typeof whereInput.id === "string" && whereInput.id !== course.id) {
      return false;
    }
    if (whereInput.kind && whereInput.kind !== course.kind) {
      return false;
    }
    if (whereInput.scope && whereInput.scope !== course.scope) {
      return false;
    }
    if (whereInput.workspaceId !== undefined) {
      if (typeof whereInput.workspaceId === "string" && whereInput.workspaceId !== course.workspaceId) {
        return false;
      }
      if (
        whereInput.workspaceId &&
        typeof whereInput.workspaceId === "object" &&
        "in" in whereInput.workspaceId &&
        Array.isArray(whereInput.workspaceId.in)
      ) {
        if (!course.workspaceId || !whereInput.workspaceId.in.includes(course.workspaceId)) {
          return false;
        }
      }
    }
    if (whereInput.ownerId !== undefined && whereInput.ownerId !== course.ownerId) {
      return false;
    }
    if (whereInput.deletedAt === null && course.deletedAt !== null) {
      return false;
    }
    if (whereInput.archivedAt === null && course.archivedAt !== null) {
      return false;
    }
    if (
      whereInput.archivedAt &&
      typeof whereInput.archivedAt === "object" &&
      "not" in whereInput.archivedAt
    ) {
      const notVal = (whereInput.archivedAt as { not?: unknown }).not;
      if (notVal === null && course.archivedAt === null) {
        return false;
      }
    }
    return true;
  }

  describe("1. Centralized Helper visibleCoursesWhere", () => {
    test("User B TIDAK dapat melihat EXTRA PRIVATE milik User A", () => {
      const whereUserB = visibleCoursesWhere(sessionUserB);

      // User B harus melihat mata kuliah reguler
      assert.strictEqual(
        courseMatchesWhere(regularCourse, whereUserB),
        true,
        "User B harus dapat melihat mata kuliah reguler"
      );

      // User B TIDAK boleh melihat EXTRA PRIVATE milik User A
      assert.strictEqual(
        courseMatchesWhere(extraPrivateCourseUserA, whereUserB),
        false,
        "User B TIDAK boleh melihat EXTRA PRIVATE milik User A"
      );

      // User B DAPAT melihat EXTRA PRIVATE miliknya sendiri
      assert.strictEqual(
        courseMatchesWhere(extraPrivateCourseUserB, whereUserB),
        true,
        "User B harus dapat melihat EXTRA PRIVATE miliknya sendiri"
      );
    });

    test("User A dapat melihat EXTRA PRIVATE miliknya sendiri dan mata kuliah reguler", () => {
      const whereUserA = visibleCoursesWhere(sessionUserA);

      assert.strictEqual(
        courseMatchesWhere(regularCourse, whereUserA),
        true,
        "User A harus dapat melihat mata kuliah reguler"
      );
      assert.strictEqual(
        courseMatchesWhere(extraPrivateCourseUserA, whereUserA),
        true,
        "User A harus dapat melihat EXTRA PRIVATE miliknya sendiri"
      );
      assert.strictEqual(
        courseMatchesWhere(extraPrivateCourseUserB, whereUserA),
        false,
        "User A TIDAK boleh melihat EXTRA PRIVATE milik User B"
      );
    });

    test("Secara default kursus yang diarsipkan tidak muncul, kecuali diminta", () => {
      const whereDefault = visibleCoursesWhere(sessionUserA);
      assert.strictEqual(
        courseMatchesWhere(archivedExtraCourseUserA, whereDefault),
        false,
        "Topik yang diarsipkan harus disaring keluar secara default"
      );

      const whereWithArchived = visibleCoursesWhere(sessionUserA, { includeArchived: true });
      assert.strictEqual(
        courseMatchesWhere(archivedExtraCourseUserA, whereWithArchived),
        true,
        "Topik yang diarsipkan harus muncul jika includeArchived = true"
      );

      const whereOnlyArchived = visibleCoursesWhere(sessionUserA, { onlyArchived: true });
      assert.strictEqual(
        courseMatchesWhere(archivedExtraCourseUserA, whereOnlyArchived),
        true,
        "Topik yang diarsipkan harus muncul pada mode onlyArchived"
      );
      assert.strictEqual(
        courseMatchesWhere(extraPrivateCourseUserA, whereOnlyArchived),
        false,
        "Topik aktif tidak boleh muncul pada mode onlyArchived"
      );
    });

    test("Topik EXTRA dengan scope WORKSPACE dapat dilihat rekan ruang, namun jika diarsipkan disembunyikan dari rekan ruang", () => {
      const extraClassCourseUserA = {
        id: "course_extra_shared_a",
        workspaceId: "ws_1b",
        name: "Catatan Riset Terbuka",
        code: null,
        kind: "EXTRA" as const,
        scope: "WORKSPACE" as const,
        ownerId: "user_a",
        archivedAt: null,
        deletedAt: null,
      };

      const archivedSharedCourseUserA = {
        id: "course_extra_archived_shared_a",
        workspaceId: "ws_1b",
        name: "Catatan Riset Lama (Arsip)",
        code: null,
        kind: "EXTRA" as const,
        scope: "WORKSPACE" as const,
        ownerId: "user_a",
        archivedAt: new Date("2026-10-18T10:00:00Z"),
        deletedAt: null,
      };

      // 1. Saat aktif: User B DAPAT melihat topik EXTRA yang di-set WORKSPACE oleh User A
      const whereUserB = visibleCoursesWhere(sessionUserB);
      assert.strictEqual(
        courseMatchesWhere(extraClassCourseUserA, whereUserB),
        true,
        "User B harus dapat melihat EXTRA dengan scope WORKSPACE milik rekan ruang"
      );

      // 2. Saat diarsipkan: Rekan sekelas (User B) TIDAK boleh melihat topik arsip milik User A
      assert.strictEqual(
        courseMatchesWhere(archivedSharedCourseUserA, whereUserB),
        false,
        "User B TIDAK boleh melihat topik arsip rekan sekelas"
      );

      // 3. User B yang meminta onlyArchived TIDAK boleh mendapatkan topik arsip milik User A
      const whereArchivedUserB = visibleCoursesWhere(sessionUserB, { onlyArchived: true });
      assert.strictEqual(
        courseMatchesWhere(archivedSharedCourseUserA, whereArchivedUserB),
        false,
        "User B TIDAK boleh mendapatkan topik arsip milik User A pada query onlyArchived"
      );

      // 4. Namun User A (pemilik) DAPAT melihat topik arsipnya sendiri
      const whereArchivedUserA = visibleCoursesWhere(sessionUserA, { onlyArchived: true });
      assert.strictEqual(
        courseMatchesWhere(archivedSharedCourseUserA, whereArchivedUserA),
        true,
        "User A (pemilik) harus dapat melihat topik arsip miliknya sendiri"
      );
    });

    test("Guest (tanpa login) tidak pernah melihat course private atau workspace internal", () => {
      const whereGuest = visibleCoursesWhere(null);
      assert.strictEqual(
        courseMatchesWhere(regularCourse, whereGuest),
        false,
        "Guest TIDAK boleh melihat course internal ruang"
      );
      assert.strictEqual(
        courseMatchesWhere(extraPrivateCourseUserA, whereGuest),
        false,
        "Guest TIDAK boleh melihat EXTRA PRIVATE User A"
      );
      assert.strictEqual(
        courseMatchesWhere(extraPrivateCourseUserB, whereGuest),
        false,
        "Guest TIDAK boleh melihat EXTRA PRIVATE User B"
      );
    });
  });

  describe("2. Hak Akses Manajemen (canManageCourse, canArchiveCourse)", () => {
    test("EXTRA hanya dapat dikelola (edit) oleh pemiliknya sendiri", () => {
      // Pemilik boleh mengedit
      assert.strictEqual(
        canManageCourse(ctxUserA, extraPrivateCourseUserA),
        true,
        "Pemilik harus boleh mengelola EXTRA miliknya"
      );

      // User lain tidak boleh mengedit
      assert.strictEqual(
        canManageCourse(ctxUserB, extraPrivateCourseUserA),
        false,
        "User B tidak boleh mengelola EXTRA milik User A"
      );

      // Admin tidak mengedit konten topik pribadi orang lain
      assert.strictEqual(
        canManageCourse(ctxAdmin, extraPrivateCourseUserA),
        false,
        "Admin tidak boleh mengedit konten EXTRA pribadi user lain"
      );
    });

    test("Admin dan Pemilik boleh mengarsipkan EXTRA (canArchiveCourse)", () => {
      // Pemilik boleh mengarsipkan
      assert.strictEqual(
        canArchiveCourse(ctxUserA, extraPrivateCourseUserA),
        true,
        "Pemilik harus boleh mengarsipkan EXTRA miliknya"
      );

      // Admin boleh mengarsipkan
      assert.strictEqual(
        canArchiveCourse(ctxAdmin, extraPrivateCourseUserA),
        true,
        "Admin harus berhak mengarsipkan EXTRA milik siapa pun jika diperlukan"
      );

      // User lain tidak boleh mengarsipkan
      assert.strictEqual(
        canArchiveCourse(ctxUserB, extraPrivateCourseUserA),
        false,
        "User B tidak boleh mengarsipkan EXTRA milik User A"
      );
    });

    test("canUploadMaterial & canManageTopic: EXTRA hanya pemilik", () => {
      assert.strictEqual(
        canUploadMaterial(ctxUserA, extraPrivateCourseUserA),
        true,
        "Pemilik boleh menambah materi di EXTRA miliknya"
      );
      assert.strictEqual(
        canUploadMaterial(ctxUserB, extraPrivateCourseUserA),
        false,
        "User B tidak boleh menambah materi di EXTRA milik User A"
      );

      assert.strictEqual(
        canManageTopic(ctxUserA, extraPrivateCourseUserA),
        true,
        "Pemilik boleh mengelola sub-topik di EXTRA miliknya"
      );
      assert.strictEqual(
        canManageTopic(ctxUserB, extraPrivateCourseUserA),
        false,
        "User B tidak boleh mengelola sub-topik di EXTRA milik User A"
      );
    });
  });

  describe("3. Isolasi Jadwal Kuliah & Statistik Kelas (Omit EXTRA)", () => {
    test("Jadwal mingguan dan statistik kelas wajib menyaring kind = REGULAR", () => {
      // Simulasi filter jadwal mingguan
      const courseList = [regularCourse, extraPrivateCourseUserA, extraPrivateCourseUserB];
      const regularScheduleCourses = courseList.filter(
        (c) => c.kind === "REGULAR" && c.archivedAt === null
      );

      assert.strictEqual(regularScheduleCourses.length, 1);
      assert.strictEqual(regularScheduleCourses[0].id, "course_basis_data");
    });

    test("Statistik dan progres tugas kelas hanya mencakup tugas REGULAR / Umum", () => {
      const mockTasks = [
        { id: "task_1", title: "Tugas SQL", courseId: "course_basis_data", course: regularCourse },
        { id: "task_2", title: "Tugas Umum", courseId: null, course: null },
        { id: "task_3", title: "Tugas Ilegal Extra", courseId: "course_extra_user_a", course: extraPrivateCourseUserA },
      ];

      // Filter query tugas resmi
      const officialTasks = mockTasks.filter(
        (t) => !t.courseId || (t.course && t.course.kind === "REGULAR" && t.course.archivedAt === null)
      );

      assert.strictEqual(officialTasks.length, 2);
      assert.ok(!officialTasks.some((t) => t.id === "task_3"), "Tugas EXTRA tidak boleh masuk ke daftar tugas kelas");
    });
  });

  describe("4. SQL Fragment visibleCoursesSql", () => {
    test("Menghasilkan klausa SQL yang menyaring EXTRA PRIVATE milik orang lain", () => {
      const sqlA = visibleCoursesSql("user_a", {
        courseAlias: "c",
        allowedWorkspaceIds: ["ws_1b"],
      });
      const queryStrA = sqlA.text;

      assert.ok(queryStrA.includes("'WORKSPACE'"), "Harus memuat scope WORKSPACE");
      assert.ok(queryStrA.includes("'PRIVATE'"), "Harus memuat scope PRIVATE");
      assert.ok(queryStrA.includes('"ownerId" ='), "Harus memuat pengecekan ownerId");
      assert.ok(queryStrA.includes('"archivedAt" IS NULL'), "Harus memeriksa archivedAt IS NULL");
    });
  });

  describe("5. Pemisahan Analitik: Kuliah vs Mandiri", () => {
    test("Data breakdown per mata kuliah mengidentifikasi Kuliah vs Mandiri dengan tepat", () => {
      const breakdownRows = [
        {
          course_id: "course_basis_data",
          course_name: "Basis Data",
          course_code: "BD101",
          kind: "REGULAR",
          total_minutes: 120,
          session_count: 4,
        },
        {
          course_id: "course_extra_user_a",
          course_name: "Belajar Rust Mandiri",
          course_code: null,
          kind: "EXTRA",
          total_minutes: 60,
          session_count: 2,
        },
        {
          course_id: null,
          course_name: "Umum / Mandiri",
          course_code: null,
          kind: null,
          total_minutes: 30,
          session_count: 1,
        },
      ];

      let kuliahMinutes = 0;
      let mandiriMinutes = 0;

      for (const r of breakdownRows) {
        if (r.kind === "REGULAR") {
          kuliahMinutes += r.total_minutes;
        } else {
          mandiriMinutes += r.total_minutes;
        }
      }

      assert.strictEqual(kuliahMinutes, 120, "Waktu kuliah resmi harus tepat 120 menit");
      assert.strictEqual(mandiriMinutes, 90, "Waktu belajar mandiri harus tepat 90 menit (60m EXTRA + 30m Umum)");
      assert.strictEqual(
        kuliahMinutes + mandiriMinutes,
        210,
        "Total semua waktu fokus tetap dihitung penuh (210 menit) untuk target, streak, dan heatmap"
      );
    });
  });
});
