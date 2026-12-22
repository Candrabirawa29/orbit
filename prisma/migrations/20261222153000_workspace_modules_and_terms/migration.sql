-- Additive columns for per-workspace module toggles, per-member schedule sync, and course academic term labels
ALTER TABLE "workspaces"
  ADD COLUMN IF NOT EXISTS "enabledModules" JSONB;

ALTER TABLE "workspace_members"
  ADD COLUMN IF NOT EXISTS "includeInSchedule" BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE "courses"
  ADD COLUMN IF NOT EXISTS "termLabel" TEXT;
