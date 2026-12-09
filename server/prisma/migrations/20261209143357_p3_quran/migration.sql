-- AlterTable
ALTER TABLE "QuranAyah" ADD COLUMN     "editionId" TEXT,
ADD COLUMN     "hizb" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "plain" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "version" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "QuranSurah" ADD COLUMN     "wbwEnabled" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "UserTask" ADD COLUMN     "hifzId" TEXT;

-- CreateTable
CREATE TABLE "QuranEdition" (
    "id" TEXT NOT NULL,
    "name" JSONB NOT NULL,
    "source" TEXT NOT NULL,
    "sourceUrl" TEXT NOT NULL,
    "licence" TEXT NOT NULL,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "checksum" TEXT NOT NULL DEFAULT '',
    "locked" BOOLEAN NOT NULL DEFAULT false,
    "ayahCount" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "approvals" JSONB NOT NULL DEFAULT '[]',
    "importedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastCheckAt" TIMESTAMP(3),
    "lastCheckOk" BOOLEAN,

    CONSTRAINT "QuranEdition_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuranEditionAyah" (
    "editionId" TEXT NOT NULL,
    "surah" INTEGER NOT NULL,
    "ayah" INTEGER NOT NULL,
    "text" TEXT NOT NULL,

    CONSTRAINT "QuranEditionAyah_pkey" PRIMARY KEY ("editionId","surah","ayah")
);

-- CreateTable
CREATE TABLE "QuranTranslation" (
    "id" TEXT NOT NULL,
    "language" TEXT NOT NULL,
    "name" JSONB NOT NULL,
    "translator" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "sourceUrl" TEXT NOT NULL,
    "licence" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "approvals" JSONB NOT NULL DEFAULT '[]',
    "count" INTEGER NOT NULL DEFAULT 0,
    "importedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QuranTranslation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuranTranslationText" (
    "translationId" TEXT NOT NULL,
    "surah" INTEGER NOT NULL,
    "ayah" INTEGER NOT NULL,
    "text" TEXT NOT NULL,

    CONSTRAINT "QuranTranslationText_pkey" PRIMARY KEY ("translationId","surah","ayah")
);

-- CreateTable
CREATE TABLE "QuranWordSet" (
    "id" TEXT NOT NULL,
    "name" JSONB NOT NULL,
    "source" TEXT NOT NULL,
    "sourceUrl" TEXT NOT NULL,
    "licence" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "approvals" JSONB NOT NULL DEFAULT '[]',
    "count" INTEGER NOT NULL DEFAULT 0,
    "importedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "staged" JSONB,

    CONSTRAINT "QuranWordSet_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuranWord" (
    "id" TEXT NOT NULL,
    "surah" INTEGER NOT NULL,
    "ayah" INTEGER NOT NULL,
    "position" INTEGER NOT NULL,
    "arabic" TEXT NOT NULL,
    "translit" TEXT NOT NULL DEFAULT '',
    "bn" TEXT NOT NULL DEFAULT '',
    "en" TEXT NOT NULL DEFAULT '',
    "root" TEXT,
    "lemma" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "reviewedAt" TIMESTAMP(3),

    CONSTRAINT "QuranWord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuranWordEdit" (
    "id" TEXT NOT NULL,
    "wordId" TEXT NOT NULL,
    "before" JSONB NOT NULL,
    "after" JSONB NOT NULL,
    "reason" TEXT NOT NULL DEFAULT '',
    "byId" TEXT NOT NULL,
    "approvals" JSONB NOT NULL DEFAULT '[]',
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "reportId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decidedAt" TIMESTAMP(3),

    CONSTRAINT "QuranWordEdit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Reciter" (
    "id" TEXT NOT NULL,
    "name" JSONB NOT NULL,
    "style" TEXT NOT NULL DEFAULT 'MURATTAL',
    "source" TEXT NOT NULL,
    "sourceUrl" TEXT NOT NULL,
    "licence" TEXT NOT NULL,
    "baseUrl" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "approvals" JSONB NOT NULL DEFAULT '[]',

    CONSTRAINT "Reciter_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReciterAudio" (
    "reciterId" TEXT NOT NULL,
    "surah" INTEGER NOT NULL,
    "ayah" INTEGER NOT NULL,
    "url" TEXT NOT NULL,
    "durationMs" INTEGER,

    CONSTRAINT "ReciterAudio_pkey" PRIMARY KEY ("reciterId","surah","ayah")
);

-- CreateTable
CREATE TABLE "AudioTiming" (
    "id" TEXT NOT NULL,
    "reciterId" TEXT NOT NULL,
    "surah" INTEGER NOT NULL,
    "ayah" INTEGER NOT NULL,
    "wordPosition" INTEGER NOT NULL,
    "startMs" INTEGER NOT NULL,
    "endMs" INTEGER NOT NULL,

    CONSTRAINT "AudioTiming_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TafsirNote" (
    "id" TEXT NOT NULL,
    "surah" INTEGER NOT NULL,
    "ayah" INTEGER NOT NULL,
    "text" JSONB NOT NULL,
    "source" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "approvals" JSONB NOT NULL DEFAULT '[]',
    "version" INTEGER NOT NULL DEFAULT 1,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TafsirNote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuranReport" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "surah" INTEGER NOT NULL,
    "ayah" INTEGER NOT NULL,
    "wordPosition" INTEGER,
    "kind" TEXT NOT NULL,
    "message" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMP(3),
    "seenAt" TIMESTAMP(3),

    CONSTRAINT "QuranReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserQuranState" (
    "userId" TEXT NOT NULL,
    "lastSurah" INTEGER NOT NULL DEFAULT 1,
    "lastAyah" INTEGER NOT NULL DEFAULT 1,
    "highlights" JSONB NOT NULL DEFAULT '[]',
    "notes" JSONB NOT NULL DEFAULT '[]',
    "khatms" INTEGER NOT NULL DEFAULT 0,
    "khatmLog" JSONB NOT NULL DEFAULT '[]',
    "settings" JSONB NOT NULL DEFAULT '{}',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserQuranState_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "HifzItem" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "surah" INTEGER NOT NULL,
    "fromAyah" INTEGER NOT NULL,
    "toAyah" INTEGER NOT NULL,
    "stage" INTEGER NOT NULL DEFAULT 0,
    "ease" DOUBLE PRECISION NOT NULL DEFAULT 2.5,
    "intervalDays" INTEGER NOT NULL DEFAULT 0,
    "nextReviewAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastResult" TEXT,
    "history" JSONB NOT NULL DEFAULT '[]',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HifzItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuranSchedule" (
    "id" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "kind" TEXT NOT NULL,
    "surah" INTEGER NOT NULL,
    "ayah" INTEGER NOT NULL DEFAULT 1,
    "note" JSONB,

    CONSTRAINT "QuranSchedule_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "QuranWord_root_idx" ON "QuranWord"("root");

-- CreateIndex
CREATE UNIQUE INDEX "QuranWord_surah_ayah_position_key" ON "QuranWord"("surah", "ayah", "position");

-- CreateIndex
CREATE INDEX "QuranWordEdit_status_idx" ON "QuranWordEdit"("status");

-- CreateIndex
CREATE INDEX "AudioTiming_reciterId_surah_ayah_idx" ON "AudioTiming"("reciterId", "surah", "ayah");

-- CreateIndex
CREATE UNIQUE INDEX "TafsirNote_surah_ayah_key" ON "TafsirNote"("surah", "ayah");

-- CreateIndex
CREATE INDEX "QuranReport_status_idx" ON "QuranReport"("status");

-- CreateIndex
CREATE INDEX "QuranReport_userId_idx" ON "QuranReport"("userId");

-- CreateIndex
CREATE INDEX "HifzItem_userId_nextReviewAt_idx" ON "HifzItem"("userId", "nextReviewAt");

-- CreateIndex
CREATE UNIQUE INDEX "QuranSchedule_date_kind_key" ON "QuranSchedule"("date", "kind");

-- CreateIndex
CREATE INDEX "QuranAyah_juz_idx" ON "QuranAyah"("juz");

-- CreateIndex
CREATE INDEX "QuranAyah_page_idx" ON "QuranAyah"("page");
