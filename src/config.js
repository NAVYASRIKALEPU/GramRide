import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, "..");

/**
 * Load runtime configuration from environment variables with safe defaults.
 */
export function loadConfig(overrides = {}) {
  const port = Number(overrides.port ?? process.env.PORT ?? 4000);
  const host = overrides.host ?? process.env.HOST ?? "127.0.0.1";
  const dbPath =
    overrides.dbPath ??
    process.env.DB_PATH ??
    path.join(PROJECT_ROOT, "data", "gramride.db");
  const corsOrigin =
    overrides.corsOrigin ??
    process.env.CORS_ORIGIN ??
    "https://gramride-sswmff.v2.appdeploy.ai";
  const seedOnEmpty =
    overrides.seedOnEmpty ??
    (process.env.SEED_ON_EMPTY !== undefined
      ? process.env.SEED_ON_EMPTY !== "false"
      : true);

  return {
    port,
    host,
    dbPath,
    corsOrigin,
    seedOnEmpty,
    appPrefix: "/app/gramride-sswmff",
  };
}
