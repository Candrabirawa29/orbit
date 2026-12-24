-- Additive private revocable token for live webcal:// / Google Calendar subscription feeds
ALTER TABLE "study_preferences"
  ADD COLUMN IF NOT EXISTS "calendarFeedToken" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "study_preferences_calendarFeedToken_key"
  ON "study_preferences"("calendarFeedToken");
