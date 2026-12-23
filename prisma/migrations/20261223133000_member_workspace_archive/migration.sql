-- Per-member workspace archive (lets any member move old classes to their personal Archive without affecting others)
ALTER TABLE "workspace_members"
  ADD COLUMN IF NOT EXISTS "archivedByMemberAt" TIMESTAMP(3);
