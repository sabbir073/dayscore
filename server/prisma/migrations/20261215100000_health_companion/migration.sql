-- AlterTable
ALTER TABLE "HealthProfile" ADD COLUMN     "doctorAllows" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "doctorDietEnc" TEXT;

-- AlterTable
ALTER TABLE "Meal" ADD COLUMN     "hungry" BOOLEAN,
ADD COLUMN     "portion" DOUBLE PRECISION NOT NULL DEFAULT 1;

-- CreateTable
CREATE TABLE "CareGuide" (
    "id" TEXT NOT NULL,
    "title" JSONB NOT NULL,
    "icon" TEXT NOT NULL DEFAULT 'thermometer',
    "order" INTEGER NOT NULL DEFAULT 0,
    "hospital" JSONB NOT NULL DEFAULT '[]',
    "homeCare" JSONB NOT NULL DEFAULT '[]',
    "food" JSONB NOT NULL DEFAULT '[]',
    "doctorWhen" JSONB NOT NULL DEFAULT '[]',
    "doctorAfterDays" INTEGER NOT NULL DEFAULT 3,
    "watchDays" INTEGER NOT NULL DEFAULT 0,
    "softDishes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "sources" JSONB NOT NULL DEFAULT '[]',
    "status" "ContentStatus" NOT NULL DEFAULT 'PUBLISHED',
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CareGuide_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SickEpisode" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "feel" TEXT NOT NULL,
    "since" DATE NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" TIMESTAMP(3),
    "checkins" JSONB NOT NULL DEFAULT '[]',

    CONSTRAINT "SickEpisode_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GymProgram" (
    "userId" TEXT NOT NULL,
    "place" TEXT NOT NULL DEFAULT 'HOME',
    "days" INTEGER NOT NULL DEFAULT 3,
    "weekdays" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
    "time" TEXT,
    "travelMin" INTEGER NOT NULL DEFAULT 30,
    "experience" TEXT NOT NULL DEFAULT 'NEW',
    "goal" TEXT NOT NULL DEFAULT 'FITNESS',
    "equipment" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "split" TEXT NOT NULL DEFAULT 'FULL',
    "plan" JSONB NOT NULL DEFAULT '[]',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GymProgram_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "GymSession" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "dayKey" TEXT NOT NULL,
    "title" JSONB NOT NULL,
    "items" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),
    "summary" JSONB,

    CONSTRAINT "GymSession_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SickEpisode_userId_endedAt_idx" ON "SickEpisode"("userId", "endedAt");

-- CreateIndex
CREATE UNIQUE INDEX "GymSession_userId_date_key" ON "GymSession"("userId", "date");

ALTER TABLE "Meal" ADD COLUMN "sides" JSONB NOT NULL DEFAULT '[]';
