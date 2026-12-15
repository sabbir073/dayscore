
-- CreateTable
CREATE TABLE "PregnancyProfile" (
    "userId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PREGNANT',
    "lmp" DATE NOT NULL,
    "dueDate" DATE NOT NULL,
    "dueSource" TEXT NOT NULL DEFAULT 'LMP',
    "startWeightKg" DOUBLE PRECISION,
    "startBmi" DOUBLE PRECISION,
    "tdHad" INTEGER NOT NULL DEFAULT 0,
    "tdFirst" DATE,
    "planEnc" TEXT,
    "planDone" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "bagDone" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "watch" JSONB NOT NULL DEFAULT '{}',
    "share" JSONB NOT NULL DEFAULT '{}',
    "fasting" JSONB,
    "spacingOptIn" BOOLEAN NOT NULL DEFAULT false,
    "bornAt" DATE,
    "deliveryType" TEXT,
    "babyId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PregnancyProfile_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "PregnancyLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "dataEnc" TEXT NOT NULL,

    CONSTRAINT "PregnancyLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AntenatalVisit" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "n" INTEGER NOT NULL DEFAULT 1,
    "date" DATE NOT NULL,
    "ownDate" BOOLEAN NOT NULL DEFAULT false,
    "doneAt" TIMESTAMP(3),
    "resultsEnc" TEXT,

    CONSTRAINT "AntenatalVisit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PregnancyMember" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "userId" TEXT,
    "role" TEXT NOT NULL DEFAULT 'HUSBAND',
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "joinedAt" TIMESTAMP(3),
    "tasksDone" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PregnancyMember_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BabyLog" (
    "id" TEXT NOT NULL,
    "childId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endAt" TIMESTAMP(3),
    "data" JSONB NOT NULL DEFAULT '{}',

    CONSTRAINT "BabyLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PregnancyWeek" (
    "week" INTEGER NOT NULL,
    "size" JSONB NOT NULL,
    "lengthCm" DOUBLE PRECISION,
    "weightG" DOUBLE PRECISION,
    "baby" JSONB NOT NULL,
    "mother" JSONB NOT NULL,
    "tip" JSONB,
    "sources" JSONB NOT NULL DEFAULT '[]',
    "status" "ContentStatus" NOT NULL DEFAULT 'PUBLISHED',
    "reviewedAt" TIMESTAMP(3),

    CONSTRAINT "PregnancyWeek_pkey" PRIMARY KEY ("week")
);

-- CreateTable
CREATE TABLE "PregnancyContent" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "trimester" INTEGER,
    "title" JSONB NOT NULL,
    "body" JSONB NOT NULL,
    "tag" TEXT,
    "religionCode" TEXT,
    "order" INTEGER NOT NULL DEFAULT 0,
    "sources" JSONB NOT NULL DEFAULT '[]',
    "status" "ContentStatus" NOT NULL DEFAULT 'PUBLISHED',
    "reviewedAt" TIMESTAMP(3),

    CONSTRAINT "PregnancyContent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PregnancyLog_userId_kind_date_idx" ON "PregnancyLog"("userId", "kind", "date");

-- CreateIndex
CREATE UNIQUE INDEX "AntenatalVisit_userId_key_key" ON "AntenatalVisit"("userId", "key");

-- CreateIndex
CREATE UNIQUE INDEX "PregnancyMember_code_key" ON "PregnancyMember"("code");

-- CreateIndex
CREATE INDEX "PregnancyMember_ownerId_idx" ON "PregnancyMember"("ownerId");

-- CreateIndex
CREATE INDEX "PregnancyMember_userId_idx" ON "PregnancyMember"("userId");

-- CreateIndex
CREATE INDEX "BabyLog_childId_at_idx" ON "BabyLog"("childId", "at");

-- CreateIndex
CREATE INDEX "PregnancyContent_kind_order_idx" ON "PregnancyContent"("kind", "order");

