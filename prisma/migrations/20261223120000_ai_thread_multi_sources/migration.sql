-- Additive column for multi-source AI Study Coach threads (up to 6 sources per chat)
ALTER TABLE "ai_chat_threads"
  ADD COLUMN IF NOT EXISTS "sourcesJson" JSONB;

-- One-time backfill for existing single-source threads
UPDATE "ai_chat_threads"
SET "sourcesJson" = jsonb_build_array(
  jsonb_build_object('type', 'MATERIAL', 'id', "materialId")
)
WHERE "sourcesJson" IS NULL
  AND "sourceType" = 'MATERIAL'
  AND "materialId" IS NOT NULL;

UPDATE "ai_chat_threads"
SET "sourcesJson" = jsonb_build_array(
  jsonb_build_object('type', 'COURSE', 'id', "courseId")
)
WHERE "sourcesJson" IS NULL
  AND "sourceType" = 'COURSE'
  AND "courseId" IS NOT NULL;

UPDATE "ai_chat_threads"
SET "sourcesJson" = jsonb_build_array(
  jsonb_build_object('type', 'DOCUMENT', 'id', "documentId")
)
WHERE "sourcesJson" IS NULL
  AND "sourceType" = 'DOCUMENT'
  AND "documentId" IS NOT NULL;
