import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { createApp } from "../src/app.js";

describe("GramRide Backend API", () => {
  let app;
  let baseUrl;

  beforeEach(async () => {
    app = createApp({ dbPath: ":memory:", seedOnEmpty: true });
    const { port } = await app.listen(0, "127.0.0.1");
    baseUrl = `http://127.0.0.1:${port}`;
  });

  afterEach(async () => {
    await app.close();
  });

  async function request(path, options = {}) {
    const response = await fetch(`${baseUrl}${path}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        Origin: "https://gramride-sswmff.v2.appdeploy.ai",
        ...(options.headers ?? {}),
      },
    });
    const text = await response.text();
    const body = text ? JSON.parse(text) : null;
    return { status: response.status, headers: response.headers, body };
  }

  it("serves health, warmup, and CORS preflight", async () => {
    const health = await request("/api/health");
    assert.equal(health.status, 200);
    assert.equal(health.body.status, "ok");
    assert.equal(
      health.headers.get("access-control-allow-origin"),
      "https://gramride-sswmff.v2.appdeploy.ai",
    );
    assert.equal(
      health.headers.get("access-control-allow-credentials"),
      "true",
    );

    const warmup = await fetch(`${baseUrl}/app/gramride-sswmff/_warmup`);
    assert.equal(warmup.status, 204);

    const preflight = await fetch(`${baseUrl}/api/trips`, {
      method: "OPTIONS",
      headers: { Origin: "https://gramride-sswmff.v2.appdeploy.ai" },
    });
    assert.equal(preflight.status, 204);
  });

  it("seeds default pilot trips and supports corridor/via/kind filtering", async () => {
    const all = await request("/api/trips");
    assert.equal(all.status, 200);
    assert.equal(Array.isArray(all.body), true);
    assert.equal(all.body.length, 13);
    assert.equal(all.body[0].id, "t1");
    assert.equal(all.body[3].returnTrip, true);

    // Matches frontend behavior: from=Kothapeta matches t1, t6, t13 (from) & t3 (via) when to=Amalapuram
    const corridor = await request("/api/trips?from=Kothapeta&to=Amalapuram");
    assert.equal(corridor.status, 200);
    assert.deepEqual(
      corridor.body.map((t) => t.id),
      ["t1", "t3", "t6", "t13"],
    );

    const cargoOnly = await request("/api/trips?kind=Cargo");
    assert.equal(cargoOnly.status, 200);
    assert.deepEqual(
      cargoOnly.body.map((t) => t.id),
      ["t3", "t6", "t8", "t12"],
    );

    // Works via AppDeploy app prefix too
    const prefixed = await request("/app/gramride-sswmff/api/trips");
    assert.equal(prefixed.status, 200);
    assert.equal(prefixed.body.length, 13);
  });

  it("creates, updates, and deletes trips with validation", async () => {
    const invalid = await request("/api/trips", {
      method: "POST",
      body: JSON.stringify({
        driver: "Ravi",
        vehicle: "Helicopter",
        from: "Kothapeta",
        to: "Amalapuram",
      }),
    });
    assert.equal(invalid.status, 400);
    assert.equal(invalid.body.error.code, "VALIDATION_ERROR");

    const created = await request("/api/trips", {
      method: "POST",
      body: JSON.stringify({
        id: "t1796000000000",
        driver: "Nagesh",
        vehicle: "E-auto",
        from: "Kothapeta",
        to: "Amalapuram",
        via: "Ainavilli",
        date: "2026-11-21",
        time: "07:30 AM",
        seats: 4,
        price: 35,
        cargo: 2,
        kind: "Ride",
        rating: "New",
      }),
    });
    assert.equal(created.status, 201);
    assert.equal(created.body.trip.id, "t1796000000000");
    assert.equal(created.body.trip.driver, "Nagesh");

    const duplicate = await request("/api/trips", {
      method: "POST",
      body: JSON.stringify({
        id: "t1796000000000",
        driver: "Nagesh",
        vehicle: "E-auto",
        from: "Kothapeta",
        to: "Amalapuram",
      }),
    });
    assert.equal(duplicate.status, 409);

    const updated = await request("/api/trips/t1796000000000", {
      method: "PATCH",
      body: JSON.stringify({ seats: 6, price: 30 }),
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.body.trip.seats, 6);
    assert.equal(updated.body.trip.price, 30);

    const deleted = await request("/api/trips/t1796000000000", {
      method: "DELETE",
    });
    assert.equal(deleted.status, 200);
    assert.equal(deleted.body.deleted, true);

    const missing = await request("/api/trips/t1796000000000");
    assert.equal(missing.status, 404);
  });

  it("handles atomic ride and cargo bookings, prevents overbooking, and restores capacity on cancel", async () => {
    // Ride booking on t1 (3 seats @ ₹35)
    const rideBooking = await request("/api/bookings", {
      method: "POST",
      body: JSON.stringify({
        id: "b1001",
        tripId: "t1",
        passenger: "Sita Devi",
        from: "Kothapeta",
        to: "Amalapuram",
        seats: 2,
        total: 70,
        status: "Confirmed",
        type: "Ride",
      }),
    });
    assert.equal(rideBooking.status, 201);
    assert.equal(rideBooking.body.booking.id, "b1001");
    assert.equal(rideBooking.body.booking.total, 70);
    assert.equal(rideBooking.body.trip.seats, 1);

    // Overbooking t1 (only 1 seat left) must fail with 409
    const overbook = await request("/api/bookings", {
      method: "POST",
      body: JSON.stringify({
        tripId: "t1",
        passenger: "Raju",
        seats: 2,
      }),
    });
    assert.equal(overbook.status, 409);

    // Cargo booking on t3 (18 cargo slots @ ₹25) decrements cargo, not seats
    const cargoBooking = await request("/api/bookings", {
      method: "POST",
      body: JSON.stringify({
        id: "b1002",
        tripId: "t3",
        passenger: "Geya",
        seats: 5,
        type: "Cargo",
      }),
    });
    assert.equal(cargoBooking.status, 201);
    assert.equal(cargoBooking.body.booking.total, 125);
    assert.equal(cargoBooking.body.trip.cargo, 13);
    assert.equal(cargoBooking.body.trip.seats, 1);

    // List bookings newest-first as raw array
    const list = await request("/api/bookings");
    assert.equal(list.status, 200);
    assert.equal(Array.isArray(list.body), true);
    assert.deepEqual(
      list.body.map((b) => b.id),
      ["b1002", "b1001"],
    );

    // Cancel ride booking restores seats
    const cancelled = await request("/api/bookings/b1001/cancel", {
      method: "PATCH",
    });
    assert.equal(cancelled.status, 200);
    assert.equal(cancelled.body.booking.status, "Cancelled");
    assert.equal(cancelled.body.trip.seats, 3);

    // Double cancel fails with 409
    const doubleCancel = await request("/api/bookings/b1001/cancel", {
      method: "PATCH",
    });
    assert.equal(doubleCancel.status, 409);
  });

  it("persists helpdesk issue reports and computes network KPIs", async () => {
    const badReport = await request("/api/reports", {
      method: "POST",
      body: JSON.stringify({ issueType: "Invalid reason" }),
    });
    assert.equal(badReport.status, 400);

    const report = await request("/api/reports", {
      method: "POST",
      body: JSON.stringify({
        issueType: "Overcharging",
        tripId: "t2",
        reporterName: "Panchayat Volunteer",
        details: "Asked ₹60 instead of ₹40",
      }),
    });
    assert.equal(report.status, 201);
    assert.equal(report.body.report.status, "Open");

    const reportId = report.body.report.id;
    const resolved = await request(`/api/reports/${reportId}`, {
      method: "PATCH",
      body: JSON.stringify({ status: "Resolved" }),
    });
    assert.equal(resolved.status, 200);
    assert.equal(resolved.body.report.status, "Resolved");

    // Create a booking so stats reflect earnings
    await request("/api/bookings", {
      method: "POST",
      body: JSON.stringify({
        tripId: "t2",
        passenger: "Madhy",
        seats: 1,
      }),
    });

    const stats = await request("/api/stats");
    assert.equal(stats.status, 200);
    assert.equal(stats.body.tripsListed, 13);
    assert.equal(stats.body.bookingsReceived, 1);
    assert.equal(stats.body.potentialPooledEarnings, 40);
    assert.equal(stats.body.totalReports, 1);
    assert.equal(stats.body.openReports, 0);
  });

  it("serves connected frontend HTML and static assets safely", async () => {
    const home = await fetch(`${baseUrl}/`);
    assert.equal(home.status, 200);
    assert.match(home.headers.get("content-type") || "", /text\/html/);
    const html = await home.text();
    assert.match(html, /GramRide/);

    const js = await fetch(`${baseUrl}/app.js`);
    assert.equal(js.status, 200);
    assert.match(js.headers.get("content-type") || "", /javascript/);

    const css = await fetch(`${baseUrl}/styles.css`);
    assert.equal(css.status, 200);
    assert.match(css.headers.get("content-type") || "", /text\/css/);

    const traversal = await fetch(`${baseUrl}/../package.json`);
    assert.equal(traversal.status, 404);
  });
});
