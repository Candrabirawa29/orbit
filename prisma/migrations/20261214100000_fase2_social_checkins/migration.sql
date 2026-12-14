-- Fase 2: Structured Social Opt-In Weekly Goal Check-In (SC-03 / SC-05)

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'GoalCheckInStatus') THEN
    CREATE TYPE "GoalCheckInStatus" AS ENUM ('PLANNED', 'IN_PROGRESS', 'COMPLETED');
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS "workspace_goal_checkins" (
  "id" TEXT NOT NULL,
  "workspaceId" TEXT NOT NULL,
  "profileId" TEXT NOT NULL,
  "weekStartKey" TEXT NOT NULL,
  "goalText" TEXT NOT NULL,
  "status" "GoalCheckInStatus" NOT NULL DEFAULT 'PLANNED',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "workspace_goal_checkins_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "workspace_goal_checkins_workspaceId_fkey"
    FOREIGN KEY ("workspaceId") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "workspace_goal_checkins_profileId_fkey"
    FOREIGN KEY ("profileId") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "workspace_goal_checkins_workspaceId_profileId_weekStartKey_key"
  ON "workspace_goal_checkins"("workspaceId", "profileId", "weekStartKey");
CREATE INDEX IF NOT EXISTS "workspace_goal_checkins_workspaceId_weekStartKey_idx"
  ON "workspace_goal_checkins"("workspaceId", "weekStartKey");
CREATE INDEX IF NOT EXISTS "workspace_goal_checkins_profileId_idx"
  ON "workspace_goal_checkins"("profileId");

-- Enforce strict default-deny RLS on new public table (zero permissive policies)
ALTER TABLE "workspace_goal_checkins" ENABLE ROW LEVEL SECURITY;
