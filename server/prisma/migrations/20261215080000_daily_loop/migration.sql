-- AlterEnum
ALTER TYPE "LogStatus" ADD VALUE 'DONE_LATE';

-- AlterTable
ALTER TABLE "TaskLog" ADD COLUMN     "reason" TEXT;

-- CreateTable
CREATE TABLE "TomorrowChange" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "chips" JSONB NOT NULL DEFAULT '[]',
    "text" TEXT,
    "changes" JSONB NOT NULL DEFAULT '[]',
    "acceptedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TomorrowChange_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "TomorrowChange_userId_date_key" ON "TomorrowChange"("userId", "date");

