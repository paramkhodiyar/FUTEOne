import pg from "pg";
import { getEnv } from "../../config/env.js";
import { getLogger } from "../logger/logger.js";

const { Pool } = pg;

let pool: pg.Pool | null = null;

export function getDatabasePool(): pg.Pool {
  if (!pool) {
    const env = getEnv();
    pool = new Pool({
      connectionString: env.databaseUrl,
      max: env.pgPoolMax,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
      ssl: env.pgSsl ? { rejectUnauthorized: true } : false,
    });

    pool.on("error", (err) => {
      // Log only safe error metadata — never connection strings or credentials.
      getLogger().error(
        { event: "db.pool_error", code: (err as { code?: string }).code, message: err.message },
        "Unexpected idle PostgreSQL client error",
      );
    });
  }
  return pool;
}

export async function checkDatabaseConnection(): Promise<boolean> {
  try {
    await getDatabasePool().query("SELECT 1");
    return true;
  } catch (err) {
    getLogger().warn(
      { event: "db.health_check_failed", code: (err as { code?: string }).code },
      "Database health check failed",
    );
    return false;
  }
}

export async function closeDatabasePool(): Promise<void> {
  if (pool) {
    const activePool = pool;
    pool = null;
    await activePool.end();
  }
}
