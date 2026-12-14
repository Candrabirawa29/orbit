import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { evaluatePlatformMfaEnforcement } from "../src/lib/platform/auth";
import { sanitizeClientStack, sanitizeClientUrl } from "../src/lib/error-handling";
import { evaluateCohortPrivacyPolicy } from "../src/lib/analytics/admin-study-queries";
import {
  BREATHING_PRESETS,
  BREATHING_PRESET_MAP,
  BREATHING_SAFETY_NOTICE,
} from "../src/lib/focus/breathing-logic";
import { isTaskAccessibleForBreakdown } from "../src/lib/analytics/study-queries";
import manifest from "../src/app/manifest";
import { STARTER_ROUTINE_TEMPLATES } from "../src/lib/routines/starter-templates";

describe("Fase 0 Hardening & Quick Wins", () => {
  test("1. evaluatePlatformMfaEnforcement memblokir TOTP terverifikasi pada sesi aal1", () => {
    const blocked = evaluatePlatformMfaEnforcement({
      mfa: { currentLevel: "aal1", nextLevel: "aal2", hasTotpFactor: true },
      enforceStrict: false,
      demoOverride: false,
    });
    assert.equal(blocked.allowed, false);

    const allowedAal2 = evaluatePlatformMfaEnforcement({
      mfa: { currentLevel: "aal2", nextLevel: "aal2", hasTotpFactor: true },
      enforceStrict: true,
      demoOverride: false,
    });
    assert.equal(allowedAal2.allowed, true);

    const strictBlocked = evaluatePlatformMfaEnforcement({
      mfa: { currentLevel: "aal1", nextLevel: null, hasTotpFactor: false },
      enforceStrict: true,
      demoOverride: false,
    });
    assert.equal(strictBlocked.allowed, false);

    const demoAllowed = evaluatePlatformMfaEnforcement({
      mfa: { currentLevel: "aal1", nextLevel: "aal2", hasTotpFactor: true },
      enforceStrict: true,
      demoOverride: true,
    });
    assert.equal(demoAllowed.allowed, true);
  });

  test("2. sanitizeClientUrl & sanitizeClientStack menghapus query token dan kredensial", () => {
    assert.equal(
      sanitizeClientUrl("https://orbit.app/auth/callback?token=secret123#frag"),
      "/auth/callback"
    );
    assert.equal(sanitizeClientUrl("/app/tasks?code=abc"), "/app/tasks");
    assert.equal(sanitizeClientUrl("   "), null);

    const stack = sanitizeClientStack(
      "Error: fail\n  at fn (token=supersecret)\n  at Bearer eyJhbGciOiJIUzI1NiJ9"
    );
    assert.ok(stack);
    assert.ok(!stack.includes("supersecret"));
    assert.ok(!stack.includes("eyJhbGciOiJIUzI1NiJ9"));
  });

  test("3. evaluateCohortPrivacyPolicy menegakkan ambang k-anonymity n >= 15", () => {
    const smallProd = evaluateCohortPrivacyPolicy({
      sharedMembersCount: 14,
      minCohortSize: 15,
      demoOverride: false,
    });
    assert.equal(smallProd.isCohortSufficient, false);
    assert.equal(smallProd.canDisplayCohortAggregates, false);
    assert.equal(smallProd.isDemoRelaxed, false);

    const validProd = evaluateCohortPrivacyPolicy({
      sharedMembersCount: 15,
      minCohortSize: 15,
      demoOverride: false,
    });
    assert.equal(validProd.isCohortSufficient, true);
    assert.equal(validProd.canDisplayCohortAggregates, true);
    assert.equal(validProd.isDemoRelaxed, false);

    const smallDemo = evaluateCohortPrivacyPolicy({
      sharedMembersCount: 3,
      minCohortSize: 15,
      demoOverride: true,
    });
    assert.equal(smallDemo.isCohortSufficient, false);
    assert.equal(smallDemo.canDisplayCohortAggregates, true);
    assert.equal(smallDemo.isDemoRelaxed, true);
  });

  test("4. Breathing presets menempatkan Cyclic Sighing & Slow 6 BPM tanpa tahan napas + safety notice", () => {
    assert.equal(BREATHING_PRESETS[0].key, "CYCLIC_SIGHING");
    assert.equal(BREATHING_PRESET_MAP.CYCLIC_SIGHING.holdInSec, 0);
    assert.equal(BREATHING_PRESET_MAP.CYCLIC_SIGHING.holdOutSec, 0);
    assert.equal(BREATHING_PRESET_MAP.SLOW_6BPM.holdInSec, 0);
    assert.equal(BREATHING_PRESET_MAP.SLOW_6BPM.holdOutSec, 0);
    assert.match(BREATHING_SAFETY_NOTICE, /non-medis/i);
  });

  test("5. isTaskAccessibleForBreakdown menyertakan tugas pribadi workspaceId=null dengan 0 workspace", () => {
    assert.equal(
      isTaskAccessibleForBreakdown({ workspaceId: null, createdById: "u1" }, "u1", []),
      true
    );
    assert.equal(
      isTaskAccessibleForBreakdown({ workspaceId: null, createdById: "u2" }, "u1", []),
      false
    );
    assert.equal(
      isTaskAccessibleForBreakdown({ workspaceId: "ws1", createdById: "u2" }, "u1", ["ws1"]),
      true
    );
    assert.equal(
      isTaskAccessibleForBreakdown({ workspaceId: "ws2", createdById: "u2" }, "u1", ["ws1"]),
      false
    );
  });

  test("6. PWA manifest start_url mengarah ke /app dan starter-perfect-man bertahap (<= 3 kebiasaan)", () => {
    const m = manifest();
    assert.equal(m.start_url, "/app");

    const starter = STARTER_ROUTINE_TEMPLATES.find((t) => t.slug === "starter-perfect-man");
    assert.ok(starter);
    assert.ok(starter.items.length <= 3);
    assert.ok(starter.durationDays <= 14);
  });
});
