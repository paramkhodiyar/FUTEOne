import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { closeDatabasePool, getDatabasePool } from "./pool.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MIGRATIONS_DIR = path.resolve(__dirname, "../../../migrations");

async function ensureMigrationsTable(): Promise<void> {
  await getDatabasePool().query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
}

async function listMigrationFiles(): Promise<string[]> {
  const entries = await fs.readdir(MIGRATIONS_DIR, { withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile() && entry.name.endsWith(".sql"))
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b));
}

async function getAppliedMigrations(): Promise<Set<string>> {
  const result = await getDatabasePool().query<{ filename: string }>(
    "SELECT filename FROM schema_migrations ORDER BY filename ASC",
  );
  return new Set(result.rows.map((row) => row.filename));
}

async function runUp(): Promise<void> {
  await ensureMigrationsTable();
  const files = await listMigrationFiles();
  const applied = await getAppliedMigrations();
  const pending = files.filter((file) => !applied.has(file));

  if (pending.length === 0) {
    console.warn("Migrations: database is already up to date.");
    return;
  }

  for (const filename of pending) {
    const filePath = path.join(MIGRATIONS_DIR, filename);
    const sql = await fs.readFile(filePath, "utf8");
    const client = await getDatabasePool().connect();

    try {
      await client.query("BEGIN");
      await client.query(sql);
      await client.query("INSERT INTO schema_migrations (filename) VALUES ($1)", [filename]);
      await client.query("COMMIT");
      console.warn(`Migrations: applied ${filename}`);
    } catch (error) {
      await client.query("ROLLBACK");
      throw new Error(`Failed to apply migration ${filename}`, { cause: error });
    } finally {
      client.release();
    }
  }
}

async function runStatus(): Promise<void> {
  await ensureMigrationsTable();
  const files = await listMigrationFiles();
  const applied = await getAppliedMigrations();

  for (const filename of files) {
    const state = applied.has(filename) ? "applied" : "pending";
    console.warn(`[${state}] ${filename}`);
  }
}

const command = process.argv[2] ?? "up";

async function main(): Promise<void> {
  try {
    if (command === "up") {
      await runUp();
    } else if (command === "status") {
      await runStatus();
    } else {
      throw new Error(`Unknown migrate command "${command}". Use "up" or "status".`);
    }
  } finally {
    await closeDatabasePool();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : "Migration failed");
  process.exit(1);
});
