(() => {
  const app = window.GymApp;

  const loginForm = document.getElementById("login-form");
  loginForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const message = document.getElementById("auth-message");
    const button = loginForm.querySelector('button[type="submit"]');
    app.setMessage(message, "");

    if (!loginForm.reportValidity()) return;
    const form = new FormData(loginForm);
    const email = String(form.get("email") || "").trim().toLowerCase();
    const password = String(form.get("password") || "");
    app.setButtonLoading(button, true, "Signing in…");

    try {
      const result = await app.api("/auth/login", {
        method: "POST",
        body: { email, password },
        auth: false,
        skipAuthRedirect: true
      });
      app.saveSession(result.data.token, result.data.user);
      app.setMessage(message, "Signed in. Taking you to your dashboard…", "success");
      location.href = app.loginDestination(result.data.user);
    } catch (error) {
      app.setMessage(message, error.message, "error");
      app.setButtonLoading(button, false);
    }
  });

  const registerForm = document.getElementById("register-form");
  registerForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const message = document.getElementById("auth-message");
    const button = registerForm.querySelector('button[type="submit"]');
    app.setMessage(message, "");

    if (!registerForm.reportValidity()) return;
    const form = new FormData(registerForm);
    const password = String(form.get("password") || "");
    const confirmPassword = String(form.get("confirmPassword") || "");
    if (password !== confirmPassword) {
      app.setMessage(message, "Your passwords don't match. Please check and try again.", "error");
      document.getElementById("confirm-password").focus();
      return;
    }

    const body = {
      name: String(form.get("name") || "").trim(),
      email: String(form.get("email") || "").trim().toLowerCase(),
      password
    };
    const phone = String(form.get("phone") || "").trim();
    if (phone) body.phone = phone;

    app.setButtonLoading(button, true, "Creating account…");
    try {
      const result = await app.api("/auth/register", {
        method: "POST",
        body,
        auth: false,
        skipAuthRedirect: true
      });
      app.saveSession(result.data.token, result.data.user);
      app.setMessage(message, "Your account is ready. Taking you to your membership plans…", "success");
      registerForm.reset();
      const next = new URLSearchParams(location.search).get("next");
      setTimeout(() => { location.href = next === "plans.html" ? "plans.html" : app.loginDestination(result.data.user); }, 1100);
    } catch (error) {
      const detail = error.details?.map((item) => item.message).filter(Boolean).join(" ");
      app.setMessage(message, detail ? `${error.message}: ${detail}` : error.message, "error");
      app.setButtonLoading(button, false);
    }
  });

  if (document.body.dataset.page === "login" && new URLSearchParams(location.search).has("expired")) {
    app.setMessage("auth-message", "Your session ended. Please sign in again.", "error");
  }

  const next = new URLSearchParams(location.search).get("next");
  if (next) {
    document.getElementById("register-link")?.setAttribute("href", `register.html?next=${encodeURIComponent(next)}`);
    document.getElementById("login-link")?.setAttribute("href", `login.html?next=${encodeURIComponent(next)}`);
  }
})();