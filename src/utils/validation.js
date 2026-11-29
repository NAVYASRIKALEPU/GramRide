import { ValidationError } from "./errors.js";

export const ALLOWED_VEHICLES = ["Auto", "Tractor", "School Van", "E-auto"];
export const ALLOWED_KINDS = ["Ride", "Cargo"];
export const ALLOWED_TRIP_STATUSES = ["Active", "Completed", "Cancelled"];
export const ALLOWED_ISSUE_TYPES = [
  "Overcharging",
  "Overcrowding / unsafe travel",
  "Driver delay / no-show",
  "Other safety concern",
];
export const ALLOWED_REPORT_STATUSES = ["Open", "Reviewed", "Resolved"];

function requireNonEmptyString(value, field, maxLen = 120) {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new ValidationError(`${field} must be a non-empty string.`);
  }
  const trimmed = value.trim();
  if (trimmed.length > maxLen) {
    throw new ValidationError(`${field} must be at most ${maxLen} characters.`);
  }
  return trimmed;
}

function optionalString(value, field, fallback = "", maxLen = 120) {
  if (value === undefined || value === null) {
    return fallback;
  }
  if (typeof value !== "string") {
    throw new ValidationError(`${field} must be a string.`);
  }
  const trimmed = value.trim();
  if (trimmed.length > maxLen) {
    throw new ValidationError(`${field} must be at most ${maxLen} characters.`);
  }
  return trimmed;
}

function parseInteger(value, field, { min = 0, max = 100000, defaultValue } = {}) {
  if (value === undefined || value === null || value === "") {
    if (defaultValue !== undefined) {
      return defaultValue;
    }
    throw new ValidationError(`${field} is required.`);
  }
  const num = Number(value);
  if (!Number.isInteger(num) || num < min || num > max) {
    throw new ValidationError(
      `${field} must be an integer between ${min} and ${max}.`,
    );
  }
  return num;
}

function validateEnum(value, field, allowed, defaultValue) {
  if (value === undefined || value === null || value === "") {
    if (defaultValue !== undefined) {
      return defaultValue;
    }
    throw new ValidationError(`${field} is required.`);
  }
  if (!allowed.includes(value)) {
    throw new ValidationError(
      `${field} must be one of: ${allowed.join(", ")}.`,
    );
  }
  return value;
}

function validateDateString(value, field) {
  const str = requireNonEmptyString(value, field, 20);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    throw new ValidationError(`${field} must use YYYY-MM-DD format.`);
  }
  return str;
}

/**
 * Validate and normalize payload for POST /api/trips.
 */
export function validateCreateTrip(body) {
  const id = body.id !== undefined ? requireNonEmptyString(body.id, "id", 64) : null;
  const driver = requireNonEmptyString(body.driver, "driver", 80);
  const vehicle = validateEnum(body.vehicle, "vehicle", ALLOWED_VEHICLES, "Auto");
  const from = requireNonEmptyString(body.from, "from", 80);
  const to = requireNonEmptyString(body.to, "to", 80);
  const via = optionalString(body.via, "via", "", 80);
  const date = validateDateString(body.date ?? "2026-11-20", "date");
  const time = requireNonEmptyString(body.time ?? "07:30 AM", "time", 30);
  const seats = parseInteger(body.seats, "seats", { min: 0, max: 100, defaultValue: 3 });
  const price = parseInteger(body.price, "price", { min: 1, max: 50000, defaultValue: 35 });
  const cargo = parseInteger(body.cargo, "cargo", { min: 0, max: 500, defaultValue: 0 });
  const kind = validateEnum(body.kind, "kind", ALLOWED_KINDS, "Ride");
  const rating = optionalString(
    body.rating !== undefined ? String(body.rating) : undefined,
    "rating",
    "New",
    16,
  );
  const returnTrip = Boolean(body.returnTrip);

  return {
    id,
    driver,
    vehicle,
    from,
    to,
    via,
    date,
    time,
    seats,
    price,
    cargo,
    kind,
    rating,
    returnTrip,
  };
}

/**
 * Validate partial updates for PATCH /api/trips/:id.
 */
export function validateUpdateTrip(body) {
  const patch = {};

  if (body.driver !== undefined) {
    patch.driver = requireNonEmptyString(body.driver, "driver", 80);
  }
  if (body.vehicle !== undefined) {
    patch.vehicle = validateEnum(body.vehicle, "vehicle", ALLOWED_VEHICLES);
  }
  if (body.from !== undefined) {
    patch.from = requireNonEmptyString(body.from, "from", 80);
  }
  if (body.to !== undefined) {
    patch.to = requireNonEmptyString(body.to, "to", 80);
  }
  if (body.via !== undefined) {
    patch.via = optionalString(body.via, "via", "", 80);
  }
  if (body.date !== undefined) {
    patch.date = validateDateString(body.date, "date");
  }
  if (body.time !== undefined) {
    patch.time = requireNonEmptyString(body.time, "time", 30);
  }
  if (body.seats !== undefined) {
    patch.seats = parseInteger(body.seats, "seats", { min: 0, max: 100 });
  }
  if (body.price !== undefined) {
    patch.price = parseInteger(body.price, "price", { min: 1, max: 50000 });
  }
  if (body.cargo !== undefined) {
    patch.cargo = parseInteger(body.cargo, "cargo", { min: 0, max: 500 });
  }
  if (body.kind !== undefined) {
    patch.kind = validateEnum(body.kind, "kind", ALLOWED_KINDS);
  }
  if (body.status !== undefined) {
    patch.status = validateEnum(body.status, "status", ALLOWED_TRIP_STATUSES);
  }
  if (body.returnTrip !== undefined) {
    patch.returnTrip = Boolean(body.returnTrip);
  }

  if (Object.keys(patch).length === 0) {
    throw new ValidationError("At least one updatable trip field must be provided.");
  }

  return patch;
}

/**
 * Validate and normalize payload for POST /api/bookings.
 */
export function validateCreateBooking(body) {
  const id = body.id !== undefined ? requireNonEmptyString(body.id, "id", 64) : null;
  const tripId = requireNonEmptyString(body.tripId, "tripId", 64);
  const passenger = requireNonEmptyString(body.passenger, "passenger", 80);
  const seats = parseInteger(body.seats, "seats", { min: 1, max: 100, defaultValue: 1 });
  const type =
    body.type !== undefined
      ? validateEnum(body.type, "type", ALLOWED_KINDS)
      : null;

  return {
    id,
    tripId,
    passenger,
    seats,
    type,
  };
}

/**
 * Validate and normalize payload for POST /api/reports.
 */
export function validateCreateReport(body) {
  const issueType = validateEnum(
    body.issueType ?? body.issue_type,
    "issueType",
    ALLOWED_ISSUE_TYPES,
  );
  const tripId =
    body.tripId !== undefined && body.tripId !== null && body.tripId !== ""
      ? requireNonEmptyString(body.tripId, "tripId", 64)
      : null;
  const reporterName = optionalString(
    body.reporterName ?? body.reporter_name,
    "reporterName",
    "",
    80,
  );
  const details = optionalString(body.details, "details", "", 500);

  return {
    issueType,
    tripId,
    reporterName,
    details,
  };
}

/**
 * Validate partial updates for PATCH /api/reports/:id.
 */
export function validateUpdateReport(body) {
  const patch = {};
  if (body.status !== undefined) {
    patch.status = validateEnum(body.status, "status", ALLOWED_REPORT_STATUSES);
  }
  if (body.details !== undefined) {
    patch.details = optionalString(body.details, "details", "", 500);
  }
  if (Object.keys(patch).length === 0) {
    throw new ValidationError("At least one updatable report field must be provided.");
  }
  return patch;
}
