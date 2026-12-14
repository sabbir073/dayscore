-- AlterTable
ALTER TABLE "UserTask" ADD COLUMN     "mode" TEXT NOT NULL DEFAULT 'TAP',
ADD COLUMN     "paused" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "remind" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "target" INTEGER;

-- CreateTable
CREATE TABLE "TaskProgress" (
    "userTaskId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "userId" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "TaskProgress_pkey" PRIMARY KEY ("userTaskId","date")
);

-- CreateIndex
CREATE INDEX "TaskProgress_userId_date_idx" ON "TaskProgress"("userId", "date");

