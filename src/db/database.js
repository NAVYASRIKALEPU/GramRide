import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { DEFAULT_TRIPS } from "./seed.js";

const SCHEMA_SQL = `
  PRAGMA foreign_keys = ON;
  PRAGMA journal_mode = WAL;

  CREATE TABLE IF NOT EXISTS trips (
    id TEXT PRIMARY KEY,
    driver TEXT NOT NULL,
    vehicle TEXT NOT NULL,
    from_village TEXT NOT NULL,
    to_village TEXT NOT NULL,
    via_village TEXT NOT NULL DEFAULT '',
    travel_date TEXT NOT NULL,
    departure_time TEXT NOT NULL,
    seats INTEGER NOT NULL CHECK (seats >= 0),
    price INTEGER NOT NULL CHECK (price >= 1),
    cargo INTEGER NOT NULL DEFAULT 0 CHECK (cargo >= 0),
    kind TEXT NOT NULL CHECK (kind IN ('Ride', 'Cargo')),
    rating TEXT NOT NULL DEFAULT 'New',
    return_trip INTEGER NOT NULL DEFAULT 0 CHECK (return_trip IN (0, 1)),
    status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Completed', 'Cancelled')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_trips_route ON trips (from_village, to_village, travel_date);
  CREATE INDEX IF NOT EXISTS idx_trips_kind ON trips (kind);

  CREATE TABLE IF NOT EXISTS bookings (
    id TEXT PRIMARY KEY,
    trip_id TEXT NOT NULL,
    passenger TEXT NOT NULL,
    from_village TEXT NOT NULL,
    to_village TEXT NOT NULL,
    seats INTEGER NOT NULL CHECK (seats >= 1),
    total INTEGER NOT NULL CHECK (total >= 0),
    status TEXT NOT NULL DEFAULT 'Confirmed' CHECK (status IN ('Confirmed', 'Cancelled')),
    type TEXT NOT NULL CHECK (type IN ('Ride', 'Cargo')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (trip_id) REFERENCES trips(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_bookings_trip_id ON bookings (trip_id);
  CREATE INDEX IF NOT EXISTS idx_bookings_created_at ON bookings (created_at DESC);

  CREATE TABLE IF NOT EXISTS issue_reports (
    id TEXT PRIMARY KEY,
    issue_type TEXT NOT NULL,
    trip_id TEXT,
    reporter_name TEXT NOT NULL DEFAULT '',
    details TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'Open' CHECK (status IN ('Open', 'Reviewed', 'Resolved')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (trip_id) REFERENCES trips(id) ON DELETE SET NULL
  );

  CREATE INDEX IF NOT EXISTS idx_reports_created_at ON issue_reports (created_at DESC);
`;

/**
 * Open and initialize a SQLite database, creating tables and optionally seeding default trips.
 */
export function initDatabase({ dbPath, seedOnEmpty = true }) {
  if (dbPath !== ":memory:") {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec(SCHEMA_SQL);

  if (seedOnEmpty) {
    seedDefaultTrips(db);
  }

  return db;
}

/**
 * Insert the default pilot trips only when the trips table is empty.
 */
export function seedDefaultTrips(db, { force = false } = {}) {
  const countRow = db.prepare("SELECT COUNT(*) AS count FROM trips").get();
  if (!force && countRow.count > 0) {
    return 0;
  }

  const insert = db.prepare(`
    INSERT OR IGNORE INTO trips (
      id, driver, vehicle, from_village, to_village, via_village,
      travel_date, departure_time, seats, price, cargo, kind,
      rating, return_trip, status, created_at, updated_at
    ) VALUES (
      ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?, ?,
      ?, ?, 'Active', ?, ?
    )
  `);

  const baseTime = Date.parse("2026-11-20T05:00:00.000Z");
  let inserted = 0;

  withTransaction(db, () => {
    DEFAULT_TRIPS.forEach((trip, index) => {
      const ts = new Date(baseTime + index * 1000).toISOString();
      const result = insert.run(
        trip.id,
        trip.driver,
        trip.vehicle,
        trip.from,
        trip.to,
        trip.via,
        trip.date,
        trip.time,
        trip.seats,
        trip.price,
        trip.cargo,
        trip.kind,
        trip.rating,
        trip.returnTrip ? 1 : 0,
        ts,
        ts,
      );
      inserted += result.changes;
    });
  });

  return inserted;
}

/**
 * Run a synchronous callback inside an IMMEDIATE SQLite transaction.
 */
export function withTransaction(db, fn) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    try {
      db.exec("ROLLBACK");
    } catch {
      // Ignore rollback errors if transaction is already closed.
    }
    throw error;
  }
}
