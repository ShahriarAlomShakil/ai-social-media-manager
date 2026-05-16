-- AlterTable: add source column to Message to distinguish DM vs COMMENT
ALTER TABLE "Message" ADD COLUMN "source" TEXT NOT NULL DEFAULT 'DM';
