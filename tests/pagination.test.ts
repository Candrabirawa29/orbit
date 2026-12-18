import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { buildPaginationTokens } from "../src/lib/pagination";

const ROOT = process.cwd();

describe("Pagination Helper & Multi-Page Navigation Wiring", () => {
  test("buildPaginationTokens mengembalikan kosong jika totalPages <= 1", () => {
    assert.deepEqual(buildPaginationTokens(1, 0), []);
    assert.deepEqual(buildPaginationTokens(1, 1), []);
  });

  test("buildPaginationTokens menampilkan semua nomor halaman bila <= 7", () => {
    assert.deepEqual(buildPaginationTokens(3, 5), [1, 2, 3, 4, 5]);
    assert.deepEqual(buildPaginationTokens(4, 7), [1, 2, 3, 4, 5, 6, 7]);
  });

  test("buildPaginationTokens menampilkan elipsis cerdas untuk halaman besar (mis. 100 halaman)", () => {
    assert.deepEqual(buildPaginationTokens(1, 100), [
      1,
      2,
      3,
      4,
      5,
      "ellipsis-right",
      100,
    ]);
    assert.deepEqual(buildPaginationTokens(50, 100), [
      1,
      "ellipsis-left",
      49,
      50,
      51,
      "ellipsis-right",
      100,
    ]);
    assert.deepEqual(buildPaginationTokens(100, 100), [
      1,
      "ellipsis-left",
      96,
      97,
      98,
      99,
      100,
    ]);
  });

  test("Ruang Pengetahuan, Kartu Recall, Riwayat Fokus, Direktori Publik, dan Audit Log memakai PaginationBar", () => {
    const files = [
      "src/components/knowledge/KnowledgeSpaceClient.tsx",
      "src/components/glossary/GlossaryPageClient.tsx",
      "src/components/focus/FocusHistoryTable.tsx",
      "src/components/knowledge/PublicDirectoryClient.tsx",
      "src/components/audit/AuditLogClient.tsx",
    ];
    for (const rel of files) {
      const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
      assert.ok(src.includes("PaginationBar"), `${rel} harus memakai PaginationBar`);
    }
  });
});
