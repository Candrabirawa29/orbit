import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { TaskPriority, TaskStatus } from "@prisma/client";
import {
  buildVisibleTasksForUserWhere,
  isPersonalTaskOwnedByUser,
  personalTaskInputSchema,
  personalTaskStatusSchema,
} from "../src/lib/tasks/personal-task-logic";

const ROOT = process.cwd();

function readSrc(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

describe("Orbit Tugas Pribadi (0-Workspace Support, Anti-IDOR, & HTTPS URL Validation)", () => {
  test("1. isPersonalTaskOwnedByUser hanya mengizinkan pemilik atas tugas workspaceId=null yang belum terhapus", () => {
    assert.equal(
      isPersonalTaskOwnedByUser(
        { workspaceId: null, createdById: "user-1", deletedAt: null },
        "user-1"
      ),
      true
    );

    // Tolak IDOR lintas user
    assert.equal(
      isPersonalTaskOwnedByUser(
        { workspaceId: null, createdById: "user-1", deletedAt: null },
        "user-2"
      ),
      false
    );

    // Tolak mutasi tugas ruang lewat endpoint pribadi
    assert.equal(
      isPersonalTaskOwnedByUser(
        { workspaceId: "ws-1", createdById: "user-1", deletedAt: null },
        "user-1"
      ),
      false
    );

    // Tolak tugas yang sudah soft-deleted
    assert.equal(
      isPersonalTaskOwnedByUser(
        { workspaceId: null, createdById: "user-1", deletedAt: new Date() },
        "user-1"
      ),
      false
    );
  });

  test("2. buildVisibleTasksForUserWhere bekerja penuh dengan 0 ruang dan menggabungkan tugas ruang bila ada", () => {
    const zeroWsWhere = buildVisibleTasksForUserWhere("user-solo", [], { onlyPending: true });
    const serializedZero = JSON.stringify(zeroWsWhere);
    assert.match(serializedZero, /"workspaceId":null/);
    assert.match(serializedZero, /"createdById":"user-solo"/);
    assert.equal(serializedZero.includes('"in":'), false);

    const withWsWhere = buildVisibleTasksForUserWhere("user-collab", ["ws-a", "ws-b"], {
      onlyPending: true,
    });
    const serializedWithWs = JSON.stringify(withWsWhere);
    assert.match(serializedWithWs, /"workspaceId":null/);
    assert.match(serializedWithWs, /"ws-a"/);
    assert.match(serializedWithWs, /"ws-b"/);
  });

  test("3. Validasi Zod tugas pribadi menegakkan URL HTTPS publik dan menolak skema berbahaya", () => {
    assert.equal(
      personalTaskInputSchema.safeParse({
        title: "Rangkum Jurnal Kognitif",
        priority: TaskPriority.HIGH,
        attachmentUrl: "https://scholar.google.com/paper",
      }).success,
      true
    );

    for (const unsafeUrl of [
      "javascript:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "http://example.com/doc",
      "https://localhost:3000/test",
    ]) {
      assert.equal(
        personalTaskInputSchema.safeParse({
          title: "Uji XSS",
          priority: TaskPriority.MEDIUM,
          attachmentUrl: unsafeUrl,
        }).success,
        false,
        `URL berbahaya harus ditolak: ${unsafeUrl}`
      );
    }

    assert.equal(personalTaskStatusSchema.safeParse({ status: TaskStatus.DONE }).success, true);
  });

  test("4. Wiring tugas pribadi di Schema, Server Actions, /app/tasks, Focus, AI Coach, Export, & Account Deletion", () => {
    const schemaSrc = readSrc("prisma/schema.prisma");
    assert.match(schemaSrc, /workspaceId\s+String\?/);

    const personalActionSrc = readSrc("src/actions/personal-tasks.ts");
    assert.match(personalActionSrc, /requireUser/);
    assert.match(personalActionSrc, /assertCanMutate/);
    assert.match(personalActionSrc, /workspaceId:\s*null/);
    assert.match(personalActionSrc, /isPersonalTaskOwnedByUser/);

    const appTasksPage = readSrc("src/app/app/tasks/page.tsx");
    assert.match(appTasksPage, /PersonalTaskFormDialog/);
    assert.match(appTasksPage, /PersonalTasksBoard/);

    const focusAction = readSrc("src/actions/focus.ts");
    assert.match(focusAction, /workspaceId:\s*null,\s*createdById:\s*userId/);

    const aiCoach = readSrc("src/lib/analytics/ai-coach.ts");
    assert.match(aiCoach, /workspaceId:\s*null,\s*createdById:\s*userId/);

    const accountAction = readSrc("src/actions/account.ts");
    assert.match(accountAction, /tx\.task\.deleteMany/);
  });
});
