-- Crash reporting: errors from phones, grouped.
CREATE TABLE "CrashGroup" (
    "id" TEXT NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "topFrame" TEXT NOT NULL DEFAULT '',
    "fatal" BOOLEAN NOT NULL DEFAULT false,
    "count" INTEGER NOT NULL DEFAULT 0,
    "users" INTEGER NOT NULL DEFAULT 0,
    "firstSeen" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeen" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "firstVersion" TEXT NOT NULL DEFAULT '',
    "lastVersion" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "note" TEXT,
    CONSTRAINT "CrashGroup_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "CrashGroup_fingerprint_key" ON "CrashGroup"("fingerprint");
CREATE INDEX "CrashGroup_status_lastSeen_idx" ON "CrashGroup"("status", "lastSeen");
CREATE TABLE "CrashEvent" (
    "id" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "userId" TEXT,
    "appVersion" TEXT NOT NULL,
    "build" TEXT NOT NULL DEFAULT '',
    "platform" TEXT NOT NULL,
    "osVersion" TEXT NOT NULL DEFAULT '',
    "device" TEXT NOT NULL DEFAULT '',
    "locale" TEXT NOT NULL DEFAULT '',
    "route" TEXT NOT NULL DEFAULT '',
    "message" TEXT NOT NULL,
    "stack" TEXT NOT NULL,
    "breadcrumbs" JSONB NOT NULL DEFAULT '[]',
    "extra" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CrashEvent_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "CrashEvent_groupId_createdAt_idx" ON "CrashEvent"("groupId", "createdAt");
CREATE INDEX "CrashEvent_createdAt_idx" ON "CrashEvent"("createdAt");
ALTER TABLE "CrashEvent" ADD CONSTRAINT "CrashEvent_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "CrashGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;
