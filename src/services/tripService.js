import crypto from "node:crypto";
import { ConflictError, NotFoundError } from "../utils/errors.js";

const PATCH_COLUMN_MAP = {
  driver: "driver",
  vehicle: "vehicle",
  from: "from_village",
  to: "to_village",
  via: "via_village",
  date: "travel_date",
  time: "departure_time",
  seats: "seats",
  price: "price",
  cargo: "cargo",
  kind: "kind",
  status: "status",
};

/**
 * Map a SQLite trips row to the frontend's camelCase JSON shape.
 */
export function formatTripRow(row) {
  const trip = {
    id: row.id,
    driver: row.driver,
    vehicle: row.vehicle,
    from: row.from_village,
    to: row.to_village,
    via: row.via_village,
    date: row.travel_date,
    time: row.departure_time,
    seats: row.seats,
    price: row.price,
    cargo: row.cargo,
    kind: row.kind,
    rating: row.rating,
    status: row.status,
  };
  if (row.return_trip === 1) {
    trip.returnTrip = true;
  }
  return trip;
}

/**
 * List trips with optional route, date, kind, vehicle, or status filters.
 */
export function listTrips(db, filters = {}) {
  const conditions = [];
  const params = [];

  if (filters.from && filters.from !== "Any village") {
    const pattern = `%${filters.from.trim().toLowerCase()}%`;
    conditions.push("(LOWER(from_village) LIKE ? OR LOWER(via_village) LIKE ?)");
    params.push(pattern, pattern);
  }

  if (filters.to && filters.to !== "Any destination") {
    const pattern = `%${filters.to.trim().toLowerCase()}%`;
    conditions.push("LOWER(to_village) LIKE ?");
    params.push(pattern);
  }

  if (filters.date) {
    conditions.push("travel_date = ?");
    params.push(filters.date.trim());
  }

  if (filters.kind && filters.kind !== "All") {
    conditions.push("kind = ?");
    params.push(filters.kind.trim());
  }

  if (filters.vehicle) {
    conditions.push("vehicle = ?");
    params.push(filters.vehicle.trim());
  }

  if (filters.driver) {
    conditions.push("LOWER(driver) LIKE ?");
    params.push(`%${filters.driver.trim().toLowerCase()}%`);
  }

  if (filters.status) {
    conditions.push("status = ?");
    params.push(filters.status.trim());
  }

  const whereClause =
    conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  const rows = db
    .prepare(`SELECT * FROM trips ${whereClause} ORDER BY created_at ASC, rowid ASC`)
    .all(...params);

  return rows.map(formatTripRow);
}

/**
 * Fetch a single trip by ID or throw NotFoundError.
 */
export function getTripById(db, id) {
  const row = db.prepare("SELECT * FROM trips WHERE id = ?").get(id);
  if (!row) {
    throw new NotFoundError(`Trip '${id}' not found.`);
  }
  return formatTripRow(row);
}

/**
 * Create a new community trip listing.
 */
export function createTrip(db, input) {
  const id = input.id ?? `t${Date.now()}-${crypto.randomBytes(2).toString("hex")}`;
  const existing = db.prepare("SELECT id FROM trips WHERE id = ?").get(id);
  if (existing) {
    throw new ConflictError(`Trip '${id}' already exists.`);
  }

  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO trips (
      id, driver, vehicle, from_village, to_village, via_village,
      travel_date, departure_time, seats, price, cargo, kind,
      rating, return_trip, status, created_at, updated_at
    ) VALUES (
      ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?, ?,
      ?, ?, 'Active', ?, ?
    )
  `).run(
    id,
    input.driver,
    input.vehicle,
    input.from,
    input.to,
    input.via,
    input.date,
    input.time,
    input.seats,
    input.price,
    input.cargo,
    input.kind,
    input.rating,
    input.returnTrip ? 1 : 0,
    now,
    now,
  );

  return getTripById(db, id);
}

/**
 * Partially update an existing trip.
 */
export function updateTrip(db, id, patch) {
  getTripById(db, id);

  const assignments = [];
  const params = [];

  for (const [key, value] of Object.entries(patch)) {
    if (key === "returnTrip") {
      assignments.push("return_trip = ?");
      params.push(value ? 1 : 0);
      continue;
    }
    const col = PATCH_COLUMN_MAP[key];
    if (col) {
      assignments.push(`${col} = ?`);
      params.push(value);
    }
  }

  assignments.push("updated_at = ?");
  params.push(new Date().toISOString(), id);

  db.prepare(`UPDATE trips SET ${assignments.join(", ")} WHERE id = ?`).run(
    ...params,
  );

  return getTripById(db, id);
}

/**
 * Delete a trip by ID.
 */
export function deleteTrip(db, id) {
  const result = db.prepare("DELETE FROM trips WHERE id = ?").run(id);
  if (result.changes === 0) {
    throw new NotFoundError(`Trip '${id}' not found.`);
  }
  return { deleted: true, id };
}
