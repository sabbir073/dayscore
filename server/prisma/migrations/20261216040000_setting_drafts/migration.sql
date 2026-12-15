-- CreateTable
CREATE TABLE "SettingDraft" (
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "authorId" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SettingDraft_pkey" PRIMARY KEY ("key")
);

