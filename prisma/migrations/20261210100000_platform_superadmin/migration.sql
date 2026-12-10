-- Expand PlatformRole for granular staff control
ALTER TYPE "PlatformRole" ADD VALUE IF NOT EXISTS 'CONTENT_EDITOR';
ALTER TYPE "PlatformRole" ADD VALUE IF NOT EXISTS 'PLATFORM_ADMIN';

-- 1. Immutable Platform Audit Log
CREATE TABLE IF NOT EXISTS "platform_audit_logs" (
  "id" TEXT NOT NULL,
  "actorId" TEXT,
  "action" TEXT NOT NULL,
  "targetType" TEXT NOT NULL,
  "targetId" TEXT,
  "reason" TEXT,
  "beforeSnapshot" JSONB,
  "afterSnapshot" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "platform_audit_logs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "platform_audit_logs_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "platform_audit_logs_actorId_idx" ON "platform_audit_logs"("actorId");
CREATE INDEX IF NOT EXISTS "platform_audit_logs_action_idx" ON "platform_audit_logs"("action");
CREATE INDEX IF NOT EXISTS "platform_audit_logs_targetType_targetId_idx" ON "platform_audit_logs"("targetType", "targetId");
CREATE INDEX IF NOT EXISTS "platform_audit_logs_createdAt_idx" ON "platform_audit_logs"("createdAt");

-- 2. Centralized Platform Settings
CREATE TABLE IF NOT EXISTS "platform_settings" (
  "key" TEXT NOT NULL,
  "value" JSONB NOT NULL,
  "category" TEXT NOT NULL DEFAULT 'GENERAL',
  "updatedById" TEXT,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "platform_settings_pkey" PRIMARY KEY ("key"),
  CONSTRAINT "platform_settings_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "platform_settings_category_idx" ON "platform_settings"("category");

-- 3. Feature Flags & Workspace Entitlement Overrides
CREATE TABLE IF NOT EXISTS "feature_flags" (
  "key" TEXT NOT NULL,
  "enabled" BOOLEAN NOT NULL DEFAULT true,
  "scope" TEXT NOT NULL DEFAULT 'ALL',
  "description" TEXT,
  "updatedById" TEXT,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "feature_flags_pkey" PRIMARY KEY ("key"),
  CONSTRAINT "feature_flags_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "workspace_feature_overrides" (
  "id" TEXT NOT NULL,
  "workspaceId" TEXT NOT NULL,
  "featureKey" TEXT NOT NULL,
  "enabled" BOOLEAN NOT NULL DEFAULT true,
  "limitOverride" JSONB,
  "updatedById" TEXT,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "workspace_feature_overrides_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "workspace_feature_overrides_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "workspace_feature_overrides_featureKey_fkey" FOREIGN KEY ("featureKey") REFERENCES "feature_flags"("key") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "workspace_feature_overrides_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "workspace_feature_overrides_workspaceId_featureKey_key" ON "workspace_feature_overrides"("workspaceId", "featureKey");
CREATE INDEX IF NOT EXISTS "workspace_feature_overrides_workspaceId_idx" ON "workspace_feature_overrides"("workspaceId");
CREATE INDEX IF NOT EXISTS "workspace_feature_overrides_featureKey_idx" ON "workspace_feature_overrides"("featureKey");

-- 4. Visual Theme Customization
CREATE TABLE IF NOT EXISTS "site_theme_configs" (
  "key" TEXT NOT NULL DEFAULT 'default',
  "draftTokens" JSONB NOT NULL,
  "publishedTokens" JSONB NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 1,
  "updatedById" TEXT,
  "publishedById" TEXT,
  "publishedAt" TIMESTAMP(3),
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "site_theme_configs_pkey" PRIMARY KEY ("key"),
  CONSTRAINT "site_theme_configs_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "site_theme_configs_publishedById_fkey" FOREIGN KEY ("publishedById") REFERENCES "profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- 5. Navigation Builder Config
CREATE TABLE IF NOT EXISTS "site_navigation_configs" (
  "slot" TEXT NOT NULL,
  "draftItems" JSONB NOT NULL,
  "publishedItems" JSONB NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 1,
  "updatedById" TEXT,
  "publishedById" TEXT,
  "publishedAt" TIMESTAMP(3),
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "site_navigation_configs_pkey" PRIMARY KEY ("slot"),
  CONSTRAINT "site_navigation_configs_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "site_navigation_configs_publishedById_fkey" FOREIGN KEY ("publishedById") REFERENCES "profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- 6. Block-Based Site Pages & Revisions
CREATE TABLE IF NOT EXISTS "site_pages" (
  "id" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "isSystemPage" BOOLEAN NOT NULL DEFAULT false,
  "publishedRevisionId" TEXT,
  "draftRevisionId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "site_pages_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "site_pages_slug_key" ON "site_pages"("slug");
CREATE INDEX IF NOT EXISTS "site_pages_slug_idx" ON "site_pages"("slug");

CREATE TABLE IF NOT EXISTS "site_page_revisions" (
  "id" TEXT NOT NULL,
  "pageId" TEXT NOT NULL,
  "version" INTEGER NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'DRAFT',
  "blocks" JSONB NOT NULL,
  "seoMeta" JSONB,
  "note" TEXT,
  "createdById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "site_page_revisions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "site_page_revisions_pageId_fkey" FOREIGN KEY ("pageId") REFERENCES "site_pages"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "site_page_revisions_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "site_page_revisions_pageId_version_key" ON "site_page_revisions"("pageId", "version");
CREATE INDEX IF NOT EXISTS "site_page_revisions_pageId_createdAt_idx" ON "site_page_revisions"("pageId", "createdAt");

-- 7. Isolated Platform CMS Documents & Revisions (strictly separate from private StudyDocument)
CREATE TABLE IF NOT EXISTS "site_cms_documents" (
  "id" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "category" TEXT NOT NULL DEFAULT 'INFO',
  "seoDescription" TEXT,
  "publishedRevisionId" TEXT,
  "draftRevisionId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "site_cms_documents_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "site_cms_documents_slug_key" ON "site_cms_documents"("slug");
CREATE INDEX IF NOT EXISTS "site_cms_documents_category_idx" ON "site_cms_documents"("category");

CREATE TABLE IF NOT EXISTS "site_cms_revisions" (
  "id" TEXT NOT NULL,
  "documentId" TEXT NOT NULL,
  "version" INTEGER NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'DRAFT',
  "content" JSONB NOT NULL,
  "plainText" TEXT NOT NULL DEFAULT '',
  "note" TEXT,
  "createdById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "site_cms_revisions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "site_cms_revisions_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "site_cms_documents"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "site_cms_revisions_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "site_cms_revisions_documentId_version_key" ON "site_cms_revisions"("documentId", "version");
CREATE INDEX IF NOT EXISTS "site_cms_revisions_documentId_createdAt_idx" ON "site_cms_revisions"("documentId", "createdAt");

-- Enforce strict default-deny RLS on 100% of new public tables (no permissive USING(true) policies)
ALTER TABLE "platform_audit_logs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "platform_settings" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "feature_flags" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "workspace_feature_overrides" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "site_theme_configs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "site_navigation_configs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "site_pages" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "site_page_revisions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "site_cms_documents" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "site_cms_revisions" ENABLE ROW LEVEL SECURITY;
