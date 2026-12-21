import { Db } from './db';

/**
 * Adds keys to a person's saved settings in one database step. Reading the settings and writing them all back loses any
 * change made in between (a new faith choice was once undone by the reminder call), so background writes use this.
 */
export async function mergeSettings(db: Db, uid: string, add: Record<string, unknown>): Promise<void> {
  await db.$executeRaw`UPDATE "Profile" SET "settings" = COALESCE("settings", '{}'::jsonb) || ${JSON.stringify(add)}::jsonb WHERE "userId" = ${uid}`;
}
