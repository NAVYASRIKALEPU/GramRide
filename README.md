# GramRide Backend

Zero-dependency Node.js + SQLite (`node:sqlite`) REST API built to match the **GramRide** rural shared-ride and farm-cargo web application (`https://gramride-sswmff.v2.appdeploy.ai/`).

## Requirements

- **Node.js `>= 22.5.0`** (tested on Node `24.18.0`, uses built-in `node:sqlite` and `node:test`)

## Quick Start

```bash
npm start
```

The server starts on `http://127.0.0.1:4000` by default, initializes `data/gramride.db`, and automatically seeds the 5 pilot corridor trips (`t1`–`t5`) if the database is empty.

### Useful Scripts

- `npm start` — Run the HTTP API server
- `npm run dev` — Run with Node file-watch reload
- `npm test` — Run integration tests (`tests/api.test.js`)
- `npm run seed` — Insert any missing default pilot trips (`t1`–`t5`)

## Environment Variables

Copy `.env.example` or pass environment variables directly:

| Variable | Default | Description |
| --- | --- | --- |
| `PORT` | `4000` | HTTP port |
| `HOST` | `127.0.0.1` | Bind host |
| `DB_PATH` | `./data/gramride.db` | SQLite database file path (or `:memory:`) |
| `CORS_ORIGIN` | `https://gramride-sswmff.v2.appdeploy.ai` | Allowed CORS origin(s), comma-separated or `*` |
| `SEED_ON_EMPTY` | `true` | Seed `t1`–`t5` on startup when `trips` is empty |

## API Endpoints

All `/api/...` routes are also exposed under `/app/gramride-sswmff/api/...` (plus `/_warmup` returning `204`) for drop-in compatibility with the AppDeploy frontend base path.

### Health & Stats
- `GET /api/health` — Server and SQLite readiness check
- `GET /api/stats` — Network KPIs (`tripsListed`, `bookingsReceived`, `potentialPooledEarnings`, `seatsAvailable`, `cargoSlotsAvailable`, `openReports`)

### Trips
- `GET /api/trips` — Returns a JSON array of trips. Optional query params: `from`, `to`, `date`, `kind` (`Ride` | `Cargo`), `vehicle`, `driver`, `status`. (`from` matches both `from` and `via` villages.)
- `POST /api/trips` — Create a trip (`{ driver, vehicle, from, to, via, date, time, seats, price, cargo, kind, rating, returnTrip }`). Returns `201` with `{ trip }`.
- `GET /api/trips/:id` — Fetch a single trip (`{ trip }`).
- `PATCH /api/trips/:id` — Update trip fields or `status` (`Active` | `Completed` | `Cancelled`).
- `DELETE /api/trips/:id` — Delete a trip.

### Bookings
- `GET /api/bookings` — Returns a JSON array of bookings ordered newest-first. Optional query params: `tripId`, `status`, `type`.
- `POST /api/bookings` — Atomically verify availability, decrement `seats` (for `Ride`) or `cargo` (for `Cargo`), compute `total = price * seats`, and create booking. Returns `201` with `{ booking, trip }`.
- `GET /api/bookings/:id` — Fetch a single booking (`{ booking }`).
- `PATCH /api/bookings/:id/cancel` — Cancel booking and restore seats or cargo slots atomically.

### Village Helpdesk Issue Reports
- `GET /api/reports` — List helpdesk reports (`{ reports }`). Optional query params: `status`, `issueType`.
- `POST /api/reports` — Submit a safety/service report (`issueType`: `Overcharging`, `Overcrowding / unsafe travel`, `Driver delay / no-show`, `Other safety concern`). Returns `201` with `{ report }`.
- `GET /api/reports/:id` — Fetch a single report (`{ report }`).
- `PATCH /api/reports/:id` — Update report `status` (`Open` | `Reviewed` | `Resolved`) or `details`.

## Deployment

This repository includes [Dockerfile](Dockerfile), [.nvmrc](.nvmrc), and [render.yaml](render.yaml) pre-configured for Node 24 (`node:sqlite`).

- **One-click Render deploy**: `https://render.com/deploy?repo=https://github.com/korasikhapraveena5-sys/Gram-Ride`
- For persistent SQLite storage across restarts in production, attach a persistent disk on your host (e.g. at `/app/data`) and point `DB_PATH` to `/app/data/gramride.db`.

