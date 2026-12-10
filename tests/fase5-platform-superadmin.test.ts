import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { PlatformRole } from "@prisma/client";
import {
  canChangePlatformRole,
  canToggleUserActiveStatus,
  hasPlatformPermission,
  isPlatformStaffRole,
} from "../src/lib/platform/permissions";
import {
  platformQuotaLimitsSchema,
  siteBlockSchema,
  siteNavigationListSchema,
  siteThemeTokensSchema,
  validateSafeProseMirrorTree,
} from "../src/lib/platform/schemas";
import {
  DEFAULT_HOME_BLOCKS,
  DEFAULT_QUOTA_LIMITS,
  DEFAULT_THEME_TOKENS,
} from "../src/lib/platform/defaults";
import { LIMITS } from "../src/lib/limits";

const REPO_ROOT = process.cwd();

test("1. Granular RBAC matrix separates all 5 PlatformRole levels strictly", () => {
  assert.equal(isPlatformStaffRole(PlatformRole.USER), false);
  assert.equal(isPlatformStaffRole(PlatformRole.CONTENT_EDITOR), true);
  assert.equal(isPlatformStaffRole(PlatformRole.MODERATOR), true);
  assert.equal(isPlatformStaffRole(PlatformRole.PLATFORM_ADMIN), true);
  assert.equal(isPlatformStaffRole(PlatformRole.SUPERADMIN), true);

  // USER has zero platform permissions
  assert.equal(hasPlatformPermission(PlatformRole.USER, "platform.overview.read"), false);
  assert.equal(hasPlatformPermission(PlatformRole.USER, "platform.site.edit_draft"), false);

  // CONTENT_EDITOR can only edit drafts & CMS drafts, NEVER publish or manage users
  assert.equal(hasPlatformPermission(PlatformRole.CONTENT_EDITOR, "platform.site.edit_draft"), true);
  assert.equal(hasPlatformPermission(PlatformRole.CONTENT_EDITOR, "platform.cms.edit"), true);
  assert.equal(hasPlatformPermission(PlatformRole.CONTENT_EDITOR, "platform.site.publish"), false);
  assert.equal(hasPlatformPermission(PlatformRole.CONTENT_EDITOR, "platform.cms.publish"), false);
  assert.equal(hasPlatformPermission(PlatformRole.CONTENT_EDITOR, "platform.users.manage"), false);

  // MODERATOR can review reports & moderate workspaces, NEVER edit site or roles
  assert.equal(hasPlatformPermission(PlatformRole.MODERATOR, "platform.reports.review"), true);
  assert.equal(hasPlatformPermission(PlatformRole.MODERATOR, "platform.workspaces.moderate"), true);
  assert.equal(hasPlatformPermission(PlatformRole.MODERATOR, "platform.site.publish"), false);
  assert.equal(hasPlatformPermission(PlatformRole.MODERATOR, "platform.roles.manage"), false);

  // PLATFORM_ADMIN can publish & manage flags, NEVER manage roles or toggle maintenance mode
  assert.equal(hasPlatformPermission(PlatformRole.PLATFORM_ADMIN, "platform.site.publish"), true);
  assert.equal(hasPlatformPermission(PlatformRole.PLATFORM_ADMIN, "platform.flags.write"), true);
  assert.equal(hasPlatformPermission(PlatformRole.PLATFORM_ADMIN, "platform.roles.manage"), false);
  assert.equal(hasPlatformPermission(PlatformRole.PLATFORM_ADMIN, "platform.maintenance.toggle"), false);

  // SUPERADMIN holds full platform privileges
  assert.equal(hasPlatformPermission(PlatformRole.SUPERADMIN, "platform.roles.manage"), true);
  assert.equal(hasPlatformPermission(PlatformRole.SUPERADMIN, "platform.maintenance.toggle"), true);
});

test("2. Anti-self-escalation & sole-superadmin protection guards", () => {
  // Cannot self-change role
  const selfRole = canChangePlatformRole({
    actorId: "u1",
    actorRole: PlatformRole.SUPERADMIN,
    targetUserId: "u1",
    targetCurrentRole: PlatformRole.SUPERADMIN,
    nextRole: PlatformRole.USER,
    activeSuperadminCount: 2,
  });
  assert.equal(selfRole.allowed, false);

  // Cannot demote the last active SUPERADMIN
  const lastSuperadminDemote = canChangePlatformRole({
    actorId: "u2",
    actorRole: PlatformRole.SUPERADMIN,
    targetUserId: "u1",
    targetCurrentRole: PlatformRole.SUPERADMIN,
    nextRole: PlatformRole.PLATFORM_ADMIN,
    activeSuperadminCount: 1,
  });
  assert.equal(lastSuperadminDemote.allowed, false);

  // Non-superadmin cannot change roles at all
  const nonSuper = canChangePlatformRole({
    actorId: "u2",
    actorRole: PlatformRole.PLATFORM_ADMIN,
    targetUserId: "u3",
    targetCurrentRole: PlatformRole.USER,
    nextRole: PlatformRole.MODERATOR,
    activeSuperadminCount: 1,
  });
  assert.equal(nonSuper.allowed, false);

  // PLATFORM_ADMIN cannot suspend another PLATFORM_ADMIN or SUPERADMIN
  const suspendStaff = canToggleUserActiveStatus({
    actorId: "pa1",
    actorRole: PlatformRole.PLATFORM_ADMIN,
    targetUserId: "sa1",
    targetCurrentRole: PlatformRole.SUPERADMIN,
    nextIsActive: false,
    activeSuperadminCount: 2,
  });
  assert.equal(suspendStaff.allowed, false);

  // SUPERADMIN cannot suspend the last remaining SUPERADMIN
  const suspendLastSuper = canToggleUserActiveStatus({
    actorId: "sa2",
    actorRole: PlatformRole.SUPERADMIN,
    targetUserId: "sa1",
    targetCurrentRole: PlatformRole.SUPERADMIN,
    nextIsActive: false,
    activeSuperadminCount: 1,
  });
  assert.equal(suspendLastSuper.allowed, false);
});

test("3. Website Builder schemas reject unsafe URLs, raw schemes, and unknown blocks", () => {
  // Default theme & home blocks must validate cleanly
  assert.equal(siteThemeTokensSchema.safeParse(DEFAULT_THEME_TOKENS).success, true);
  for (const block of DEFAULT_HOME_BLOCKS) {
    assert.equal(siteBlockSchema.safeParse(block).success, true);
  }

  // Reject invalid hex color or javascript:/localhost asset URLs
  assert.equal(
    siteThemeTokensSchema.safeParse({ ...DEFAULT_THEME_TOKENS, primaryHex: "red" }).success,
    false
  );
  assert.equal(
    siteThemeTokensSchema.safeParse({
      ...DEFAULT_THEME_TOKENS,
      logoUrl: "javascript:alert(1)",
    }).success,
    false
  );
  assert.equal(
    siteThemeTokensSchema.safeParse({
      ...DEFAULT_THEME_TOKENS,
      logoUrl: "http://localhost:3000/logo.png",
    }).success,
    false
  );

  // Reject unsafe CTA hrefs and unknown raw HTML block types
  assert.equal(
    siteBlockSchema.safeParse({
      id: "x1",
      type: "raw_html",
      visible: true,
      props: { html: "<script>alert(1)</script>" },
    }).success,
    false
  );

  assert.equal(
    siteBlockSchema.safeParse({
      id: "cta-bad",
      type: "cta",
      visible: true,
      props: {
        title: "Test CTA",
        subtitle: "Unsafe link",
        button: { label: "Click", href: "data:text/html,<script>alert(1)</script>" },
        tone: "default",
      },
    }).success,
    false
  );

  // Navigation rejects protocol-relative //evil.com and private IP URLs
  assert.equal(
    siteNavigationListSchema.safeParse([
      {
        id: "n1",
        label: "Bad",
        href: "//evil.example.com",
        external: true,
        visibility: "ALL",
        order: 1,
      },
    ]).success,
    false
  );
  assert.equal(
    siteNavigationListSchema.safeParse([
      {
        id: "n2",
        label: "Internal Private",
        href: "https://127.0.0.1/admin",
        external: true,
        visibility: "ALL",
        order: 1,
      },
    ]).success,
    false
  );
});

test("4. CMS ProseMirror validator blocks javascript:/data: links and data: images", () => {
  const safeTree = {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [
          {
            type: "text",
            text: "Orbit",
            marks: [{ type: "link", attrs: { href: "https://example.org/research" } }],
          },
        ],
      },
    ],
  };
  assert.equal(validateSafeProseMirrorTree(safeTree).ok, true);

  const unsafeLinkTree = {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [
          {
            type: "text",
            text: "Click",
            marks: [{ type: "link", attrs: { href: "javascript:alert(1)" } }],
          },
        ],
      },
    ],
  };
  assert.equal(validateSafeProseMirrorTree(unsafeLinkTree).ok, false);

  const unsafeImageTree = {
    type: "doc",
    content: [
      {
        type: "image",
        attrs: { src: "data:image/svg+xml,<svg onload=alert(1)>" },
      },
    ],
  };
  assert.equal(validateSafeProseMirrorTree(unsafeImageTree).ok, false);
});

test("5. Platform quota schema enforces hard DB FileBackupBlob safety ceilings", () => {
  assert.equal(platformQuotaLimitsSchema.safeParse(DEFAULT_QUOTA_LIMITS).success, true);

  // Exceeding 1 MB per file MUST fail
  assert.equal(
    platformQuotaLimitsSchema.safeParse({
      ...DEFAULT_QUOTA_LIMITS,
      dbBackupMaxFileBytes: LIMITS.DB_BACKUP_MAX_FILE_BYTES + 1,
    }).success,
    false
  );

  // Exceeding 50 MB global MUST fail
  assert.equal(
    platformQuotaLimitsSchema.safeParse({
      ...DEFAULT_QUOTA_LIMITS,
      dbBackupMaxGlobalBytes: LIMITS.DB_BACKUP_MAX_GLOBAL_BYTES + 1,
    }).success,
    false
  );
});

test("6. SQL migration enables RLS on all 10 new platform tables with zero permissive policies", () => {
  const migrationPath = path.join(
    REPO_ROOT,
    "prisma",
    "migrations",
    "20261210100000_platform_superadmin",
    "migration.sql"
  );
  const sql = fs.readFileSync(migrationPath, "utf8");

  const expectedTables = [
    "platform_audit_logs",
    "platform_settings",
    "feature_flags",
    "workspace_feature_overrides",
    "site_theme_configs",
    "site_navigation_configs",
    "site_pages",
    "site_page_revisions",
    "site_cms_documents",
    "site_cms_revisions",
  ];

  for (const tbl of expectedTables) {
    assert.match(
      sql,
      new RegExp(`ALTER TABLE\\s+(?:"public"\\.)?"${tbl}"\\s+ENABLE ROW LEVEL SECURITY;`, "i"),
      `Missing RLS on table ${tbl}`
    );
  }
  const nonCommentSql = sql
    .split(/\r?\n/)
    .filter((line) => !line.trim().startsWith("--"))
    .join("\n");
  assert.doesNotMatch(
    nonCommentSql,
    /USING\s*\(\s*true\s*\)/i,
    "Permissive USING (true) policy forbidden"
  );
  assert.doesNotMatch(nonCommentSql, /CREATE\s+POLICY/i, "Default-deny RLS must not add permissive policies");
});

test("7. Architecture safety audit: zero account impersonation, zero hardcoded admin emails, zero StudyDocument mixing", () => {
  const filesToAudit = [
    path.join(REPO_ROOT, "src", "actions", "platform-admin.ts"),
    path.join(REPO_ROOT, "src", "lib", "platform", "auth.ts"),
    path.join(REPO_ROOT, "src", "lib", "platform", "permissions.ts"),
    path.join(REPO_ROOT, "src", "app", "admin", "page.tsx"),
    path.join(REPO_ROOT, "src", "app", "admin", "users", "page.tsx"),
    path.join(REPO_ROOT, "src", "app", "admin", "cms", "page.tsx"),
  ];

  for (const filePath of filesToAudit) {
    const content = fs.readFileSync(filePath, "utf8");
    assert.doesNotMatch(
      content,
      /impersonateUser|startImpersonation|asUserId/i,
      `Impersonation code forbidden in ${filePath}`
    );
    assert.doesNotMatch(
      content,
      /gustavpoye@gmail\.com|damarproject10@gmail\.com|damarraditya@gmail\.com/i,
      `Hardcoded email forbidden in ${filePath}`
    );
    assert.doesNotMatch(
      content,
      /prisma\.studyDocument\./,
      `Platform admin/CMS must never query private StudyDocument in ${filePath}`
    );
  }
});
