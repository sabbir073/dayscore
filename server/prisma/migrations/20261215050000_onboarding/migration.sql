-- AlterTable
ALTER TABLE "HealthProfile" ADD COLUMN     "eyes" JSONB,
ADD COLUMN     "waistCm" DOUBLE PRECISION;

-- CreateTable
CREATE TABLE "OnboardingQuestion" (
    "key" TEXT NOT NULL,
    "chapter" TEXT NOT NULL,
    "order" INTEGER NOT NULL,
    "type" TEXT NOT NULL,
    "text" JSONB NOT NULL,
    "line" JSONB,
    "help" JSONB,
    "options" JSONB NOT NULL DEFAULT '[]',
    "showIf" TEXT,
    "required" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OnboardingQuestion_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "OnboardingAnswer" (
    "userId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "skipped" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OnboardingAnswer_pkey" PRIMARY KEY ("userId","key")
);

-- CreateTable
CREATE TABLE "LifeAnalysis" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "inputsHash" TEXT NOT NULL,
    "rules" JSONB NOT NULL,
    "summary" JSONB NOT NULL,
    "plan" JSONB NOT NULL DEFAULT '[]',
    "version" INTEGER NOT NULL DEFAULT 1,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LifeAnalysis_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "OnboardingQuestion_chapter_order_idx" ON "OnboardingQuestion"("chapter", "order");

-- CreateIndex
CREATE INDEX "LifeAnalysis_userId_createdAt_idx" ON "LifeAnalysis"("userId", "createdAt");

