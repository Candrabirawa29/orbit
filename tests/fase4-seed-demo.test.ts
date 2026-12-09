import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { PlatformRole, StudyShareMode, WorkspaceJoinPolicy, WorkspaceRole } from "@prisma/client";
import {
  canRunDemoSeed,
  DEMO_ACCOUNTS,
  DEMO_WORKSPACES,
  deterministicUuid,
  resolveDemoSeedPassword,
  validateDemoDataset,
} from "../prisma/seed-demo";

const ROOT = process.cwd();

describe("Orbit Fase 4.2: Seeder Demo Non-PII & Isolasi Skenario", () => {
  test("1. validateDemoDataset lulus tanpa error dan seluruh akun memakai domain @demo.example", () => {
    const check = validateDemoDataset();
    assert.equal(check.ok, true, `Validasi gagal: ${check.errors.join("; ")}`);
    assert.equal(DEMO_ACCOUNTS.length, 5);

    const emails = DEMO_ACCOUNTS.map((a) => a.email);
    assert.deepEqual(emails, [
      "owner.demo@demo.example",
      "member.demo@demo.example",
      "pj.demo@demo.example",
      "mandiri.demo@demo.example",
      "superadmin.demo@demo.example",
    ]);

    const superadmin = DEMO_ACCOUNTS.find((a) => a.key === "superadmin");
    assert.equal(superadmin?.platformRole, PlatformRole.SUPERADMIN);

    for (const acc of DEMO_ACCOUNTS.filter((a) => a.key !== "superadmin")) {
      assert.equal(acc.platformRole, PlatformRole.USER);
    }
  });

  test("2. Pembagian peran 3 ruang & 0-workspace independence terpenuhi", () => {
    assert.equal(DEMO_WORKSPACES.length, 3);

    const wsA = DEMO_WORKSPACES.find((w) => w.slug === "algoritma-pagi");
    const wsB = DEMO_WORKSPACES.find((w) => w.slug === "riset-pkwn");
    const wsC = DEMO_WORKSPACES.find((w) => w.slug === "asrama-sains");

    assert.ok(wsA && wsB && wsC);
    assert.equal(wsA.isPublic, false);
    assert.equal(wsA.joinPolicy, WorkspaceJoinPolicy.CODE_WITH_APPROVAL);
    assert.equal(wsA.inviteCode, "ALGO2026");

    assert.equal(wsB.isPublic, false);
    assert.equal(wsB.joinPolicy, WorkspaceJoinPolicy.OPEN_CODE);
    assert.equal(wsB.inviteCode, "PKWN2026");

    assert.equal(wsC.isPublic, true);
    assert.equal(wsC.joinPolicy, WorkspaceJoinPolicy.INVITE_ONLY);

    // member.demo hanya di A dengan SHARED, belum di B (uji join PKWN2026), bukan di C (uji IDOR)
    const memberA = wsA.members.find((m) => m.accountKey === "member");
    assert.equal(memberA?.role, WorkspaceRole.MEMBER);
    assert.equal(memberA?.studyShareMode, StudyShareMode.SHARED);
    assert.equal(
      wsB.members.some((m) => m.accountKey === "member"),
      false
    );
    assert.equal(
      wsC.members.some((m) => m.accountKey === "member"),
      false
    );

    // owner.demo sebagai OWNER di A dan MEMBER di B (multi-role RBAC)
    assert.equal(
      wsA.members.find((m) => m.accountKey === "owner")?.role,
      WorkspaceRole.OWNER
    );
    assert.equal(
      wsB.members.find((m) => m.accountKey === "owner")?.role,
      WorkspaceRole.MEMBER
    );

    // pj.demo sebagai PJ di A dan OWNER di C
    assert.equal(
      wsA.members.find((m) => m.accountKey === "pj")?.role,
      WorkspaceRole.PJ
    );
    assert.equal(
      wsC.members.find((m) => m.accountKey === "pj")?.role,
      WorkspaceRole.OWNER
    );

    // mandiri.demo & superadmin.demo wajib punya 0 workspace membership
    for (const key of ["mandiri", "superadmin"] as const) {
      const count = DEMO_WORKSPACES.reduce(
        (acc, ws) => acc + ws.members.filter((m) => m.accountKey === key).length,
        0
      );
      assert.equal(count, 0, `${key} wajib memiliki 0 keanggotaan ruang`);
    }
  });

  test("3. Guard produksi & password dinamis tanpa hardcoded password statis", () => {
    assert.equal(canRunDemoSeed({ NODE_ENV: "production" }).allowed, false);
    assert.equal(
      canRunDemoSeed({ NODE_ENV: "production", ALLOW_DEMO_SEED: "true" }).allowed,
      true
    );
    assert.equal(canRunDemoSeed({ NODE_ENV: "development" }).allowed, true);

    assert.throws(
      () => resolveDemoSeedPassword({ DEMO_SEED_PASSWORD: "short" }),
      /minimal 8/
    );

    const fromEnv = resolveDemoSeedPassword({ DEMO_SEED_PASSWORD: "CustomDemoValue#2026" });
    assert.equal(fromEnv.source, "env");
    assert.equal(fromEnv.password, "CustomDemoValue#2026");

    const gen1 = resolveDemoSeedPassword({});
    const gen2 = resolveDemoSeedPassword({});
    assert.equal(gen1.source, "generated");
    assert.ok(gen1.password.length >= 16);
    assert.notEqual(gen1.password, gen2.password);
  });

  test("4. deterministicUuid stabil dan script seed-demo bebas dari pola terlarang serta terdaftar di package.json", () => {
    const id1 = deterministicUuid("workspace:algoritma-pagi");
    const id2 = deterministicUuid("workspace:algoritma-pagi");
    const id3 = deterministicUuid("workspace:riset-pkwn");
    assert.equal(id1, id2);
    assert.notEqual(id1, id3);
    assert.match(id1, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/);

    const seedSource = fs.readFileSync(path.join(ROOT, "prisma/seed-demo.ts"), "utf8").toLowerCase();
    const bannedFragments = [
      "1" + "-b",
      "pwu" + "injkt",
      "uin" + "sgd",
      "damar" + "raditya",
      "pac" + "ar",
      "imperson" + "ate",
    ];
    for (const frag of bannedFragments) {
      assert.equal(seedSource.includes(frag), false, `Terdeteksi fragmen terlarang: ${frag}`);
    }

    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8")) as {
      scripts?: Record<string, string>;
    };
    assert.equal(pkg.scripts?.["db:seed-demo"], "tsx prisma/seed-demo.ts");
  });
});
