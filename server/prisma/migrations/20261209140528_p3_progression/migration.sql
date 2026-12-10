-- AlterTable
ALTER TABLE "ActivitySession" ADD COLUMN     "log" JSONB NOT NULL DEFAULT '[]';

-- CreateTable
CREATE TABLE "PoseAnimation" (
    "id" TEXT NOT NULL,
    "itemSlug" TEXT NOT NULL,
    "archetype" TEXT NOT NULL,
    "view" TEXT NOT NULL DEFAULT 'side',
    "repDurationMs" INTEGER NOT NULL DEFAULT 2000,
    "hold" BOOLEAN NOT NULL DEFAULT false,
    "keyframes" JSONB NOT NULL,
    "props" JSONB NOT NULL DEFAULT '[]',
    "character" TEXT NOT NULL DEFAULT 'adult',
    "mediaUrl" TEXT,
    "mediaKind" TEXT,
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PoseAnimation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProgressionChain" (
    "id" TEXT NOT NULL,
    "name" JSONB NOT NULL,
    "family" TEXT NOT NULL,
    "testItem" TEXT NOT NULL,
    "tests" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "ProgressionChain_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChainStep" (
    "id" TEXT NOT NULL,
    "chainId" TEXT NOT NULL,
    "order" INTEGER NOT NULL,
    "itemSlug" TEXT NOT NULL,
    "sets" INTEGER NOT NULL,
    "maxSets" INTEGER NOT NULL,
    "min" INTEGER NOT NULL,
    "max" INTEGER NOT NULL,
    "unit" TEXT NOT NULL DEFAULT 'reps',

    CONSTRAINT "ChainStep_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GoalCeiling" (
    "id" TEXT NOT NULL,
    "goal" TEXT NOT NULL,
    "name" JSONB NOT NULL,
    "ageBands" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "sex" TEXT,
    "conditions" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "ceilings" JSONB NOT NULL,
    "weeklyMinutes" INTEGER NOT NULL DEFAULT 150,
    "strengthDays" INTEGER NOT NULL DEFAULT 2,
    "noMaxTests" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "GoalCeiling_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProgressionTrack" (
    "id" TEXT NOT NULL,
    "name" JSONB NOT NULL,
    "unit" TEXT NOT NULL,
    "grow" JSONB NOT NULL,
    "ceiling" DOUBLE PRECISION NOT NULL,
    "seniorCeiling" DOUBLE PRECISION,
    "startDefault" DOUBLE PRECISION NOT NULL,
    "direction" INTEGER NOT NULL DEFAULT 1,
    "featureKey" TEXT NOT NULL,
    "note" JSONB,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "ProgressionTrack_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserJourney" (
    "userId" TEXT NOT NULL,
    "goal" TEXT NOT NULL DEFAULT 'HEALTHY',
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserJourney_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "UserTrackState" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "trackId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "state" JSONB NOT NULL,
    "lastChange" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "history" JSONB NOT NULL DEFAULT '[]',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserTrackState_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FitnessTest" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "chainId" TEXT NOT NULL,
    "value" INTEGER NOT NULL,
    "date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FitnessTest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PoseAnimation_itemSlug_key" ON "PoseAnimation"("itemSlug");

-- CreateIndex
CREATE UNIQUE INDEX "ChainStep_chainId_order_key" ON "ChainStep"("chainId", "order");

-- CreateIndex
CREATE UNIQUE INDEX "UserTrackState_userId_trackId_key" ON "UserTrackState"("userId", "trackId");

-- CreateIndex
CREATE INDEX "FitnessTest_userId_chainId_idx" ON "FitnessTest"("userId", "chainId");

-- AddForeignKey
ALTER TABLE "ChainStep" ADD CONSTRAINT "ChainStep_chainId_fkey" FOREIGN KEY ("chainId") REFERENCES "ProgressionChain"("id") ON DELETE CASCADE ON UPDATE CASCADE;
