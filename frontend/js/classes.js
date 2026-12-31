(() => {
  const app = window.GymApp;
  const form = document.getElementById("class-filters");
  if (!form) return;

  const target = document.getElementById("classes-list");
  const trainerSelect = document.getElementById("trainer-filter");
  const user = app.getUser();

  if (!app.getToken()) {
    const pageHeading = form.closest("main").querySelector(".page-heading");
    form.hidden = true;
    target.innerHTML = `
      <div class="signin-required-state">
        <div class="signin-required-icon" aria-hidden="true">N</div>
        <p class="eyebrow">MEMBER ACCESS REQUIRED</p>
        <h2>Sign in to view classes</h2>
        <p>Create an account or sign in to see the schedule, check availability, and book a class.</p>
        <div class="signin-required-actions">
          <a class="button button-primary" href="login.html?next=classes.html">Sign in <span>→</span></a>
          <a class="button button-outline" href="register.html?next=classes.html">Create account</a>
        </div>
      </div>
    `;
    if (pageHeading) pageHeading.hidden = true;
    document.getElementById("classes-message").textContent = "";
    return;
  }

  async function loadTrainers() {
    try {
      const result = await app.api("/trainers");
      for (const trainer of result.data.trainers || []) {
        const option = document.createElement("option");
        option.value = trainer._id;
        option.textContent = trainer.user?.name || trainer.specialization || "Trainer";
        trainerSelect.append(option);
      }
    } catch (error) {
      app.setMessage("classes-message", `Trainer filters could not load: ${error.message}`, "error");
    }
  }

  function getFilters() {
    const params = new URLSearchParams();
    const search = document.getElementById("class-search").value.trim();
    const trainer = trainerSelect.value;
    const date = document.getElementById("date-filter").value;
    const intensity = document.getElementById("intensity-filter").value;
    const sort = document.getElementById("sort-filter").value;
    if (search) params.set("search", search);
    if (trainer) params.set("trainer", trainer);
    if (date) params.set("date", date);
    if (intensity) params.set("intensity", intensity);
    if (sort) params.set("sort", sort);
    return params.toString();
  }

  async function loadClasses() {
    target.innerHTML = '<div class="loading-card">Loading the schedule…</div>';
    app.setMessage("classes-message", "");
    try {
      const [result, bookingResult] = await Promise.all([
        app.api(`/classes${getFilters() ? `?${getFilters()}` : ""}`),
        app.getToken() && user?.role === "member"
          ? app.api("/bookings/my-bookings")
          : Promise.resolve({ data: { bookings: [] } })
      ]);
      const classes = result.data.classes || [];
      const bookedClassIds = new Set(
        (bookingResult.data.bookings || [])
          .filter((booking) =>
            booking.status === "booked"
            && booking.gymClass
            && app.isClassUpcoming(booking.gymClass)
          )
          .map((booking) => String(booking.gymClass._id || booking.gymClass))
      );
      target.innerHTML = classes.length
        ? classes.map((gymClass) => app.classCardMarkup(gymClass, {
            book: true,
            isBooked: bookedClassIds.has(String(gymClass._id))
          })).join("")
        : '<div class="empty-state"><strong>No classes match those filters.</strong>Try a different day, coach or intensity.</div>';
    } catch (error) {
      target.innerHTML = "";
      app.setMessage("classes-message", error.message, "error");
    }
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    loadClasses();
  });

  target.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-book-class]");
    if (!button) return;
    if (!app.getToken()) {
      location.href = "login.html?next=classes.html";
      return;
    }
    if (user?.role !== "member") {
      app.showToast("Only member accounts can book classes.", "error");
      return;
    }
    app.setButtonLoading(button, true, "Saving your spot…");
    try {
      const result = await app.api("/bookings", {
        method: "POST",
        body: { gymClass: button.dataset.bookClass }
      });
      app.showToast(result.message || "Your spot is booked.", "success");
      await loadClasses();
      app.setMessage("classes-message", result.message || "Your spot is booked.", "success");
    } catch (error) {
      app.setMessage("classes-message", error.message, "error");
      app.showToast(error.message, "error");
      app.setButtonLoading(button, false);
    }
  });

  document.addEventListener("DOMContentLoaded", async () => {
    await loadTrainers();
    await loadClasses();
  });
})();