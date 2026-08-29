import type { PrismaClient } from "@/lib/generated/prisma/client";

/** Truncates every table in the public schema (except Prisma's own migrations table).
 * Used by both the test suite (between tests, against rms_test) and the seed script
 * (so `pnpm db:seed` is safe to re-run without a separate `prisma migrate reset`). */
export async function resetAllTables(client: PrismaClient): Promise<void> {
  const tables = await client.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename NOT LIKE '\_prisma%'
  `;
  if (tables.length === 0) return;
  const names = tables.map((t) => `"${t.tablename}"`).join(", ");
  await client.$executeRawUnsafe(`TRUNCATE TABLE ${names} RESTART IDENTITY CASCADE`);
}
