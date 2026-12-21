import { createApp } from "./app.js";
import { getEnv } from "./config/env.js";
import { closeDatabasePool } from "./infrastructure/database/pool.js";
import { getLogger } from "./infrastructure/logger/logger.js";

function startServer(): void {
  // Validate required environment variables before accepting traffic.
  const env = getEnv();
  const logger = getLogger();
  const app = createApp();

  const server = app.listen(env.apiPort, () => {
    logger.info(
      { event: "server.started", port: env.apiPort, env: env.nodeEnv },
      "Briefline API listening",
    );
  });

  const shutdown = (signal: string) => {
    logger.info({ event: "server.stopping", signal }, "Graceful shutdown started");
    server.close(async () => {
      await closeDatabasePool();
      logger.info({ event: "server.stopped" }, "Briefline API stopped");
      process.exit(0);
    });

    setTimeout(() => {
      logger.error({ event: "server.force_exit" }, "Forced exit after shutdown timeout");
      process.exit(1);
    }, 10_000).unref();
  };

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
}

try {
  startServer();
} catch (error) {
  console.error(error instanceof Error ? error.message : "Failed to start API server");
  process.exit(1);
}
