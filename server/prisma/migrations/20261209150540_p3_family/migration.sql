-- CreateTable
CREATE TABLE "Family" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "emoji" TEXT NOT NULL DEFAULT '🏡',
    "ownerId" TEXT NOT NULL,
    "template" TEXT NOT NULL DEFAULT 'nuclear',
    "settings" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Family_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FamilyMember" (
    "id" TEXT NOT NULL,
    "familyId" TEXT NOT NULL,
    "userId" TEXT,
    "childId" TEXT,
    "role" TEXT NOT NULL DEFAULT 'ADULT',
    "name" TEXT NOT NULL,
    "relation" TEXT NOT NULL DEFAULT '',
    "permissions" JSONB NOT NULL DEFAULT '{}',
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "leftAt" TIMESTAMP(3),

    CONSTRAINT "FamilyMember_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FamilyWallet" (
    "id" TEXT NOT NULL,
    "familyId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'CASH',
    "memberId" TEXT,
    "accountId" TEXT,
    "opening" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "archived" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FamilyWallet_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FamilyTransaction" (
    "id" TEXT NOT NULL,
    "familyId" TEXT NOT NULL,
    "walletId" TEXT,
    "toWalletId" TEXT,
    "memberId" TEXT NOT NULL,
    "memberName" TEXT NOT NULL,
    "type" "TxType" NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'other',
    "noteEnc" TEXT,
    "date" DATE NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'NORMAL',
    "split" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "editedAt" TIMESTAMP(3),

    CONSTRAINT "FamilyTransaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FamilyBudget" (
    "id" TEXT NOT NULL,
    "familyId" TEXT NOT NULL,
    "month" TEXT NOT NULL,
    "lines" JSONB NOT NULL DEFAULT '[]',
    "alerted" JSONB NOT NULL DEFAULT '{}',

    CONSTRAINT "FamilyBudget_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FamilyBill" (
    "id" TEXT NOT NULL,
    "familyId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "dueDay" INTEGER NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'BILL',
    "category" TEXT NOT NULL DEFAULT 'home',
    "assigneeId" TEXT,
    "paidMonth" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FamilyBill_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FamilyGoal" (
    "id" TEXT NOT NULL,
    "familyId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "icon" TEXT NOT NULL DEFAULT 'target',
    "target" DECIMAL(12,2) NOT NULL,
    "deadline" DATE,
    "forMemberId" TEXT,
    "matchPct" INTEGER NOT NULL DEFAULT 0,
    "doneAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FamilyGoal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FamilyDeposit" (
    "id" TEXT NOT NULL,
    "goalId" TEXT NOT NULL,
    "familyId" TEXT NOT NULL,
    "memberId" TEXT NOT NULL,
    "memberName" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "match" BOOLEAN NOT NULL DEFAULT false,
    "date" DATE NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FamilyDeposit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Allowance" (
    "id" TEXT NOT NULL,
    "familyId" TEXT NOT NULL,
    "memberId" TEXT NOT NULL,
    "fromWalletId" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "period" TEXT NOT NULL DEFAULT 'WEEKLY',
    "nextDate" DATE NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Allowance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SpendRequest" (
    "id" TEXT NOT NULL,
    "familyId" TEXT NOT NULL,
    "memberId" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'other',
    "reasonEnc" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "walletId" TEXT,
    "decidedBy" TEXT,
    "decidedAt" TIMESTAMP(3),
    "txId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SpendRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FamilyChoreAssignment" (
    "id" TEXT NOT NULL,
    "familyId" TEXT NOT NULL,
    "title" JSONB NOT NULL,
    "icon" TEXT NOT NULL DEFAULT 'home',
    "rota" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "days" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
    "reward" INTEGER NOT NULL DEFAULT 0,
    "log" JSONB NOT NULL DEFAULT '[]',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FamilyChoreAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FamilyTemplate" (
    "id" TEXT NOT NULL,
    "name" JSONB NOT NULL,
    "summary" JSONB NOT NULL,
    "emoji" TEXT NOT NULL DEFAULT '🏡',
    "budget" JSONB NOT NULL DEFAULT '[]',
    "wallets" JSONB NOT NULL DEFAULT '[]',
    "bills" JSONB NOT NULL DEFAULT '[]',
    "chores" JSONB NOT NULL DEFAULT '[]',
    "goals" JSONB NOT NULL DEFAULT '[]',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "FamilyTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Family_code_key" ON "Family"("code");

-- CreateIndex
CREATE INDEX "FamilyMember_familyId_idx" ON "FamilyMember"("familyId");

-- CreateIndex
CREATE INDEX "FamilyMember_userId_idx" ON "FamilyMember"("userId");

-- CreateIndex
CREATE INDEX "FamilyWallet_familyId_idx" ON "FamilyWallet"("familyId");

-- CreateIndex
CREATE INDEX "FamilyTransaction_familyId_date_idx" ON "FamilyTransaction"("familyId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "FamilyBudget_familyId_month_key" ON "FamilyBudget"("familyId", "month");

-- CreateIndex
CREATE INDEX "FamilyBill_familyId_idx" ON "FamilyBill"("familyId");

-- CreateIndex
CREATE INDEX "FamilyGoal_familyId_idx" ON "FamilyGoal"("familyId");

-- CreateIndex
CREATE INDEX "FamilyDeposit_goalId_idx" ON "FamilyDeposit"("goalId");

-- CreateIndex
CREATE INDEX "Allowance_familyId_idx" ON "Allowance"("familyId");

-- CreateIndex
CREATE INDEX "SpendRequest_familyId_status_idx" ON "SpendRequest"("familyId", "status");

-- CreateIndex
CREATE INDEX "FamilyChoreAssignment_familyId_idx" ON "FamilyChoreAssignment"("familyId");

-- AddForeignKey
ALTER TABLE "FamilyMember" ADD CONSTRAINT "FamilyMember_familyId_fkey" FOREIGN KEY ("familyId") REFERENCES "Family"("id") ON DELETE CASCADE ON UPDATE CASCADE;
