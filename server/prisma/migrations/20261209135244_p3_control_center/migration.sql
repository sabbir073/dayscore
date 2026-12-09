-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'PRODUCT_ADMIN';
ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'FINANCE_ADMIN';

-- AlterTable
ALTER TABLE "FeatureFlag" ADD COLUMN     "dependsOn" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "isCore" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "killSwitch" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "legacyKey" TEXT,
ADD COLUMN     "level" TEXT,
ADD COLUMN     "nameBn" TEXT,
ADD COLUMN     "nameEn" TEXT,
ADD COLUMN     "offBehavior" TEXT NOT NULL DEFAULT 'HIDE',
ADD COLUMN     "parentKey" TEXT,
ADD COLUMN     "phase" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "reason" TEXT,
ADD COLUMN     "requiresTwoPersonApproval" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "rolloutPercent" INTEGER NOT NULL DEFAULT 100,
ADD COLUMN     "schedule" JSONB,
ADD COLUMN     "state" TEXT NOT NULL DEFAULT 'ON',
ADD COLUMN     "targeting" JSONB,
ADD COLUMN     "testers" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "tier" TEXT NOT NULL DEFAULT 'ALL',
ADD COLUMN     "updatedBy" TEXT;

-- CreateTable
CREATE TABLE "FeatureFlagAudit" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "before" JSONB,
    "after" JSONB,
    "reason" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "approvedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FeatureFlagAudit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FeatureApproval" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "change" JSONB NOT NULL,
    "reason" TEXT NOT NULL,
    "requestedBy" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "decidedBy" TEXT,
    "decidedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FeatureApproval_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Integration" (
    "id" TEXT NOT NULL,
    "config" JSONB NOT NULL DEFAULT '{}',
    "secretEnc" TEXT,
    "mode" TEXT NOT NULL DEFAULT 'SANDBOX',
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "updatedBy" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "lastTestAt" TIMESTAMP(3),
    "lastTestOk" BOOLEAN,

    CONSTRAINT "Integration_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FeaturePreset" (
    "id" TEXT NOT NULL,
    "name" JSONB NOT NULL,
    "description" JSONB,
    "states" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FeaturePreset_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "FeatureFlagAudit_key_createdAt_idx" ON "FeatureFlagAudit"("key", "createdAt");
