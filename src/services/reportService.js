import crypto from "node:crypto";
import { NotFoundError } from "../utils/errors.js";

/**
 * Map a SQLite issue_reports row to camelCase JSON.
 */
export function formatReportRow(row) {
  return {
    id: row.id,
    issueType: row.issue_type,
    tripId: row.trip_id,
    reporterName: row.reporter_name,
    details: row.details,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * List village helpdesk issue reports ordered newest-first.
 */
export function listReports(db, filters = {}) {
  const conditions = [];
  const params = [];

  if (filters.status) {
    conditions.push("status = ?");
    params.push(filters.status.trim());
  }
  if (filters.issueType) {
    conditions.push("issue_type = ?");
    params.push(filters.issueType.trim());
  }

  const whereClause =
    conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  const rows = db
    .prepare(
      `SELECT * FROM issue_reports ${whereClause} ORDER BY created_at DESC, rowid DESC`,
    )
    .all(...params);

  return rows.map(formatReportRow);
}

/**
 * Fetch a single issue report by ID.
 */
export function getReportById(db, id) {
  const row = db.prepare("SELECT * FROM issue_reports WHERE id = ?").get(id);
  if (!row) {
    throw new NotFoundError(`Report '${id}' not found.`);
  }
  return formatReportRow(row);
}

/**
 * Record a village helpdesk issue report.
 */
export function createReport(db, input) {
  if (input.tripId) {
    const trip = db
      .prepare("SELECT id FROM trips WHERE id = ?")
      .get(input.tripId);
    if (!trip) {
      throw new NotFoundError(`Referenced trip '${input.tripId}' not found.`);
    }
  }

  const id = `r${Date.now()}-${crypto.randomBytes(2).toString("hex")}`;
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO issue_reports (
      id, issue_type, trip_id, reporter_name, details, status, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, 'Open', ?, ?)
  `).run(
    id,
    input.issueType,
    input.tripId,
    input.reporterName,
    input.details,
    now,
    now,
  );

  return getReportById(db, id);
}

/**
 * Update report status or notes.
 */
export function updateReport(db, id, patch) {
  getReportById(db, id);

  const assignments = [];
  const params = [];

  if (patch.status !== undefined) {
    assignments.push("status = ?");
    params.push(patch.status);
  }
  if (patch.details !== undefined) {
    assignments.push("details = ?");
    params.push(patch.details);
  }

  assignments.push("updated_at = ?");
  params.push(new Date().toISOString(), id);

  db.prepare(
    `UPDATE issue_reports SET ${assignments.join(", ")} WHERE id = ?`,
  ).run(...params);

  return getReportById(db, id);
}
