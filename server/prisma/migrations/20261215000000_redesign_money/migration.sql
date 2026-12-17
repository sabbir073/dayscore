-- AlterTable
ALTER TABLE "Account" ADD COLUMN     "note" TEXT,
ADD COLUMN     "number" TEXT;

-- AlterTable
ALTER TABLE "Bill" ADD COLUMN     "icon" TEXT,
ADD COLUMN     "installments" INTEGER,
ADD COLUMN     "kind" TEXT NOT NULL DEFAULT 'BILL',
ADD COLUMN     "paidCount" INTEGER NOT NULL DEFAULT 0;

