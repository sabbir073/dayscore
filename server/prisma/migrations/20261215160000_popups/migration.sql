-- CreateTable
CREATE TABLE "Popup" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'SINGLE',
    "pages" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "priority" INTEGER NOT NULL DEFAULT 5,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "startAt" TIMESTAMP(3),
    "endAt" TIMESTAMP(3),
    "frequency" JSONB NOT NULL DEFAULT '{"kind":"ONCE"}',
    "abTest" JSONB,
    "look" JSONB,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Popup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PopupStep" (
    "id" TEXT NOT NULL,
    "popupId" TEXT NOT NULL,
    "variant" TEXT NOT NULL DEFAULT 'A',
    "order" INTEGER NOT NULL DEFAULT 0,
    "kind" TEXT NOT NULL DEFAULT 'MODAL',
    "uiKey" TEXT,
    "content" JSONB NOT NULL,
    "mediaAssetId" TEXT,
    "buttons" JSONB NOT NULL DEFAULT '[]',
    "style" JSONB,

    CONSTRAINT "PopupStep_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PopupAudience" (
    "popupId" TEXT NOT NULL,
    "rules" JSONB NOT NULL DEFAULT '{}',

    CONSTRAINT "PopupAudience_pkey" PRIMARY KEY ("popupId")
);

-- CreateTable
CREATE TABLE "PopupTrigger" (
    "id" TEXT NOT NULL,
    "popupId" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'OPEN',
    "params" JSONB NOT NULL DEFAULT '{}',

    CONSTRAINT "PopupTrigger_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PopupEvent" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "popupId" TEXT NOT NULL,
    "variant" TEXT NOT NULL DEFAULT 'A',
    "step" INTEGER NOT NULL DEFAULT 0,
    "action" TEXT NOT NULL,
    "meta" TEXT,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PopupEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PopupVersion" (
    "id" TEXT NOT NULL,
    "popupId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "snapshot" JSONB NOT NULL,
    "byId" TEXT,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PopupVersion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Popup_status_idx" ON "Popup"("status");

-- CreateIndex
CREATE INDEX "PopupStep_popupId_variant_order_idx" ON "PopupStep"("popupId", "variant", "order");

-- CreateIndex
CREATE INDEX "PopupTrigger_popupId_idx" ON "PopupTrigger"("popupId");

-- CreateIndex
CREATE INDEX "PopupEvent_popupId_at_idx" ON "PopupEvent"("popupId", "at");

-- CreateIndex
CREATE INDEX "PopupEvent_userId_popupId_idx" ON "PopupEvent"("userId", "popupId");

-- CreateIndex
CREATE INDEX "PopupVersion_popupId_version_idx" ON "PopupVersion"("popupId", "version");

-- AddForeignKey
ALTER TABLE "PopupStep" ADD CONSTRAINT "PopupStep_popupId_fkey" FOREIGN KEY ("popupId") REFERENCES "Popup"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PopupAudience" ADD CONSTRAINT "PopupAudience_popupId_fkey" FOREIGN KEY ("popupId") REFERENCES "Popup"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PopupTrigger" ADD CONSTRAINT "PopupTrigger_popupId_fkey" FOREIGN KEY ("popupId") REFERENCES "Popup"("id") ON DELETE CASCADE ON UPDATE CASCADE;

