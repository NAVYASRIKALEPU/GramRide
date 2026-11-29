import { ValidationError } from "./errors.js";

const MAX_BODY_BYTES = 256 * 1024;

/**
 * Resolve the Access-Control-Allow-Origin header value for the incoming request.
 */
function resolveCorsOrigin(requestOrigin, configuredOrigin) {
  if (!configuredOrigin) {
    return null;
  }

  if (configuredOrigin === "*") {
    return requestOrigin || "*";
  }

  const allowed = configuredOrigin
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

  if (requestOrigin && allowed.includes(requestOrigin)) {
    return requestOrigin;
  }

  // Allow localhost origins during local frontend integration testing.
  if (
    requestOrigin &&
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(requestOrigin)
  ) {
    return requestOrigin;
  }

  return allowed[0] || null;
}

/**
 * Apply standard CORS and security headers to a response.
 */
export function applyCorsHeaders(req, res, configuredOrigin) {
  const origin = resolveCorsOrigin(req.headers.origin, configuredOrigin);
  if (origin) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    if (origin !== "*") {
      res.setHeader("Access-Control-Allow-Credentials", "true");
      res.setHeader("Vary", "Origin");
    }
  }
  res.setHeader(
    "Access-Control-Allow-Methods",
    "GET, POST, PATCH, PUT, DELETE, OPTIONS",
  );
  res.setHeader(
    "Access-Control-Allow-Headers",
    "Content-Type, Authorization, x-appdeploy-keys-prefix",
  );
}

/**
 * Send a JSON response with status code and headers.
 */
export function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Content-Length", Buffer.byteLength(body));
  res.end(body);
}

/**
 * Send an empty response (e.g., 204 No Content).
 */
export function sendNoContent(res) {
  res.statusCode = 204;
  res.end();
}

/**
 * Read and parse a JSON request body with size bounds.
 */
export async function readJsonBody(req) {
  const chunks = [];
  let totalBytes = 0;

  for await (const chunk of req) {
    totalBytes += chunk.length;
    if (totalBytes > MAX_BODY_BYTES) {
      throw new ValidationError("Request body exceeds 256 KB limit.");
    }
    chunks.push(chunk);
  }

  if (chunks.length === 0) {
    return {};
  }

  const raw = Buffer.concat(chunks).toString("utf8").trim();
  if (!raw) {
    return {};
  }

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new ValidationError("Request body must be valid JSON.");
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new ValidationError("Request body must be a JSON object.");
  }

  return parsed;
}
