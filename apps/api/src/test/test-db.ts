import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getDatabasePool } from "../infrastructure/database/pool.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MIGRATION_LOCK_ID = 42_070_001;

export function getSafeTestDatabaseUrl(): string {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) {
    throw new Error("TEST_DATABASE_URL must be set to run isolated API tests.");
  }
  const dbName = new URL(url).pathname.replace(/^\//, "");
  if (!dbName.toLowerCase().includes("test")) {
    throw new Error(
      `Refusing to run tests against non-test database "${dbName}". Database name must contain "test".`,
    );
  }
  return url;
}

/**
 * Applies SQL migrations against the isolated test database while holding a
 * PostgreSQL advisory lock so parallel Vitest worker files never race.
 */
export async function applyMigrationsToTestDb(): Promise<void> {
  const client = await getDatabasePool().connect();
  try {
    await client.query("SELECT pg_advisory_lock($1)", [MIGRATION_LOCK_ID]);
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        filename TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    const migrationsDir = path.resolve(__dirname, "../../migrations");
    const files = (await fs.readdir(migrationsDir)).filter((f) => f.endsWith(".sql")).sort();

    for (const filename of files) {
      const existing = await client.query("SELECT 1 FROM schema_migrations WHERE filename = $1", [
        filename,
      ]);
      if (existing.rowCount === 0) {
        const sql = await fs.readFile(path.join(migrationsDir, filename), "utf8");
        await client.query("BEGIN");
        try {
          await client.query(sql);
          await client.query("INSERT INTO schema_migrations (filename) VALUES ($1)", [filename]);
          await client.query("COMMIT");
        } catch (err) {
          await client.query("ROLLBACK");
          throw err;
        }
      }
    }
  } finally {
    await client.query("SELECT pg_advisory_unlock($1)", [MIGRATION_LOCK_ID]).catch(() => undefined);
    client.release();
  }
}
