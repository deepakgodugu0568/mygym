(() => {
  const app = window.GymApp;
  const target = document.getElementById("bookings-list");
  if (!target) return;

  function bookingMarkup(booking) {
    const gymClass = booking.gymClass || {};
    const isBooked = booking.status === "booked";
    const isUpcoming = app.isClassUpcoming(gymClass);
    const trainerName = gymClass.trainer?.user?.name || "Northstar coach";
    return `<article class="booking-row">
      <div><p class="eyebrow">${app.escapeHTML(gymClass.startTime || "CLASS")} · ${app.escapeHTML(trainerName)}</p>
        <h3>${app.escapeHTML(gymClass.name || "Class")}</h3>
        <p>${app.formatDateTime(gymClass.date, gymClass.startTime)} · Booked ${app.formatDate(booking.bookingDate)}</p>
      </div>
      <div class="booking-row-actions"><span class="status-pill ${isBooked ? "" : "status-cancelled"}">${app.escapeHTML(booking.status)}</span>
        ${isBooked && isUpcoming ? `<button class="button button-outline" type="button" data-cancel-booking="${app.escapeHTML(booking._id)}">Cancel booking</button>` : ""}
      </div>
    </article>`;
  }

  async function loadBookings() {
    target.innerHTML = '<div class="loading-card">Loading your bookings…</div>';
    try {
      const result = await app.api("/bookings/my-bookings");
      const bookings = (result.data.bookings || []).filter((booking) =>
        booking.gymClass && app.isClassUpcoming(booking.gymClass)
      );
      target.innerHTML = bookings.length
        ? bookings.map(bookingMarkup).join("")
        : '<div class="empty-state"><strong>Your schedule is open.</strong>Browse classes and book a spot when you are ready.</div>';
    } catch (error) {
      target.innerHTML = "";
      app.setMessage("bookings-message", error.message, "error");
    }
  }

  target.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-cancel-booking]");
    if (!button) return;
    if (!confirm("Cancel your booking for this class?")) return;
    app.setButtonLoading(button, true, "Cancelling…");
    try {
      const result = await app.api(`/bookings/${encodeURIComponent(button.dataset.cancelBooking)}/cancel`, { method: "PUT" });
      app.showToast(result.message || "Booking cancelled.", "success");
      await loadBookings();
    } catch (error) {
      app.showToast(error.message, "error");
      app.setButtonLoading(button, false);
    }
  });

  document.addEventListener("DOMContentLoaded", async () => {
    const user = await app.guard(["member"]);
    if (user) loadBookings();
  });
})();