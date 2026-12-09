import { test, describe } from "node:test";
import assert from "node:assert";
import { strictHttpsUrlSchema } from "../src/lib/validations";
import { LIMITS, isDemoOverrideEmail } from "../src/lib/limits";
import { shouldTriggerAutoMemoryUpdate } from "../src/lib/analytics/ai-memory";

describe("Orbit Fase 0 Security, Limits, & Sanitization", () => {
  test("1. strictHttpsUrlSchema menolak skema berbahaya, http, dan localhost; menerima https publik dan string kosong", () => {
    const invalidInputs = [
      "javascript:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "http://example.com/file.pdf",
      "https://localhost:3000/callback",
      "https://127.0.0.1/secret",
      "https://192.168.1.10/internal",
      "ftp://files.example.com/archive.zip",
    ];

    for (const url of invalidInputs) {
      const result = strictHttpsUrlSchema.safeParse(url);
      assert.strictEqual(result.success, false, `URL harus ditolak: ${url}`);
    }

    assert.strictEqual(strictHttpsUrlSchema.safeParse("https://example.com/file.pdf").success, true);
    assert.strictEqual(strictHttpsUrlSchema.safeParse("").success, true);
  });

  test("2. LIMITS terpusat memakai nilai default Orbit termasuk batas DB backup <= 1 MB", () => {
    assert.strictEqual(LIMITS.DB_BACKUP_MAX_FILE_BYTES, 1_048_576);
    assert.strictEqual(LIMITS.DB_BACKUP_MAX_WORKSPACE_BYTES, 5 * 1024 * 1024);
    assert.strictEqual(LIMITS.DB_BACKUP_MAX_GLOBAL_BYTES, 50 * 1024 * 1024);
    assert.strictEqual(LIMITS.AI_DAILY_LIMIT, 15);
    assert.strictEqual(LIMITS.AI_PER_MINUTE_LIMIT, 5);
    assert.strictEqual(LIMITS.MAX_OWNED_WORKSPACES, 5);
    assert.strictEqual(LIMITS.MAX_MEMBERS_PER_WORKSPACE, 50);
    assert.strictEqual(isDemoOverrideEmail("owner.demo@demo.example"), LIMITS.ENABLE_DEMO_OVERRIDE && LIMITS.DEMO_OVERRIDE_EMAILS.includes("owner.demo@demo.example"));
  });

  test("3. shouldTriggerAutoMemoryUpdate tidak terpicu oleh keyword sensitif (agama/kesehatan mental/kampus lama)", () => {
    const sensitiveLongMessages = [
      "Hari ini aku merasa stres banget dan capek sekali memikirkan banyak hal yang menumpuk di rumah.",
      "Aku lagi di uin bareng keluarga dan habis shalat tahajud serta baca quran bersama di ruang tamu.",
      "Sebagai alumni smk aku kadang merasa cemas ketika membandingkan diriku dengan teman-teman lain.",
    ];

    for (const msg of sensitiveLongMessages) {
      assert.strictEqual(
        shouldTriggerAutoMemoryUpdate(msg, 1),
        false,
        `Keyword sensitif tidak boleh memicu auto-memory: ${msg}`
      );
    }
  });
});
