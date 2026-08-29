import { PrismaClient } from "@/lib/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { resetAllTables } from "@/lib/db/resetAllTables";

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });

/** A dedicated client for tests, pointed at DATABASE_URL from .env.test (rms_test),
 * never the dev database. lib/prisma.ts's singleton also picks up .env.test's
 * DATABASE_URL when tests run, since Prisma reads process.env directly. */
export const testDb = new PrismaClient({ adapter });

export function resetDb(): Promise<void> {
  return resetAllTables(testDb);
}
