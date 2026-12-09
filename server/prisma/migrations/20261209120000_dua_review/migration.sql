-- Duas get the same "reviewed by" fields as other faith and health content.
ALTER TABLE "Dua" ADD COLUMN "reviewedById" TEXT,
ADD COLUMN "reviewedAt" TIMESTAMP(3);
