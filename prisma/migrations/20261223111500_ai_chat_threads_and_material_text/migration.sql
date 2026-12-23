-- Additive columns for caching extracted study material text
ALTER TABLE "materials"
  ADD COLUMN IF NOT EXISTS "extractedText" TEXT,
  ADD COLUMN IF NOT EXISTS "extractedAt" TIMESTAMP(3);

-- Multi-thread AI Study Coach conversations (General or grounded to Material/Course/Document)
CREATE TABLE IF NOT EXISTS "ai_chat_threads" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "title" TEXT NOT NULL DEFAULT 'Obrolan Baru',
  "sourceType" TEXT NOT NULL DEFAULT 'GENERAL',
  "courseId" TEXT,
  "materialId" TEXT,
  "documentId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "ai_chat_threads_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "ai_chat_threads_userId_updatedAt_idx" ON "ai_chat_threads"("userId", "updatedAt");
CREATE INDEX IF NOT EXISTS "ai_chat_threads_userId_materialId_idx" ON "ai_chat_threads"("userId", "materialId");
CREATE INDEX IF NOT EXISTS "ai_chat_threads_userId_courseId_idx" ON "ai_chat_threads"("userId", "courseId");
CREATE INDEX IF NOT EXISTS "ai_chat_threads_userId_documentId_idx" ON "ai_chat_threads"("userId", "documentId");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ai_chat_threads_userId_fkey'
  ) THEN
    ALTER TABLE "ai_chat_threads"
      ADD CONSTRAINT "ai_chat_threads_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ai_chat_threads_courseId_fkey'
  ) THEN
    ALTER TABLE "ai_chat_threads"
      ADD CONSTRAINT "ai_chat_threads_courseId_fkey"
      FOREIGN KEY ("courseId") REFERENCES "courses"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ai_chat_threads_materialId_fkey'
  ) THEN
    ALTER TABLE "ai_chat_threads"
      ADD CONSTRAINT "ai_chat_threads_materialId_fkey"
      FOREIGN KEY ("materialId") REFERENCES "materials"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ai_chat_threads_documentId_fkey'
  ) THEN
    ALTER TABLE "ai_chat_threads"
      ADD CONSTRAINT "ai_chat_threads_documentId_fkey"
      FOREIGN KEY ("documentId") REFERENCES "study_documents"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

-- Mandatory Row Level Security (no permissive USING (true) policy)
ALTER TABLE "ai_chat_threads" ENABLE ROW LEVEL SECURITY;

-- Attach threadId column to ai_chat_messages
ALTER TABLE "ai_chat_messages"
  ADD COLUMN IF NOT EXISTS "threadId" TEXT;

CREATE INDEX IF NOT EXISTS "ai_chat_messages_threadId_createdAt_idx" ON "ai_chat_messages"("threadId", "createdAt");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ai_chat_messages_threadId_fkey'
  ) THEN
    ALTER TABLE "ai_chat_messages"
      ADD CONSTRAINT "ai_chat_messages_threadId_fkey"
      FOREIGN KEY ("threadId") REFERENCES "ai_chat_threads"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- Safe one-time backfill: group each user's legacy unthreaded messages into one "Obrolan Umum" thread
DO $$
DECLARE
  rec RECORD;
  new_thread_id TEXT;
BEGIN
  FOR rec IN
    SELECT
      "userId",
      MIN("createdAt") AS first_msg_at,
      MAX("createdAt") AS last_msg_at
    FROM "ai_chat_messages"
    WHERE "threadId" IS NULL
    GROUP BY "userId"
  LOOP
    new_thread_id := gen_random_uuid()::text;
    INSERT INTO "ai_chat_threads" ("id", "userId", "title", "sourceType", "createdAt", "updatedAt")
    VALUES (new_thread_id, rec."userId", 'Obrolan Umum', 'GENERAL', rec.first_msg_at, rec.last_msg_at);

    UPDATE "ai_chat_messages"
    SET "threadId" = new_thread_id
    WHERE "userId" = rec."userId" AND "threadId" IS NULL;
  END LOOP;
END $$;
