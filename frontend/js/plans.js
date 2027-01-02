(() => {
  const app = window.GymApp;
  const page = document.body.dataset.page;
  if (page === "plans") {
    const user = app.getUser();
    if (user?.role === "trainer") {
      location.replace("trainer.html");
    }
  }

  function planCard(plan, index, user, membershipState) {
    const features = Array.isArray(plan.features) && plan.features.length
      ? plan.features.map((feature) => `<li>${app.escapeHTML(feature)}</li>`).join("")
      : "<li>Gym access</li>";
    let action;
    if (user?.role === "member" && !membershipState.checked) {
      action = '<button class="button button-outline" type="button" disabled>Membership status unavailable</button>';
    } else if (user?.role === "member" && membershipState.activeMembership) {
      const isCurrentPlan = String(membershipState.activeMembership.plan?._id || membershipState.activeMembership.plan) === String(plan._id);
      action = isCurrentPlan
        ? '<button class="button button-outline" type="button" disabled>Current membership</button>'
        : `<button class="button button-primary" type="button" data-activate-plan="${app.escapeHTML(plan._id)}">Switch plan <span>→</span></button>
           <button class="button button-outline netbanking-button" type="button" data-netbanking="${app.escapeHTML(plan._id)}">Net Banking <span>→</span></button>`;
    } else if (user?.role === "member") {
      const pendingPayment = membershipState.pendingPayment;
      if (pendingPayment && pendingPayment.planId === plan._id) {
        action = `<button class="button button-primary" type="button" data-activate-plan="${app.escapeHTML(plan._id)}">Resume checkout <span>→</span></button>`;
      } else {
        action = `<button class="button button-primary" type="button" data-activate-plan="${app.escapeHTML(plan._id)}">Pay and activate <span>→</span></button>`;
      }
      action += `<button class="button button-outline netbanking-button" type="button" data-netbanking="${app.escapeHTML(plan._id)}">Net Banking <span>→</span></button>`;
    } else if (user) {
      action = '<button class="button button-outline" type="button" disabled>Member account required</button>';
    } else {
      action = '<a class="button button-primary" href="login.html?next=plans.html">Sign in to activate <span>→</span></a>';
    }
    return `<article class="plan-card ${index === 1 ? "plan-card-featured" : ""}">
      ${index === 1 ? '<span class="plan-badge">Popular</span>' : ""}
      <div class="plan-card-top"><span class="eyebrow">${app.escapeHTML(plan.name)}</span><span class="pill">${app.escapeHTML(plan.status || "active")}</span></div>
      <div class="plan-price">${app.formatPrice(plan.price)}<small>/ plan</small></div>
      <p>${app.escapeHTML(plan.description || "A simple way to make more room for movement.")}</p>
      <p class="muted">${app.escapeHTML(plan.duration)} days of membership</p>
      <ul class="plan-features">${features}</ul>${action}
    </article>`;
  }

  function ensureRazorpayLoaded() {
    if (typeof window.Razorpay === "function") return Promise.resolve();
    return new Promise((resolve, reject) => {
      let script = document.querySelector('script[data-razorpay-checkout]');
      if (!script) {
        script = document.createElement("script");
        script.src = "https://checkout.razorpay.com/v1/checkout.js";
        script.dataset.razorpayCheckout = "true";
        document.head.appendChild(script);
      }
      const timeout = setTimeout(
        () => reject(new Error("Razorpay Checkout timed out. Check your internet connection and try again.")),
        15000
      );
      script.addEventListener("load", () => {
        clearTimeout(timeout);
        typeof window.Razorpay === "function"
          ? resolve()
          : reject(new Error("Razorpay Checkout did not initialize."));
      }, { once: true });
      script.addEventListener("error", () => {
        clearTimeout(timeout);
        reject(new Error("Razorpay Checkout could not load. Check your internet connection and try again."));
      }, { once: true });
    });
  }

  function openTestNetBanking(order, button) {
    const existing = document.getElementById("test-netbanking-dialog");
    if (existing) existing.remove();

    const dialog = document.createElement("dialog");
    dialog.id = "test-netbanking-dialog";
    dialog.className = "payment-dialog";
    dialog.innerHTML = `
      <form method="dialog" class="payment-dialog-card">
        <button class="payment-dialog-close" type="submit" aria-label="Close">×</button>
        <p class="eyebrow">TEST NET BANKING</p>
        <h3>Choose your bank</h3>
        <p class="muted">This test simulator lets you choose the payment outcome.</p>
        <label>Bank
          <select id="test-bank">
            <option value="State Bank of India">State Bank of India</option>
            <option value="HDFC Bank">HDFC Bank</option>
            <option value="ICICI Bank">ICICI Bank</option>
            <option value="Axis Bank">Axis Bank</option>
            <option value="Kotak Mahindra Bank">Kotak Mahindra Bank</option>
          </select>
        </label>
        <div class="payment-dialog-actions">
          <button class="button button-primary" type="button" data-test-outcome="success">Payment successful</button>
          <button class="button button-outline" type="button" data-test-outcome="failed">Payment failed</button>
        </div>
      </form>
    `;
    document.body.appendChild(dialog);
    dialog.showModal();

    dialog.querySelectorAll("[data-test-outcome]").forEach((outcomeButton) => {
      outcomeButton.addEventListener("click", async () => {
        const bank = dialog.querySelector("#test-bank").value;
        const outcome = outcomeButton.dataset.testOutcome;
        outcomeButton.disabled = true;
        app.setButtonLoading(button, true, "Processing test payment…");
        try {
          const result = await app.api("/payments/test-netbanking", {
            method: "POST",
            body: {
              razorpay_order_id: order.orderId,
              bank,
              outcome
            }
          });
          dialog.close();
          await loadPlans();
          app.setButtonLoading(button, false);
          if (outcome === "success") {
            app.setMessage("plans-message", result.message || "Test Net Banking payment successful.", "success");
            app.showToast(result.message || "Membership activated.", "success");
          } else {
            app.setMessage("plans-message", result.message || "Test Net Banking payment was not completed.", "error");
            app.showToast("Payment failed. You can try again.", "error");
          }
        } catch (error) {
          app.setMessage("plans-message", error.message, "error");
          app.showToast(error.message, "error");
          app.setButtonLoading(button, false);
          outcomeButton.disabled = false;
        }
      });
    });
  }

  async function loadPlans() {
    const target = document.getElementById("plans-list");
    const message = document.getElementById("plans-message");
    if (!target) return;
    target.innerHTML = '<div class="loading-card">Finding the right fit…</div>';
    app.setMessage(message, "");
    try {
      const result = await app.api("/plans");
      const plans = (result.data.plans || []).slice()
        .sort((a, b) => Number(a.price) - Number(b.price) || a.name.localeCompare(b.name));
      if (!plans.length) {
        target.innerHTML = '<div class="empty-state"><strong>No active plans yet.</strong>Check back soon or ask the team for details.</div>';
        return;
      }
      const user = app.getUser();
      const membershipState = {
        checked: user?.role !== "member" || !app.getToken(),
        activeMembership: null,
        pendingPayment: null
      };
      if (user?.role === "member" && app.getToken()) {
        try {
          const [membershipResult, pendingResult] = await Promise.all([
            app.api("/memberships/my-membership"),
            app.api("/payments/pending")
          ]);
          const now = new Date();
          membershipState.activeMembership = (membershipResult.data.memberships || []).find((membership) =>
            membership.status === "active"
            && new Date(membership.startDate) <= now
            && new Date(membership.endDate) > now
          );
          membershipState.pendingPayment = pendingResult.data.pendingPayment;
          membershipState.checked = true;
          if (membershipState.pendingPayment && !membershipState.activeMembership) {
            app.setMessage(
              message,
              `You have a pending checkout for ${membershipState.pendingPayment.planName}. You can resume it or choose a different plan.`
            );
          }
        } catch (error) {
          app.setMessage(message, `Membership status could not be checked: ${error.message}`, "error");
        }
      }
      target.innerHTML = plans.map((plan, index) => planCard(plan, index, user, membershipState)).join("");
    } catch (error) {
      target.innerHTML = "";
      app.setMessage(message, error.message, "error");
    }
  }

  async function loadTrainers() {
    const target = document.getElementById("trainers-list");
    const message = document.getElementById("trainers-message");
    if (!target) return;
    target.innerHTML = '<div class="loading-card">Meeting the team…</div>';
    try {
      const result = await app.api("/trainers");
      const trainers = result.data.trainers || [];
      target.innerHTML = trainers.length ? trainers.map((trainer) => {
        const name = trainer.user?.name || "Northstar coach";
        const initial = name.trim().charAt(0).toUpperCase() || "N";
        const availability = Array.isArray(trainer.availability) && trainer.availability.length
          ? trainer.availability.join(", ")
          : "Ask us about availability";
        return `<article class="trainer-card">
          <div class="trainer-avatar" aria-hidden="true">${app.escapeHTML(initial)}</div>
          <p class="trainer-specialty">${app.escapeHTML(trainer.specialization || "Trainer")}</p>
          <h3>${app.escapeHTML(name)}</h3>
          <p>${app.escapeHTML(trainer.description || "Here to help you move well and build strength at your pace.")}</p>
          <div class="class-meta">
            <div class="meta-line"><span>Experience</span><strong>${app.escapeHTML(trainer.experience ?? 0)} years</strong></div>
            <div class="meta-line"><span>Availability</span><strong>${app.escapeHTML(availability)}</strong></div>
          </div>
        </article>`;
      }).join("") : '<div class="empty-state"><strong>Our team is growing.</strong>Trainer profiles will appear here when they are added.</div>';
    } catch (error) {
      target.innerHTML = "";
      app.setMessage(message, error.message, "error");
    }

  }

  document.addEventListener("DOMContentLoaded", async () => {
    if (page === "plans") {
      if (app.getToken()) {
        try {
          const profile = await app.api("/auth/profile");
          if (profile.data.user.role === "trainer") {
            location.replace("trainer.html");
            return;
          }
        } catch (_error) {
          app.clearSession();
        }
      }
      loadPlans();
    }
    if (page === "trainers") loadTrainers();
  });

  document.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-netbanking]");
    if (!button) return;
    if (!app.getToken()) {
      location.href = "login.html?next=plans.html";
      return;
    }
    if (app.getUser()?.role !== "member") {
      app.showToast("Only member accounts can purchase memberships.", "error");
      return;
    }

    app.setButtonLoading(button, true, "Starting Net Banking…");
    try {
      const result = await app.api("/payments/orders", {
        method: "POST",
        body: { plan: button.dataset.netbanking }
      });
      const order = result.data.order;
      if (/^rzp_test_/i.test(order.keyId)) {
        openTestNetBanking(order, button);
        app.setButtonLoading(button, false);
      } else {
        await ensureRazorpayLoaded();
        const checkout = new window.Razorpay({
          key: order.keyId,
          amount: order.amount,
          currency: order.currency,
          name: "Northstar Fitness",
          description: `${order.planName} membership`,
          order_id: order.orderId,
          method: { netbanking: true },
          prefill: {
            name: app.getUser()?.name || "",
            email: app.getUser()?.email || "",
            contact: app.getUser()?.phone || ""
          },
          theme: { color: "#f47b4b" },
          handler: async (paymentResponse) => {
            app.setButtonLoading(button, true, "Verifying payment…");
            try {
              const verification = await app.api("/payments/verify", {
                method: "POST",
                body: {
                  razorpay_order_id: paymentResponse.razorpay_order_id,
                  razorpay_payment_id: paymentResponse.razorpay_payment_id,
                  razorpay_signature: paymentResponse.razorpay_signature
                }
              });
              await loadPlans();
              app.setButtonLoading(button, false);
              app.setMessage("plans-message", verification.message || "Membership activated.", "success");
              app.showToast(verification.message || "Membership activated.", "success");
            } catch (error) {
              app.setMessage("plans-message", error.message, "error");
              app.showToast(error.message, "error");
              app.setButtonLoading(button, false);
            }
          }
        });
        checkout.on("payment.failed", (paymentFailure) => {
          const message = paymentFailure.error?.description || "Payment failed. You can try again.";
          app.setMessage("plans-message", message, "error");
          app.showToast(message, "error");
          app.setButtonLoading(button, false);
          loadPlans();
        });
        checkout.open();
        app.setButtonLoading(button, false);
      }
    } catch (error) {
      app.showToast(error.message, "error");
      app.setMessage("plans-message", error.message, "error");
      app.setButtonLoading(button, false);
    }
  });

  document.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-activate-plan]");
    if (!button) return;
    if (!app.getToken()) {
      location.href = "login.html?next=plans.html";
      return;
    }
    if (app.getUser()?.role !== "member") {
      app.showToast("Only member accounts can purchase memberships.", "error");
      return;
    }
    const planId = button.dataset.activatePlan;
    app.setButtonLoading(button, true, "Creating secure checkout…");
    try {
      const result = await app.api("/payments/orders", { method: "POST", body: { plan: planId } });
      const order = result.data.order;
      await ensureRazorpayLoaded();
      const user = app.getUser();
      let membershipActivated = false;
      let verifyingPayment = false;
      const isTestKey = /^rzp_test_/i.test(order.keyId);
      const checkout = new window.Razorpay({
        key: order.keyId,
        amount: order.amount,
        currency: order.currency,
        name: "Northstar Fitness",
        description: `${order.planName} membership`,
        order_id: order.orderId,
        ...(isTestKey ? {
          method: {
            card: true,
            upi: true,
            netbanking: false,
            wallet: false,
            paylater: false,
            emi: false
          }
        } : {}),
        prefill: {
          name: user?.name || "",
          email: user?.email || "",
          contact: user?.phone || ""
        },
        theme: { color: "#f47b4b" },
        modal: {
          ondismiss: () => {
            if (!membershipActivated && !verifyingPayment) {
              app.setButtonLoading(button, false);
              loadPlans();
            }
          }
        },
        handler: async (paymentResponse) => {
          verifyingPayment = true;
          app.setButtonLoading(button, true, "Verifying payment…");
          try {
            const verification = await app.api("/payments/verify", {
              method: "POST",
              body: {
                razorpay_order_id: paymentResponse.razorpay_order_id,
                razorpay_payment_id: paymentResponse.razorpay_payment_id,
                razorpay_signature: paymentResponse.razorpay_signature
              }
            });
            await loadPlans();
            membershipActivated = true;
            app.setMessage("plans-message", verification.message || "Payment verified and membership activated.", "success");
            app.showToast(verification.message || "Membership activated.", "success");
          } catch (error) {
            verifyingPayment = false;
            const message = error.status === 0
              ? "Payment status could not be confirmed. Check your member dashboard before trying again."
              : error.message;
            app.setMessage("plans-message", message, "error");
            app.showToast(message, "error");
            app.setButtonLoading(button, false);
          }
        }
      });
      checkout.on("payment.failed", (paymentFailure) => {
        const message = paymentFailure.error?.description || "Payment failed. You can try again.";
        app.setMessage("plans-message", message, "error");
        app.showToast(message, "error");
        app.setButtonLoading(button, false);
        loadPlans();
      });
      app.setButtonLoading(button, true, "Complete checkout…");
      checkout.open();
    } catch (error) {
      app.showToast(error.message, "error");
      app.setMessage("plans-message", error.message, "error");
      app.setButtonLoading(button, false);
    }
  });
})();