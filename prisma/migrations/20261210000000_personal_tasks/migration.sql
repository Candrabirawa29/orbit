-- Allow personal standalone tasks without a workspace membership
ALTER TABLE "tasks" ALTER COLUMN "workspaceId" DROP NOT NULL;

-- Index for personal task queries scoped to creator and soft-delete flag
CREATE INDEX IF NOT EXISTS "tasks_createdById_workspaceId_deletedAt_idx"
ON "tasks"("createdById", "workspaceId", "deletedAt");
