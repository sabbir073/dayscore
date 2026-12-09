-- AlterTable
ALTER TABLE "User" ADD COLUMN     "kidPinHash" TEXT;

-- CreateTable
CREATE TABLE "ParentLink" (
    "id" TEXT NOT NULL,
    "parentUserId" TEXT,
    "childProfileId" TEXT,
    "teenUserId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "code" TEXT,
    "sharedScopes" JSONB NOT NULL DEFAULT '["parentTasks","parentTaskScore"]',
    "createdById" TEXT NOT NULL,
    "endsAt" TIMESTAMP(3),
    "endedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ParentLink_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KidModeSession" (
    "id" TEXT NOT NULL,
    "parentUserId" TEXT NOT NULL,
    "childProfileId" TEXT NOT NULL,
    "deviceName" TEXT NOT NULL DEFAULT '',
    "failedPins" INTEGER NOT NULL DEFAULT 0,
    "lockedUntil" TIMESTAMP(3),
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" TIMESTAMP(3),

    CONSTRAINT "KidModeSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KidSettings" (
    "subjectKey" TEXT NOT NULL,
    "schoolDays" INTEGER[] DEFAULT ARRAY[0, 1, 2, 3, 4]::INTEGER[],
    "override" JSONB NOT NULL DEFAULT '{}',
    "notify" JSONB NOT NULL DEFAULT '{"keyDone":true,"missed":true,"dayEnd":true,"weekly":true}',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "KidSettings_pkey" PRIMARY KEY ("subjectKey")
);

-- CreateTable
CREATE TABLE "ChildTaskPlan" (
    "id" TEXT NOT NULL,
    "subjectKey" TEXT NOT NULL,
    "dayType" TEXT NOT NULL DEFAULT 'SCHOOL',
    "templateId" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChildTaskPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChildTask" (
    "id" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "subjectKey" TEXT NOT NULL,
    "title" JSONB NOT NULL,
    "emoji" TEXT NOT NULL DEFAULT '⭐',
    "time" TEXT,
    "category" TEXT NOT NULL DEFAULT 'HOME',
    "stars" INTEGER NOT NULL DEFAULT 1,
    "doneMode" TEXT NOT NULL DEFAULT 'TICK',
    "routineSlug" TEXT,
    "key" BOOLEAN NOT NULL DEFAULT false,
    "remind" BOOLEAN NOT NULL DEFAULT true,
    "status" TEXT NOT NULL DEFAULT 'ACCEPTED',
    "teenNote" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChildTask_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChildTaskLog" (
    "id" TEXT NOT NULL,
    "taskId" TEXT NOT NULL,
    "subjectKey" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DONE',
    "proofKey" TEXT,
    "proofUntil" TIMESTAMP(3),
    "stars" INTEGER NOT NULL DEFAULT 0,
    "doneAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "confirmedBy" TEXT,
    "missNotified" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "ChildTaskLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PrivateBlob" (
    "id" TEXT NOT NULL,
    "ownerKey" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "bytes" BYTEA NOT NULL,
    "expiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PrivateBlob_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StarLedger" (
    "id" TEXT NOT NULL,
    "subjectKey" TEXT NOT NULL,
    "delta" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "refId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StarLedger_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Reward" (
    "id" TEXT NOT NULL,
    "subjectKey" TEXT NOT NULL,
    "title" JSONB NOT NULL,
    "emoji" TEXT NOT NULL DEFAULT '🎁',
    "stars" INTEGER NOT NULL,
    "pocketTaka" INTEGER,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Reward_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RewardClaim" (
    "id" TEXT NOT NULL,
    "rewardId" TEXT NOT NULL,
    "subjectKey" TEXT NOT NULL,
    "stars" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ASKED',
    "decidedBy" TEXT,
    "decidedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RewardClaim_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Praise" (
    "id" TEXT NOT NULL,
    "subjectKey" TEXT NOT NULL,
    "fromUserId" TEXT NOT NULL,
    "fromName" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'STICKER',
    "sticker" TEXT,
    "voiceKey" TEXT,
    "taskId" TEXT,
    "seenAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Praise_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HomeworkItem" (
    "id" TEXT NOT NULL,
    "subjectKey" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "due" DATE NOT NULL,
    "done" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HomeworkItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExamDate" (
    "id" TEXT NOT NULL,
    "subjectKey" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "note" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExamDate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReadingLog" (
    "id" TEXT NOT NULL,
    "subjectKey" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "book" TEXT NOT NULL,
    "pages" INTEGER NOT NULL DEFAULT 0,
    "minutes" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReadingLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChildPlanTemplate" (
    "id" TEXT NOT NULL,
    "ageBand" TEXT NOT NULL,
    "dayType" TEXT NOT NULL,
    "name" JSONB NOT NULL,
    "tasks" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PUBLISHED',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "ChildPlanTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RewardIdea" (
    "id" TEXT NOT NULL,
    "title" JSONB NOT NULL,
    "emoji" TEXT NOT NULL DEFAULT '🎁',
    "stars" INTEGER NOT NULL,
    "ageBand" TEXT NOT NULL DEFAULT 'ALL',
    "status" TEXT NOT NULL DEFAULT 'PUBLISHED',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "RewardIdea_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ParentLink_code_key" ON "ParentLink"("code");

-- CreateIndex
CREATE INDEX "ParentLink_parentUserId_idx" ON "ParentLink"("parentUserId");

-- CreateIndex
CREATE INDEX "ParentLink_childProfileId_idx" ON "ParentLink"("childProfileId");

-- CreateIndex
CREATE INDEX "ParentLink_teenUserId_idx" ON "ParentLink"("teenUserId");

-- CreateIndex
CREATE INDEX "KidModeSession_childProfileId_idx" ON "KidModeSession"("childProfileId");

-- CreateIndex
CREATE UNIQUE INDEX "ChildTaskPlan_subjectKey_dayType_key" ON "ChildTaskPlan"("subjectKey", "dayType");

-- CreateIndex
CREATE INDEX "ChildTask_planId_idx" ON "ChildTask"("planId");

-- CreateIndex
CREATE INDEX "ChildTask_subjectKey_idx" ON "ChildTask"("subjectKey");

-- CreateIndex
CREATE INDEX "ChildTaskLog_subjectKey_date_idx" ON "ChildTaskLog"("subjectKey", "date");

-- CreateIndex
CREATE UNIQUE INDEX "ChildTaskLog_taskId_date_key" ON "ChildTaskLog"("taskId", "date");

-- CreateIndex
CREATE INDEX "PrivateBlob_ownerKey_idx" ON "PrivateBlob"("ownerKey");

-- CreateIndex
CREATE INDEX "StarLedger_subjectKey_idx" ON "StarLedger"("subjectKey");

-- CreateIndex
CREATE INDEX "Reward_subjectKey_idx" ON "Reward"("subjectKey");

-- CreateIndex
CREATE INDEX "RewardClaim_subjectKey_idx" ON "RewardClaim"("subjectKey");

-- CreateIndex
CREATE INDEX "Praise_subjectKey_createdAt_idx" ON "Praise"("subjectKey", "createdAt");

-- CreateIndex
CREATE INDEX "HomeworkItem_subjectKey_due_idx" ON "HomeworkItem"("subjectKey", "due");

-- CreateIndex
CREATE INDEX "ExamDate_subjectKey_date_idx" ON "ExamDate"("subjectKey", "date");

-- CreateIndex
CREATE INDEX "ReadingLog_subjectKey_date_idx" ON "ReadingLog"("subjectKey", "date");
