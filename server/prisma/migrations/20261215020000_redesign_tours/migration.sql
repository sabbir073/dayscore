-- CreateTable
CREATE TABLE "TourPlace" (
    "slug" TEXT NOT NULL,
    "name" JSONB NOT NULL,
    "district" JSONB NOT NULL,
    "tags" TEXT[],
    "costFrom" INTEGER NOT NULL,
    "rating" DOUBLE PRECISION NOT NULL DEFAULT 4.5,
    "reviews" INTEGER NOT NULL DEFAULT 0,
    "lat" DOUBLE PRECISION NOT NULL,
    "lng" DOUBLE PRECISION NOT NULL,
    "image" TEXT,
    "days" INTEGER NOT NULL DEFAULT 3,
    "spots" JSONB NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "TourPlace_pkey" PRIMARY KEY ("slug")
);

-- CreateTable
CREATE TABLE "TourSave" (
    "userId" TEXT NOT NULL,
    "placeSlug" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TourSave_pkey" PRIMARY KEY ("userId","placeSlug")
);

-- CreateTable
CREATE TABLE "Tour" (
    "id" TEXT NOT NULL,
    "leaderId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "destination" TEXT NOT NULL,
    "placeSlug" TEXT,
    "startDate" DATE NOT NULL,
    "endDate" DATE NOT NULL,
    "perPersonCost" DECIMAL(12,2) NOT NULL,
    "tier" TEXT NOT NULL DEFAULT 'STANDARD',
    "transport" TEXT NOT NULL DEFAULT 'BUS',
    "prefs" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "fundOn" BOOLEAN NOT NULL DEFAULT true,
    "fundMonthly" DECIMAL(12,2),
    "payNumber" TEXT,
    "payName" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PLANNING',
    "roadmap" JSONB,
    "packing" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Tour_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TourMember" (
    "id" TEXT NOT NULL,
    "tourId" TEXT NOT NULL,
    "userId" TEXT,
    "name" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'MEMBER',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TourMember_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TourContribution" (
    "id" TEXT NOT NULL,
    "tourId" TEXT NOT NULL,
    "memberId" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "method" TEXT NOT NULL DEFAULT 'CASH',
    "trxId" TEXT,
    "proof" BYTEA,
    "proofName" TEXT,
    "note" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "paidAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "confirmedBy" TEXT,
    "confirmedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TourContribution_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TourExpense" (
    "id" TEXT NOT NULL,
    "tourId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'OTHER',
    "amount" DECIMAL(12,2) NOT NULL,
    "paidById" TEXT NOT NULL,
    "shareIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "date" DATE NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TourExpense_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TourPhoto" (
    "id" TEXT NOT NULL,
    "tourId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TourPhoto_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Tour_leaderId_idx" ON "Tour"("leaderId");

-- CreateIndex
CREATE INDEX "TourMember_tourId_idx" ON "TourMember"("tourId");

-- CreateIndex
CREATE INDEX "TourMember_userId_idx" ON "TourMember"("userId");

-- CreateIndex
CREATE INDEX "TourContribution_tourId_idx" ON "TourContribution"("tourId");

-- CreateIndex
CREATE INDEX "TourExpense_tourId_idx" ON "TourExpense"("tourId");

-- CreateIndex
CREATE INDEX "TourPhoto_tourId_idx" ON "TourPhoto"("tourId");

-- AddForeignKey
ALTER TABLE "TourMember" ADD CONSTRAINT "TourMember_tourId_fkey" FOREIGN KEY ("tourId") REFERENCES "Tour"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TourContribution" ADD CONSTRAINT "TourContribution_tourId_fkey" FOREIGN KEY ("tourId") REFERENCES "Tour"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TourExpense" ADD CONSTRAINT "TourExpense_tourId_fkey" FOREIGN KEY ("tourId") REFERENCES "Tour"("id") ON DELETE CASCADE ON UPDATE CASCADE;

