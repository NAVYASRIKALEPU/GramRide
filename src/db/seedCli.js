import { loadConfig } from "../config.js";
import { initDatabase, seedDefaultTrips } from "./database.js";

const config = loadConfig();
const db = initDatabase({ dbPath: config.dbPath, seedOnEmpty: false });
const inserted = seedDefaultTrips(db, { force: true });
db.close();

console.log(`Seeded ${inserted} default trips into ${config.dbPath}`);
