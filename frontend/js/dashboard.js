(() => {
  const app = window.GymApp;
  const page = document.body.dataset.page;

  function showEmpty(target, heading, detail = "") {
    target.innerHTML = `<div class="empty-state"><strong>${app.escapeHTML(heading)}</strong>${app.escapeHTML(detail)}</div>`;
  }

  let pendingProfilePicture = null;

  async function loadMemberDashboard() {
    const user = await app.guard(["member"]);
    if (!user) return;
    document.getElementById("member-name").textContent = user.name || "member";
    app.setMessage("dashboard-message", "");

    const responses = await Promise.allSettled([
      app.api("/memberships/my-membership"),
      app.api("/bookings/my-bookings"),
      app.api("/attendance/my-attendance"),
      app.api("/classes?sort=date")
    ]);

    const failures = responses.filter((response) => response.status === "rejected");
    if (failures.length) app.setMessage("dashboard-message", failures.map((item) => item.reason.message).join(" "), "error");

    const memberships = responses[0].status === "fulfilled" ? responses[0].value.data.memberships || [] : [];
    const bookings = responses[1].status === "fulfilled" ? responses[1].value.data.bookings || [] : [];
    const attendance = responses[2].status === "fulfilled" ? responses[2].value.data.attendance || [] : [];
    const classes = responses[3].status === "fulfilled" ? responses[3].value.data.classes || [] : [];
    const now = new Date();
    const currentMembership = memberships
      .filter((membership) => membership.status === "active" && new Date(membership.endDate) > now)
      .sort((a, b) => new Date(b.endDate) - new Date(a.endDate))[0];

    document.getElementById("membership-status").textContent = currentMembership ? "Active" : "No active plan";
    document.getElementById("membership-plan").textContent = currentMembership?.plan?.name || "Choose a membership to get started";
    document.getElementById("membership-expiry").textContent = currentMembership ? app.formatDate(currentMembership.endDate) : "—";
    const upcoming = classes.filter(app.isClassUpcoming);
    const upcomingBookings = bookings.filter((booking) =>
      booking.status === "booked"
      && booking.gymClass
      && app.isClassUpcoming(booking.gymClass)
    );
    document.getElementById("booking-count").textContent = upcomingBookings.length;
    document.getElementById("available-count").textContent = upcoming.length;

    const bookingTarget = document.getElementById("dashboard-bookings");
    const activeBookings = upcomingBookings
      .sort((a, b) => new Date(a.gymClass?.date || 0) - new Date(b.gymClass?.date || 0))
      .slice(0, 4);
    bookingTarget.innerHTML = activeBookings.length ? activeBookings.map((booking) => `
      <div class="list-item"><div class="list-item-main"><strong>${app.escapeHTML(booking.gymClass?.name || "Class")}</strong>
        <small>${app.formatDateTime(booking.gymClass?.date, booking.gymClass?.startTime)}</small></div>
        <span class="status-pill">Booked</span></div>
    `).join("") : '<div class="empty-state"><strong>No upcoming bookings.</strong>Pick a class that sounds good.</div>';

    const attendanceTarget = document.getElementById("dashboard-attendance");
    attendanceTarget.innerHTML = attendance.length ? attendance.slice(0, 4).map((record) => `
      <div class="list-item"><div class="list-item-main"><strong>${app.escapeHTML(record.gymClass?.name || "Class")}</strong>
        <small>${app.formatDate(record.date)}</small></div>
        <span class="status-pill ${record.status === "present" ? "" : "status-absent"}">${app.escapeHTML(record.status)}</span></div>
    `).join("") : '<div class="empty-state"><strong>No attendance recorded yet.</strong>Your sessions will show up here.</div>';

    const classTarget = document.getElementById("dashboard-classes");
    const availableClasses = upcoming.filter((gymClass) => Number(gymClass.availableCapacity ?? gymClass.capacity - gymClass.bookedCount) > 0).slice(0, 3);
    classTarget.innerHTML = availableClasses.length
      ? availableClasses.map((gymClass) => app.classCardMarkup(gymClass)).join("")
      : '<div class="empty-state"><strong>No upcoming classes to show.</strong>Check the schedule again soon.</div>';
  }

  function populateAccount(user) {
    const nameInput = document.getElementById("account-name");
    const emailInput = document.getElementById("account-email");
    const phoneInput = document.getElementById("account-phone");
    const preview = document.getElementById("profile-picture-preview");
    if (!nameInput || !emailInput || !phoneInput || !preview) return;

    nameInput.value = user.name || "";
    emailInput.value = user.email || "";
    phoneInput.value = user.phone || "";
    if (user.profilePictureData) {
      preview.style.backgroundImage = `url("${user.profilePictureData}")`;
      preview.style.backgroundSize = "cover";
      preview.style.backgroundPosition = "center";
      preview.textContent = "";
    } else {
      preview.style.backgroundImage = "";
      preview.textContent = (user.name || "M").trim().charAt(0).toUpperCase();
    }
    setupAccountForm(user);
  }

  function setupAccountForm(user) {
    const form = document.getElementById("account-form");
    const pictureInput = document.getElementById("profile-picture-input");
    const preview = document.getElementById("profile-picture-preview");
    if (!form || !pictureInput || !preview) return;
    if (form.dataset.bound === "true") return;
    form.dataset.bound = "true";

    pictureInput.addEventListener("change", async () => {
      const file = pictureInput.files?.[0];
      if (!file) return;
      try {
        pendingProfilePicture = await resizeProfilePicture(file);
        preview.style.backgroundImage = `url("${pendingProfilePicture.data}")`;
        preview.style.backgroundSize = "cover";
        preview.style.backgroundPosition = "center";
        preview.textContent = "";
        app.showToast("Profile picture ready. Save changes to apply it.", "success");
      } catch (error) {
        pendingProfilePicture = null;
        pictureInput.value = "";
        app.showToast(error.message, "error");
      }
    });

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const submit = form.querySelector('button[type="submit"]');
      app.setButtonLoading(submit, true, "Saving…");
      try {
        const body = {
          name: document.getElementById("account-name").value,
          phone: document.getElementById("account-phone").value
        };
        if (pendingProfilePicture) {
          body.profilePictureData = pendingProfilePicture.data;
          body.profilePictureType = pendingProfilePicture.type;
        }
        const result = await app.api("/auth/profile", { method: "PUT", body });
        const updatedUser = result.data.user;
        app.saveSession(app.getToken(), updatedUser);
        pendingProfilePicture = null;
        populateAccount(updatedUser);
        document.getElementById("member-name").textContent = updatedUser.name || "member";
        app.setMessage("dashboard-message", "Profile updated successfully.", "success");
        app.showToast("Profile updated.", "success");
      } catch (error) {
        app.setMessage("dashboard-message", error.message, "error");
        app.showToast(error.message, "error");
      } finally {
        app.setButtonLoading(submit, false);
      }
    });
  }

  function resizeProfilePicture(file) {
    return new Promise((resolve, reject) => {
      if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
        reject(new Error("Choose a JPEG, PNG, or WebP image."));
        return;
      }
      if (file.size > 8 * 1024 * 1024) {
        reject(new Error("Choose an image smaller than 8 MB."));
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const image = new Image();
        image.onload = () => {
          const size = 320;
          const canvas = document.createElement("canvas");
          canvas.width = size;
          canvas.height = size;
          const context = canvas.getContext("2d");
          const scale = Math.max(size / image.width, size / image.height);
          const width = image.width * scale;
          const height = image.height * scale;
          context.drawImage(image, (size - width) / 2, (size - height) / 2, width, height);
          resolve({
            data: canvas.toDataURL("image/jpeg", 0.82),
            type: "image/jpeg"
          });
        };
        image.onerror = () => reject(new Error("This image could not be read."));
        image.src = reader.result;
      };
      reader.onerror = () => reject(new Error("This image could not be read."));
      reader.readAsDataURL(file);
    });
  }

  const adminState = {
    users: [],
    trainers: [],
    plans: [],
    classes: [],
    bookings: [],
    attendance: []
  };

  function actionButtons(kind, id) {
    return `<div class="table-actions"><button class="table-action" type="button" data-edit-${kind}="${app.escapeHTML(id)}">Edit</button><button class="table-action table-action-danger" type="button" data-delete-${kind}="${app.escapeHTML(id)}">Delete</button></div>`;
  }

  function renderAdminTables() {
    const members = adminState.users.filter((user) => user.role === "member");
    document.getElementById("admin-member-count").textContent = members.length;
    document.getElementById("admin-trainer-count").textContent = adminState.trainers.length;
    document.getElementById("admin-class-count").textContent = adminState.classes.length;
    document.getElementById("admin-booking-count").textContent = adminState.bookings.filter((booking) => booking.status === "booked").length;

    document.getElementById("members-table").innerHTML = members.length ? members.map((user) => `
      <tr><td><strong>${app.escapeHTML(user.name)}</strong></td><td>${app.escapeHTML(user.email)}</td>
      <td>${app.escapeHTML(user.phone || "—")}</td><td>${app.formatDate(user.createdAt)}</td>
      <td>${actionButtons("member", user._id)}</td></tr>
    `).join("") : '<tr><td colspan="5" class="table-empty">No member accounts yet.</td></tr>';

    const userById = new Map(adminState.users.map((user) => [String(user._id), user]));
    document.getElementById("trainers-table").innerHTML = adminState.trainers.length ? adminState.trainers.map((trainer) => {
      const account = userById.get(String(trainer.user?._id)) || trainer.user || {};
      return `<tr><td><strong>${app.escapeHTML(account.name || "Trainer")}</strong><span class="table-secondary">${app.escapeHTML(account.email || "")}</span></td>
        <td>${app.escapeHTML(trainer.specialization)}</td><td>${app.escapeHTML(trainer.experience ?? 0)} years</td>
        <td>${app.escapeHTML((trainer.availability || []).join(", ") || "—")}</td><td>${actionButtons("trainer", trainer._id)}</td></tr>`;
    }).join("") : '<tr><td colspan="5" class="table-empty">No trainers have been added.</td></tr>';

    document.getElementById("plans-table").innerHTML = adminState.plans.length ? adminState.plans.map((plan) => `
      <tr><td><strong>${app.escapeHTML(plan.name)}</strong><span class="table-secondary">${app.escapeHTML(plan.description || "")}</span></td>
      <td>${app.formatPrice(plan.price)}</td><td>${app.escapeHTML(plan.duration)} days</td>
      <td><span class="status-pill ${plan.status === "inactive" ? "status-inactive" : ""}">${app.escapeHTML(plan.status)}</span></td>
      <td>${actionButtons("plan", plan._id)}</td></tr>
    `).join("") : '<tr><td colspan="5" class="table-empty">No plans have been added.</td></tr>';

    const trainerSelect = document.getElementById("gym-class-trainer");
    const currentTrainer = trainerSelect.value;
    trainerSelect.innerHTML = '<option value="">Choose trainer</option>' + adminState.trainers.map((trainer) => `
      <option value="${app.escapeHTML(trainer._id)}">${app.escapeHTML(trainer.user?.name || trainer.specialization)}</option>
    `).join("");
    if (adminState.trainers.some((trainer) => trainer._id === currentTrainer)) trainerSelect.value = currentTrainer;

    document.getElementById("classes-table").innerHTML = adminState.classes.length ? adminState.classes.map((gymClass) => `
      <tr><td><strong>${app.escapeHTML(gymClass.name)}</strong><span class="table-secondary">${app.escapeHTML(gymClass.intensity)} intensity</span></td>
      <td>${app.escapeHTML(gymClass.trainer?.user?.name || "Trainer")}</td>
      <td>${app.formatDateTime(gymClass.date, gymClass.startTime)}–${app.escapeHTML(gymClass.endTime || "")}</td>
      <td>${Math.max(0, Number(gymClass.availableCapacity ?? gymClass.capacity - gymClass.bookedCount))} / ${app.escapeHTML(gymClass.capacity)}</td>
      <td>${actionButtons("class", gymClass._id)}</td></tr>
    `).join("") : '<tr><td colspan="5" class="table-empty">No classes have been added.</td></tr>';

    document.getElementById("bookings-table").innerHTML = adminState.bookings.length ? adminState.bookings.map((booking) => `
      <tr><td><strong>${app.escapeHTML(booking.member?.name || "Member")}</strong><span class="table-secondary">${app.escapeHTML(booking.member?.email || "")}</span></td>
      <td>${app.escapeHTML(booking.gymClass?.name || "Class")}</td><td>${app.formatDate(booking.bookingDate)}</td>
      <td><span class="status-pill ${booking.status === "cancelled" ? "status-cancelled" : ""}">${app.escapeHTML(booking.status)}</span></td>
      <td><button class="table-action table-action-danger" type="button" data-delete-booking="${app.escapeHTML(booking._id)}">Delete</button></td></tr>
    `).join("") : '<tr><td colspan="5" class="table-empty">No bookings yet.</td></tr>';

    document.getElementById("admin-attendance-table").innerHTML = adminState.attendance.length ? adminState.attendance.map((record) => `
      <tr><td>${app.escapeHTML(record.member?.name || "Member")}</td><td>${app.escapeHTML(record.gymClass?.name || "Class")}</td>
      <td>${app.escapeHTML(record.trainer?.name || "Trainer")}</td><td>${app.formatDate(record.date)}</td>
      <td><span class="status-pill ${record.status === "present" ? "" : "status-absent"}">${app.escapeHTML(record.status)}</span></td></tr>
    `).join("") : '<tr><td colspan="5" class="table-empty">No attendance records yet.</td></tr>';
  }

  async function loadAdminData() {
    app.setMessage("admin-message", "Refreshing gym data…");
    const requests = await Promise.allSettled([
      app.api("/users"),
      app.api("/trainers"),
      app.api("/plans?status=active"),
      app.api("/plans?status=inactive"),
      app.api("/classes"),
      app.api("/bookings"),
      app.api("/attendance")
    ]);
    const [users, trainers, activePlans, inactivePlans, classes, bookings, attendance] = requests;
    adminState.users = users.status === "fulfilled" ? users.value.data.users || [] : [];
    adminState.trainers = trainers.status === "fulfilled" ? trainers.value.data.trainers || [] : [];
    adminState.plans = [
      ...(activePlans.status === "fulfilled" ? activePlans.value.data.plans || [] : []),
      ...(inactivePlans.status === "fulfilled" ? inactivePlans.value.data.plans || [] : [])
    ];
    adminState.classes = classes.status === "fulfilled" ? classes.value.data.classes || [] : [];
    adminState.bookings = bookings.status === "fulfilled" ? bookings.value.data.bookings || [] : [];
    adminState.attendance = attendance.status === "fulfilled" ? attendance.value.data.attendance || [] : [];
    renderAdminTables();

    const failures = requests.filter((response) => response.status === "rejected");
    app.setMessage(
      "admin-message",
      failures.length
        ? `Gym data partially refreshed. ${failures.map((failure) => failure.reason.message).join(" ")}`
        : "Gym data is up to date.",
      failures.length ? "error" : "success"
    );
  }

  function resetAdminForm(form) {
    form.reset();
    const idField = form.querySelector('input[type="hidden"]');
    if (idField) idField.value = "";
    const labels = {
      "member-form": ["member-submit", "Add member", "member-password", true],
      "trainer-form": ["trainer-submit", "Add trainer", "trainer-password", true],
      "plan-form": ["plan-submit", "Create plan"],
      "gym-class-form": ["gym-class-submit", "Create class"]
    };
    const config = labels[form.id];
    if (!config) return;
    document.getElementById(config[0]).textContent = config[1];
    if (config[2]) document.getElementById(config[2]).required = config[3];
  }

  function editRecord(kind, id) {
    if (kind === "member") {
      const user = adminState.users.find((item) => item._id === id);
      if (!user) return;
      document.getElementById("member-id").value = user._id;
      document.getElementById("member-name").value = user.name || "";
      document.getElementById("member-email").value = user.email || "";
      document.getElementById("member-phone").value = user.phone || "";
      document.getElementById("member-password").value = "";
      document.getElementById("member-password").required = false;
      document.getElementById("member-submit").textContent = "Save member";
      document.getElementById("admin-members").scrollIntoView({ behavior: "smooth" });
      return;
    }
    if (kind === "trainer") {
      const trainer = adminState.trainers.find((item) => item._id === id);
      const account = adminState.users.find((item) => String(item._id) === String(trainer?.user?._id)) || {};
      if (!trainer) return;
      document.getElementById("trainer-id").value = trainer._id;
      document.getElementById("trainer-name").value = account.name || trainer.user?.name || "";
      document.getElementById("trainer-email").value = account.email || "";
      document.getElementById("trainer-phone").value = account.phone || "";
      document.getElementById("trainer-password").value = "";
      document.getElementById("trainer-password").required = false;
      document.getElementById("trainer-specialization").value = trainer.specialization || "";
      document.getElementById("trainer-experience").value = trainer.experience ?? 0;
      document.getElementById("trainer-availability").value = (trainer.availability || []).join(", ");
      document.getElementById("trainer-description").value = trainer.description || "";
      document.getElementById("trainer-submit").textContent = "Save trainer";
      document.getElementById("admin-trainers").scrollIntoView({ behavior: "smooth" });
      return;
    }
    if (kind === "plan") {
      const plan = adminState.plans.find((item) => item._id === id);
      if (!plan) return;
      document.getElementById("plan-id").value = plan._id;
      document.getElementById("plan-name").value = plan.name || "";
      document.getElementById("plan-price").value = plan.price;
      document.getElementById("plan-duration").value = plan.duration;
      document.getElementById("plan-status").value = plan.status || "active";
      document.getElementById("plan-description").value = plan.description || "";
      document.getElementById("plan-features").value = (plan.features || []).join("\n");
      document.getElementById("plan-submit").textContent = "Save plan";
      document.getElementById("admin-plans").scrollIntoView({ behavior: "smooth" });
      return;
    }
    if (kind === "class") {
      const gymClass = adminState.classes.find((item) => item._id === id);
      if (!gymClass) return;
      document.getElementById("gym-class-id").value = gymClass._id;
      document.getElementById("gym-class-name").value = gymClass.name || "";
      document.getElementById("gym-class-trainer").value = gymClass.trainer?._id || "";
      document.getElementById("gym-class-date").value = gymClass.date ? new Date(gymClass.date).toISOString().slice(0, 10) : "";
      document.getElementById("gym-class-start").value = gymClass.startTime || "";
      document.getElementById("gym-class-end").value = gymClass.endTime || "";
      document.getElementById("gym-class-capacity").value = gymClass.capacity || 1;
      document.getElementById("gym-class-intensity").value = gymClass.intensity || "medium";
      document.getElementById("gym-class-description").value = gymClass.description || "";
      document.getElementById("gym-class-submit").textContent = "Save class";
      document.getElementById("admin-classes").scrollIntoView({ behavior: "smooth" });
    }
  }

  async function deleteRecord(kind, id) {
    const config = {
      member: { url: `/users/${id}`, label: "member" },
      trainer: { url: `/trainers/${id}`, label: "trainer" },
      plan: { url: `/plans/${id}`, label: "plan" },
      class: { url: `/classes/${id}`, label: "class" },
      booking: { url: `/bookings/${id}`, label: "booking" }
    }[kind];
    if (!config || !confirm(`Delete this ${config.label}? This action cannot be undone.`)) return;
    try {
      const result = await app.api(config.url, { method: "DELETE" });
      app.setMessage("admin-message", result.message || `${config.label} deleted.`, "success");
      await loadAdminData();
    } catch (error) {
      app.setMessage("admin-message", error.message, "error");
    }
  }

  function bindAdminForms() {
    document.getElementById("member-form").addEventListener("submit", async (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const id = document.getElementById("member-id").value;
      const password = document.getElementById("member-password").value;
      if (!id && password.length < 8) {
        app.setMessage("admin-message", "A temporary member password must contain at least 8 characters.", "error");
        return;
      }
      const body = {
        name: document.getElementById("member-name").value.trim(),
        email: document.getElementById("member-email").value.trim().toLowerCase(),
        phone: document.getElementById("member-phone").value.trim()
      };
      if (password) body.password = password;
      await submitAdminForm(form, id ? `/users/${id}` : "/users", id ? "PUT" : "POST", body);
    });

    document.getElementById("trainer-form").addEventListener("submit", async (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const id = document.getElementById("trainer-id").value;
      const password = document.getElementById("trainer-password").value;
      if (!id && password.length < 8) {
        app.setMessage("admin-message", "A temporary trainer password must contain at least 8 characters.", "error");
        return;
      }
      const body = {
        name: document.getElementById("trainer-name").value.trim(),
        email: document.getElementById("trainer-email").value.trim().toLowerCase(),
        phone: document.getElementById("trainer-phone").value.trim(),
        specialization: document.getElementById("trainer-specialization").value.trim(),
        experience: Number(document.getElementById("trainer-experience").value || 0),
        availability: document.getElementById("trainer-availability").value.split(",").map((item) => item.trim()).filter(Boolean),
        description: document.getElementById("trainer-description").value.trim()
      };
      if (password) body.password = password;
      await submitAdminForm(form, id ? `/trainers/${id}` : "/trainers", id ? "PUT" : "POST", body);
    });

    document.getElementById("plan-form").addEventListener("submit", async (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      if (!form.reportValidity()) return;
      const id = document.getElementById("plan-id").value;
      const price = Number(document.getElementById("plan-price").value);
      const duration = Number(document.getElementById("plan-duration").value);
      if (!Number.isFinite(price) || price < 1) {
        app.setMessage("admin-message", "Plan price must be at least ₹1.", "error");
        document.getElementById("plan-price").focus();
        return;
      }
      if (!Number.isInteger(duration) || duration < 1) {
        app.setMessage("admin-message", "Plan duration must be at least 1 day.", "error");
        document.getElementById("plan-duration").focus();
        return;
      }
      const body = {
        name: document.getElementById("plan-name").value.trim(),
        price,
        duration,
        status: document.getElementById("plan-status").value,
        description: document.getElementById("plan-description").value.trim(),
        features: document.getElementById("plan-features").value.split("\n").map((item) => item.trim()).filter(Boolean)
      };
      await submitAdminForm(form, id ? `/plans/${id}` : "/plans", id ? "PUT" : "POST", body);
    });

    document.getElementById("gym-class-form").addEventListener("submit", async (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const id = document.getElementById("gym-class-id").value;
      const dateValue = document.getElementById("gym-class-date").value;
      const body = {
        name: document.getElementById("gym-class-name").value.trim(),
        trainer: document.getElementById("gym-class-trainer").value,
        date: new Date(`${dateValue}T00:00:00.000Z`).toISOString(),
        startTime: document.getElementById("gym-class-start").value,
        endTime: document.getElementById("gym-class-end").value,
        capacity: Number(document.getElementById("gym-class-capacity").value),
        intensity: document.getElementById("gym-class-intensity").value,
        description: document.getElementById("gym-class-description").value.trim()
      };
      if (body.endTime <= body.startTime) {
        app.setMessage("admin-message", "Class end time must be after its start time.", "error");
        return;
      }
      await submitAdminForm(form, id ? `/classes/${id}` : "/classes", id ? "PUT" : "POST", body);
    });

    document.addEventListener("click", async (event) => {
      const reset = event.target.closest("[data-reset-form]");
      if (reset) {
        const form = document.getElementById(reset.dataset.resetForm);
        if (form) resetAdminForm(form);
        return;
      }
      for (const kind of ["member", "trainer", "plan", "class"]) {
        const edit = event.target.closest(`[data-edit-${kind}]`);
        if (edit) {
          editRecord(kind, edit.dataset[`edit${kind.charAt(0).toUpperCase()}${kind.slice(1)}`]);
          return;
        }
        const remove = event.target.closest(`[data-delete-${kind}]`);
        if (remove) {
          await deleteRecord(kind, remove.dataset[`delete${kind.charAt(0).toUpperCase()}${kind.slice(1)}`]);
          return;
        }
      }
      const removeBooking = event.target.closest("[data-delete-booking]");
      if (removeBooking) await deleteRecord("booking", removeBooking.dataset.deleteBooking);
    });
  }

  async function submitAdminForm(form, path, method, body) {
    const button = form.querySelector('button[type="submit"]');
    app.setButtonLoading(button, true, "Saving…");
    app.setMessage("admin-message", "");
    try {
      const result = await app.api(path, { method, body });
      app.setMessage("admin-message", result.message || "Changes saved.", "success");
      app.setButtonLoading(button, false);
      resetAdminForm(form);
      await loadAdminData();
      app.setMessage("admin-message", result.message || "Changes saved.", "success");
    } catch (error) {
      app.setMessage("admin-message", error.message, "error");
    } finally {
      if (button.disabled) app.setButtonLoading(button, false);
    }
  }

  async function downloadMonthlyReport() {
    const button = document.getElementById("attendance-report");
    app.setButtonLoading(button, true, "Preparing CSV…");
    app.setMessage("report-message", "");
    try {
      const now = new Date();
      const result = await app.api(`/attendance/report?year=${now.getFullYear()}&month=${now.getMonth() + 1}`);
      const downloadUrl = new URL(result.data.downloadUrl, app.API_URL);
      const response = await fetch(downloadUrl, { headers: { Authorization: `Bearer ${app.getToken()}` } });
      if (!response.ok) {
        let payload = {};
        try { payload = await response.json(); } catch {}
        throw new app.ApiError(payload.message || "Could not download the attendance report.", response.status);
      }
      const blobUrl = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = blobUrl;
      link.download = result.data.filename;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
      app.setMessage("report-message", `${result.data.recordCount} attendance record(s) exported.`, "success");
    } catch (error) {
      app.setMessage("report-message", error.message, "error");
    } finally {
      app.setButtonLoading(button, false);
    }
  }

  async function initAdminDashboard() {
    const user = await app.guard(["admin"]);
    if (!user) return;
    document.getElementById("admin-name").textContent = user.name || "team";
    bindAdminForms();
    document.getElementById("refresh-admin").addEventListener("click", loadAdminData);
    document.getElementById("attendance-report").addEventListener("click", downloadMonthlyReport);
    await loadAdminData();
  }

  async function initMemberDashboard() {
    await loadMemberDashboard();
  }

  async function initTrainerDashboard() {
    const user = await app.guard(["trainer"]);
    if (!user) return;
    const refresh = async () => {
      app.setMessage("trainer-dashboard-message", "Loading your coaching dashboard…");
      try {
        const [classes, bookings, attendance] = await Promise.all([
          app.api("/classes/my-classes"),
          app.api("/bookings"),
          app.api("/attendance")
        ]);
        const assigned = classes.data.classes || [];
        const registered = bookings.data.bookings || [];
        const records = attendance.data.attendance || [];
        document.getElementById("trainer-class-count").textContent = assigned.length;
        document.getElementById("trainer-member-count").textContent = new Set(registered.map((item) => item.member?._id).filter(Boolean)).size;
        document.getElementById("trainer-attendance-count").textContent = records.length;
        app.setMessage("trainer-dashboard-message", "");
      } catch (error) {
        app.setMessage("trainer-dashboard-message", error.message, "error");
      }
    };
    document.getElementById("refresh-trainer")?.addEventListener("click", refresh);
    await refresh();
  }

  document.addEventListener("DOMContentLoaded", () => {
    if (page === "dashboard") initMemberDashboard();
    if (page === "admin") initAdminDashboard();
    if (page === "trainer") initTrainerDashboard();
  });
})();