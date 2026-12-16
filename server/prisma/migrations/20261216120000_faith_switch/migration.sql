-- Faith switch: a task remembers the faith it belongs to; tasks of another faith are hidden (not deleted) when the person changes faith.
ALTER TABLE "UserTask" ADD COLUMN "faith" TEXT;
ALTER TABLE "UserTask" ADD COLUMN "faithOff" BOOLEAN NOT NULL DEFAULT false;
-- Programs can belong to one faith (Qur'an programs are for Muslims).
ALTER TABLE "Program" ADD COLUMN "religionCode" TEXT;
UPDATE "Program" SET "religionCode" = 'ISLAM' WHERE "slug" LIKE 'quran%';
