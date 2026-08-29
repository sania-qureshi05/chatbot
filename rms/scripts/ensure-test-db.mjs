// Creates the `rms_test` database if it doesn't exist yet, using the regular dev
// DATABASE_URL as an admin connection. Run before the test DB's own migrations
// (which need the database itself to already exist). See package.json's `pretest`.
import pg from "pg";

const adminUrl = process.env.DATABASE_URL;
if (!adminUrl) {
  console.error(
    "DATABASE_URL is not set (expected the dev database, used as an admin connection).",
  );
  process.exit(1);
}

const testDbName = "rms_test";

const client = new pg.Client({ connectionString: adminUrl });
await client.connect();
try {
  const { rowCount } = await client.query("SELECT 1 FROM pg_database WHERE datname = $1", [
    testDbName,
  ]);
  if (rowCount === 0) {
    await client.query(`CREATE DATABASE "${testDbName}"`);
    console.log(`Created database "${testDbName}".`);
  }
} finally {
  await client.end();
}
