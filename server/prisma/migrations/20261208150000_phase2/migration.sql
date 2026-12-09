-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "Role" ADD VALUE 'REVIEWER_MEDICAL';
ALTER TYPE "Role" ADD VALUE 'REVIEWER_FAITH';

-- AlterEnum
ALTER TYPE "TxType" ADD VALUE 'TRANSFER';

-- AlterTable
ALTER TABLE "Achievement" ADD COLUMN     "criteria" JSONB,
ADD COLUMN     "detail" JSONB,
ADD COLUMN     "kind" TEXT NOT NULL DEFAULT 'GENERAL',
ADD COLUMN     "tier" TEXT NOT NULL DEFAULT 'BRONZE';

-- AlterTable
ALTER TABLE "ImportantDate" ADD COLUMN     "giftBudget" DECIMAL(12,2),
ADD COLUMN     "personId" TEXT;

-- AlterTable
ALTER TABLE "Program" ADD COLUMN     "areaId" TEXT,
ADD COLUMN     "audience" TEXT NOT NULL DEFAULT 'ALL',
ADD COLUMN     "schedule" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "variantOf" TEXT;

-- AlterTable
ALTER TABLE "SavingsGoal" ADD COLUMN     "deadline" DATE,
ADD COLUMN     "icon" TEXT NOT NULL DEFAULT 'piggy-bank',
ADD COLUMN     "preset" TEXT;

-- AlterTable
ALTER TABLE "Transaction" ADD COLUMN     "accountId" TEXT,
ADD COLUMN     "fee" DECIMAL(12,2),
ADD COLUMN     "occasionId" TEXT,
ADD COLUMN     "photoKey" TEXT,
ADD COLUMN     "recurringId" TEXT,
ADD COLUMN     "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "toAccountId" TEXT;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "activityState" TEXT NOT NULL DEFAULT 'ACTIVE',
ADD COLUMN     "alias" TEXT,
ADD COLUMN     "allowAsExample" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "allowShareInCards" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "areasOn" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "boardCountry" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "boardGlobal" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "boardHidden" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "boardHiddenReason" TEXT,
ADD COLUMN     "coachStyle" TEXT NOT NULL DEFAULT 'GENTLE',
ADD COLUMN     "country" TEXT NOT NULL DEFAULT 'BD',
ADD COLUMN     "district" TEXT,
ADD COLUMN     "easyMode" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "inviteCode" TEXT,
ADD COLUMN     "lastReengageAt" TIMESTAMP(3),
ADD COLUMN     "personaCode" TEXT,
ADD COLUMN     "recoveryUntil" DATE;

-- AlterTable
ALTER TABLE "UserTask" ADD COLUMN     "adjusted" JSONB,
ADD COLUMN     "areaId" TEXT,
ADD COLUMN     "circleId" TEXT,
ADD COLUMN     "planBlockId" TEXT,
ADD COLUMN     "routineId" TEXT;

-- CreateTable
CREATE TABLE "UserBadgeContext" (
    "userId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "context" JSONB NOT NULL,

    CONSTRAINT "UserBadgeContext_pkey" PRIMARY KEY ("userId","code")
);

-- CreateTable
CREATE TABLE "Area" (
    "code" TEXT NOT NULL,
    "name" JSONB NOT NULL,
    "icon" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "Area_pkey" PRIMARY KEY ("code")
);

-- CreateTable
CREATE TABLE "PersonaTemplate" (
    "code" TEXT NOT NULL,
    "name" JSONB NOT NULL,
    "summary" JSONB NOT NULL,
    "icon" TEXT NOT NULL DEFAULT 'user',
    "skeleton" JSONB NOT NULL DEFAULT '[]',
    "areas" TEXT[],
    "starter" JSONB NOT NULL DEFAULT '{}',
    "coachScript" JSONB NOT NULL DEFAULT '[]',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "PersonaTemplate_pkey" PRIMARY KEY ("code")
);

-- CreateTable
CREATE TABLE "Reminder" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "area" TEXT NOT NULL DEFAULT 'HEALTH',
    "kind" TEXT NOT NULL DEFAULT 'CUSTOM',
    "title" TEXT NOT NULL,
    "note" TEXT NOT NULL DEFAULT '',
    "times" TEXT[],
    "days" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "channel" TEXT NOT NULL DEFAULT 'PUSH',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "snoozedUntil" TIMESTAMP(3),
    "refId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Reminder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Friendship" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "friendId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "buddy" BOOLEAN NOT NULL DEFAULT false,
    "buddyCircleId" TEXT,
    "buddySince" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Friendship_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Referral" (
    "id" TEXT NOT NULL,
    "inviterId" TEXT NOT NULL,
    "inviteeId" TEXT NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'CODE',
    "cardId" TEXT,
    "qualifiedAt" TIMESTAMP(3),
    "rewardedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Referral_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Circle" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "emoji" TEXT NOT NULL DEFAULT '🌱',
    "purpose" TEXT NOT NULL DEFAULT 'CUSTOM',
    "target" JSONB NOT NULL DEFAULT '{}',
    "rules" JSONB NOT NULL DEFAULT '{}',
    "leaderId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "showRanks" BOOLEAN NOT NULL DEFAULT true,
    "pinned" TEXT,
    "checkIn" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Circle_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CircleMember" (
    "id" TEXT NOT NULL,
    "circleId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'MEMBER',
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "buddyId" TEXT,
    "buddyRequestTo" TEXT,
    "buddyChangedAt" TIMESTAMP(3),
    "muted" BOOLEAN NOT NULL DEFAULT false,
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "leftAt" TIMESTAMP(3),

    CONSTRAINT "CircleMember_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CirclePlan" (
    "id" TEXT NOT NULL,
    "circleId" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 0,
    "publishedAt" TIMESTAMP(3),

    CONSTRAINT "CirclePlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlanBlock" (
    "id" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "weekdays" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "startMin" INTEGER NOT NULL,
    "type" TEXT NOT NULL,
    "title" JSONB NOT NULL,
    "icon" TEXT NOT NULL DEFAULT 'check',
    "routineId" TEXT,
    "foodRef" TEXT,
    "amount" INTEGER,
    "weight" INTEGER NOT NULL DEFAULT 6,
    "order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "PlanBlock_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CircleMessage" (
    "id" TEXT NOT NULL,
    "circleId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'TEXT',
    "targetUserId" TEXT,
    "refId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CircleMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CircleDayStat" (
    "id" TEXT NOT NULL,
    "circleId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "avgScore" INTEGER NOT NULL,
    "fullDays" INTEGER NOT NULL,

    CONSTRAINT "CircleDayStat_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CircleTemplate" (
    "id" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "emoji" TEXT NOT NULL DEFAULT '🌱',
    "title" JSONB NOT NULL,
    "summary" JSONB NOT NULL,
    "target" JSONB NOT NULL DEFAULT '{}',
    "blocks" JSONB NOT NULL DEFAULT '[]',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "CircleTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ActivityItem" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "name" JSONB NOT NULL,
    "steps" JSONB NOT NULL DEFAULT '[]',
    "formCue" JSONB,
    "mistake" JSONB,
    "dose" JSONB NOT NULL DEFAULT '{}',
    "benefits" JSONB NOT NULL DEFAULT '[]',
    "safetyNote" JSONB,
    "contraindications" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "bodyAreas" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "equipment" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "difficulty" INTEGER NOT NULL DEFAULT 1,
    "met" DOUBLE PRECISION,
    "mediaKey" TEXT,
    "minAge" INTEGER,
    "original" TEXT,
    "translit" TEXT,
    "safetyLevel" TEXT NOT NULL DEFAULT 'GREEN',
    "status" "ContentStatus" NOT NULL DEFAULT 'PUBLISHED',
    "sources" JSONB NOT NULL DEFAULT '[]',
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),

    CONSTRAINT "ActivityItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GuidedRoutine" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "title" JSONB NOT NULL,
    "summary" JSONB NOT NULL,
    "durationMin" INTEGER NOT NULL DEFAULT 10,
    "difficulty" TEXT NOT NULL DEFAULT 'BEGINNER',
    "equipment" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "targetAreas" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "audience" TEXT NOT NULL DEFAULT 'ALL',
    "contraindications" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "coverKey" TEXT NOT NULL DEFAULT '',
    "premium" BOOLEAN NOT NULL DEFAULT false,
    "religionCode" TEXT,
    "mode" TEXT,
    "status" "ContentStatus" NOT NULL DEFAULT 'PUBLISHED',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "GuidedRoutine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RoutineStep" (
    "id" TEXT NOT NULL,
    "routineId" TEXT NOT NULL,
    "order" INTEGER NOT NULL,
    "itemSlug" TEXT NOT NULL,
    "reps" INTEGER,
    "sets" INTEGER,
    "durationSec" INTEGER,
    "restSec" INTEGER,
    "count" INTEGER,
    "side" TEXT NOT NULL DEFAULT 'NONE',

    CONSTRAINT "RoutineStep_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ActivitySession" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "routineId" TEXT NOT NULL,
    "userTaskId" TEXT,
    "date" DATE NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" TIMESTAMP(3),
    "stepsDone" INTEGER NOT NULL DEFAULT 0,
    "stepsTotal" INTEGER NOT NULL DEFAULT 0,
    "minutes" INTEGER NOT NULL DEFAULT 0,
    "skipped" JSONB NOT NULL DEFAULT '[]',
    "feedback" TEXT,
    "caloriesEst" INTEGER,
    "source" TEXT NOT NULL DEFAULT 'PLAYER',

    CONSTRAINT "ActivitySession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserBaseline" (
    "userId" TEXT NOT NULL,
    "computedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "avgScore" INTEGER NOT NULL,
    "stepsPerDay" INTEGER,
    "sessionsPerWeek" DOUBLE PRECISION NOT NULL,
    "sleepHours" DOUBLE PRECISION,
    "prayersPerDay" DOUBLE PRECISION,
    "waterPerDay" INTEGER,
    "weightKg" DOUBLE PRECISION,

    CONSTRAINT "UserBaseline_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "MilestoneRule" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "title" JSONB NOT NULL,
    "formula" JSONB NOT NULL,
    "copy" JSONB NOT NULL DEFAULT '{}',
    "icon" TEXT NOT NULL DEFAULT 'trophy',
    "safetyReview" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "MilestoneRule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserMilestone" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "ruleCode" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "target" JSONB NOT NULL,
    "reason" JSONB NOT NULL,
    "progress" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'NEXT',
    "reachedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserMilestone_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BoardEntry" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "window" TEXT NOT NULL,
    "periodKey" TEXT NOT NULL,
    "score" INTEGER NOT NULL,
    "consistency" INTEGER NOT NULL,
    "days" INTEGER NOT NULL DEFAULT 0,
    "rank" INTEGER,
    "hidden" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "BoardEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GymExercise" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" JSONB NOT NULL,
    "muscleGroup" TEXT NOT NULL,
    "equipment" TEXT NOT NULL,
    "cues" JSONB NOT NULL DEFAULT '[]',
    "mistakes" JSONB NOT NULL DEFAULT '[]',
    "mediaKey" TEXT,

    CONSTRAINT "GymExercise_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GymLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "exerciseId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "sets" JSONB NOT NULL,
    "oneRm" DOUBLE PRECISION,
    "note" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GymLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StepDay" (
    "userId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "steps" INTEGER NOT NULL,
    "distanceM" INTEGER NOT NULL DEFAULT 0,
    "goal" INTEGER NOT NULL DEFAULT 6000,
    "source" TEXT NOT NULL DEFAULT 'MANUAL',

    CONSTRAINT "StepDay_pkey" PRIMARY KEY ("userId","date")
);

-- CreateTable
CREATE TABLE "RunSession" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "durationSec" INTEGER NOT NULL,
    "distanceM" INTEGER NOT NULL,
    "avgPaceSec" INTEGER NOT NULL,
    "route" JSONB,
    "splits" JSONB NOT NULL DEFAULT '[]',
    "caloriesEst" INTEGER,
    "planCode" TEXT,

    CONSTRAINT "RunSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VitalLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "kind" TEXT NOT NULL,
    "value" DOUBLE PRECISION NOT NULL,
    "value2" DOUBLE PRECISION,

    CONSTRAINT "VitalLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuranSurah" (
    "number" INTEGER NOT NULL,
    "nameAr" TEXT NOT NULL,
    "name" JSONB NOT NULL,
    "meaning" JSONB NOT NULL,
    "ayahs" INTEGER NOT NULL,
    "revelation" TEXT NOT NULL,

    CONSTRAINT "QuranSurah_pkey" PRIMARY KEY ("number")
);

-- CreateTable
CREATE TABLE "QuranAyah" (
    "id" TEXT NOT NULL,
    "surah" INTEGER NOT NULL,
    "ayah" INTEGER NOT NULL,
    "arabic" TEXT NOT NULL,
    "bn" TEXT NOT NULL,
    "en" TEXT NOT NULL,
    "page" INTEGER NOT NULL DEFAULT 0,
    "juz" INTEGER NOT NULL DEFAULT 30,
    "audio" TEXT,

    CONSTRAINT "QuranAyah_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuranBookmark" (
    "userId" TEXT NOT NULL,
    "surah" INTEGER NOT NULL,
    "ayah" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QuranBookmark_pkey" PRIMARY KEY ("userId","surah","ayah")
);

-- CreateTable
CREATE TABLE "ReadingPlan" (
    "id" TEXT NOT NULL,
    "religionCode" TEXT NOT NULL,
    "title" JSONB NOT NULL,
    "summary" JSONB NOT NULL,
    "units" JSONB NOT NULL,
    "days" INTEGER NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "ReadingPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserReadingPlan" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "dayIndex" INTEGER NOT NULL DEFAULT 0,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastAt" TIMESTAMP(3),
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "UserReadingPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Dua" (
    "id" TEXT NOT NULL,
    "religionCode" TEXT NOT NULL DEFAULT 'ISLAM',
    "situation" TEXT NOT NULL,
    "title" JSONB NOT NULL,
    "original" TEXT NOT NULL,
    "translit" TEXT NOT NULL DEFAULT '',
    "bn" TEXT NOT NULL,
    "en" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "audioKey" TEXT,
    "status" "ContentStatus" NOT NULL DEFAULT 'PUBLISHED',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "Dua_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Festival" (
    "id" TEXT NOT NULL,
    "religionCode" TEXT,
    "title" JSONB NOT NULL,
    "date" DATE NOT NULL,
    "endDate" DATE,
    "kind" TEXT NOT NULL DEFAULT 'FESTIVAL',
    "mode" TEXT,
    "note" JSONB,

    CONSTRAINT "Festival_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RoutineTemplate" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "scope" TEXT NOT NULL DEFAULT 'DAY',
    "persona" TEXT,
    "name" JSONB NOT NULL,
    "summary" JSONB,
    "items" JSONB NOT NULL DEFAULT '[]',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "RoutineTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SelfCareArticle" (
    "id" TEXT NOT NULL,
    "area" TEXT NOT NULL DEFAULT 'MIND',
    "title" JSONB NOT NULL,
    "body" JSONB NOT NULL,
    "minutes" INTEGER NOT NULL DEFAULT 2,
    "sources" JSONB NOT NULL DEFAULT '[]',
    "status" "ContentStatus" NOT NULL DEFAULT 'PUBLISHED',
    "reviewedById" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "SelfCareArticle_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IdentityStatement" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "area" TEXT,
    "order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "IdentityStatement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Quote" (
    "id" TEXT NOT NULL,
    "text" JSONB NOT NULL,
    "author" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "religionScope" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "tone" TEXT NOT NULL DEFAULT 'ALL',
    "isActive" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "Quote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FoodItem" (
    "id" TEXT NOT NULL,
    "name" JSONB NOT NULL,
    "synonyms" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "group" TEXT NOT NULL,
    "per100g" JSONB NOT NULL,
    "gi" TEXT,
    "conditionTags" JSONB NOT NULL DEFAULT '[]',
    "portions" JSONB NOT NULL DEFAULT '[]',
    "season" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
    "priceBand" TEXT NOT NULL DEFAULT 'MID',
    "benefits" JSONB NOT NULL DEFAULT '[]',
    "cautions" JSONB NOT NULL DEFAULT '[]',
    "sources" JSONB NOT NULL DEFAULT '[]',
    "status" "ContentStatus" NOT NULL DEFAULT 'PUBLISHED',
    "reviewedById" TEXT,

    CONSTRAINT "FoodItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Dish" (
    "id" TEXT NOT NULL,
    "name" JSONB NOT NULL,
    "components" JSONB NOT NULL,
    "per100g" JSONB NOT NULL DEFAULT '{}',
    "servingG" INTEGER NOT NULL DEFAULT 250,
    "status" "ContentStatus" NOT NULL DEFAULT 'PUBLISHED',

    CONSTRAINT "Dish_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FoodLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "slot" TEXT NOT NULL,
    "foodItemId" TEXT,
    "dishId" TEXT,
    "title" TEXT NOT NULL,
    "grams" INTEGER NOT NULL,
    "kcal" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FoodLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HealthProfile" (
    "userId" TEXT NOT NULL,
    "ageBand" TEXT,
    "sex" TEXT,
    "heightCm" INTEGER,
    "weightKg" DOUBLE PRECISION,
    "pregnancy" TEXT,
    "conditions" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "medicinesEnc" TEXT,
    "allergies" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "restrictionsEnc" TEXT,
    "smoking" BOOLEAN,
    "canFast" BOOLEAN,
    "activity" TEXT NOT NULL DEFAULT 'LIGHT',
    "goal" TEXT NOT NULL DEFAULT 'WELLNESS',
    "edFlag" BOOLEAN NOT NULL DEFAULT false,
    "sick" BOOLEAN NOT NULL DEFAULT false,
    "sickSince" TIMESTAMP(3),
    "consentAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HealthProfile_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "ChildProfile" (
    "id" TEXT NOT NULL,
    "parentUserId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "birthYear" INTEGER NOT NULL,
    "conditions" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "heights" JSONB NOT NULL DEFAULT '[]',
    "weights" JSONB NOT NULL DEFAULT '[]',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChildProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ConditionRule" (
    "id" TEXT NOT NULL,
    "condition" TEXT NOT NULL,
    "title" JSONB NOT NULL,
    "food" JSONB NOT NULL DEFAULT '{}',
    "exercise" JSONB NOT NULL DEFAULT '{}',
    "hydration" JSONB NOT NULL DEFAULT '{}',
    "fasting" JSONB NOT NULL DEFAULT '{}',
    "redFlags" JSONB NOT NULL DEFAULT '[]',
    "tone" JSONB NOT NULL DEFAULT '{}',
    "doctorWhen" JSONB,
    "sources" JSONB NOT NULL DEFAULT '[]',
    "safetyLevel" TEXT NOT NULL DEFAULT 'AMBER',
    "status" "ContentStatus" NOT NULL DEFAULT 'DRAFT',
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),

    CONSTRAINT "ConditionRule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlanDecision" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "rulesApplied" TEXT[],
    "safetyLevel" TEXT NOT NULL,
    "summary" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PlanDecision_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Account" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'CASH',
    "opening" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "archived" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Account_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Debt" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "direction" TEXT NOT NULL,
    "person" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "dueDate" DATE,
    "note" TEXT NOT NULL DEFAULT '',
    "closed" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Debt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DebtPayment" (
    "id" TEXT NOT NULL,
    "debtId" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "date" DATE NOT NULL,

    CONSTRAINT "DebtPayment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OccasionBudget" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "occasion" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "startDate" DATE NOT NULL,
    "endDate" DATE NOT NULL,

    CONSTRAINT "OccasionBudget_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RecurringRule" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" "TxType" NOT NULL DEFAULT 'EXPENSE',
    "title" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "categoryId" TEXT,
    "accountId" TEXT,
    "freq" TEXT NOT NULL DEFAULT 'MONTHLY',
    "day" INTEGER NOT NULL DEFAULT 1,
    "nextDate" DATE NOT NULL,
    "autoPost" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "RecurringRule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SavingsDeposit" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "goalId" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "date" DATE NOT NULL,

    CONSTRAINT "SavingsDeposit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ZakatCalc" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "inputs" JSONB NOT NULL,
    "nisab" DECIMAL(14,2) NOT NULL,
    "zakat" DECIMAL(14,2) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ZakatCalc_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdImpression" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "placement" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "rewarded" BOOLEAN NOT NULL DEFAULT false,
    "rewardGranted" BOOLEAN NOT NULL DEFAULT false,
    "reward" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdImpression_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Person" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "relation" TEXT NOT NULL DEFAULT 'FAMILY',
    "phone" TEXT,
    "birthday" DATE,
    "anniversary" DATE,
    "city" TEXT,
    "notes" TEXT NOT NULL DEFAULT '',
    "lastContact" DATE,
    "callEvery" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Person_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Trip" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "destination" TEXT NOT NULL,
    "purpose" TEXT NOT NULL DEFAULT 'FAMILY',
    "startDate" DATE NOT NULL,
    "endDate" DATE NOT NULL,
    "budget" DECIMAL(12,2),
    "notes" TEXT NOT NULL DEFAULT '',
    "circleId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Trip_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TripItem" (
    "id" TEXT NOT NULL,
    "tripId" TEXT NOT NULL,
    "group" TEXT NOT NULL DEFAULT 'PACK',
    "title" TEXT NOT NULL,
    "day" INTEGER,
    "done" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "TripItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ListTemplate" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "title" JSONB NOT NULL,
    "summary" JSONB,
    "items" JSONB NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "ListTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BazarStaple" (
    "id" TEXT NOT NULL,
    "name" JSONB NOT NULL,
    "unit" TEXT NOT NULL,
    "perPerson" DOUBLE PRECISION NOT NULL,
    "run" TEXT NOT NULL DEFAULT 'MONTHLY',
    "pricePerUnit" INTEGER NOT NULL DEFAULT 0,
    "group" TEXT NOT NULL DEFAULT 'DRY',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "BazarStaple_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BazarPlan" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "month" TEXT NOT NULL,
    "familySize" INTEGER NOT NULL DEFAULT 4,
    "budget" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BazarPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BazarItem" (
    "id" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "stapleId" TEXT,
    "name" TEXT NOT NULL,
    "qty" DOUBLE PRECISION NOT NULL,
    "unit" TEXT NOT NULL,
    "run" TEXT NOT NULL DEFAULT 'MONTHLY',
    "price" INTEGER NOT NULL DEFAULT 0,
    "done" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "BazarItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PriceMemory" (
    "userId" TEXT NOT NULL,
    "item" TEXT NOT NULL,
    "unitPrice" INTEGER NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PriceMemory_pkey" PRIMARY KEY ("userId","item")
);

-- CreateTable
CREATE TABLE "ShareCard" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "theme" TEXT NOT NULL DEFAULT 'light',
    "payload" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "ShareCard_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ShareCardTemplate" (
    "id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "headlines" JSONB NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "ShareCardTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ShareEvent" (
    "id" TEXT NOT NULL,
    "cardId" TEXT,
    "code" TEXT,
    "channel" TEXT NOT NULL DEFAULT 'OTHER',
    "event" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ShareEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Reminder_userId_idx" ON "Reminder"("userId");

-- CreateIndex
CREATE INDEX "Friendship_friendId_idx" ON "Friendship"("friendId");

-- CreateIndex
CREATE UNIQUE INDEX "Friendship_userId_friendId_key" ON "Friendship"("userId", "friendId");

-- CreateIndex
CREATE UNIQUE INDEX "Referral_inviteeId_key" ON "Referral"("inviteeId");

-- CreateIndex
CREATE INDEX "Referral_inviterId_idx" ON "Referral"("inviterId");

-- CreateIndex
CREATE UNIQUE INDEX "Circle_code_key" ON "Circle"("code");

-- CreateIndex
CREATE INDEX "CircleMember_userId_idx" ON "CircleMember"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "CircleMember_circleId_userId_key" ON "CircleMember"("circleId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "CirclePlan_circleId_key" ON "CirclePlan"("circleId");

-- CreateIndex
CREATE INDEX "CircleMessage_circleId_createdAt_idx" ON "CircleMessage"("circleId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "CircleDayStat_circleId_date_key" ON "CircleDayStat"("circleId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "ActivityItem_slug_key" ON "ActivityItem"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "GuidedRoutine_slug_key" ON "GuidedRoutine"("slug");

-- CreateIndex
CREATE INDEX "ActivitySession_userId_date_idx" ON "ActivitySession"("userId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "MilestoneRule_code_key" ON "MilestoneRule"("code");

-- CreateIndex
CREATE INDEX "UserMilestone_userId_idx" ON "UserMilestone"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "UserMilestone_userId_ruleCode_key_key" ON "UserMilestone"("userId", "ruleCode", "key");

-- CreateIndex
CREATE INDEX "BoardEntry_scope_window_periodKey_score_idx" ON "BoardEntry"("scope", "window", "periodKey", "score" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "BoardEntry_userId_scope_window_periodKey_key" ON "BoardEntry"("userId", "scope", "window", "periodKey");

-- CreateIndex
CREATE UNIQUE INDEX "GymExercise_slug_key" ON "GymExercise"("slug");

-- CreateIndex
CREATE INDEX "GymLog_userId_date_idx" ON "GymLog"("userId", "date");

-- CreateIndex
CREATE INDEX "RunSession_userId_date_idx" ON "RunSession"("userId", "date");

-- CreateIndex
CREATE INDEX "VitalLog_userId_kind_date_idx" ON "VitalLog"("userId", "kind", "date");

-- CreateIndex
CREATE UNIQUE INDEX "QuranAyah_surah_ayah_key" ON "QuranAyah"("surah", "ayah");

-- CreateIndex
CREATE UNIQUE INDEX "UserReadingPlan_userId_planId_key" ON "UserReadingPlan"("userId", "planId");

-- CreateIndex
CREATE INDEX "RoutineTemplate_userId_idx" ON "RoutineTemplate"("userId");

-- CreateIndex
CREATE INDEX "IdentityStatement_userId_idx" ON "IdentityStatement"("userId");

-- CreateIndex
CREATE INDEX "FoodLog_userId_date_idx" ON "FoodLog"("userId", "date");

-- CreateIndex
CREATE INDEX "ChildProfile_parentUserId_idx" ON "ChildProfile"("parentUserId");

-- CreateIndex
CREATE UNIQUE INDEX "ConditionRule_condition_key" ON "ConditionRule"("condition");

-- CreateIndex
CREATE UNIQUE INDEX "PlanDecision_userId_date_key" ON "PlanDecision"("userId", "date");

-- CreateIndex
CREATE INDEX "Account_userId_idx" ON "Account"("userId");

-- CreateIndex
CREATE INDEX "Debt_userId_idx" ON "Debt"("userId");

-- CreateIndex
CREATE INDEX "OccasionBudget_userId_idx" ON "OccasionBudget"("userId");

-- CreateIndex
CREATE INDEX "RecurringRule_userId_idx" ON "RecurringRule"("userId");

-- CreateIndex
CREATE INDEX "SavingsDeposit_goalId_idx" ON "SavingsDeposit"("goalId");

-- CreateIndex
CREATE INDEX "ZakatCalc_userId_idx" ON "ZakatCalc"("userId");

-- CreateIndex
CREATE INDEX "AdImpression_userId_date_idx" ON "AdImpression"("userId", "date");

-- CreateIndex
CREATE INDEX "Person_userId_idx" ON "Person"("userId");

-- CreateIndex
CREATE INDEX "Trip_userId_idx" ON "Trip"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "BazarPlan_userId_month_key" ON "BazarPlan"("userId", "month");

-- CreateIndex
CREATE INDEX "ShareCard_userId_idx" ON "ShareCard"("userId");

-- CreateIndex
CREATE INDEX "ShareEvent_event_at_idx" ON "ShareEvent"("event", "at");

-- CreateIndex
CREATE INDEX "Transaction_userId_categoryId_date_idx" ON "Transaction"("userId", "categoryId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "User_inviteCode_key" ON "User"("inviteCode");

-- AddForeignKey
ALTER TABLE "CircleMember" ADD CONSTRAINT "CircleMember_circleId_fkey" FOREIGN KEY ("circleId") REFERENCES "Circle"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanBlock" ADD CONSTRAINT "PlanBlock_planId_fkey" FOREIGN KEY ("planId") REFERENCES "CirclePlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoutineStep" ADD CONSTRAINT "RoutineStep_routineId_fkey" FOREIGN KEY ("routineId") REFERENCES "GuidedRoutine"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DebtPayment" ADD CONSTRAINT "DebtPayment_debtId_fkey" FOREIGN KEY ("debtId") REFERENCES "Debt"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TripItem" ADD CONSTRAINT "TripItem_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BazarItem" ADD CONSTRAINT "BazarItem_planId_fkey" FOREIGN KEY ("planId") REFERENCES "BazarPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

