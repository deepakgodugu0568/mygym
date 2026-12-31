(() => {
  const isLocalDevelopment = ["localhost", "127.0.0.1"].includes(location.hostname);
  const API_URL = isLocalDevelopment && location.port !== "5000"
    ? "http://localhost:5000/api"
    : new URL("/api", location.origin).toString();
  const TOKEN_KEY = "northstarToken";
  const USER_KEY = "northstarUser";
  const loginPage = ["login.html", "register.html"];
  const buttonLabels = new WeakMap();

  class ApiError extends Error {
    constructor(message, status, details) {
      super(message);
      this.name = "ApiError";
      this.status = status;
      this.details = details || [];
    }
  }

  function getToken() {
    return sessionStorage.getItem(TOKEN_KEY);
  }

  function getUser() {
    try {
      return JSON.parse(sessionStorage.getItem(USER_KEY) || "null");
    } catch {
      sessionStorage.removeItem(USER_KEY);
      return null;
    }
  }

  function saveSession(token, user) {
    sessionStorage.setItem(TOKEN_KEY, token);
    sessionStorage.setItem(USER_KEY, JSON.stringify(user));
  }

  function clearSession() {
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(USER_KEY);
  }

  async function api(path, options = {}) {
    const headers = new Headers(options.headers || {});
    headers.set("Accept", "application/json");
    if (options.body !== undefined && !(options.body instanceof FormData)) {
      headers.set("Content-Type", "application/json");
    }
    if (getToken() && options.auth !== false) {
      headers.set("Authorization", `Bearer ${getToken()}`);
    }

    const request = { ...options, headers };
    if (options.body !== undefined && !(options.body instanceof FormData) && typeof options.body !== "string") {
      request.body = JSON.stringify(options.body);
    }
    delete request.auth;
    delete request.skipAuthRedirect;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    request.signal = controller.signal;

    let response;
    let payload = {};
    try {
      response = await fetch(`${API_URL}${path}`, request);
      try {
        payload = await response.json();
      } catch {
        if (response.status !== 204) throw new ApiError("The server returned an unreadable response.", response.status);
      }
    } catch (error) {
      if (error instanceof ApiError) throw error;
      if (controller.signal.aborted) {
        throw new ApiError("The request timed out. Check whether it completed before trying again.", 0);
      }
      throw new ApiError("Can't reach the gym server. Check your connection and deployment status.", 0);
    } finally {
      clearTimeout(timeout);
    }

    if (!response.ok || payload.success === false) {
      const error = new ApiError(payload.message || `Request failed (${response.status}).`, response.status, payload.errors);
      if (response.status === 401 && !options.skipAuthRedirect && !loginPage.includes(location.pathname.split("/").pop())) {
        clearSession();
        location.href = "login.html?expired=1";
      }
      throw error;
    }
    return payload;
  }

  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, (character) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[character]);
  }

  function formatDate(value, options = {}) {
    if (!value) return "—";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "—";
    return new Intl.DateTimeFormat(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
      ...options
    }).format(date);
  }

  function formatDateTime(date, time) {
    const parsed = new Date(date);
    if (Number.isNaN(parsed.getTime())) return "—";
    const [year, month, day] = parsed.toISOString().slice(0, 10).split("-").map(Number);
    const stableDate = new Date(year, month - 1, day, 12);
    const datePart = formatDate(stableDate, { weekday: "short", month: "short", day: "numeric" });
    return time ? `${datePart} · ${escapeHTML(time)}` : datePart;
  }

  function isClassUpcoming(gymClass) {
    const parsed = new Date(gymClass.date);
    if (Number.isNaN(parsed.getTime())) return false;
    const [year, month, day] = parsed.toISOString().slice(0, 10).split("-").map(Number);
    const [hours, minutes] = String(gymClass.startTime || "23:59").split(":").map(Number);
    return new Date(year, month - 1, day, hours, minutes) > new Date();
  }

  function formatPrice(value) {
    const amount = Number(value);
    if (!Number.isFinite(amount)) return "—";
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 2
    }).format(amount);
  }

  function setMessage(elementOrId, message, type = "") {
    const element = typeof elementOrId === "string" ? document.getElementById(elementOrId) : elementOrId;
    if (!element) return;
    element.textContent = message || "";
    if (type) element.dataset.type = type;
    else delete element.dataset.type;
  }

  function setButtonLoading(button, loading, loadingText = "Please wait…") {
    if (!button) return;
    if (loading) {
      if (!buttonLabels.has(button)) buttonLabels.set(button, button.innerHTML);
      button.disabled = true;
      button.textContent = loadingText;
    } else {
      button.disabled = false;
      if (buttonLabels.has(button)) {
        button.innerHTML = buttonLabels.get(button);
        buttonLabels.delete(button);
      }
    }
  }

  function showToast(message, type = "info") {
    let toast = document.getElementById("site-toast");
    if (!toast) {
      toast = document.createElement("div");
      toast.id = "site-toast";
      toast.className = "site-toast";
      toast.setAttribute("role", "status");
      toast.setAttribute("aria-live", "polite");
      document.body.append(toast);
    }
    toast.textContent = message;
    toast.dataset.type = type;
    toast.classList.add("is-visible");
    clearTimeout(showToast.timeout);
    showToast.timeout = setTimeout(() => toast.classList.remove("is-visible"), 4200);
  }

  function roleHome(role) {
    if (role === "admin") return "admin.html";
    if (role === "trainer") return "trainer.html";
    return "dashboard.html";
  }

  function loginDestination(user) {
    const requested = new URLSearchParams(location.search).get("next");
    const allowed = {
      admin: ["admin.html", "classes.html", "trainers.html", "plans.html"],
      trainer: ["trainer.html", "classes.html", "trainers.html"],
      member: ["dashboard.html", "classes.html", "trainers.html", "plans.html", "bookings.html", "attendance.html"]
    };
    return allowed[user?.role]?.includes(requested) ? requested : roleHome(user?.role);
  }

  function navLinks(page, role) {
    const links = [
      ...(page === "home" ? [] : [{ href: "classes.html", text: "Classes", pages: ["classes"] }]),
      { href: "trainers.html", text: "Trainers", pages: ["trainers"] }
    ];
    if (role === "admin") links.splice(0, 0, { href: "admin.html", text: "Admin dashboard", pages: ["admin"] });
    if (role === "trainer") links.splice(0, 0, { href: "trainer.html", text: "Trainer dashboard", pages: ["trainer"] });
    if (role === "member") {
      links.splice(0, 0, { href: "dashboard.html", text: "Member dashboard", pages: ["dashboard"] });
      links.push({ href: "plans.html", text: "Memberships", pages: ["plans"] });
      links.push({ href: "bookings.html", text: "Bookings", pages: ["bookings"] });
      links.push({ href: "attendance.html", text: "Attendance", pages: ["attendance"] });
    }
    if (role === "admin") links.push({ href: "plans.html", text: "Memberships", pages: ["plans"] });
    if (!role) links.push({ href: "plans.html", text: "Memberships", pages: ["plans"] });
    return links.map((link) => {
      const active = link.pages.includes(page) ? ' aria-current="page"' : "";
      return `<a href="${link.href}"${active}>${link.text}</a>`;
    }).join("");
  }

  function renderHeader() {
    const host = document.querySelector("[data-site-header]");
    if (!host) return;
    const page = document.body.dataset.page || "";
    const user = getUser();
    const role = user?.role || "";
    const isAuthenticated = Boolean(getToken());
    const dashboardLabels = {
      admin: "Admin dashboard",
      trainer: "Trainer dashboard",
      member: "Member dashboard"
    };
    const logoHref = isAuthenticated && dashboardLabels[role] ? roleHome(role) : "index.html";
    const logoLabel = isAuthenticated && dashboardLabels[role] ? dashboardLabels[role] : "Northstar Fitness home";
    const headerAvatarContent = user?.profilePictureData
      ? `<img class="header-profile-image" src="${escapeHTML(user.profilePictureData)}" alt="" style="width:28px;height:28px;min-width:28px;min-height:28px;border-radius:50%;object-fit:cover;display:block;">`
      : escapeHTML((user?.name || "M").trim().charAt(0).toUpperCase());
    const memberAccountAction = role === "member"
      ? `<button class="header-profile-button" id="my-account-button" type="button" aria-label="Open my account" style="width:36px;height:36px;min-width:36px;min-height:36px;padding:0;border:0;border-radius:50%;background:transparent;box-shadow:none;"><span class="header-profile-avatar" id="header-profile-avatar" style="width:28px;height:28px;min-width:28px;min-height:28px;border:0;border-radius:50%;overflow:hidden;background:transparent;box-shadow:none;">${headerAvatarContent}</span></button>`
      : "";
    const actions = isAuthenticated
      ? `${memberAccountAction}${role === "member" ? "" : `<span class="nav-user">${escapeHTML(user?.name || "Member")}</span><button class="button button-outline" id="logout-button" type="button">Log out</button>`}`
      : `<a class="button button-quiet" href="login.html">Sign in</a><a class="button button-primary" href="register.html">Join us <span>↗</span></a>`;
    host.innerHTML = `
      <header class="site-header">
        <div class="container nav-inner">
          <a class="brand" href="${logoHref}" aria-label="${escapeHTML(logoLabel)}">
            <span class="brand-mark">N</span><span class="brand-copy"><strong>NORTHSTAR</strong><small>FITNESS CLUB</small></span>
          </a>
          <nav class="nav-links" id="primary-navigation" aria-label="Main navigation">${navLinks(page, role)}</nav>
          <div class="nav-actions">${actions}<button class="nav-toggle" type="button" aria-expanded="false" aria-controls="primary-navigation" aria-label="Open navigation">☰</button></div>
        </div>
      </header>`;

    host.querySelector("#logout-button")?.addEventListener("click", logout);
    host.querySelector("#my-account-button")?.addEventListener("click", openAccountDialog);
    const toggle = host.querySelector(".nav-toggle");
    const navigation = host.querySelector("#primary-navigation");
    toggle?.addEventListener("click", () => {
      const isOpen = navigation.classList.toggle("is-open");
      toggle.setAttribute("aria-expanded", String(isOpen));
      toggle.setAttribute("aria-label", isOpen ? "Close navigation" : "Open navigation");
      toggle.textContent = isOpen ? "×" : "☰";
    });
  }

  function renderFooter() {
    const host = document.querySelector("[data-site-footer]");
    if (!host) return;
    const role = getUser()?.role;
    const membershipLink = role !== "trainer"
      ? '<a href="plans.html">Memberships</a>'
      : "";
    host.innerHTML = `
      <footer class="site-footer">
        <div class="container footer-inner">
          <a class="brand" href="index.html"><span class="brand-mark">N</span><span class="brand-copy"><strong>NORTHSTAR</strong><small>FITNESS CLUB</small></span></a>
          <p>Move with purpose. Every day.</p>
          <nav class="footer-links" aria-label="Footer navigation"><a href="classes.html">Classes</a><a href="trainers.html">Trainers</a>${membershipLink}</nav>
        </div>
      </footer>`;
  }

  async function guard(allowedRoles = []) {
    if (!getToken()) {
      const page = document.body.dataset.page;
      const destination = ["dashboard", "admin", "trainer", "bookings", "attendance"].includes(page) ? `${page}.html` : "dashboard.html";
      location.href = `login.html?next=${encodeURIComponent(destination)}`;
      return null;
    }
    try {
      const response = await api("/auth/profile");
      const user = response.data.user;
      sessionStorage.setItem(USER_KEY, JSON.stringify(user));
      if (allowedRoles.length && !allowedRoles.includes(user.role)) {
        location.href = roleHome(user.role);
        return null;
      }
      document.querySelectorAll("[data-protected]").forEach((element) => { element.hidden = false; });
      renderHeader();
      return user;
    } catch (error) {
      if (error.status !== 401) showToast(error.message, "error");
      return null;
    }
  }

  function classCardMarkup(gymClass, options = {}) {
    const trainerName = gymClass.trainer?.user?.name || gymClass.trainer?.name || "Northstar coach";
    const available = gymClass.availableCapacity ?? Math.max(0, Number(gymClass.capacity || 0) - Number(gymClass.bookedCount || 0));
    const intensity = String(gymClass.intensity || "medium").toLowerCase();
    const user = getUser();
    const memberOnly = options.book && user && user.role !== "member";
    const upcoming = isClassUpcoming(gymClass);
    const isBooked = Boolean(options.isBooked);
    const action = options.book
      ? `<button class="button button-primary" type="button" data-book-class="${escapeHTML(gymClass._id)}" ${available < 1 || memberOnly || !upcoming || isBooked ? "disabled" : ""}>${!upcoming ? "Class ended" : isBooked ? "Class booked" : available < 1 ? "Class full" : memberOnly ? "Members only" : "Book this class"} ${upcoming && available > 0 && !memberOnly && !isBooked ? "<span>→</span>" : ""}</button>`
      : `<a class="text-link" href="classes.html">View schedule <span>↗</span></a>`;
    return `<article class="class-card">
      <div class="class-card-top"><span class="pill pill-${escapeHTML(intensity)}">${escapeHTML(intensity)} intensity</span><span class="pill">${available} spot${available === 1 ? "" : "s"}</span></div>
      <h3>${escapeHTML(gymClass.name)}</h3><p>${escapeHTML(gymClass.description || "A coached session designed to help you move well and feel good.")}</p>
      <div class="class-meta"><div class="meta-line"><span>Coach</span><strong>${escapeHTML(trainerName)}</strong></div><div class="meta-line"><span>When</span><strong>${formatDateTime(gymClass.date, gymClass.startTime)}</strong></div></div>${action}
    </article>`;
  }

  async function loadHomeClasses() {
    const target = document.getElementById("home-classes");
    if (!target) return;
    try {
      const result = await api("/classes?sort=date");
      const upcoming = (result.data.classes || []).filter(isClassUpcoming).slice(0, 3);
      target.innerHTML = upcoming.length
        ? upcoming.map((item) => classCardMarkup(item)).join("")
        : '<div class="empty-state"><strong>New sessions are on the way.</strong>Check back soon for upcoming classes.</div>';
    } catch (error) {
      target.innerHTML = "";
      setMessage("home-classes-message", error.message, "error");
    }
  }

  async function loadHomePlans() {
    const target = document.getElementById("home-plans");
    if (!target) return;
    try {
      const result = await api("/plans");
      const plans = (result.data.plans || []).slice(0, 3);
      target.innerHTML = plans.length ? plans.map((plan) => `
        <article class="plan-card">
          <div class="plan-card-top"><span class="eyebrow">${escapeHTML(plan.name)}</span><span class="pill">${escapeHTML(plan.duration)} days</span></div>
          <div class="plan-price">${formatPrice(plan.price)}<small>/ plan</small></div>
          <p>${escapeHTML(plan.description || "A flexible way to make more room for movement.")}</p>
          <ul class="plan-features">${(plan.features || []).slice(0, 3).map((feature) => `<li>${escapeHTML(feature)}</li>`).join("")}</ul>
          <a class="button button-outline" href="plans.html">Explore this plan <span>↗</span></a>
        </article>
      `).join("") : '<div class="empty-state"><strong>Membership options are coming soon.</strong>Check back shortly to see plans.</div>';
    } catch (error) {
      setMessage("home-plans-message", error.message, "error");
    }
  }

  function logout() {
    clearSession();
    location.href = "index.html";
  }

  function resizeProfileImage(file) {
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
          resolve({ data: canvas.toDataURL("image/jpeg", 0.82), type: "image/jpeg" });
        };
        image.onerror = () => reject(new Error("This image could not be read."));
        image.src = reader.result;
      };
      reader.onerror = () => reject(new Error("This image could not be read."));
      reader.readAsDataURL(file);
    });
  }

  async function openAccountDialog() {
    let user = getUser();
    try {
      const profile = await api("/auth/profile");
      user = profile.data.user;
      saveSession(getToken(), user);
    } catch (error) {
      showToast(error.message, "error");
    }

    document.getElementById("member-account-dialog")?.remove();
    const dialog = document.createElement("dialog");
    dialog.id = "member-account-dialog";
    dialog.className = "account-dialog";
    dialog.style.width = "min(680px, calc(100vw - 32px))";
    dialog.style.maxHeight = "calc(100vh - 32px)";
    dialog.innerHTML = `
      <form id="member-account-form" class="account-dialog-card">
        <button class="account-dialog-close" type="button" aria-label="Close my account">×</button>
        <div class="account-dialog-heading">
          <p class="eyebrow">MY ACCOUNT</p>
          <p>Manage your personal details and profile picture.</p>
        </div>
        <div class="account-dialog-profile" style="display:grid;grid-template-columns:128px minmax(0,1fr);align-items:center;min-height:150px;padding:14px 18px;border:1px solid #ded5c7;border-radius:14px;background:#f2ede3;">
          <div class="account-profile-main" style="display:grid;justify-items:center;gap:8px;">
            <div id="member-account-avatar" class="member-account-avatar" style="display:grid;width:112px;height:112px;min-width:112px;min-height:112px;place-items:center;border:4px solid #fffdf8;border-radius:50%;overflow:hidden;outline:1px solid #d7cebf;">${user?.profilePictureData
              ? `<img class="member-account-avatar-image" src="${escapeHTML(user.profilePictureData)}" alt="" style="display:block;width:112px;height:112px;border-radius:50%;object-fit:cover;">`
              : escapeHTML((user?.name || "M").trim().charAt(0).toUpperCase())}</div>
            <label class="button button-outline profile-picture-button" for="member-profile-picture">Change photo</label>
            <input id="member-profile-picture" type="file" accept="image/jpeg,image/png,image/webp" hidden>
          </div>
          <div class="account-profile-details">
            <h2>${escapeHTML(user?.name || "Member")}</h2>
            <p>${escapeHTML(user?.email || "")}</p>
          </div>
        </div>
        <div class="account-dialog-grid">
          <div class="account-fields">
            <label>Full name<input id="member-account-name" name="name" type="text" maxlength="100" value="${escapeHTML(user?.name || "")}" required></label>
            <label>Phone number<input id="member-account-phone" name="phone" type="tel" maxlength="30" value="${escapeHTML(user?.phone || "")}"></label>
          </div>
        </div>
        <div class="account-dialog-actions">
          <button id="member-account-logout" class="button button-outline" type="button">Log out</button>
          <button id="member-account-save" class="button button-primary" type="submit">Save changes</button>
        </div>
      </form>
    `;
    document.body.appendChild(dialog);

    const avatar = dialog.querySelector("#member-account-avatar");

    let pendingPicture = null;
    dialog.querySelector(".account-dialog-close").addEventListener("click", () => dialog.close());
    dialog.querySelector("#member-account-logout").addEventListener("click", logout);
    dialog.querySelector("#member-profile-picture").addEventListener("change", async (event) => {
      const file = event.target.files?.[0];
      if (!file) return;
      try {
        pendingPicture = await resizeProfileImage(file);
        avatar.innerHTML = `<img class="member-account-avatar-image" src="${escapeHTML(pendingPicture.data)}" alt="">`;
        showToast("Profile picture ready. Save changes to apply it.", "success");
      } catch (error) {
        pendingPicture = null;
        event.target.value = "";
        showToast(error.message, "error");
      }
    });

    dialog.querySelector("#member-account-form").addEventListener("submit", async (event) => {
      event.preventDefault();
      const saveButton = dialog.querySelector("#member-account-save");
      setButtonLoading(saveButton, true, "Saving…");
      try {
        const body = {
          name: dialog.querySelector("#member-account-name").value,
          phone: dialog.querySelector("#member-account-phone").value
        };
        if (pendingPicture) {
          body.profilePictureData = pendingPicture.data;
          body.profilePictureType = pendingPicture.type;
        }
        const result = await api("/auth/profile", { method: "PUT", body });
        user = result.data.user;
        saveSession(getToken(), user);
        renderHeader();
        dialog.close();
        showToast("Profile updated.", "success");
      } catch (error) {
        showToast(error.message, "error");
      } finally {
        setButtonLoading(saveButton, false);
      }
    });

    dialog.showModal();
  }

  document.addEventListener("DOMContentLoaded", () => {
    renderHeader();
    renderFooter();
    if (document.body.dataset.page === "home") {
      loadHomeClasses();
      loadHomePlans();
    }
  });

  window.GymApp = {
    API_URL,
    ApiError,
    api,
    clearSession,
    escapeHTML,
    formatDate,
    formatDateTime,
    formatPrice,
    isClassUpcoming,
    loginDestination,
    getToken,
    getUser,
    guard,
    classCardMarkup,
    roleHome,
    saveSession,
    setButtonLoading,
    setMessage,
    showToast
  };
})();