"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";
import { PlatformRole, Prisma, ReportStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  canChangePlatformRole,
  canToggleUserActiveStatus,
} from "@/lib/platform/permissions";
import { recordPlatformAudit, requirePlatformPermission } from "@/lib/platform/auth";
import {
  adminReasonSchema,
  cmsDocumentSaveSchema,
  extractPlainTextFromProseMirror,
  PlatformQuotaLimits,
  platformQuotaLimitsSchema,
  SiteBlock,
  SiteNavigationItem,
  siteNavigationListSchema,
  sitePageBlocksSchema,
  SiteThemeTokens,
  siteThemeTokensSchema,
  slugSchema,
  ThemePresetKey,
  validateSafeProseMirrorTree,
} from "@/lib/platform/schemas";
import {
  DEFAULT_FEATURE_FLAGS,
  DEFAULT_FOOTER_NAV,
  DEFAULT_HEADER_NAV,
  DEFAULT_HOME_BLOCKS,
  DEFAULT_QUOTA_LIMITS,
  DEFAULT_THEME_TOKENS,
  THEME_PRESETS,
} from "@/lib/platform/defaults";
import { PLATFORM_CACHE_TAGS } from "@/lib/platform/config-loader";

function expireTag(tag: string) {
  revalidateTag(tag, { expire: 0 });
}

// ==============================================================================
// 1. USER & STAFF ROLE GOVERNANCE
// ==============================================================================

const updateRoleInputSchema = z.object({
  targetUserId: z.string().min(1),
  nextRole: z.nativeEnum(PlatformRole),
  reason: adminReasonSchema,
});

export async function updateUserPlatformRoleAction(input: {
  targetUserId: string;
  nextRole: PlatformRole;
  reason: string;
}) {
  const session = await requirePlatformPermission("platform.roles.manage");
  const parsed = updateRoleInputSchema.parse(input);
  const actorId = session.profile!.id;
  const actorRole = session.profile!.platformRole;

  const [target, activeSuperadminCount] = await Promise.all([
    prisma.profile.findUnique({
      where: { id: parsed.targetUserId },
      select: { id: true, email: true, name: true, platformRole: true, isActive: true, deletedAt: true },
    }),
    prisma.profile.count({
      where: {
        platformRole: PlatformRole.SUPERADMIN,
        isActive: true,
        deletedAt: null,
      },
    }),
  ]);

  if (!target || target.deletedAt) {
    throw new Error("Pengguna target tidak ditemukan atau telah dihapus.");
  }

  const guard = canChangePlatformRole({
    actorId,
    actorRole,
    targetUserId: target.id,
    targetCurrentRole: target.platformRole,
    nextRole: parsed.nextRole,
    activeSuperadminCount,
  });

  if (!guard.allowed) {
    throw new Error(guard.reason || "Perubahan peran ditolak.");
  }

  await prisma.profile.update({
    where: { id: target.id },
    data: { platformRole: parsed.nextRole },
  });

  await recordPlatformAudit({
    actorId,
    action: "PLATFORM_ROLE_UPDATED",
    targetType: "Profile",
    targetId: target.id,
    reason: parsed.reason,
    beforeSnapshot: { platformRole: target.platformRole },
    afterSnapshot: { platformRole: parsed.nextRole },
  });

  revalidatePath("/admin/users");
  revalidatePath("/admin/system-logs");
  return { success: true };
}

const toggleUserStatusSchema = z.object({
  targetUserId: z.string().min(1),
  nextIsActive: z.boolean(),
  reason: adminReasonSchema,
});

export async function toggleUserActiveStatusAction(input: {
  targetUserId: string;
  nextIsActive: boolean;
  reason: string;
}) {
  const session = await requirePlatformPermission("platform.users.manage");
  const parsed = toggleUserStatusSchema.parse(input);
  const actorId = session.profile!.id;
  const actorRole = session.profile!.platformRole;

  const [target, activeSuperadminCount] = await Promise.all([
    prisma.profile.findUnique({
      where: { id: parsed.targetUserId },
      select: { id: true, platformRole: true, isActive: true, deletedAt: true },
    }),
    prisma.profile.count({
      where: {
        platformRole: PlatformRole.SUPERADMIN,
        isActive: true,
        deletedAt: null,
      },
    }),
  ]);

  if (!target || target.deletedAt) {
    throw new Error("Pengguna target tidak ditemukan atau sedang dihapus.");
  }

  const guard = canToggleUserActiveStatus({
    actorId,
    actorRole,
    targetUserId: target.id,
    targetCurrentRole: target.platformRole,
    nextIsActive: parsed.nextIsActive,
    activeSuperadminCount,
  });

  if (!guard.allowed) {
    throw new Error(guard.reason || "Tindakan pada status pengguna ditolak.");
  }

  await prisma.profile.update({
    where: { id: target.id },
    data: { isActive: parsed.nextIsActive },
  });

  await recordPlatformAudit({
    actorId,
    action: parsed.nextIsActive ? "USER_ACTIVATED" : "USER_SUSPENDED",
    targetType: "Profile",
    targetId: target.id,
    reason: parsed.reason,
    beforeSnapshot: { isActive: target.isActive },
    afterSnapshot: { isActive: parsed.nextIsActive },
  });

  revalidatePath("/admin/users");
  revalidatePath("/admin");
  revalidatePath("/admin/system-logs");
  return { success: true };
}

// ==============================================================================
// 2. WORKSPACE GOVERNANCE
// ==============================================================================

const moderateWorkspaceSchema = z.object({
  workspaceId: z.string().min(1),
  action: z.enum(["FORCE_PRIVATE", "ARCHIVE", "RESTORE"]),
  reason: adminReasonSchema,
});

export async function moderateWorkspaceAction(input: {
  workspaceId: string;
  action: "FORCE_PRIVATE" | "ARCHIVE" | "RESTORE";
  reason: string;
}) {
  const session = await requirePlatformPermission("platform.workspaces.moderate");
  const parsed = moderateWorkspaceSchema.parse(input);
  const actorId = session.profile!.id;

  const ws = await prisma.workspace.findFirst({
    where: { id: parsed.workspaceId, deletedAt: null },
    select: { id: true, slug: true, name: true, isPublic: true, archivedAt: true },
  });
  if (!ws) {
    throw new Error("Workspace tidak ditemukan.");
  }

  const before = { isPublic: ws.isPublic, archivedAt: ws.archivedAt?.toISOString() ?? null };
  let updateData: Prisma.WorkspaceUpdateInput;

  if (parsed.action === "FORCE_PRIVATE") {
    updateData = { isPublic: false };
  } else if (parsed.action === "ARCHIVE") {
    updateData = { archivedAt: new Date(), isPublic: false };
  } else {
    updateData = { archivedAt: null };
  }

  const updated = await prisma.workspace.update({
    where: { id: ws.id },
    data: updateData,
    select: { isPublic: true, archivedAt: true },
  });

  await recordPlatformAudit({
    actorId,
    action: `WORKSPACE_${parsed.action}`,
    targetType: "Workspace",
    targetId: ws.id,
    reason: parsed.reason,
    beforeSnapshot: before,
    afterSnapshot: {
      isPublic: updated.isPublic,
      archivedAt: updated.archivedAt?.toISOString() ?? null,
    },
  });

  revalidatePath("/admin/workspaces");
  revalidatePath("/admin");
  revalidatePath(`/w/${ws.slug}`);
  revalidatePath("/admin/system-logs");
  return { success: true };
}

// ==============================================================================
// 3. GLOBAL CONTENT REPORT MODERATION
// ==============================================================================

const reviewReportSchema = z.object({
  reportId: z.string().min(1),
  status: z.enum([ReportStatus.REVIEWED, ReportStatus.RESOLVED, ReportStatus.DISMISSED]),
  resolutionNote: adminReasonSchema,
});

export async function reviewPlatformReportAction(input: {
  reportId: string;
  status: "REVIEWED" | "RESOLVED" | "DISMISSED";
  resolutionNote: string;
}) {
  const session = await requirePlatformPermission("platform.reports.review");
  const parsed = reviewReportSchema.parse(input);
  const actorId = session.profile!.id;

  const existing = await prisma.contentReport.findUnique({
    where: { id: parsed.reportId },
    select: { id: true, status: true, targetType: true, targetId: true, workspaceId: true },
  });
  if (!existing) {
    throw new Error("Laporan konten tidak ditemukan.");
  }

  await prisma.contentReport.update({
    where: { id: existing.id },
    data: {
      status: parsed.status,
      reviewedById: actorId,
      reviewedAt: new Date(),
      resolutionNote: parsed.resolutionNote,
    },
  });

  await recordPlatformAudit({
    actorId,
    action: "PLATFORM_REPORT_REVIEWED",
    targetType: "ContentReport",
    targetId: existing.id,
    reason: parsed.resolutionNote,
    beforeSnapshot: { status: existing.status },
    afterSnapshot: {
      status: parsed.status,
      targetType: existing.targetType,
      targetId: existing.targetId,
    },
  });

  revalidatePath("/admin/reports");
  revalidatePath("/admin");
  revalidatePath("/admin/system-logs");
  return { success: true };
}

// ==============================================================================
// 4. FEATURE FLAGS, QUOTAS & WORKSPACE ENTITLEMENTS
// ==============================================================================

const toggleFlagSchema = z.object({
  key: z.string().trim().min(2).max(64).regex(/^[a-z0-9_]+$/),
  enabled: z.boolean(),
  scope: z.enum(["ALL", "STAFF_ONLY", "ALLOWLIST"]).default("ALL"),
  description: z.string().trim().max(300).optional(),
  reason: adminReasonSchema,
});

export async function toggleFeatureFlagAction(input: {
  key: string;
  enabled: boolean;
  scope?: "ALL" | "STAFF_ONLY" | "ALLOWLIST";
  description?: string;
  reason: string;
}) {
  const permission =
    input.key === "maintenance_mode" ? "platform.maintenance.toggle" : "platform.flags.write";
  const session = await requirePlatformPermission(permission);
  const parsed = toggleFlagSchema.parse(input);
  const actorId = session.profile!.id;

  const existing = await prisma.featureFlag.findUnique({ where: { key: parsed.key } });
  const defaultMeta = DEFAULT_FEATURE_FLAGS.find((f) => f.key === parsed.key);

  const saved = await prisma.featureFlag.upsert({
    where: { key: parsed.key },
    update: {
      enabled: parsed.enabled,
      scope: parsed.scope,
      description: parsed.description ?? existing?.description ?? defaultMeta?.description ?? null,
      updatedById: actorId,
    },
    create: {
      key: parsed.key,
      enabled: parsed.enabled,
      scope: parsed.scope,
      description: parsed.description ?? defaultMeta?.description ?? null,
      updatedById: actorId,
    },
  });

  await recordPlatformAudit({
    actorId,
    action: "FEATURE_FLAG_UPDATED",
    targetType: "FeatureFlag",
    targetId: saved.key,
    reason: parsed.reason,
    beforeSnapshot: existing ? { enabled: existing.enabled, scope: existing.scope } : null,
    afterSnapshot: { enabled: saved.enabled, scope: saved.scope },
  });

  expireTag(PLATFORM_CACHE_TAGS.FLAGS);
  revalidatePath("/admin/features");
  revalidatePath("/");
  revalidatePath("/app");
  return { success: true };
}

export async function updatePlatformQuotaLimitsAction(input: {
  limits: PlatformQuotaLimits;
  reason: string;
}) {
  const session = await requirePlatformPermission("platform.settings.write");
  const parsedReason = adminReasonSchema.parse(input.reason);
  const parsedLimits = platformQuotaLimitsSchema.parse(input.limits);
  const actorId = session.profile!.id;

  const existing = await prisma.platformSetting.findUnique({ where: { key: "quota_limits" } });

  await prisma.platformSetting.upsert({
    where: { key: "quota_limits" },
    update: {
      value: parsedLimits as unknown as Prisma.InputJsonValue,
      category: "QUOTAS",
      updatedById: actorId,
    },
    create: {
      key: "quota_limits",
      value: parsedLimits as unknown as Prisma.InputJsonValue,
      category: "QUOTAS",
      updatedById: actorId,
    },
  });

  await recordPlatformAudit({
    actorId,
    action: "PLATFORM_QUOTAS_UPDATED",
    targetType: "PlatformSetting",
    targetId: "quota_limits",
    reason: parsedReason,
    beforeSnapshot: existing?.value ?? DEFAULT_QUOTA_LIMITS,
    afterSnapshot: parsedLimits,
  });

  expireTag(PLATFORM_CACHE_TAGS.SETTINGS);
  revalidatePath("/admin/features");
  revalidatePath("/admin/system-logs");
  return { success: true };
}

const workspaceOverrideSchema = z.object({
  workspaceId: z.string().min(1),
  featureKey: z.string().trim().min(2).max(64),
  enabled: z.boolean(),
  reason: adminReasonSchema,
});

export async function upsertWorkspaceFeatureOverrideAction(input: {
  workspaceId: string;
  featureKey: string;
  enabled: boolean;
  reason: string;
}) {
  const session = await requirePlatformPermission("platform.flags.write");
  const parsed = workspaceOverrideSchema.parse(input);
  const actorId = session.profile!.id;

  const defaultMeta = DEFAULT_FEATURE_FLAGS.find((f) => f.key === parsed.featureKey);
  await prisma.featureFlag.upsert({
    where: { key: parsed.featureKey },
    update: {},
    create: {
      key: parsed.featureKey,
      enabled: defaultMeta?.defaultEnabled ?? true,
      scope: defaultMeta?.scope ?? "ALL",
      description: defaultMeta?.description ?? null,
      updatedById: actorId,
    },
  });

  const saved = await prisma.workspaceFeatureOverride.upsert({
    where: {
      workspaceId_featureKey: {
        workspaceId: parsed.workspaceId,
        featureKey: parsed.featureKey,
      },
    },
    update: {
      enabled: parsed.enabled,
      updatedById: actorId,
    },
    create: {
      workspaceId: parsed.workspaceId,
      featureKey: parsed.featureKey,
      enabled: parsed.enabled,
      updatedById: actorId,
    },
  });

  await recordPlatformAudit({
    actorId,
    action: "WORKSPACE_FEATURE_OVERRIDE_SAVED",
    targetType: "WorkspaceFeatureOverride",
    targetId: saved.id,
    reason: parsed.reason,
    afterSnapshot: {
      workspaceId: parsed.workspaceId,
      featureKey: parsed.featureKey,
      enabled: parsed.enabled,
    },
  });

  expireTag(PLATFORM_CACHE_TAGS.FLAGS);
  revalidatePath("/admin/features");
  return { success: true };
}

export async function deleteWorkspaceFeatureOverrideAction(overrideId: string, reason: string) {
  const session = await requirePlatformPermission("platform.flags.write");
  const parsedReason = adminReasonSchema.parse(reason);
  const actorId = session.profile!.id;

  const existing = await prisma.workspaceFeatureOverride.findUnique({ where: { id: overrideId } });
  if (!existing) throw new Error("Override workspace tidak ditemukan.");

  await prisma.workspaceFeatureOverride.delete({ where: { id: overrideId } });

  await recordPlatformAudit({
    actorId,
    action: "WORKSPACE_FEATURE_OVERRIDE_DELETED",
    targetType: "WorkspaceFeatureOverride",
    targetId: overrideId,
    reason: parsedReason,
    beforeSnapshot: {
      workspaceId: existing.workspaceId,
      featureKey: existing.featureKey,
      enabled: existing.enabled,
    },
  });

  expireTag(PLATFORM_CACHE_TAGS.FLAGS);
  revalidatePath("/admin/features");
  return { success: true };
}

// ==============================================================================
// 5. VISUAL THEME BUILDER (DRAFT / PRESET / PUBLISH)
// ==============================================================================

export async function saveThemeDraftAction(tokens: SiteThemeTokens) {
  const session = await requirePlatformPermission("platform.site.edit_draft");
  const parsed = siteThemeTokensSchema.parse(tokens);
  const actorId = session.profile!.id;

  await prisma.siteThemeConfig.upsert({
    where: { key: "default" },
    update: {
      draftTokens: parsed as unknown as Prisma.InputJsonValue,
      updatedById: actorId,
    },
    create: {
      key: "default",
      draftTokens: parsed as unknown as Prisma.InputJsonValue,
      publishedTokens: DEFAULT_THEME_TOKENS as unknown as Prisma.InputJsonValue,
      version: 1,
      updatedById: actorId,
    },
  });

  revalidatePath("/admin/builder");
  return { success: true };
}

export async function applyThemePresetAction(presetKey: ThemePresetKey) {
  const session = await requirePlatformPermission("platform.site.edit_draft");
  const preset = THEME_PRESETS[presetKey];
  if (!preset) throw new Error("Preset tema tidak ditemukan.");

  const existing = await prisma.siteThemeConfig.findUnique({ where: { key: "default" } });
  const baseParsed = siteThemeTokensSchema.safeParse(existing?.draftTokens);
  const current = baseParsed.success ? baseParsed.data : DEFAULT_THEME_TOKENS;

  const nextDraft: SiteThemeTokens = {
    ...current,
    ...preset.tokens,
  };

  await prisma.siteThemeConfig.upsert({
    where: { key: "default" },
    update: {
      draftTokens: nextDraft as unknown as Prisma.InputJsonValue,
      updatedById: session.profile!.id,
    },
    create: {
      key: "default",
      draftTokens: nextDraft as unknown as Prisma.InputJsonValue,
      publishedTokens: DEFAULT_THEME_TOKENS as unknown as Prisma.InputJsonValue,
      version: 1,
      updatedById: session.profile!.id,
    },
  });

  revalidatePath("/admin/builder");
  return { success: true, tokens: nextDraft };
}

export async function publishThemeAction(reason: string) {
  const session = await requirePlatformPermission("platform.site.publish");
  const parsedReason = adminReasonSchema.parse(reason);
  const actorId = session.profile!.id;

  const existing = await prisma.siteThemeConfig.findUnique({ where: { key: "default" } });
  const draftParsed = siteThemeTokensSchema.parse(existing?.draftTokens ?? DEFAULT_THEME_TOKENS);

  const saved = await prisma.siteThemeConfig.upsert({
    where: { key: "default" },
    update: {
      publishedTokens: draftParsed as unknown as Prisma.InputJsonValue,
      version: { increment: 1 },
      publishedById: actorId,
      publishedAt: new Date(),
    },
    create: {
      key: "default",
      draftTokens: draftParsed as unknown as Prisma.InputJsonValue,
      publishedTokens: draftParsed as unknown as Prisma.InputJsonValue,
      version: 1,
      updatedById: actorId,
      publishedById: actorId,
      publishedAt: new Date(),
    },
  });

  await recordPlatformAudit({
    actorId,
    action: "SITE_THEME_PUBLISHED",
    targetType: "SiteThemeConfig",
    targetId: "default",
    reason: parsedReason,
    beforeSnapshot: existing?.publishedTokens ?? DEFAULT_THEME_TOKENS,
    afterSnapshot: draftParsed,
  });

  expireTag(PLATFORM_CACHE_TAGS.THEME);
  revalidatePath("/", "layout");
  revalidatePath("/admin/builder");
  return { success: true, version: saved.version };
}

// ==============================================================================
// 6. NAVIGATION BUILDER (HEADER / FOOTER)
// ==============================================================================

export async function saveNavigationDraftAction(
  slot: "HEADER" | "FOOTER",
  items: SiteNavigationItem[]
) {
  const session = await requirePlatformPermission("platform.site.edit_draft");
  const parsedItems = siteNavigationListSchema.parse(items);
  const actorId = session.profile!.id;
  const fallback = slot === "HEADER" ? DEFAULT_HEADER_NAV : DEFAULT_FOOTER_NAV;

  await prisma.siteNavigationConfig.upsert({
    where: { slot },
    update: {
      draftItems: parsedItems as unknown as Prisma.InputJsonValue,
      updatedById: actorId,
    },
    create: {
      slot,
      draftItems: parsedItems as unknown as Prisma.InputJsonValue,
      publishedItems: fallback as unknown as Prisma.InputJsonValue,
      version: 1,
      updatedById: actorId,
    },
  });

  revalidatePath("/admin/builder");
  return { success: true };
}

export async function publishNavigationAction(slot: "HEADER" | "FOOTER", reason: string) {
  const session = await requirePlatformPermission("platform.site.publish");
  const parsedReason = adminReasonSchema.parse(reason);
  const actorId = session.profile!.id;
  const fallback = slot === "HEADER" ? DEFAULT_HEADER_NAV : DEFAULT_FOOTER_NAV;

  const existing = await prisma.siteNavigationConfig.findUnique({ where: { slot } });
  const parsedDraft = siteNavigationListSchema.parse(existing?.draftItems ?? fallback);

  const saved = await prisma.siteNavigationConfig.upsert({
    where: { slot },
    update: {
      publishedItems: parsedDraft as unknown as Prisma.InputJsonValue,
      version: { increment: 1 },
      publishedById: actorId,
      publishedAt: new Date(),
    },
    create: {
      slot,
      draftItems: parsedDraft as unknown as Prisma.InputJsonValue,
      publishedItems: parsedDraft as unknown as Prisma.InputJsonValue,
      version: 1,
      updatedById: actorId,
      publishedById: actorId,
      publishedAt: new Date(),
    },
  });

  await recordPlatformAudit({
    actorId,
    action: "SITE_NAVIGATION_PUBLISHED",
    targetType: "SiteNavigationConfig",
    targetId: slot,
    reason: parsedReason,
    beforeSnapshot: existing?.publishedItems ?? fallback,
    afterSnapshot: parsedDraft,
  });

  expireTag(PLATFORM_CACHE_TAGS.NAV);
  revalidatePath("/", "layout");
  revalidatePath("/admin/builder");
  return { success: true, version: saved.version };
}

// ==============================================================================
// 7. BLOCK-BASED PAGE BUILDER (DRAFT / PUBLISH / REVISION ROLLBACK)
// ==============================================================================

const createPageSchema = z.object({
  slug: slugSchema,
  title: z.string().trim().min(2).max(120),
});

export async function createSitePageAction(input: { slug: string; title: string }) {
  const session = await requirePlatformPermission("platform.site.edit_draft");
  const parsed = createPageSchema.parse(input);
  const actorId = session.profile!.id;

  const existing = await prisma.sitePage.findUnique({ where: { slug: parsed.slug } });
  if (existing) {
    throw new Error(`Halaman dengan slug "${parsed.slug}" sudah ada.`);
  }

  const starterBlocks: SiteBlock[] =
    parsed.slug === "home"
      ? DEFAULT_HOME_BLOCKS
      : [
          {
            id: `hero-${parsed.slug}`,
            type: "hero",
            visible: true,
            props: {
              badge: "Halaman Informasi Orbit",
              title: parsed.title,
              subtitle: "Tambahkan dan susun blok konten tervalidasi melalui Website Builder.",
              primaryCta: { label: "Mulai Belajar", href: "/register" },
              secondaryCta: { label: "Kembali ke Beranda", href: "/" },
              alignment: "center",
            },
          },
        ];

  const created = await prisma.$transaction(async (tx) => {
    const page = await tx.sitePage.create({
      data: {
        slug: parsed.slug,
        title: parsed.title,
        isSystemPage: parsed.slug === "home",
      },
    });
    const rev = await tx.sitePageRevision.create({
      data: {
        pageId: page.id,
        version: 1,
        status: "DRAFT",
        blocks: starterBlocks as unknown as Prisma.InputJsonValue,
        note: "Draft awal",
        createdById: actorId,
      },
    });
    await tx.sitePage.update({
      where: { id: page.id },
      data: { draftRevisionId: rev.id },
    });
    return { page, rev };
  });

  revalidatePath("/admin/builder");
  return { success: true, pageId: created.page.id, slug: created.page.slug };
}

export async function savePageDraftAction(input: {
  slug: string;
  title: string;
  blocks: SiteBlock[];
  note?: string;
}) {
  const session = await requirePlatformPermission("platform.site.edit_draft");
  const cleanSlug = slugSchema.parse(input.slug);
  const cleanTitle = z.string().trim().min(2).max(120).parse(input.title);
  const validatedBlocks = sitePageBlocksSchema.parse(input.blocks);
  const actorId = session.profile!.id;

  const result = await prisma.$transaction(async (tx) => {
    let page = await tx.sitePage.findUnique({ where: { slug: cleanSlug } });
    if (!page) {
      page = await tx.sitePage.create({
        data: {
          slug: cleanSlug,
          title: cleanTitle,
          isSystemPage: cleanSlug === "home",
        },
      });
    } else if (page.title !== cleanTitle) {
      page = await tx.sitePage.update({
        where: { id: page.id },
        data: { title: cleanTitle },
      });
    }

    const latestRev = await tx.sitePageRevision.findFirst({
      where: { pageId: page.id },
      orderBy: { version: "desc" },
      select: { version: true },
    });

    const rev = await tx.sitePageRevision.create({
      data: {
        pageId: page.id,
        version: (latestRev?.version ?? 0) + 1,
        status: "DRAFT",
        blocks: validatedBlocks as unknown as Prisma.InputJsonValue,
        note: input.note?.trim() || "Draft disimpan",
        createdById: actorId,
      },
    });

    await tx.sitePage.update({
      where: { id: page.id },
      data: { draftRevisionId: rev.id },
    });

    return rev;
  });

  revalidatePath("/admin/builder");
  return { success: true, revisionId: result.id, version: result.version };
}

export async function publishPageAction(input: {
  slug: string;
  title: string;
  blocks: SiteBlock[];
  reason: string;
}) {
  const session = await requirePlatformPermission("platform.site.publish");
  const cleanSlug = slugSchema.parse(input.slug);
  const cleanTitle = z.string().trim().min(2).max(120).parse(input.title);
  const validatedBlocks = sitePageBlocksSchema.parse(input.blocks);
  const parsedReason = adminReasonSchema.parse(input.reason);
  const actorId = session.profile!.id;

  const published = await prisma.$transaction(async (tx) => {
    let page = await tx.sitePage.findUnique({ where: { slug: cleanSlug } });
    if (!page) {
      page = await tx.sitePage.create({
        data: {
          slug: cleanSlug,
          title: cleanTitle,
          isSystemPage: cleanSlug === "home",
        },
      });
    }

    const prevRevId = page.publishedRevisionId;
    const latestRev = await tx.sitePageRevision.findFirst({
      where: { pageId: page.id },
      orderBy: { version: "desc" },
      select: { version: true },
    });

    const rev = await tx.sitePageRevision.create({
      data: {
        pageId: page.id,
        version: (latestRev?.version ?? 0) + 1,
        status: "PUBLISHED",
        blocks: validatedBlocks as unknown as Prisma.InputJsonValue,
        note: parsedReason,
        createdById: actorId,
      },
    });

    await tx.sitePage.update({
      where: { id: page.id },
      data: {
        title: cleanTitle,
        draftRevisionId: rev.id,
        publishedRevisionId: rev.id,
      },
    });

    return { page, rev, prevRevId };
  });

  await recordPlatformAudit({
    actorId,
    action: "SITE_PAGE_PUBLISHED",
    targetType: "SitePage",
    targetId: published.page.id,
    reason: parsedReason,
    beforeSnapshot: { publishedRevisionId: published.prevRevId },
    afterSnapshot: {
      slug: cleanSlug,
      publishedRevisionId: published.rev.id,
      version: published.rev.version,
      blockCount: validatedBlocks.length,
    },
  });

  expireTag(PLATFORM_CACHE_TAGS.PAGES);
  revalidatePath("/");
  revalidatePath(`/p/${cleanSlug}`);
  revalidatePath("/admin/builder");
  return { success: true, version: published.rev.version };
}

export async function rollbackPageRevisionAction(input: {
  slug: string;
  revisionId: string;
  reason: string;
}) {
  const session = await requirePlatformPermission("platform.site.publish");
  const cleanSlug = slugSchema.parse(input.slug);
  const parsedReason = adminReasonSchema.parse(input.reason);
  const actorId = session.profile!.id;

  const page = await prisma.sitePage.findUnique({ where: { slug: cleanSlug } });
  if (!page) throw new Error("Halaman tidak ditemukan.");

  const targetRev = await prisma.sitePageRevision.findFirst({
    where: { id: input.revisionId, pageId: page.id },
  });
  if (!targetRev) throw new Error("Revisi halaman tidak ditemukan.");

  const validatedBlocks = sitePageBlocksSchema.parse(targetRev.blocks);

  const prevRevId = page.publishedRevisionId;
  await prisma.sitePage.update({
    where: { id: page.id },
    data: {
      draftRevisionId: targetRev.id,
      publishedRevisionId: targetRev.id,
    },
  });

  await recordPlatformAudit({
    actorId,
    action: "SITE_PAGE_ROLLBACK",
    targetType: "SitePage",
    targetId: page.id,
    reason: parsedReason,
    beforeSnapshot: { publishedRevisionId: prevRevId },
    afterSnapshot: {
      slug: cleanSlug,
      restoredRevisionId: targetRev.id,
      version: targetRev.version,
      blockCount: validatedBlocks.length,
    },
  });

  expireTag(PLATFORM_CACHE_TAGS.PAGES);
  revalidatePath("/");
  revalidatePath(`/p/${cleanSlug}`);
  revalidatePath("/admin/builder");
  return { success: true, version: targetRev.version };
}

// ==============================================================================
// 8. ISOLATED PLATFORM CMS (NO MIXING WITH PRIVATE StudyDocument)
// ==============================================================================

export async function saveCmsDocumentDraftAction(input: {
  slug: string;
  title: string;
  category: "LEGAL" | "RESEARCH" | "GUIDE" | "CHANGELOG" | "INFO";
  seoDescription?: string;
  content: unknown;
  note?: string;
}) {
  const session = await requirePlatformPermission("platform.cms.edit");
  const parsedMeta = cmsDocumentSaveSchema.parse(input);
  const treeCheck = validateSafeProseMirrorTree(input.content);
  if (!treeCheck.ok) {
    throw new Error(treeCheck.error || "Konten CMS tidak valid.");
  }

  const plainText = extractPlainTextFromProseMirror(input.content);
  const actorId = session.profile!.id;

  const saved = await prisma.$transaction(async (tx) => {
    const doc = await tx.siteCmsDocument.upsert({
      where: { slug: parsedMeta.slug },
      update: {
        title: parsedMeta.title,
        category: parsedMeta.category,
        seoDescription: parsedMeta.seoDescription || null,
      },
      create: {
        slug: parsedMeta.slug,
        title: parsedMeta.title,
        category: parsedMeta.category,
        seoDescription: parsedMeta.seoDescription || null,
      },
    });

    const latestRev = await tx.siteCmsRevision.findFirst({
      where: { documentId: doc.id },
      orderBy: { version: "desc" },
      select: { version: true },
    });

    const rev = await tx.siteCmsRevision.create({
      data: {
        documentId: doc.id,
        version: (latestRev?.version ?? 0) + 1,
        status: "DRAFT",
        content: input.content as Prisma.InputJsonValue,
        plainText,
        note: parsedMeta.note || "Draft CMS disimpan",
        createdById: actorId,
      },
    });

    await tx.siteCmsDocument.update({
      where: { id: doc.id },
      data: { draftRevisionId: rev.id },
    });

    return { doc, rev };
  });

  revalidatePath("/admin/cms");
  return { success: true, documentId: saved.doc.id, version: saved.rev.version };
}

export async function publishCmsDocumentAction(input: {
  slug: string;
  title: string;
  category: "LEGAL" | "RESEARCH" | "GUIDE" | "CHANGELOG" | "INFO";
  seoDescription?: string;
  content: unknown;
  reason: string;
}) {
  const session = await requirePlatformPermission("platform.cms.publish");
  const parsedMeta = cmsDocumentSaveSchema.parse(input);
  const parsedReason = adminReasonSchema.parse(input.reason);
  const treeCheck = validateSafeProseMirrorTree(input.content);
  if (!treeCheck.ok) {
    throw new Error(treeCheck.error || "Konten CMS tidak valid.");
  }

  const plainText = extractPlainTextFromProseMirror(input.content);
  const actorId = session.profile!.id;

  const published = await prisma.$transaction(async (tx) => {
    const existing = await tx.siteCmsDocument.findUnique({ where: { slug: parsedMeta.slug } });
    const doc = await tx.siteCmsDocument.upsert({
      where: { slug: parsedMeta.slug },
      update: {
        title: parsedMeta.title,
        category: parsedMeta.category,
        seoDescription: parsedMeta.seoDescription || null,
      },
      create: {
        slug: parsedMeta.slug,
        title: parsedMeta.title,
        category: parsedMeta.category,
        seoDescription: parsedMeta.seoDescription || null,
      },
    });

    const latestRev = await tx.siteCmsRevision.findFirst({
      where: { documentId: doc.id },
      orderBy: { version: "desc" },
      select: { version: true },
    });

    const rev = await tx.siteCmsRevision.create({
      data: {
        documentId: doc.id,
        version: (latestRev?.version ?? 0) + 1,
        status: "PUBLISHED",
        content: input.content as Prisma.InputJsonValue,
        plainText,
        note: parsedReason,
        createdById: actorId,
      },
    });

    await tx.siteCmsDocument.update({
      where: { id: doc.id },
      data: {
        draftRevisionId: rev.id,
        publishedRevisionId: rev.id,
      },
    });

    return { doc, rev, prevRevId: existing?.publishedRevisionId ?? null };
  });

  await recordPlatformAudit({
    actorId,
    action: "SITE_CMS_PUBLISHED",
    targetType: "SiteCmsDocument",
    targetId: published.doc.id,
    reason: parsedReason,
    beforeSnapshot: { publishedRevisionId: published.prevRevId },
    afterSnapshot: {
      slug: parsedMeta.slug,
      publishedRevisionId: published.rev.id,
      version: published.rev.version,
    },
  });

  expireTag(PLATFORM_CACHE_TAGS.CMS);
  revalidatePath(`/p/${parsedMeta.slug}`);
  revalidatePath(`/${parsedMeta.slug}`);
  revalidatePath("/admin/cms");
  return { success: true, version: published.rev.version };
}
