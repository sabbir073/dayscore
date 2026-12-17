-- CreateTable
CREATE TABLE "FaithStory" (
    "id" TEXT NOT NULL,
    "religionCode" TEXT NOT NULL DEFAULT 'ALL',
    "virtue" TEXT NOT NULL,
    "title" JSONB NOT NULL,
    "body" JSONB NOT NULL,
    "lesson" JSONB NOT NULL,
    "action" JSONB,
    "reference" TEXT NOT NULL,
    "audioUrl" TEXT,
    "minutes" INTEGER NOT NULL DEFAULT 2,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "status" "ContentStatus" NOT NULL DEFAULT 'REVIEW',
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),

    CONSTRAINT "FaithStory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StoryRead" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "storyId" TEXT NOT NULL,
    "readAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actionDate" DATE,

    CONSTRAINT "StoryRead_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WisdomCard" (
    "id" TEXT NOT NULL,
    "religionCode" TEXT,
    "situation" TEXT NOT NULL DEFAULT 'ANY',
    "text" JSONB NOT NULL,
    "reference" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "status" "ContentStatus" NOT NULL DEFAULT 'REVIEW',
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),

    CONSTRAINT "WisdomCard_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "FaithStory_religionCode_status_idx" ON "FaithStory"("religionCode", "status");

-- CreateIndex
CREATE UNIQUE INDEX "StoryRead_userId_storyId_key" ON "StoryRead"("userId", "storyId");

-- CreateIndex
CREATE INDEX "WisdomCard_situation_status_idx" ON "WisdomCard"("situation", "status");

