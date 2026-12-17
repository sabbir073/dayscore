-- AlterTable
ALTER TABLE "FinCategory" ADD COLUMN     "color" TEXT,
ADD COLUMN     "kind" TEXT NOT NULL DEFAULT 'MONEY',
ADD COLUMN     "parentId" TEXT;

-- AlterTable
ALTER TABLE "ShoppingItem" ADD COLUMN     "unit" TEXT NOT NULL DEFAULT '';

-- CreateTable
CREATE TABLE "UserCategoryPref" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "hidden" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER,
    "icon" TEXT,
    "color" TEXT,
    "name" TEXT,

    CONSTRAINT "UserCategoryPref_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserItem" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "unit" TEXT NOT NULL DEFAULT '',
    "price" DECIMAL(12,2),
    "categoryId" TEXT,
    "uses" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "UserCategoryPref_userId_categoryId_key" ON "UserCategoryPref"("userId", "categoryId");

-- CreateIndex
CREATE INDEX "UserItem_userId_idx" ON "UserItem"("userId");

-- CreateIndex
CREATE INDEX "FinCategory_userId_idx" ON "FinCategory"("userId");

