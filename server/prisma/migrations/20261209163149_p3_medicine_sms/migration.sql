-- CreateTable
CREATE TABLE "Prescription" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "doctor" TEXT NOT NULL DEFAULT '',
    "date" DATE NOT NULL,
    "medsEnc" TEXT,
    "notesEnc" TEXT,
    "photoKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Prescription_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MedicineStock" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "nameEnc" TEXT NOT NULL,
    "perDay" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "pillsLeft" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "countedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "warnDays" INTEGER NOT NULL DEFAULT 5,
    "pharmacy" TEXT NOT NULL DEFAULT '',
    "reminderId" TEXT,
    "prescriptionId" TEXT,
    "caregiverIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "active" BOOLEAN NOT NULL DEFAULT true,
    "lastWarnAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MedicineStock_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DoctorVisit" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "doctor" TEXT NOT NULL DEFAULT '',
    "place" TEXT NOT NULL DEFAULT '',
    "reasonEnc" TEXT,
    "questionsEnc" TEXT,
    "notesEnc" TEXT,
    "nextVisit" DATE,
    "prescriptionId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DoctorVisit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SmsParsePattern" (
    "id" TEXT NOT NULL,
    "sender" TEXT NOT NULL,
    "senderIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "label" JSONB NOT NULL,
    "txType" TEXT NOT NULL,
    "regex" TEXT NOT NULL,
    "example" TEXT NOT NULL DEFAULT '',
    "category" TEXT NOT NULL DEFAULT '',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SmsParsePattern_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SmsImport" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "hash" TEXT NOT NULL,
    "txId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SmsImport_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Prescription_userId_date_idx" ON "Prescription"("userId", "date");

-- CreateIndex
CREATE INDEX "MedicineStock_userId_idx" ON "MedicineStock"("userId");

-- CreateIndex
CREATE INDEX "DoctorVisit_userId_date_idx" ON "DoctorVisit"("userId", "date");

-- CreateIndex
CREATE INDEX "SmsParsePattern_sender_idx" ON "SmsParsePattern"("sender");

-- CreateIndex
CREATE UNIQUE INDEX "SmsImport_userId_hash_key" ON "SmsImport"("userId", "hash");
