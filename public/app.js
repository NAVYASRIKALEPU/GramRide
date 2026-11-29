const state = {
  trips: [],
  allTrips: [],
  bookings: [],
  reports: [],
  stats: null,
  activeTab: "Passenger",
  telugu: false,
  selectedTrip: null,
};

const el = {
  tabs: document.querySelectorAll(".nav-tab"),
  panels: document.querySelectorAll(".tab-panel"),
  langToggleBtn: document.getElementById("langToggleBtn"),
  helpBtn: document.getElementById("helpBtn"),
  heroTitle: document.getElementById("heroTitle"),
  heroSubtitle: document.getElementById("heroSubtitle"),
  noticeBanner: document.getElementById("noticeBanner"),
  noticeText: document.getElementById("noticeText"),
  noticeClose: document.getElementById("noticeClose"),
  searchForm: document.getElementById("searchForm"),
  fromSelect: document.getElementById("fromSelect"),
  toSelect: document.getElementById("toSelect"),
  dateInput: document.getElementById("dateInput"),
  swapBtn: document.getElementById("swapBtn"),
  resetFilterBtn: document.getElementById("resetFilterBtn"),
  kindFilter: document.getElementById("kindFilter"),
  tripCountPill: document.getElementById("tripCountPill"),
  tripList: document.getElementById("tripList"),
  driverTripList: document.getElementById("driverTripList"),
  driverCapacitySummary: document.getElementById("driverCapacitySummary"),
  statTripsListed: document.getElementById("statTripsListed"),
  statBookingsReceived: document.getElementById("statBookingsReceived"),
  statPooledEarnings: document.getElementById("statPooledEarnings"),
  helpdeskTripList: document.getElementById("helpdeskTripList"),
  bookingRegisterList: document.getElementById("bookingRegisterList"),
  bookingCountPill: document.getElementById("bookingCountPill"),
  reportForm: document.getElementById("reportForm"),
  reportIssueType: document.getElementById("reportIssueType"),
  reportTripSelect: document.getElementById("reportTripSelect"),
  reportReporter: document.getElementById("reportReporter"),
  reportDetails: document.getElementById("reportDetails"),
  reportCountPill: document.getElementById("reportCountPill"),
  reportList: document.getElementById("reportList"),
  bookingModal: document.getElementById("bookingModal"),
  bookingModalTitle: document.getElementById("bookingModalTitle"),
  bookingSummary: document.getElementById("bookingSummary"),
  bookingForm: document.getElementById("bookingForm"),
  passengerName: document.getElementById("passengerName"),
  bookingQty: document.getElementById("bookingQty"),
  bookingQtyLabel: document.getElementById("bookingQtyLabel"),
  bookingTotal: document.getElementById("bookingTotal"),
  postTripModal: document.getElementById("postTripModal"),
  openPostTripBtn: document.getElementById("openPostTripBtn"),
  postTripForm: document.getElementById("postTripForm"),
};

async function apiFetch(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers ?? {}),
    },
  });
  const text = await response.text();
  const data = text ? JSON.parse(text) : null;
  if (!response.ok) {
    const msg = data?.error?.message || `Request failed (${response.status})`;
    throw new Error(msg);
  }
  return data;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function showNotice(message, isError = false) {
  el.noticeText.textContent = message;
  el.noticeBanner.classList.toggle("error", isError);
  el.noticeBanner.classList.remove("hidden");
}

function switchTab(tabName) {
  state.activeTab = tabName;
  el.tabs.forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.tab === tabName);
  });
  el.panels.forEach((panel) => {
    panel.classList.toggle("active", panel.id === `tab-${tabName}`);
  });
}

function buildTripQuery() {
  const params = new URLSearchParams();
  if (el.fromSelect.value !== "Any village") {
    params.set("from", el.fromSelect.value);
  }
  if (el.toSelect.value !== "Any destination") {
    params.set("to", el.toSelect.value);
  }
  if (el.dateInput.value) {
    params.set("date", el.dateInput.value);
  }
  if (el.kindFilter.value !== "All") {
    params.set("kind", el.kindFilter.value);
  }
  params.set("status", "Active");
  const qs = params.toString();
  return qs ? `/api/trips?${qs}` : "/api/trips";
}

async function refreshAllData() {
  const [filteredTrips, allTrips, bookings, reportsData, stats] =
    await Promise.all([
      apiFetch(buildTripQuery()),
      apiFetch("/api/trips"),
      apiFetch("/api/bookings"),
      apiFetch("/api/reports"),
      apiFetch("/api/stats"),
    ]);

  state.trips = filteredTrips;
  state.allTrips = allTrips;
  state.bookings = bookings;
  state.reports = reportsData.reports ?? [];
  state.stats = stats;

  renderTrips();
  renderDriverSpace();
  renderHelpdesk();
}

function renderTrips() {
  el.tripCountPill.textContent = String(state.trips.length);

  if (state.trips.length === 0) {
    el.tripList.innerHTML =
      '<div class="card"><p class="muted">No matching trips found. Try "Show all" or post a trip from the Driver tab.</p></div>';
    return;
  }

  el.tripList.innerHTML = state.trips
    .map((trip) => {
      const isCargo = trip.kind === "Cargo";
      const remaining = isCargo ? trip.cargo : trip.seats;
      const soldOut = remaining < 1;
      const unit = isCargo ? "slot" : "seat";
      const btnLabel = soldOut
        ? isCargo
          ? "Slots full"
          : "Seats full"
        : isCargo
          ? "Book slot"
          : "Book seat";

      return `
        <article class="trip-card">
          <div>
            <div class="trip-top">
              <span class="badge ${isCargo ? "cargo" : ""}">${escapeHtml(trip.vehicle)} · ${escapeHtml(trip.kind)}</span>
              <span class="badge">★ ${escapeHtml(trip.rating)} · ${escapeHtml(trip.driver)}</span>
              ${trip.returnTrip ? '<span class="badge return">Return trip</span>' : ""}
            </div>
            <div class="route-line">${escapeHtml(trip.from)} → ${escapeHtml(trip.to)}</div>
            <div class="trip-meta">
              <span><strong>${escapeHtml(trip.time)}</strong> (${escapeHtml(trip.date)})</span>
              ${trip.via ? `<span>via ${escapeHtml(trip.via)}</span>` : ""}
              <span>${trip.seats} seats left · ${trip.cargo} cargo slots</span>
              <span>Community listed</span>
            </div>
          </div>
          <div class="trip-price-col">
            <div class="price-tag">₹${trip.price}<small>per ${unit}</small></div>
            <button
              type="button"
              class="btn-primary book-trip-btn"
              data-trip-id="${escapeHtml(trip.id)}"
              ${soldOut ? "disabled" : ""}
            >
              ${btnLabel}
            </button>
          </div>
        </article>
      `;
    })
    .join("");
}

function renderDriverSpace() {
  const stats = state.stats ?? {};
  el.statTripsListed.textContent = String(stats.tripsListed ?? 0);
  el.statBookingsReceived.textContent = String(stats.bookingsReceived ?? 0);
  el.statPooledEarnings.textContent = `₹${stats.potentialPooledEarnings ?? 0}`;
  el.driverCapacitySummary.textContent = `${stats.seatsAvailable ?? 0} seats · ${stats.cargoSlotsAvailable ?? 0} cargo slots open`;

  if (state.allTrips.length === 0) {
    el.driverTripList.innerHTML = '<p class="muted">No trips listed yet.</p>';
    return;
  }

  el.driverTripList.innerHTML = state.allTrips
    .map((trip) => {
      const isActive = trip.status === "Active";
      return `
        <div class="row-item">
          <div>
            <strong>${escapeHtml(trip.from)} → ${escapeHtml(trip.to)}</strong>
            <div class="muted">${escapeHtml(trip.driver)} · ${escapeHtml(trip.vehicle)} · ${escapeHtml(trip.date)} · ${escapeHtml(trip.time)}</div>
          </div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <span class="badge">${trip.seats} seats · ${trip.cargo} cargo</span>
            <span class="badge">${escapeHtml(trip.status)}</span>
            ${
              isActive
                ? `<button type="button" class="btn-danger-sm cancel-trip-btn" data-trip-id="${escapeHtml(trip.id)}">Cancel trip</button>`
                : ""
            }
          </div>
        </div>
      `;
    })
    .join("");
}

function renderHelpdesk() {
  const activeTrips = state.allTrips.filter((t) => t.status === "Active");

  el.helpdeskTripList.innerHTML = activeTrips
    .slice(0, 6)
    .map(
      (trip) => `
        <button type="button" class="helpdesk-trip-btn book-trip-btn" data-trip-id="${escapeHtml(trip.id)}">
          <span>
            <strong>${escapeHtml(trip.from)} → ${escapeHtml(trip.to)}</strong><br />
            <small class="muted">${escapeHtml(trip.time)} · ${escapeHtml(trip.vehicle)} · ₹${trip.price}</small>
          </span>
          <span class="badge">${trip.kind === "Cargo" ? `${trip.cargo} slots` : `${trip.seats} seats`}</span>
        </button>
      `,
    )
    .join("");

  el.bookingCountPill.textContent = String(state.bookings.length);
  if (state.bookings.length === 0) {
    el.bookingRegisterList.innerHTML = '<p class="muted">No bookings recorded yet.</p>';
  } else {
    el.bookingRegisterList.innerHTML = state.bookings
      .slice(0, 8)
      .map((booking) => {
        const isConfirmed = booking.status === "Confirmed";
        return `
          <div class="row-item">
            <div>
              <strong>${escapeHtml(booking.passenger)}</strong> · ${escapeHtml(booking.from)} → ${escapeHtml(booking.to)}
              <div class="muted">${booking.seats} ${booking.type === "Cargo" ? "slot(s)" : "seat(s)"} · ₹${booking.total} · ${escapeHtml(booking.status)}</div>
            </div>
            ${
              isConfirmed
                ? `<button type="button" class="btn-danger-sm cancel-booking-btn" data-booking-id="${escapeHtml(booking.id)}">Cancel</button>`
                : '<span class="badge">Cancelled</span>'
            }
          </div>
        `;
      })
      .join("");
  }

  const currentTripSelection = el.reportTripSelect.value;
  el.reportTripSelect.innerHTML =
    '<option value="">General / Not trip-specific</option>' +
    state.allTrips
      .map(
        (t) =>
          `<option value="${escapeHtml(t.id)}">${escapeHtml(t.from)} → ${escapeHtml(t.to)} (${escapeHtml(t.driver)})</option>`,
      )
      .join("");
  el.reportTripSelect.value = currentTripSelection;

  el.reportCountPill.textContent = String(state.reports.length);
  if (state.reports.length === 0) {
    el.reportList.innerHTML = '<p class="muted">No issues logged.</p>';
  } else {
    el.reportList.innerHTML = state.reports
      .slice(0, 6)
      .map(
        (report) => `
          <div class="row-item">
            <div>
              <strong>${escapeHtml(report.issueType)}</strong>
              <div class="muted">${report.reporterName ? `${escapeHtml(report.reporterName)} · ` : ""}${escapeHtml(report.details || "No extra details")}</div>
            </div>
            <div style="display:flex;align-items:center;gap:6px;">
              <span class="badge">${escapeHtml(report.status)}</span>
              ${
                report.status !== "Resolved"
                  ? `<button type="button" class="btn-secondary resolve-report-btn" data-report-id="${escapeHtml(report.id)}" style="padding:4px 10px;font-size:0.78rem;">Resolve</button>`
                  : ""
              }
            </div>
          </div>
        `,
      )
      .join("");
  }
}

function openBookingModal(tripId) {
  const trip = state.allTrips.find((t) => t.id === tripId);
  if (!trip) return;

  state.selectedTrip = trip;
  const isCargo = trip.kind === "Cargo";
  const maxQty = Math.max(1, isCargo ? trip.cargo : trip.seats);

  el.bookingModalTitle.textContent = `${trip.from} → ${trip.to}`;
  el.bookingSummary.innerHTML = `
    <div><strong>Operator:</strong> ${escapeHtml(trip.driver)}</div>
    <div><strong>Vehicle / departure:</strong> ${escapeHtml(trip.vehicle)} · ${escapeHtml(trip.date)} · ${escapeHtml(trip.time)}</div>
    <div><strong>Shared fare:</strong> ₹${trip.price} / ${isCargo ? "slot" : "seat"}</div>
  `;
  el.bookingQtyLabel.textContent = isCargo ? "Number of cargo slots" : "Number of seats";
  el.bookingQty.value = "1";
  el.bookingQty.max = String(maxQty);
  el.passengerName.value = "";
  updateBookingTotal();
  el.bookingModal.classList.remove("hidden");
  el.passengerName.focus();
}

function updateBookingTotal() {
  if (!state.selectedTrip) return;
  const qty = Math.max(1, Number(el.bookingQty.value) || 1);
  el.bookingTotal.textContent = `₹${state.selectedTrip.price * qty}`;
}

function closeModal(id) {
  document.getElementById(id)?.classList.add("hidden");
}

function bindEvents() {
  el.tabs.forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });

  document.querySelectorAll("[data-goto-tab]").forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.gotoTab));
  });

  el.langToggleBtn.addEventListener("click", () => {
    state.telugu = !state.telugu;
    if (state.telugu) {
      el.heroTitle.textContent = "మీ గ్రామం. మీ ప్రయాణం.";
      el.heroSubtitle.textContent =
        "తక్కువ ఖర్చుతో ప్రయాణాలు, రైతులకు సరుకు రవాణా — మన గ్రామం కోసం.";
    } else {
      el.heroTitle.textContent = "Your village. Your way forward.";
      el.heroSubtitle.textContent =
        "Affordable shared rides and smarter farm transport, powered by your local community.";
    }
  });

  el.helpBtn.addEventListener("click", () => {
    showNotice("Need help? Visit your Grama Sachivalayam helpdesk for assisted booking.");
  });

  el.noticeClose.addEventListener("click", () => {
    el.noticeBanner.classList.add("hidden");
  });

  el.swapBtn.addEventListener("click", () => {
    const fromVal = el.fromSelect.value;
    const toVal = el.toSelect.value;
    const toHasFrom = [...el.toSelect.options].some((o) => o.value === fromVal);
    const fromHasTo = [...el.fromSelect.options].some((o) => o.value === toVal);
    if (toHasFrom && fromHasTo) {
      el.fromSelect.value = toVal;
      el.toSelect.value = fromVal;
    } else {
      el.fromSelect.value = "Any village";
      el.toSelect.value = "Any destination";
    }
    refreshAllData().catch((err) => showNotice(err.message, true));
  });

  el.searchForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      await refreshAllData();
      showNotice("Showing available trips for your selected corridor.");
    } catch (err) {
      showNotice(err.message, true);
    }
  });

  el.resetFilterBtn.addEventListener("click", async () => {
    el.fromSelect.value = "Any village";
    el.toSelect.value = "Any destination";
    el.dateInput.value = "";
    el.kindFilter.value = "All";
    try {
      await refreshAllData();
      showNotice("Showing all available community trips.");
    } catch (err) {
      showNotice(err.message, true);
    }
  });

  el.kindFilter.addEventListener("change", () => {
    refreshAllData().catch((err) => showNotice(err.message, true));
  });

  document.addEventListener("click", async (e) => {
    const bookBtn = e.target.closest(".book-trip-btn");
    if (bookBtn) {
      openBookingModal(bookBtn.dataset.tripId);
      return;
    }

    const closeBtn = e.target.closest("[data-close-modal]");
    if (closeBtn) {
      closeModal(closeBtn.dataset.closeModal);
      return;
    }

    const cancelBookingBtn = e.target.closest(".cancel-booking-btn");
    if (cancelBookingBtn) {
      try {
        await apiFetch(`/api/bookings/${cancelBookingBtn.dataset.bookingId}/cancel`, {
          method: "PATCH",
        });
        await refreshAllData();
        showNotice("Booking cancelled and capacity restored.");
      } catch (err) {
        showNotice(err.message, true);
      }
      return;
    }

    const cancelTripBtn = e.target.closest(".cancel-trip-btn");
    if (cancelTripBtn) {
      try {
        await apiFetch(`/api/trips/${cancelTripBtn.dataset.tripId}`, {
          method: "PATCH",
          body: JSON.stringify({ status: "Cancelled" }),
        });
        await refreshAllData();
        showNotice("Trip marked as cancelled.");
      } catch (err) {
        showNotice(err.message, true);
      }
      return;
    }

    const resolveBtn = e.target.closest(".resolve-report-btn");
    if (resolveBtn) {
      try {
        await apiFetch(`/api/reports/${resolveBtn.dataset.reportId}`, {
          method: "PATCH",
          body: JSON.stringify({ status: "Resolved" }),
        });
        await refreshAllData();
        showNotice("Helpdesk issue marked as resolved.");
      } catch (err) {
        showNotice(err.message, true);
      }
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeModal("bookingModal");
      closeModal("postTripModal");
    }
  });

  el.bookingQty.addEventListener("input", updateBookingTotal);

  el.bookingForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!state.selectedTrip) return;

    const seats = Math.max(1, Number(el.bookingQty.value) || 1);
    const passenger = el.passengerName.value.trim();

    try {
      const result = await apiFetch("/api/bookings", {
        method: "POST",
        body: JSON.stringify({
          tripId: state.selectedTrip.id,
          passenger,
          seats,
          type: state.selectedTrip.kind,
        }),
      });
      closeModal("bookingModal");
      await refreshAllData();
      showNotice(
        `Booking ${result.booking.id} confirmed for ${result.booking.passenger} (₹${result.booking.total}).`,
      );
    } catch (err) {
      showNotice(err.message, true);
    }
  });

  el.openPostTripBtn.addEventListener("click", () => {
    el.postTripModal.classList.remove("hidden");
    document.getElementById("tripDriver").focus();
  });

  el.postTripForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const payload = {
        driver: document.getElementById("tripDriver").value.trim(),
        vehicle: document.getElementById("tripVehicle").value,
        kind: document.getElementById("tripKind").value,
        from: document.getElementById("tripFrom").value.trim(),
        to: document.getElementById("tripTo").value.trim(),
        via: document.getElementById("tripVia").value.trim(),
        date: document.getElementById("tripDate").value,
        time: document.getElementById("tripTime").value.trim(),
        seats: Number(document.getElementById("tripSeats").value),
        price: Number(document.getElementById("tripPrice").value),
        cargo: Number(document.getElementById("tripCargo").value),
        returnTrip: document.getElementById("tripReturn").checked,
      };
      const result = await apiFetch("/api/trips", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      closeModal("postTripModal");
      el.postTripForm.reset();
      document.getElementById("tripFrom").value = "Kothapeta";
      document.getElementById("tripTo").value = "Amalapuram";
      document.getElementById("tripDate").value = "2026-11-20";
      document.getElementById("tripTime").value = "07:30 AM";
      document.getElementById("tripSeats").value = "3";
      document.getElementById("tripPrice").value = "35";
      document.getElementById("tripCargo").value = "1";
      await refreshAllData();
      showNotice(`Published trip ${result.trip.from} → ${result.trip.to}.`);
    } catch (err) {
      showNotice(err.message, true);
    }
  });

  el.reportForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const issueType = el.reportIssueType.value;
    if (!issueType) {
      showNotice("Please choose an issue type.", true);
      return;
    }

    try {
      await apiFetch("/api/reports", {
        method: "POST",
        body: JSON.stringify({
          issueType,
          tripId: el.reportTripSelect.value || null,
          reporterName: el.reportReporter.value.trim(),
          details: el.reportDetails.value.trim(),
        }),
      });
      el.reportForm.reset();
      await refreshAllData();
      showNotice("Thank you. Your issue has been recorded for the village helpdesk.");
    } catch (err) {
      showNotice(err.message, true);
    }
  });
}

bindEvents();
refreshAllData().catch((err) => showNotice(err.message, true));
