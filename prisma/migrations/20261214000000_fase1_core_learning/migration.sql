-- Fase 1: FSRS Spaced Repetition, Flowtime Focus Mode, Solo Material (workspaceId nullable), & Weekly Learning Review

-- 1. Add FLOWTIME to FocusMode enum
ALTER TYPE "FocusMode" ADD VALUE IF NOT EXISTS 'FLOWTIME';

-- 2. Create FsrsCardState enum
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'FsrsCardState') THEN
    CREATE TYPE "FsrsCardState" AS ENUM ('NEW', 'LEARNING', 'REVIEW', 'RELEARNING');
  END IF;
END
$$;

-- 3. Add FSRS scheduling state columns to glossary_terms (preserving legacy box column)
ALTER TABLE "glossary_terms"
  ADD COLUMN IF NOT EXISTS "fsrsStability" DOUBLE PRECISION NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "fsrsDifficulty" DOUBLE PRECISION NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "fsrsElapsedDays" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "fsrsScheduledDays" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "fsrsReps" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "fsrsLapses" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "fsrsState" "FsrsCardState" NOT NULL DEFAULT 'NEW',
  ADD COLUMN IF NOT EXISTS "fsrsLastReviewAt" TIMESTAMP(3);

CREATE INDEX IF NOT EXISTS "glossary_terms_userId_nextReviewAt_idx"
  ON "glossary_terms"("userId", "nextReviewAt");

-- 4. Allow solo personal materials (workspaceId & courseId nullable with ON DELETE SET NULL)
ALTER TABLE "materials" ALTER COLUMN "workspaceId" DROP NOT NULL;
ALTER TABLE "materials" ALTER COLUMN "courseId" DROP NOT NULL;

ALTER TABLE "materials" DROP CONSTRAINT IF EXISTS "materials_workspaceId_fkey";
ALTER TABLE "materials"
  ADD CONSTRAINT "materials_workspaceId_fkey"
  FOREIGN KEY ("workspaceId") REFERENCES "workspaces"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "materials" DROP CONSTRAINT IF EXISTS "materials_courseId_fkey";
ALTER TABLE "materials"
  ADD CONSTRAINT "materials_courseId_fkey"
  FOREIGN KEY ("courseId") REFERENCES "courses"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX IF NOT EXISTS "materials_uploadedById_workspaceId_deletedAt_idx"
  ON "materials"("uploadedById", "workspaceId", "deletedAt");

-- 5. Create weekly_learning_reviews table for unified Weekly Learning Review & Reflection (AN-08 / TP-12)
CREATE TABLE IF NOT EXISTS "weekly_learning_reviews" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "weekStartKey" TEXT NOT NULL,
  "winsText" TEXT NOT NULL,
  "blockersText" TEXT,
  "nextWeekFocus" TEXT,
  "confidenceScore" INTEGER,
  "snapshotJson" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "weekly_learning_reviews_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "weekly_learning_reviews_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "weekly_learning_reviews_userId_weekStartKey_key"
  ON "weekly_learning_reviews"("userId", "weekStartKey");
CREATE INDEX IF NOT EXISTS "weekly_learning_reviews_userId_weekStartKey_idx"
  ON "weekly_learning_reviews"("userId", "weekStartKey");

-- Enforce strict default-deny RLS on every new public table (no permissive policies)
ALTER TABLE "weekly_learning_reviews" ENABLE ROW LEVEL SECURITY;
