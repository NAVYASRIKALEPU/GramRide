import {
  cancelBooking,
  createBooking,
  getBookingById,
  listBookings,
} from "../services/bookingService.js";
import {
  createReport,
  getReportById,
  listReports,
  updateReport,
} from "../services/reportService.js";
import { getNetworkStats } from "../services/statsService.js";
import {
  createTrip,
  deleteTrip,
  getTripById,
  listTrips,
  updateTrip,
} from "../services/tripService.js";
import { HttpError, NotFoundError } from "../utils/errors.js";
import {
  applyCorsHeaders,
  readJsonBody,
  sendJson,
  sendNoContent,
} from "../utils/http.js";
import { tryServeStatic } from "../utils/static.js";
import {
  validateCreateBooking,
  validateCreateReport,
  validateCreateTrip,
  validateUpdateReport,
  validateUpdateTrip,
} from "../utils/validation.js";

function normalizePathname(pathname, appPrefix) {
  if (appPrefix && pathname.startsWith(appPrefix)) {
    const stripped = pathname.slice(appPrefix.length);
    return stripped.length > 0 ? stripped : "/";
  }
  return pathname;
}

function queryToObject(searchParams) {
  const filters = {};
  for (const [key, value] of searchParams.entries()) {
    if (value !== "") {
      filters[key] = value;
    }
  }
  return filters;
}

function matchPath(pattern, pathname) {
  const regex = new RegExp(`^${pattern}$`);
  return regex.exec(pathname);
}

/**
 * Create the main HTTP request handler bound to a SQLite database and config.
 */
export function createRequestHandler({ db, config }) {
  return async (req, res) => {
    applyCorsHeaders(req, res, config.corsOrigin);

    if (req.method === "OPTIONS") {
      sendNoContent(res);
      return;
    }

    try {
      const url = new URL(
        req.url || "/",
        `http://${req.headers.host || "localhost"}`,
      );
      const pathname = normalizePathname(url.pathname, config.appPrefix);
      const query = queryToObject(url.searchParams);
      const method = req.method || "GET";

      if (pathname === "/_warmup" && method === "GET") {
        sendNoContent(res);
        return;
      }

      if (
        (pathname === "/api" ||
          pathname === "/health" ||
          pathname === "/api/health") &&
        method === "GET"
      ) {
        db.prepare("SELECT 1").get();
        sendJson(res, 200, {
          name: "gramride-backend",
          status: "ok",
          timestamp: new Date().toISOString(),
          endpoints: [
            "GET /api/trips",
            "POST /api/trips",
            "GET /api/trips/:id",
            "PATCH /api/trips/:id",
            "DELETE /api/trips/:id",
            "GET /api/bookings",
            "POST /api/bookings",
            "GET /api/bookings/:id",
            "PATCH /api/bookings/:id/cancel",
            "GET /api/reports",
            "POST /api/reports",
            "GET /api/reports/:id",
            "PATCH /api/reports/:id",
            "GET /api/stats",
          ],
        });
        return;
      }

      // Trips
      if (pathname === "/api/trips" && method === "GET") {
        sendJson(res, 200, listTrips(db, query));
        return;
      }

      if (pathname === "/api/trips" && method === "POST") {
        const body = await readJsonBody(req);
        const input = validateCreateTrip(body);
        const trip = createTrip(db, input);
        sendJson(res, 201, { trip });
        return;
      }

      let match = matchPath("/api/trips/([^/]+)", pathname);
      if (match) {
        const tripId = decodeURIComponent(match[1]);
        if (method === "GET") {
          sendJson(res, 200, { trip: getTripById(db, tripId) });
          return;
        }
        if (method === "PATCH") {
          const body = await readJsonBody(req);
          const patch = validateUpdateTrip(body);
          sendJson(res, 200, { trip: updateTrip(db, tripId, patch) });
          return;
        }
        if (method === "DELETE") {
          sendJson(res, 200, deleteTrip(db, tripId));
          return;
        }
      }

      // Bookings
      if (pathname === "/api/bookings" && method === "GET") {
        sendJson(res, 200, listBookings(db, query));
        return;
      }

      if (pathname === "/api/bookings" && method === "POST") {
        const body = await readJsonBody(req);
        const input = validateCreateBooking(body);
        const result = createBooking(db, input);
        sendJson(res, 201, result);
        return;
      }

      match = matchPath("/api/bookings/([^/]+)/cancel", pathname);
      if (match && method === "PATCH") {
        const bookingId = decodeURIComponent(match[1]);
        sendJson(res, 200, cancelBooking(db, bookingId));
        return;
      }

      match = matchPath("/api/bookings/([^/]+)", pathname);
      if (match && method === "GET") {
        const bookingId = decodeURIComponent(match[1]);
        sendJson(res, 200, { booking: getBookingById(db, bookingId) });
        return;
      }

      // Helpdesk Issue Reports
      if (pathname === "/api/reports" && method === "GET") {
        sendJson(res, 200, { reports: listReports(db, query) });
        return;
      }

      if (pathname === "/api/reports" && method === "POST") {
        const body = await readJsonBody(req);
        const input = validateCreateReport(body);
        const report = createReport(db, input);
        sendJson(res, 201, { report });
        return;
      }

      match = matchPath("/api/reports/([^/]+)", pathname);
      if (match) {
        const reportId = decodeURIComponent(match[1]);
        if (method === "GET") {
          sendJson(res, 200, { report: getReportById(db, reportId) });
          return;
        }
        if (method === "PATCH") {
          const body = await readJsonBody(req);
          const patch = validateUpdateReport(body);
          sendJson(res, 200, { report: updateReport(db, reportId, patch) });
          return;
        }
      }

      // Stats
      if (pathname === "/api/stats" && method === "GET") {
        sendJson(res, 200, getNetworkStats(db));
        return;
      }

      if (method === "GET" && tryServeStatic(pathname, res)) {
        return;
      }

      throw new NotFoundError(`Route '${method} ${pathname}' not found.`);
    } catch (error) {
      if (error instanceof HttpError) {
        sendJson(res, error.status, {
          error: {
            code: error.code,
            message: error.message,
            ...(error.details !== undefined ? { details: error.details } : {}),
          },
        });
        return;
      }

      console.error("Unhandled request error:", error);
      sendJson(res, 500, {
        error: {
          code: "INTERNAL_ERROR",
          message: "An unexpected server error occurred.",
        },
      });
    }
  };
}
