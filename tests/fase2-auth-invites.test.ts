import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  canCreateInviteWithRole,
  evaluateCodeJoinPolicy,
  evaluateInviteEligibility,
  generateRawInviteToken,
  generateShortInviteCode,
  hashInviteToken,
  normalizeInviteCode,
  sanitizeRedirectNext,
} from "../src/lib/auth/invite-logic";
import {
  createInviteSchema,
  forgotPasswordSchema,
  joinByCodeSchema,
  registerSchema,
} from "../src/lib/validations";
import { LIMITS } from "../src/lib/limits";

const ROOT = process.cwd();

function readSrc(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

describe("Orbit Fase 2.1: Auth Mandiri, Token Undangan SHA-256, & Kebijakan Gabung Ruang", () => {
  test("1. Token undangan kriptografis >=128-bit & hash SHA-256 deterministik", () => {
    const raw1 = generateRawInviteToken();
    const raw2 = generateRawInviteToken();
    assert.notEqual(raw1, raw2);
    assert.ok(raw1.length >= 24);

    const h1 = hashInviteToken(raw1);
    const h2 = hashInviteToken(`  ${raw1}  `);
    assert.equal(h1, h2);
    assert.equal(h1.length, 64);
    assert.notEqual(h1, raw1);
  });

  test("2. Kode undangan pendek ter-normalisasi & menghindari karakter ambigu", () => {
    const code = generateShortInviteCode();
    assert.equal(code.length, 8);
    assert.equal(/[01ILO]/.test(code), false);
    assert.equal(normalizeInviteCode("  8k4m-9p2x "), "8K4M9P2X");
  });

  test("3. sanitizeRedirectNext menolak open redirect (//evil.com, https://, /\\)", () => {
    assert.equal(sanitizeRedirectNext("/join/abc-123"), "/join/abc-123");
    assert.equal(sanitizeRedirectNext("/app/focus"), "/app/focus");
    assert.equal(sanitizeRedirectNext("//evil.com"), "/app");
    assert.equal(sanitizeRedirectNext("/\\evil.com"), "/app");
    assert.equal(sanitizeRedirectNext("https://evil.com/phish"), "/app");
    assert.equal(sanitizeRedirectNext(null), "/app");
  });

  test("4. canCreateInviteWithRole mematuhi hierarki peran & memblokir invite OWNER", () => {
    assert.equal(canCreateInviteWithRole("OWNER", "OWNER"), false);
    assert.equal(canCreateInviteWithRole("OWNER", "ADMIN"), true);
    assert.equal(canCreateInviteWithRole("OWNER", "PJ"), true);
    assert.equal(canCreateInviteWithRole("OWNER", "MEMBER"), true);

    assert.equal(canCreateInviteWithRole("ADMIN", "ADMIN"), false);
    assert.equal(canCreateInviteWithRole("ADMIN", "PJ"), true);
    assert.equal(canCreateInviteWithRole("ADMIN", "MEMBER"), true);

    assert.equal(canCreateInviteWithRole("PJ", "MEMBER"), false);
    assert.equal(canCreateInviteWithRole("MEMBER", "MEMBER"), false);
  });

  test("5. evaluateInviteEligibility menegakkan kedaluwarsa, pencabutan, maxUses, arsip, & MAX_MEMBERS_PER_WORKSPACE", () => {
    const now = new Date("2026-12-10T10:00:00Z");
    const validWs = { deletedAt: null, archivedAt: null };
    const validInv = {
      expiresAt: new Date("2026-12-17T10:00:00Z"),
      revokedAt: null,
      maxUses: 10,
      useCount: 3,
    };

    assert.equal(
      evaluateInviteEligibility({
        workspace: validWs,
        invite: validInv,
        activeMemberCount: 12,
        now,
      }).ok,
      true
    );

    const expired = evaluateInviteEligibility({
      workspace: validWs,
      invite: { ...validInv, expiresAt: new Date("2026-12-09T10:00:00Z") },
      activeMemberCount: 12,
      now,
    });
    assert.equal(expired.ok, false);
    if (!expired.ok) assert.equal(expired.reason, "EXPIRED");

    const revoked = evaluateInviteEligibility({
      workspace: validWs,
      invite: { ...validInv, revokedAt: new Date("2026-12-09T12:00:00Z") },
      activeMemberCount: 12,
      now,
    });
    assert.equal(revoked.ok, false);
    if (!revoked.ok) assert.equal(revoked.reason, "REVOKED");

    const maxed = evaluateInviteEligibility({
      workspace: validWs,
      invite: { ...validInv, useCount: 10 },
      activeMemberCount: 12,
      now,
    });
    assert.equal(maxed.ok, false);
    if (!maxed.ok) assert.equal(maxed.reason, "MAX_USES");

    const full = evaluateInviteEligibility({
      workspace: validWs,
      invite: validInv,
      activeMemberCount: LIMITS.MAX_MEMBERS_PER_WORKSPACE,
      now,
    });
    assert.equal(full.ok, false);
    if (!full.ok) assert.equal(full.reason, "WORKSPACE_FULL");

    // Anggota eksisting tetap dapat membuka tautan undangan (idempoten) meski ruang penuh
    const alreadyIn = evaluateInviteEligibility({
      workspace: validWs,
      invite: validInv,
      activeMemberCount: LIMITS.MAX_MEMBERS_PER_WORKSPACE,
      alreadyMember: true,
      now,
    });
    assert.equal(alreadyIn.ok, true);
  });

  test("6. evaluateCodeJoinPolicy menolak INVITE_ONLY dan membedakan OPEN_CODE vs CODE_WITH_APPROVAL", () => {
    const blocked = evaluateCodeJoinPolicy("INVITE_ONLY");
    assert.equal(blocked.ok, false);

    const open = evaluateCodeJoinPolicy("OPEN_CODE");
    assert.equal(open.ok, true);
    if (open.ok) assert.equal(open.immediateMember, true);

    const approval = evaluateCodeJoinPolicy("CODE_WITH_APPROVAL");
    assert.equal(approval.ok, true);
    if (approval.ok) assert.equal(approval.immediateMember, false);
  });

  test("7. Validasi Zod registrasi mandiri & anti-enumerasi lupa kata sandi", () => {
    assert.equal(
      registerSchema.safeParse({
        name: "Damar Raditya",
        email: "damar@example.com",
        password: "Password123",
        confirmPassword: "Password123",
      }).success,
      true
    );
    assert.equal(
      registerSchema.safeParse({
        name: "A",
        email: "invalid",
        password: "weak",
        confirmPassword: "mismatch",
      }).success,
      false
    );
    assert.equal(forgotPasswordSchema.safeParse({ email: "user@example.com" }).success, true);
    assert.equal(createInviteSchema.safeParse({ defaultRole: "MEMBER", expiresInDays: 7 }).success, true);
    assert.equal(joinByCodeSchema.safeParse({ code: "8K4M9P2X" }).success, true);

    const authActionSrc = readSrc("src/actions/auth.ts");
    assert.match(authActionSrc, /export async function registerAction/);
    assert.match(authActionSrc, /export async function forgotPasswordAction/);
    assert.match(authActionSrc, /export async function resetPasswordAction/);
    assert.match(authActionSrc, /sanitizeRedirectNext/);

    const inviteActionSrc = readSrc("src/actions/invites.ts");
    assert.match(inviteActionSrc, /studyShareMode:\s*StudyShareMode\.HIDDEN/);
    assert.match(inviteActionSrc, /platformLimits\.maxMembersPerWorkspace/);
  });
});
