-- Lower default thresholds to match the AI prompt's own escalation rules.
-- The reply-generation prompt escalates when confidence < 0.6, so the processor
-- threshold of 0.8 was blocking valid AI-approved replies.

ALTER TABLE "Settings" ALTER COLUMN "intentConfidenceThreshold" SET DEFAULT 0.6;
ALTER TABLE "Settings" ALTER COLUMN "replyConfidenceThreshold" SET DEFAULT 0.65;

-- Update the singleton row only if it still has the old over-strict defaults
-- (i.e. the user never customised them).
UPDATE "Settings" SET "intentConfidenceThreshold" = 0.6
  WHERE id = 'singleton' AND "intentConfidenceThreshold" = 0.7;

UPDATE "Settings" SET "replyConfidenceThreshold" = 0.65
  WHERE id = 'singleton' AND "replyConfidenceThreshold" = 0.8;
