-- AlterTable
ALTER TABLE "Profile" ADD COLUMN     "breakfastTime" TEXT,
ADD COLUMN     "dinnerTime" TEXT,
ADD COLUMN     "lunchTime" TEXT;

-- AlterTable
ALTER TABLE "TaskTemplate" ADD COLUMN     "anchor" TEXT,
ADD COLUMN     "offsetMin" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "UserTask" ADD COLUMN     "anchor" TEXT,
ADD COLUMN     "offsetMin" INTEGER NOT NULL DEFAULT 0;

