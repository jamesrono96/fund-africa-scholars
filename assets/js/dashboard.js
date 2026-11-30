/* Student dashboard. API_BASE is intentionally unset until backend configuration. */
(() => {
  "use strict";
  const API_BASE = window.FAS_API_BASE || "https://api.fundafricascholars.com";
  const $ = id => document.getElementById(id);
  let activeTab = "saved";
  let saved = [];
  let applications = [];
  const destinations = ["United States","United Kingdom","China","Australia","Canada","Germany","Japan","South Korea","France","Netherlands","Sweden","Switzerland","New Zealand","Ireland","Finland","Norway","Denmark","Italy","Spain","Singapore","South Africa","Kenya"];
  const status = $("status");
  function message(text, error = false) {
    status.textContent = text;
    status.className = "message" + (error ? " error" : "");
  }
  async function api(path, options = {}) {
    const response = await fetch(API_BASE + path, {
      method: options.method || "GET",
      credentials: "include",
      headers: options.body ? { "Content-Type": "application/json" } : {},
      body: options.body ? JSON.stringify(options.body) : undefined
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(data.message || data.error || "Unable to load this section.");
      error.code = data.code || data.error || "";
      error.status = response.status;
      throw error;
    }
    return data;
  }
  function safeDate(value) {
    if (!value) return "Deadline not stated";
    const date = new Date(value + (value.length === 10 ? "T00:00:00" : ""));
    return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString();
  }
  function node(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
  }
  function officialLink(url) {
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== "https:") return null;
      const link = node("a", "", "Official scholarship information ↗");
      link.href = parsed.href;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      return link;
    } catch { return null; }
  }
  function renderDeadlineWatch() {
    const root = $("deadline-list");
    if (!root) return;
    root.replaceChildren();
    const byId = new Map();
    for (const item of [...saved, ...applications]) {
      const id = item.scholarship_id || item.id;
      if (id && item.application_deadline) byId.set(id, item);
    }
    // Deadlines are calendar dates, so compare against the visitor's local date.
    const today = new Date();
    const todayLocal = [today.getFullYear(), String(today.getMonth() + 1).padStart(2, "0"), String(today.getDate()).padStart(2, "0")].join("-");
    const [todayYear, todayMonth, todayDay] = todayLocal.split("-").map(Number);
    const todayUtc = Date.UTC(todayYear, todayMonth - 1, todayDay);
    const entries = [...byId.values()].map(item => {
      const raw = String(item.application_deadline || "");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
      const parts = raw.split("-").map(Number);
      const dueUtc = Date.UTC(parts[0], parts[1] - 1, parts[2]);
      const valid = new Date(dueUtc).toISOString().slice(0, 10) === raw;
      if (!valid) return null;
      return { item, days: Math.round((dueUtc - todayUtc) / 86400000) };
    }).filter(entry => entry && entry.days <= 30).sort((a,b) => a.days - b.days);
    if (!entries.length) {
      root.append(node("p", "empty", "No saved or tracked scholarships have a published deadline within the next 30 days or in the past."));
      return;
    }
    for (const entry of entries) {
      const card = node("article", "item");
      const label = entry.days < 0 ? "Deadline passed " + Math.abs(entry.days) + " day(s) ago" : entry.days === 0 ? "Deadline is today" : entry.days + " day(s) remaining";
      card.append(node("h3", "", entry.item.title), node("div", "meta", entry.item.provider + " · " + entry.item.destination_country + " · " + safeDate(entry.item.application_deadline)), node("strong", entry.days <= 7 ? "error" : "meta", label));
      const link = officialLink(entry.item.official_url);
      if (link) card.append(link);
      root.append(card);
    }
  }
  function renderSaved() {
    const root = $("saved-list");
    root.replaceChildren();
    if (!saved.length) {
      root.append(node("p", "empty", "You have not saved any scholarships yet. Explore the directory to find opportunities."));
      return;
    }
    for (const item of saved) {
      const card = node("article", "item");
      card.append(node("h3", "", item.title), node("div", "meta", item.provider + " · " + item.destination_country + " · Deadline: " + safeDate(item.application_deadline)));
      const actions = node("div", "actions");
      const link = officialLink(item.official_url);
      if (link) actions.append(link);
      const track = node("button", "btn", "Add to tracker");
      track.type = "button";
      track.addEventListener("click", async () => {
        track.disabled = true;
        try {
          await api("/api/student/applications", { method: "POST", body: { scholarship_id: item.id } });
          await loadApplications();
          message("Scholarship added to your application tracker.");
        } catch (error) { message(error.message, true); }
        finally { track.disabled = false; }
      });
      const remove = node("button", "btn secondary", "Remove saved");
      remove.type = "button";
      remove.addEventListener("click", async () => {
        remove.disabled = true;
        try {
          await api("/api/student/saved/" + encodeURIComponent(item.id), { method: "DELETE" });
          saved = saved.filter(x => x.id !== item.id);
          renderSaved();
          message("Saved scholarship removed.");
        } catch (error) { message(error.message, true); }
        finally { remove.disabled = false; }
      });
      actions.append(track, remove);
      card.append(actions);
      root.append(card);
    }
  }
  function renderApplications() {
    const root = $("apps-list");
    root.replaceChildren();
    if (!applications.length) {
      root.append(node("p", "empty", "Your application tracker is empty. Add a scholarship from your saved list."));
      return;
    }
    for (const item of applications) {
      const card = node("article", "item");
      card.append(node("h3", "", item.title), node("div", "meta", item.provider + " · " + item.destination_country + " · Deadline: " + safeDate(item.application_deadline)));
      const actions = node("div", "actions");
      const select = document.createElement("select");
      select.setAttribute("aria-label", "Application status for " + item.title);
      for (const value of ["interested", "preparing", "submitted", "accepted", "rejected", "withdrawn"]) {
        const option = document.createElement("option");
        option.value = value;
        option.textContent = value.charAt(0).toUpperCase() + value.slice(1);
        option.selected = item.status === value;
        select.append(option);
      }
      select.addEventListener("change", async () => {
        const previous = item.status;
        const next = select.value;
        select.disabled = true;
        try {
          await api("/api/student/applications/" + encodeURIComponent(item.id), { method: "PATCH", body: { status: next } });
          item.status = next;
          message("Application status updated.");
        } catch (error) {
          select.value = previous;
          message(error.message, true);
        } finally { select.disabled = false; }
      });
      const notes = document.createElement("textarea");
      notes.maxLength = 2000;
      notes.placeholder = "Private notes for your application (optional)";
      notes.value = item.notes || "";
      const save = node("button", "btn secondary", "Save notes");
      save.type = "button";
      save.addEventListener("click", async () => {
        save.disabled = true;
        try {
          await api("/api/student/applications/" + encodeURIComponent(item.id), { method: "PATCH", body: { notes: notes.value } });
          item.notes = notes.value;
          message("Your notes have been saved.");
        } catch (error) { message(error.message, true); }
        finally { save.disabled = false; }
      });
      actions.append(select);
      card.append(actions, notes, save);
      const link = officialLink(item.official_url);
      if (link) card.append(link);
      root.append(card);
    }
  }
  async function loadSaved() {
    const data = await api("/api/student/saved");
    saved = data.scholarships || [];
    renderSaved();
    renderDeadlineWatch();
  }
  async function loadApplications() {
    const data = await api("/api/student/applications");
    applications = data.applications || [];
    renderApplications();
    renderDeadlineWatch();
  }
  async function loadProfile() {
    const data = await api("/api/student/profile");
    const profile = data.profile;
    $("profile-name").value = profile.full_name || "";
    $("profile-email").value = profile.email || "";
    $("profile-country").value = profile.country_of_residence || "";
    const root = $("destination-options");
    root.replaceChildren();
    const selected = new Set(profile.preferred_destinations || []);
    for (const country of destinations) {
      const label = node("label");
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.value = country;
      checkbox.checked = selected.has(country);
      checkbox.addEventListener("change", () => {
        const checked = root.querySelectorAll('input[type="checkbox"]:checked');
        if (checked.length > 10) {
          checkbox.checked = false;
          message("You can select a maximum of 10 destinations.", true);
        }
      });
      label.append(checkbox, document.createTextNode(country));
      root.append(label);
    }
  }
  $("profile-form").addEventListener("submit", async event => {
    event.preventDefault();
    const button = $("save-profile");
    button.disabled = true;
    const preferred_destinations = [...$("destination-options").querySelectorAll('input:checked')].map(input => input.value);
    try {
      const data = await api("/api/student/profile", { method: "PATCH", body: {
        full_name: $("profile-name").value,
        country_of_residence: $("profile-country").value,
        preferred_destinations
      }});
      $("welcome").textContent = "Welcome, " + data.profile.full_name.split(" ")[0];
      $("profile-line").textContent = data.profile.email + (data.profile.country_of_residence ? " · " + data.profile.country_of_residence : "");
      message("Your profile and study preferences have been saved.");
    } catch (error) { message(error.message, true); }
    finally { button.disabled = false; }
  });
  function showTab(tab) {
    activeTab = tab;
    $("saved-tab").setAttribute("aria-selected", String(tab === "saved"));
    $("apps-tab").setAttribute("aria-selected", String(tab === "apps"));
    $("profile-tab").setAttribute("aria-selected", String(tab === "profile"));
    $("saved-list").classList.toggle("hidden", tab !== "saved");
    $("apps-list").classList.toggle("hidden", tab !== "apps");
    $("profile-panel").classList.toggle("hidden", tab !== "profile");
  }
  $("saved-tab").addEventListener("click", () => showTab("saved"));
  $("apps-tab").addEventListener("click", () => showTab("apps"));
  $("profile-tab").addEventListener("click", () => showTab("profile"));
  async function startSubscription(planKey) {
    const buttons = [...document.querySelectorAll("[data-subscribe-plan]")];
    buttons.forEach(button => { button.disabled = true; });
    const notice = $("membership-message");
    notice.textContent = "Preparing secure test checkout…";
    notice.className = "message";
    try {
      const result = await api("/api/billing/checkout", {
        method: "POST",
        body: { plan_key: planKey, currency: $("membership-currency").value }
      });
      if (result.mode !== "test" || !result.authorization_url) {
        throw new Error("A valid test checkout URL was not returned. No payment was started.");
      }
      window.location.assign(result.authorization_url);
    } catch (error) {
      notice.textContent = error.message + " Live payments remain disabled.";
      notice.className = "message error";
    } finally {
      buttons.forEach(button => { button.disabled = false; });
    }
  }
  document.querySelectorAll("[data-subscribe-plan]").forEach(button => {
    button.addEventListener("click", () => startSubscription(button.dataset.subscribePlan));
  });

  async function cancelMySubscription() {
    if (!window.confirm("Cancel automatic renewal? Your Premium access will continue until the paid period ends.")) return;
    const button = $("cancel-membership");
    if (button) button.disabled = true;
    const notice = $("membership-message");
    try {
      const result = await api("/api/billing/cancel", { method: "POST", body: {} });
      if (notice) notice.textContent = result.message || "Future renewals cancelled.";
      window.location.reload();
    } catch (error) {
      if (notice) notice.textContent = error.message;
      if (button) button.disabled = false;
    }
  }
  const cancelMembershipButton = $("cancel-membership");
  if (cancelMembershipButton) cancelMembershipButton.addEventListener("click", cancelMySubscription);

  async function init() {
    if (!API_BASE) {
      $("profile-line").textContent = "Student account features are not connected yet.";
      message("Development preview only. The API and database have not been configured; saved scholarships and tracking are not live.", true);
      return;
    }
    try {
      const me = await api("/api/auth/me");
      $("welcome").textContent = "Welcome, " + me.user.full_name.split(" ")[0];
      $("profile-line").textContent = me.user.email + (me.user.country_of_residence ? " · " + me.user.country_of_residence : "");
      const [membership] = await Promise.all([api("/api/student/membership"), loadProfile()]);
      const member = Boolean(membership.membership && membership.membership.active);
      const banner = $("membership-panel");
      if (banner) {
        banner.classList.remove("hidden");
        const subscription = membership.membership || {};
        const planLabel = subscription.plan_key === "annual" ? "Annual" : subscription.plan_key === "monthly" ? "Monthly" : "Lifetime";
        banner.querySelector("[data-membership-title]").textContent = member
          ? "Premium " + planLabel + " membership active"
          : "Choose your Premium membership";
        banner.querySelector("[data-membership-copy]").textContent = member
          ? "Your Premium access is active through " + (subscription.ends_at ? new Date(subscription.ends_at).toLocaleDateString() : "lifetime") + ". " + (subscription.cancel_at_period_end ? "It is set not to renew." : subscription.status === "attention" ? "Your latest renewal needs attention; access remains available through the paid period." : "Your membership status is up to date.")
          : "Scholarship browsing is free. Premium unlocks saved scholarships, application tracking, deadline watch, private notes and personalised recommendations. Monthly: KSh 250 / $2. Annual: KSh 2,000 / $15. No free trial.";
        const checkout = $("membership-checkout");
        if (checkout) checkout.classList.toggle("hidden", member);
        const cancelButton = $("cancel-membership");
        if (cancelButton) cancelButton.classList.toggle("hidden", !(member && subscription.type === "recurring" && !subscription.cancel_at_period_end));
        const billingMessage = $("membership-message");
        if (billingMessage && new URLSearchParams(window.location.search).get("billing") === "return") {
          const reference = new URLSearchParams(window.location.search).get("reference");
          if (reference) {
            try {
              const result = await api("/api/billing/checkout-status?reference=" + encodeURIComponent(reference));
              billingMessage.textContent = result.payment.status === "succeeded"
                ? "Payment verified. Your Premium membership is active."
                : "Payment received by the provider; waiting for server-side verification. Refresh this page shortly.";
            } catch (error) { billingMessage.textContent = error.message; }
          } else {
            billingMessage.textContent = "Checkout returned. Your membership will activate only after the server verifies the payment.";
          }
        }
      }
      if (member) {
        await Promise.all([loadSaved(), loadApplications()]);
        message("Your Premium member workspace is ready.");
      } else {
        const locked = "This feature is included with Premium membership. Subscribe to unlock it.";
        for (const id of ["saved-list", "apps-list", "deadline-list"]) {
          const root = $(id);
          root.replaceChildren(node("p", "empty", locked));
        }
        $("saved-tab").disabled = true;
        $("apps-tab").disabled = true;
        $("saved-tab").setAttribute("aria-disabled", "true");
        $("apps-tab").setAttribute("aria-disabled", "true");
        showTab("profile");
        message("Your profile is available. Premium tools will unlock after a verified subscription payment.", false);
      }
      showTab(member ? activeTab : "profile");
    } catch (error) {
      if (error.code === "EMAIL_VERIFICATION_REQUIRED" || error.status === 403) {
        window.location.replace("account.html?notice=verify-email");
        return;
      }
      if (error.status === 401) {
        window.location.replace("account.html?notice=sign-in");
        return;
      }
      $("profile-line").textContent = "Please sign in to continue.";
      message(error.message + " Open the account page to sign in.", true);
    }
  }
  init();
})();