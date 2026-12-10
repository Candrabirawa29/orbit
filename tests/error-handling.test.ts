import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  extractSanitizedErrorDetails,
  formatFriendlyServerError,
  isTransientDatabaseError,
  sanitizeClientErrorMessage,
  sanitizeSensitiveText,
} from "../src/lib/error-handling";

const ROOT = process.cwd();

describe("Error Handling, Sanitasi & Audit Error Logging", () => {
  test("sanitizeSensitiveText menyamarkan URL database, Bearer token, dan password", () => {
    const raw =
      "Error connecting to postgresql://postgres:supersecret@db.host:5432/postgres with Bearer abc.def.ghi and password=rahasia";
    const clean = sanitizeSensitiveText(raw);
    assert.ok(!clean.includes("supersecret"));
    assert.ok(!clean.includes("abc.def.ghi"));
    assert.ok(!clean.includes("rahasia"));
    assert.ok(clean.includes("[REDACTED_DB_URL]"));
    assert.ok(clean.includes("Bearer [REDACTED]"));
  });

  test("isTransientDatabaseError mendeteksi error pool & koneksi Prisma/Supabase", () => {
    assert.equal(isTransientDatabaseError({ code: "P2024", message: "Pool" }), true);
    assert.equal(isTransientDatabaseError({ code: "P1001", message: "Unreachable" }), true);
    assert.equal(
      isTransientDatabaseError(
        new Error("Can't reach database server at aws-0-ap-southeast-1.pooler.supabase.com:6543")
      ),
      true
    );
    assert.equal(
      isTransientDatabaseError(new Error("Timed out fetching a new connection from the connection pool")),
      true
    );
    assert.equal(isTransientDatabaseError(new Error("Validasi input gagal")), false);
  });

  test("formatFriendlyServerError dan sanitizeClientErrorMessage mencegah bocornya Minified React error #441 & detail Prisma", () => {
    const dbErr = Object.assign(
      new Error("Invalid `prisma.courseSchedule.findMany()` invocation: Timed out fetching a new connection"),
      { code: "P2024" }
    );
    const serverMsg = formatFriendlyServerError(dbErr);
    assert.ok(serverMsg.includes("database"));
    assert.ok(!serverMsg.includes("prisma."));

    const react441 = new Error(
      "Minified React error #441; visit https://react.dev/errors/441 for the full message"
    );
    const clientMsg = sanitizeClientErrorMessage(react441);
    assert.ok(!clientMsg.includes("#441"));
    assert.ok(!clientMsg.includes("react.dev"));
    assert.ok(clientMsg.includes("server") || clientMsg.includes("halaman"));

    const customMsg = sanitizeClientErrorMessage(new Error("Sesi sudah berakhir."));
    assert.equal(customMsg, "Sesi sudah berakhir.");
  });

  test("extractSanitizedErrorDetails mengambil ringkasan error aman dengan stack pendek", () => {
    const err = Object.assign(new Error("DB timeout postgresql://user:pass@host/db"), {
      code: "P2024",
    });
    const details = extractSanitizedErrorDetails(err);
    assert.equal(details.errorCode, "P2024");
    assert.ok(!details.errorMessage.includes("pass"));
  });

  test("Kontrak Schema, Prisma Singleton, Focus Actions & Admin Audit Log Error terpasang lengkap", () => {
    const schema = fs.readFileSync(path.join(ROOT, "prisma/schema.prisma"), "utf8");
    assert.ok(schema.includes("SYSTEM_ERROR"));

    const prismaLib = fs.readFileSync(path.join(ROOT, "src/lib/prisma.ts"), "utf8");
    assert.ok(!prismaLib.includes('process.env.NODE_ENV !== "production"'));
    assert.ok(prismaLib.includes("globalForPrisma.prisma = prisma"));

    const focusActions = fs.readFileSync(path.join(ROOT, "src/actions/focus.ts"), "utf8");
    assert.ok(focusActions.includes("runSafeFocusMutation"));
    assert.ok(focusActions.includes("logSystemError"));

    const focusCtx = fs.readFileSync(
      path.join(ROOT, "src/components/focus/FocusTimerContext.tsx"),
      "utf8"
    );
    assert.ok(focusCtx.includes("sanitizeClientErrorMessage"));
    assert.ok(focusCtx.includes("reportFocusClientError"));

    const workspaceAuditPage = fs.readFileSync(
      path.join(ROOT, "src/app/w/[slug]/manage/audit/page.tsx"),
      "utf8"
    );
    assert.ok(workspaceAuditPage.includes("ActivityScope.WORKSPACE"));
    assert.ok(workspaceAuditPage.includes("workspaceId: ctx.workspace.id"));

    const systemLogsPage = fs.readFileSync(
      path.join(ROOT, "src/app/admin/system-logs/page.tsx"),
      "utf8"
    );
    assert.ok(systemLogsPage.includes("ActivityScope.SYSTEM"));
    assert.ok(
      systemLogsPage.includes("PlatformRole.SUPERADMIN") ||
        systemLogsPage.includes('requirePlatformPermission("platform.audit.read")')
    );

    const auditClient = fs.readFileSync(
      path.join(ROOT, "src/components/audit/AuditLogClient.tsx"),
      "utf8"
    );
    assert.ok(auditClient.includes("Log Error Sistem"));
    assert.ok(auditClient.includes("SYSTEM_ERROR"));

    assert.ok(
      fs.existsSync(path.join(ROOT, "src/components/audit/GlobalErrorInterceptor.tsx"))
    );
    assert.ok(
      fs.existsSync(path.join(ROOT, "src/app/api/audit/client-error/route.ts"))
    );
  });
});
