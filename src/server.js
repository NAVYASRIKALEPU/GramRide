import { createApp } from "./app.js";

const app = createApp();

const { host, port } = await app.listen();
console.log(`GramRide backend listening on http://${host}:${port}`);

const shutdown = async (signal) => {
  console.log(`Received ${signal}, shutting down GramRide backend...`);
  await app.close();
  process.exit(0);
};

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
