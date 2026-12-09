-- AlterTable
ALTER TABLE "Circle" ADD COLUMN     "photos" TEXT NOT NULL DEFAULT 'AUTO';

-- CreateTable
CREATE TABLE "MediaVideo" (
    "id" TEXT NOT NULL,
    "itemSlug" TEXT,
    "kind" TEXT NOT NULL DEFAULT 'LOOP',
    "status" TEXT NOT NULL DEFAULT 'PROCESSING',
    "url" TEXT,
    "bytes" INTEGER NOT NULL DEFAULT 0,
    "durationSec" DOUBLE PRECISION,
    "width" INTEGER,
    "height" INTEGER,
    "error" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MediaVideo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChatPhoto" (
    "id" TEXT NOT NULL,
    "circleId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "messageId" TEXT,
    "mime" TEXT NOT NULL,
    "bytes" BYTEA NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'VISIBLE',
    "check" TEXT NOT NULL DEFAULT 'UNCHECKED',
    "reportedBy" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "reviewedBy" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChatPhoto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PilgrimageRite" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "day" INTEGER NOT NULL DEFAULT 0,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "title" JSONB NOT NULL,
    "how" JSONB NOT NULL,
    "place" JSONB,
    "count" INTEGER,
    "duaIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "ayahs" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "note" JSONB,
    "source" TEXT NOT NULL DEFAULT '',
    "status" "ContentStatus" NOT NULL DEFAULT 'REVIEW',
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),

    CONSTRAINT "PilgrimageRite_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PilgrimageTrip" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "startDate" DATE,
    "circleId" TEXT,
    "done" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "checklist" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "counts" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PilgrimageTrip_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QadaPrayer" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "prayer" TEXT NOT NULL,
    "owed" INTEGER NOT NULL DEFAULT 0,
    "made" INTEGER NOT NULL DEFAULT 0,
    "perDay" INTEGER NOT NULL DEFAULT 1,
    "lastAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "QadaPrayer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QadaLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "prayer" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QadaLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MediaVideo_itemSlug_idx" ON "MediaVideo"("itemSlug");

-- CreateIndex
CREATE INDEX "ChatPhoto_circleId_idx" ON "ChatPhoto"("circleId");

-- CreateIndex
CREATE INDEX "ChatPhoto_status_idx" ON "ChatPhoto"("status");

-- CreateIndex
CREATE INDEX "PilgrimageTrip_userId_idx" ON "PilgrimageTrip"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "QadaPrayer_userId_prayer_key" ON "QadaPrayer"("userId", "prayer");

-- CreateIndex
CREATE INDEX "QadaLog_userId_date_idx" ON "QadaLog"("userId", "date");
