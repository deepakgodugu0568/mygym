(() => {
  const app = window.GymApp;
  const page = document.body.dataset.page;

  function memberAttendanceMarkup(record) {
    return `<article class="list-item">
      <div class="list-item-main"><strong>${app.escapeHTML(record.gymClass?.name || "Class")}</strong>
        <small>${app.formatDate(record.date)} · Coach ${app.escapeHTML(record.trainer?.name || "Northstar coach")}</small>
      </div>
      <span class="status-pill ${record.status === "present" ? "" : "status-absent"}">${app.escapeHTML(record.status)}</span>
    </article>`;
  }

  async function loadMemberAttendance() {
    const target = document.getElementById("attendance-list");
    target.innerHTML = '<div class="loading-card">Loading your attendance…</div>';
    try {
      const result = await app.api("/attendance/my-attendance");
      const records = result.data.attendance || [];
      target.innerHTML = records.length
        ? records.map(memberAttendanceMarkup).join("")
        : '<div class="empty-state"><strong>Your attendance history starts here.</strong>Book a class and show up for yourself.</div>';
    } catch (error) {
      target.innerHTML = "";
      app.setMessage("attendance-message", error.message, "error");
    }
  }

  async function initMemberAttendance() {
    const user = await app.guard(["member"]);
    if (user) loadMemberAttendance();
  }

  async function initTrainerAttendance() {
    const user = await app.guard(["trainer"]);
    if (!user) return;

    const classSelect = document.getElementById("attendance-class-select");
    const memberSelect = document.getElementById("attendance-member-select");
    const form = document.getElementById("trainer-attendance-form");
    let bookings = [];

    async function refreshHistory() {
      const target = document.getElementById("trainer-attendance-history");
      try {
        const result = await app.api("/attendance");
        const records = result.data.attendance || [];
        document.getElementById("trainer-attendance-count").textContent = records.length;
        target.innerHTML = records.length ? records.map((record) => `
          <tr><td>${app.escapeHTML(record.member?.name || "Member")}</td>
          <td>${app.escapeHTML(record.gymClass?.name || "Class")}</td>
          <td>${app.formatDate(record.date)}</td>
          <td><span class="status-pill ${record.status === "present" ? "" : "status-absent"}">${app.escapeHTML(record.status)}</span></td></tr>
        `).join("") : '<tr><td colspan="4" class="table-empty">No attendance has been recorded yet.</td></tr>';
      } catch (error) {
        target.innerHTML = `<tr><td colspan="4" class="table-empty">${app.escapeHTML(error.message)}</td></tr>`;
      }
    }

    async function loadOptions() {
      try {
        const [classResult, bookingResult] = await Promise.all([
          app.api("/classes/my-classes"),
          app.api("/bookings")
        ]);
        const classes = classResult.data.classes || [];
        bookings = bookingResult.data.bookings || [];
        classSelect.innerHTML = '<option value="">Choose a class</option>' + classes.map((gymClass) =>
          `<option value="${app.escapeHTML(gymClass._id)}">${app.escapeHTML(gymClass.name)} · ${app.formatDateTime(gymClass.date, gymClass.startTime)}</option>`
        ).join("");

        const classTarget = document.getElementById("trainer-classes");
        classTarget.innerHTML = classes.length
          ? classes.map((gymClass) => app.classCardMarkup(gymClass)).join("")
          : '<div class="empty-state"><strong>No classes assigned yet.</strong>Your upcoming sessions will appear here.</div>';

        const memberNames = new Map();
        bookings.forEach((booking) => {
          if (booking.member?._id) memberNames.set(booking.member._id, booking.member.name);
        });
        const membersTarget = document.getElementById("trainer-members");
        membersTarget.innerHTML = memberNames.size
          ? [...memberNames.entries()].map(([id, name]) => `<div class="list-item"><div class="list-item-main"><strong>${app.escapeHTML(name)}</strong><small>Active class booking</small></div></div>`).join("")
          : '<div class="empty-state"><strong>No active class bookings yet.</strong>Registered members appear here.</div>';
      } catch (error) {
        app.setMessage("trainer-attendance-message", error.message, "error");
        app.setMessage("trainer-dashboard-message", error.message, "error");
      }
    }

    function updateMembers() {
      const classId = classSelect.value;
      const members = new Map();
      bookings.filter((booking) => booking.gymClass?._id === classId && booking.status === "booked")
        .forEach((booking) => {
          if (booking.member?._id) members.set(booking.member._id, booking.member.name);
        });
      memberSelect.disabled = members.size === 0;
      memberSelect.innerHTML = '<option value="">Choose a member</option>' + [...members.entries()]
        .map(([id, name]) => `<option value="${app.escapeHTML(id)}">${app.escapeHTML(name)}</option>`).join("");
    }

    classSelect.addEventListener("change", updateMembers);
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (!form.reportValidity()) return;
      const button = form.querySelector('button[type="submit"]');
      app.setMessage("trainer-attendance-message", "");
      app.setButtonLoading(button, true, "Saving…");
      try {
        const result = await app.api("/attendance", {
          method: "POST",
          body: {
            gymClass: classSelect.value,
            member: memberSelect.value,
            status: document.getElementById("attendance-status-select").value
          }
        });
        app.setMessage("trainer-attendance-message", result.message || "Attendance saved.", "success");
        form.reset();
        memberSelect.disabled = true;
        await refreshHistory();
      } catch (error) {
        app.setMessage("trainer-attendance-message", error.message, "error");
      } finally {
        app.setButtonLoading(button, false);
      }
    });

    document.getElementById("refresh-trainer")?.addEventListener("click", async () => {
      await loadOptions();
      updateMembers();
      await refreshHistory();
    });

    await loadOptions();
    await refreshHistory();
    updateMembers();
  }

  document.addEventListener("DOMContentLoaded", () => {
    if (page === "attendance") initMemberAttendance();
    if (page === "trainer") initTrainerAttendance();
  });
})();