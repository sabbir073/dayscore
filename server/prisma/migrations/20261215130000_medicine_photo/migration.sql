-- AlterTable
ALTER TABLE "MedicineStock" ADD COLUMN     "drugId" TEXT,
ADD COLUMN     "endDate" DATE,
ADD COLUMN     "form" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "genericEnc" TEXT,
ADD COLUMN     "photoId" TEXT,
ADD COLUMN     "schedule" JSONB,
ADD COLUMN     "strength" TEXT NOT NULL DEFAULT '';

-- CreateTable
CREATE TABLE "Drug" (
    "id" TEXT NOT NULL,
    "brand" TEXT NOT NULL,
    "form" TEXT NOT NULL DEFAULT '',
    "genericRaw" TEXT NOT NULL DEFAULT '',
    "company" TEXT NOT NULL DEFAULT '',
    "source" TEXT NOT NULL DEFAULT 'DGDA',

    CONSTRAINT "Drug_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GenericInfo" (
    "key" TEXT NOT NULL,
    "name" JSONB NOT NULL,
    "uses" JSONB NOT NULL,
    "caution" JSONB,
    "label" JSONB,
    "labelAt" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'PUBLISHED',
    "reviewedAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GenericInfo_pkey" PRIMARY KEY ("key")
);

