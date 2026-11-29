import crypto from "node:crypto";
import { withTransaction } from "../db/database.js";
import { ConflictError, NotFoundError } from "../utils/errors.js";
import { formatTripRow } from "./tripService.js";

/**
 * Map a SQLite bookings row to the frontend's camelCase JSON shape.
 */
export function formatBookingRow(row) {
  return {
    id: row.id,
    tripId: row.trip_id,
    passenger: row.passenger,
    from: row.from_village,
    to: row.to_village,
    seats: row.seats,
    total: row.total,
    status: row.status,
    type: row.type,
    createdAt: row.created_at,
  };
}

/**
 * List bookings ordered newest-first, with optional filters.
 */
export function listBookings(db, filters = {}) {
  const conditions = [];
  const params = [];

  if (filters.tripId) {
    conditions.push("trip_id = ?");
    params.push(filters.tripId.trim());
  }
  if (filters.status) {
    conditions.push("status = ?");
    params.push(filters.status.trim());
  }
  if (filters.type) {
    conditions.push("type = ?");
    params.push(filters.type.trim());
  }

  const whereClause =
    conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  const rows = db
    .prepare(
      `SELECT * FROM bookings ${whereClause} ORDER BY created_at DESC, rowid DESC`,
    )
    .all(...params);

  return rows.map(formatBookingRow);
}

/**
 * Fetch a single booking by ID or throw NotFoundError.
 */
export function getBookingById(db, id) {
  const row = db.prepare("SELECT * FROM bookings WHERE id = ?").get(id);
  if (!row) {
    throw new NotFoundError(`Booking '${id}' not found.`);
  }
  return formatBookingRow(row);
}

/**
 * Create a booking atomically, checking capacity and decrementing trip seats or cargo slots.
 */
export function createBooking(db, input) {
  return withTransaction(db, () => {
    const tripRow = db
      .prepare("SELECT * FROM trips WHERE id = ?")
      .get(input.tripId);
    if (!tripRow) {
      throw new NotFoundError(`Trip '${input.tripId}' not found.`);
    }

    if (tripRow.status !== "Active") {
      throw new ConflictError(
        `Trip '${input.tripId}' is ${tripRow.status.toLowerCase()} and cannot be booked.`,
      );
    }

    const id =
      input.id ?? `b${Date.now()}-${crypto.randomBytes(2).toString("hex")}`;
    const existing = db.prepare("SELECT id FROM bookings WHERE id = ?").get(id);
    if (existing) {
      throw new ConflictError(`Booking '${id}' already exists.`);
    }

    const bookingType = input.type ?? tripRow.kind;
    const isCargo = bookingType === "Cargo";
    const available = isCargo ? tripRow.cargo : tripRow.seats;

    if (available < input.seats) {
      const unitLabel = isCargo ? "cargo slots" : "seats";
      throw new ConflictError(
        `Not enough ${unitLabel} available (requested ${input.seats}, available ${available}).`,
      );
    }

    const now = new Date().toISOString();
    const total = tripRow.price * input.seats;

    if (isCargo) {
      db.prepare(
        "UPDATE trips SET cargo = cargo - ?, updated_at = ? WHERE id = ?",
      ).run(input.seats, now, tripRow.id);
    } else {
      db.prepare(
        "UPDATE trips SET seats = seats - ?, updated_at = ? WHERE id = ?",
      ).run(input.seats, now, tripRow.id);
    }

    db.prepare(`
      INSERT INTO bookings (
        id, trip_id, passenger, from_village, to_village,
        seats, total, status, type, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'Confirmed', ?, ?, ?)
    `).run(
      id,
      tripRow.id,
      input.passenger,
      tripRow.from_village,
      tripRow.to_village,
      input.seats,
      total,
      bookingType,
      now,
      now,
    );

    const updatedTripRow = db
      .prepare("SELECT * FROM trips WHERE id = ?")
      .get(tripRow.id);
    const createdBookingRow = db
      .prepare("SELECT * FROM bookings WHERE id = ?")
      .get(id);

    return {
      booking: formatBookingRow(createdBookingRow),
      trip: formatTripRow(updatedTripRow),
    };
  });
}

/**
 * Cancel a confirmed booking and restore seats or cargo slots to the trip atomically.
 */
export function cancelBooking(db, id) {
  return withTransaction(db, () => {
    const bookingRow = db
      .prepare("SELECT * FROM bookings WHERE id = ?")
      .get(id);
    if (!bookingRow) {
      throw new NotFoundError(`Booking '${id}' not found.`);
    }

    if (bookingRow.status === "Cancelled") {
      throw new ConflictError(`Booking '${id}' is already cancelled.`);
    }

    const now = new Date().toISOString();
    db.prepare(
      "UPDATE bookings SET status = 'Cancelled', updated_at = ? WHERE id = ?",
    ).run(now, id);

    if (bookingRow.type === "Cargo") {
      db.prepare(
        "UPDATE trips SET cargo = cargo + ?, updated_at = ? WHERE id = ?",
      ).run(bookingRow.seats, now, bookingRow.trip_id);
    } else {
      db.prepare(
        "UPDATE trips SET seats = seats + ?, updated_at = ? WHERE id = ?",
      ).run(bookingRow.seats, now, bookingRow.trip_id);
    }

    const updatedBookingRow = db
      .prepare("SELECT * FROM bookings WHERE id = ?")
      .get(id);
    const updatedTripRow = db
      .prepare("SELECT * FROM trips WHERE id = ?")
      .get(bookingRow.trip_id);

    return {
      booking: formatBookingRow(updatedBookingRow),
      trip: updatedTripRow ? formatTripRow(updatedTripRow) : null,
    };
  });
}
