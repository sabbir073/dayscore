-- AlterTable
ALTER TABLE "ChildProfile" ADD COLUMN     "birthDate" DATE,
ADD COLUMN     "gestationWeeks" INTEGER,
ADD COLUMN     "sex" TEXT;

-- CreateTable
CREATE TABLE "GrowthStandard" (
    "id" TEXT NOT NULL,
    "indicator" TEXT NOT NULL,
    "sex" TEXT NOT NULL,
    "x" DOUBLE PRECISION NOT NULL,
    "l" DOUBLE PRECISION NOT NULL,
    "m" DOUBLE PRECISION NOT NULL,
    "s" DOUBLE PRECISION NOT NULL,
    "source" TEXT NOT NULL,
    "version" TEXT NOT NULL,

    CONSTRAINT "GrowthStandard_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GrowthReading" (
    "id" TEXT NOT NULL,
    "childId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "dataEnc" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GrowthReading_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GrowthAlertRule" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "indicators" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "params" JSONB NOT NULL DEFAULT '{}',
    "message" JSONB NOT NULL,
    "status" "ContentStatus" NOT NULL DEFAULT 'REVIEW',
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "GrowthAlertRule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VaccineScheduleItem" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" JSONB NOT NULL,
    "dose" INTEGER NOT NULL DEFAULT 1,
    "ageDays" INTEGER NOT NULL DEFAULT 0,
    "windowDays" INTEGER NOT NULL DEFAULT 28,
    "optional" BOOLEAN NOT NULL DEFAULT false,
    "campaignDate" DATE,
    "campaignFrom" INTEGER,
    "campaignTo" INTEGER,
    "sexOnly" TEXT,
    "notes" JSONB NOT NULL DEFAULT '{}',
    "sourceUrl" TEXT NOT NULL DEFAULT '',
    "status" "ContentStatus" NOT NULL DEFAULT 'REVIEW',
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "VaccineScheduleItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChildVaccine" (
    "id" TEXT NOT NULL,
    "childId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "givenOn" DATE NOT NULL,
    "placeEnc" TEXT,
    "photoKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChildVaccine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MilestoneItem" (
    "id" TEXT NOT NULL,
    "band" INTEGER NOT NULL,
    "domain" TEXT NOT NULL,
    "text" JSONB NOT NULL,
    "status" "ContentStatus" NOT NULL DEFAULT 'REVIEW',
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "MilestoneItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChildMilestone" (
    "childId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "doneAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChildMilestone_pkey" PRIMARY KEY ("childId","itemId")
);

-- CreateTable
CREATE TABLE "ChildActivityIdea" (
    "id" TEXT NOT NULL,
    "band" INTEGER NOT NULL,
    "text" JSONB NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "ChildActivityIdea_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "GrowthStandard_indicator_sex_x_key" ON "GrowthStandard"("indicator", "sex", "x");

-- CreateIndex
CREATE INDEX "GrowthReading_childId_date_idx" ON "GrowthReading"("childId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "ChildVaccine_childId_itemId_key" ON "ChildVaccine"("childId", "itemId");
