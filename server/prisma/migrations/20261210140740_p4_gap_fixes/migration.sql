-- AlterEnum
ALTER TYPE "Role" ADD VALUE 'QA_TESTER';

-- AlterTable
ALTER TABLE "PoseAnimation" ADD COLUMN     "linkCheckedAt" TIMESTAMP(3),
ADD COLUMN     "linkEnd" INTEGER,
ADD COLUMN     "linkLicense" TEXT,
ADD COLUMN     "linkOk" BOOLEAN,
ADD COLUMN     "linkSource" TEXT,
ADD COLUMN     "linkStart" INTEGER,
ADD COLUMN     "linkUrl" TEXT,
ADD COLUMN     "preferred" TEXT;

-- AlterTable
ALTER TABLE "ShareCard" ADD COLUMN     "variant" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "TaskTemplate" ADD COLUMN     "why" JSONB;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "exampleAnonUntil" TIMESTAMP(3),
ADD COLUMN     "exampleDismissals" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "prayerAlerts" JSONB NOT NULL DEFAULT '{}',
ADD COLUMN     "qaDayOffset" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "shareFaith" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "Hadith" (
    "id" TEXT NOT NULL,
    "collection" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "arabic" TEXT,
    "text" JSONB NOT NULL,
    "narrator" JSONB,
    "grade" TEXT NOT NULL DEFAULT 'SAHIH',
    "topic" TEXT NOT NULL DEFAULT 'GENERAL',
    "status" "ContentStatus" NOT NULL DEFAULT 'PUBLISHED',
    "reviewedAt" TIMESTAMP(3),
    "reviewedBy" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "Hadith_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QaMark" (
    "reqId" TEXT NOT NULL,
    "mark" TEXT,
    "comment" TEXT,
    "byId" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "QaMark_pkey" PRIMARY KEY ("reqId")
);

-- CreateTable
CREATE TABLE "QaRun" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "userId" TEXT,
    "byId" TEXT,
    "input" JSONB NOT NULL DEFAULT '{}',
    "timeline" JSONB NOT NULL DEFAULT '[]',
    "ok" BOOLEAN NOT NULL DEFAULT true,
    "reqIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QaRun_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "QaRun_at_idx" ON "QaRun"("at");
