/* Student account interface. Configure API_BASE only when a backend is deployed. */
(() => {
  "use strict";
  const API_BASE = window.FAS_API_BASE || "https://api.fundafricascholars.com";
  const $ = (id) => document.getElementById(id);
  const authPanel = $("auth-panel");
  const dashboard = $("dashboard");
  const loginForm = $("login-form");
  const registerForm = $("register-form");
  const message = $("auth-message");
  const countrySelect = $("country");
  const phonePrefix = $("phone-prefix");
  const phoneInput = $("register-phone");
  const countryData = Array.isArray(window.FAS_COUNTRIES) ? window.FAS_COUNTRIES : [];
  countryData.forEach(([name, iso, dial]) => {
    const option = document.createElement("option");
    option.value = name; option.textContent = name;
    option.dataset.iso = iso; option.dataset.dial = dial;
    countrySelect.append(option);
  });
  countrySelect.addEventListener("change", () => {
    const selected = countrySelect.selectedOptions[0];
    const dial = selected && selected.dataset.dial ? selected.dataset.dial : "";
    phonePrefix.value = dial ? "+" + dial : "+";
    phoneInput.placeholder = dial ? "Phone number (without +" + dial + ")" : "Choose your country first";
  });

  $("year").textContent = new Date().getFullYear();

  function setMessage(element, text, type = "") {
    element.textContent = text;
    element.className = "message" + (type ? " " + type : "");
  }

  function showTab(tab) {
    const login = tab === "login";
    $("login-tab").setAttribute("aria-selected", String(login));
    $("register-tab").setAttribute("aria-selected", String(!login));
    loginForm.classList.toggle("hidden", !login);
    registerForm.classList.toggle("hidden", login);
    setMessage(message, "");
  }

  $("login-tab").addEventListener("click", () => showTab("login"));
  $("register-tab").addEventListener("click", () => showTab("register"));
  showTab(new URLSearchParams(window.location.search).get("mode") === "register" ? "register" : "login");

  async function api(path, options = {}) {
    const response = await fetch(API_BASE + path, {
      method: options.method || "GET",
      credentials: "include",
      headers: options.body ? { "Content-Type": "application/json" } : {},
      body: options.body ? JSON.stringify(options.body) : undefined
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(data.error || "Request failed. Please try again.");
      error.status = response.status;
      throw error;
    }
    return data;
  }

  function showDashboard(user) {
    authPanel.classList.add("hidden");
    dashboard.style.display = "block";
    $("profile-name").textContent = user.full_name;
    $("profile-email").textContent = user.email;
    $("profile-country").textContent = user.country_of_residence || "Country not provided";
    const verified = Boolean(user.email_verified);
    $("verification-status").textContent = verified
      ? "Your email address is verified."
      : "Your email address is not verified. Verify it to help protect your account.";
    $("verify-email-button").style.display = verified ? "none" : "inline-block";
    $("dashboard-link").style.display = verified ? "block" : "none";
  }

  async function checkSession() {
    if (!API_BASE) {
      setMessage(message, "Account preview only: the API has not been connected yet.");
      return;
    }
    try {
      const data = await api("/api/auth/me");
      showDashboard(data.user);
    } catch (error) {
      // A normal unauthenticated response means the visitor should sign in.
      // Surface connectivity/server failures instead of silently hiding them.
      if (error.status === 401 || error.status === 403) return;
      setMessage(message, "We could not reach the account service. Check your connection and try again.", "error");
    }
  }

  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!API_BASE) return setMessage(message, "Sign-in will be enabled after the backend is configured.", "error");
    const button = loginForm.querySelector("button[type=submit]");
    button.disabled = true;
    setMessage(message, "Signing in…");
    try {
      const data = await api("/api/auth/login", {
        method: "POST",
        body: { email: $("login-email").value.trim(), password: $("login-password").value }
      });
      loginForm.reset();
      showDashboard(data.user);
    } catch (error) {
      setMessage(message, error.message, "error");
    } finally {
      button.disabled = false;
    }
  });

  function normalizePhoneNumber() {
    const selected = countrySelect.selectedOptions[0];
    const dial = selected && selected.dataset.dial ? selected.dataset.dial : "";
    let national = phoneInput.value.replace(/[^0-9+]/g, "");
    if (national.startsWith("+")) return national;
    national = national.replace(/^0+/, "");
    return dial ? "+" + dial + national : "";
  }
  registerForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!API_BASE) return setMessage(message, "Registration will be enabled after the backend is configured.", "error");
    const button = registerForm.querySelector("button[type=submit]");
    if (!countrySelect.value) { countrySelect.focus(); return setMessage(message, "Please select your country of residence.", "error"); }
    const normalizedPhone = normalizePhoneNumber();
    if (!/^\+[1-9][0-9]{6,14}$/.test(normalizedPhone)) { phoneInput.focus(); return setMessage(message, "Enter a valid phone number for the selected country.", "error"); }
    button.disabled = true;
    setMessage(message, "Creating your account…");
    try {
      const data = await api("/api/auth/register", {
        method: "POST",
        body: {
          full_name: $("full-name").value.trim(),
          email: $("register-email").value.trim(),
          country_of_residence: countrySelect.value,
          phone_number: normalizedPhone,
          password: $("register-password").value
        }
      });
      registerForm.reset();
      showDashboard(data.user);
    } catch (error) {
      setMessage(message, error.message, "error");
    } finally {
      button.disabled = false;
    }
  });

  $("verify-email-button").addEventListener("click", async () => {
    const button = $("verify-email-button");
    button.disabled = true;
    $("verification-status").textContent = "Requesting verification email…";
    try {
      const data = await api("/api/auth/verification/request", { method: "POST" });
      $("verification-status").textContent = data.message || "Check your inbox for the verification link.";
    } catch (error) {
      $("verification-status").textContent = error.message;
    } finally {
      button.disabled = false;
    }
  });

  $("logout-button").addEventListener("click", async () => {
    try {
      await api("/api/auth/logout", { method: "POST" });
      dashboard.style.display = "none";
      authPanel.classList.remove("hidden");
      loginForm.reset();
      registerForm.reset();
      showTab("login");
      setMessage(message, "You have signed out.", "success");
    } catch (error) {
      setMessage($("dashboard-message"), error.message, "error");
    }
  });

  checkSession();
})();
