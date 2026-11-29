/**
 * Compute community network KPIs for the driver dashboard and village helpdesk.
 */
export function getNetworkStats(db) {
  const tripStats = db
    .prepare(`
      SELECT
        COUNT(*) AS tripsListed,
        SUM(CASE WHEN status = 'Active' THEN 1 ELSE 0 END) AS activeTrips,
        SUM(CASE WHEN kind = 'Ride' THEN 1 ELSE 0 END) AS rideTrips,
        SUM(CASE WHEN kind = 'Cargo' THEN 1 ELSE 0 END) AS cargoTrips,
        COALESCE(SUM(CASE WHEN status = 'Active' THEN seats ELSE 0 END), 0) AS seatsAvailable,
        COALESCE(SUM(CASE WHEN status = 'Active' THEN cargo ELSE 0 END), 0) AS cargoSlotsAvailable
      FROM trips
    `)
    .get();

  const bookingStats = db
    .prepare(`
      SELECT
        COUNT(*) AS totalBookings,
        SUM(CASE WHEN status = 'Confirmed' THEN 1 ELSE 0 END) AS confirmedBookings,
        SUM(CASE WHEN status = 'Cancelled' THEN 1 ELSE 0 END) AS cancelledBookings,
        COALESCE(SUM(CASE WHEN status = 'Confirmed' THEN total ELSE 0 END), 0) AS potentialPooledEarnings
      FROM bookings
    `)
    .get();

  const reportStats = db
    .prepare(`
      SELECT
        COUNT(*) AS totalReports,
        SUM(CASE WHEN status = 'Open' THEN 1 ELSE 0 END) AS openReports
      FROM issue_reports
    `)
    .get();

  return {
    tripsListed: tripStats.tripsListed ?? 0,
    activeTrips: tripStats.activeTrips ?? 0,
    rideTrips: tripStats.rideTrips ?? 0,
    cargoTrips: tripStats.cargoTrips ?? 0,
    seatsAvailable: tripStats.seatsAvailable ?? 0,
    cargoSlotsAvailable: tripStats.cargoSlotsAvailable ?? 0,
    bookingsReceived: bookingStats.confirmedBookings ?? 0,
    totalBookings: bookingStats.totalBookings ?? 0,
    cancelledBookings: bookingStats.cancelledBookings ?? 0,
    potentialPooledEarnings: bookingStats.potentialPooledEarnings ?? 0,
    openReports: reportStats.openReports ?? 0,
    totalReports: reportStats.totalReports ?? 0,
  };
}
