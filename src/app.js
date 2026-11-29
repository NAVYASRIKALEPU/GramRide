import http from "node:http";
import { loadConfig } from "./config.js";
import { initDatabase } from "./db/database.js";
import { createRequestHandler } from "./routes/router.js";

/**
 * Create a self-contained GramRide server instance with database lifecycle helpers.
 */
export function createApp(overrides = {}) {
  const config = loadConfig(overrides);
  const db = initDatabase({
    dbPath: config.dbPath,
    seedOnEmpty: config.seedOnEmpty,
  });

  const handler = createRequestHandler({ db, config });
  const server = http.createServer(handler);

  return {
    config,
    db,
    server,
    async listen(port = config.port, host = config.host) {
      await new Promise((resolve, reject) => {
        server.once("error", reject);
        server.listen(port, host, () => {
          server.off("error", reject);
          resolve();
        });
      });
      const address = server.address();
      return {
        port: typeof address === "object" && address ? address.port : port,
        host,
      };
    },
    async close() {
      await new Promise((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
      db.close();
    },
  };
}
