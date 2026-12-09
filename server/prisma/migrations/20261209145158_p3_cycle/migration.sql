-- CreateTable
CREATE TABLE "CycleSettings" (
    "userId" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "consentAt" TIMESTAMP(3),
    "dataEnc" TEXT,
    "plans" BOOLEAN NOT NULL DEFAULT true,
    "faithPause" TEXT NOT NULL DEFAULT 'ASK',
    "quietAlternatives" BOOLEAN NOT NULL DEFAULT false,
    "otherPause" BOOLEAN NOT NULL DEFAULT false,
    "coachAdapt" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CycleSettings_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "CycleLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "dataEnc" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CycleLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CycleSymptom" (
    "code" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'SYMPTOM',
    "name" JSONB NOT NULL,
    "help" JSONB,
    "icon" TEXT NOT NULL DEFAULT 'circle',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "CycleSymptom_pkey" PRIMARY KEY ("code")
);

-- CreateTable
CREATE TABLE "CycleRule" (
    "id" TEXT NOT NULL,
    "phase" TEXT NOT NULL,
    "domain" TEXT NOT NULL,
    "action" JSONB NOT NULL,
    "reason" JSONB NOT NULL,
    "sources" JSONB NOT NULL DEFAULT '[]',
    "status" "ContentStatus" NOT NULL DEFAULT 'REVIEW',
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "CycleRule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QadaFast" (
    "userId" TEXT NOT NULL,
    "owed" INTEGER NOT NULL DEFAULT 0,
    "made" INTEGER NOT NULL DEFAULT 0,
    "history" JSONB NOT NULL DEFAULT '[]',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "QadaFast_pkey" PRIMARY KEY ("userId")
);

-- CreateIndex
CREATE INDEX "CycleLog_userId_idx" ON "CycleLog"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "CycleLog_userId_date_key" ON "CycleLog"("userId", "date");
