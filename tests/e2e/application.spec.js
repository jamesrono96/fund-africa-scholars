import { test, expect } from "@playwright/test";

const API = "https://api.fundafricascholars.com";

test("account page switches tabs and signs in with a mocked API", async ({ page }) => {
  await page.route(`${API}/api/auth/me`, route =>
    route.fulfill({ status: 401, contentType: "application/json", body: JSON.stringify({ error: "Sign in required." }) })
  );
  await page.route(`${API}/api/auth/login`, async route => {
    const request = route.request();
    expect(request.method()).toBe("POST");
    expect(request.postDataJSON()).toMatchObject({ email: "student@example.test", password: "CorrectHorseBatteryStaple!" });
    await route.fulfill({
      status: 200, contentType: "application/json",
      body: JSON.stringify({ user: { id: "test-student", full_name: "Test Student", email: "student@example.test", country_of_residence: "Kenya" } })
    });
  });

  await page.goto("/account.html");
  await expect(page.getByRole("heading", { name: "Your scholarship journey starts here." })).toBeVisible();
  await page.getByRole("tab", { name: "Create account" }).click();
  await expect(page.locator("#register-form")).toBeVisible();
  await page.locator("#login-tab").click();
  await page.locator("#login-email").fill("student@example.test");
  await page.locator("#login-password").fill("CorrectHorseBatteryStaple!");
  await page.locator("#login-form button").click();

  await expect(page.locator("#profile-name")).toHaveText("Test Student");
  await expect(page.locator("#profile-email")).toHaveText("student@example.test");
  await expect(page.locator("#login-password")).toHaveValue("");
});

test("account page reports API connectivity failures", async ({ page }) => {
  await page.route(`${API}/api/auth/me`, route =>
    route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: "Unavailable" }) })
  );
  await page.goto("/account.html");
  await expect(page.locator("#auth-message")).toContainText("could not reach the account service");
});

test("directory displays an honest empty state and submits search filters", async ({ page }) => {
  await page.addInitScript(() => {
    window.FAS_API_BASE = window.location.origin;
    const originalFetch = window.fetch.bind(window);
    window.fetch = (input, options) => {
      const url = typeof input === "string" ? input : input.url;
      if (url.includes("/api/scholarships")) {
        window.__lastScholarshipRequest = url;
        return Promise.resolve(new Response(JSON.stringify({
          access: "public",
          scholarships: [{
            id: "public-1", title: "Northern Lights Masters Award", destination_country: "Canada",
            study_levels: JSON.stringify(["Masters"]), subject_areas: JSON.stringify(["Computer Science"]),
            funding_type: "fully_funded", eligibility_summary: "Open to citizens of African countries.",
            application_deadline: "2027-03-01", availability: "open", verification_status: "verified"
          }],
          count: 1, limit: 20, offset: 0, has_more: false
        }), { status: 200, headers: { "content-type": "application/json" } }));
      }
      if (url.includes("/api/student/recommendations")) {
        return Promise.resolve(new Response(JSON.stringify({ error: "Sign in required." }), {
          status: 401, headers: { "content-type": "application/json" }
        }));
      }
      return originalFetch(input, options);
    };
  });

  page.on("pageerror", error => console.log("DIRECTORY_PAGE_ERROR:", error.message));
  await page.goto("/directory.html");
  await expect(page.locator("#status")).toContainText("Free listings");
  await page.locator("#q").fill("computer science");
  await page.locator("#country").fill("Canada");
  await page.locator("#level").selectOption("Masters");
  await page.getByRole("button", { name: "Search scholarships" }).click();
  await expect.poll(() => page.evaluate(() => window.__lastScholarshipRequest || "")).toContain("q=computer");
  const requestedUrl = await page.evaluate(() => window.__lastScholarshipRequest);
  expect(requestedUrl).toContain("country=Canada");
  expect(requestedUrl).toContain("level=Masters");
  const card = page.locator("#results .card");
  await expect(card).toHaveCount(1);
  await expect(card.getByRole("link", { name: "Northern Lights Masters Award" })).toHaveAttribute("href", "scholarship.html?id=public-1");
  await expect(card).toContainText("School or provider: Premium members only");
  await expect(card).toContainText("Open to citizens of African countries.");
  await expect(card.getByRole("link", { name: "Official application" })).toHaveCount(0);
});

test("student can register and sign out in the account interface", async ({ page }) => {
  await page.route(`${API}/api/auth/me`, route =>
    route.fulfill({ status: 401, contentType: "application/json", body: JSON.stringify({ error: "Sign in required." }) })
  );
  await page.route(`${API}/api/auth/register`, async route => {
    const payload = route.request().postDataJSON();
    expect(payload).toMatchObject({
      full_name: "New Student",
      email: "newstudent@example.test",
      country_of_residence: "Somalia",
      phone_number: "+252612345678",
      password: "A-Secure-Test-Password-123"
    });
    await route.fulfill({
      status: 201, contentType: "application/json",
      body: JSON.stringify({ user: { id: "new-student", full_name: "New Student", email: "newstudent@example.test", country_of_residence: "Somalia" } })
    });
  });
  await page.route(`${API}/api/auth/logout`, route =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ message: "Signed out." }) })
  );

  await page.goto("/account.html");
  await page.getByRole("tab", { name: "Create account" }).click();
  await page.locator("#full-name").fill("New Student");
  await page.locator("#register-email").fill("newstudent@example.test");
  await page.locator("#country").selectOption({ label: "Somalia" });
  await expect(page.locator("#phone-prefix")).toHaveValue("+252");
  await page.locator("#register-phone").fill("612345678");
  await page.locator("#register-password").fill("A-Secure-Test-Password-123");
  await page.locator("#register-form button[type=submit]").click();

  await expect(page.locator("#profile-name")).toHaveText("New Student");
  await expect(page.locator("#register-password")).toHaveValue("");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.locator("#auth-panel")).toBeVisible();
  await expect(page.locator("#auth-message")).toContainText("You have signed out");
});

test("student dashboard loads private workspace and saves profile preferences", async ({ page }) => {
  const saved = [{
    id: "scholarship-1", title: "Test Global Scholarship", provider: "Example University",
    destination_country: "Canada", application_deadline: "2027-03-01",
    official_url: "https://university.example/scholarship"
  }];
  const applications = [{
    id: "application-1", scholarship_id: "scholarship-1", status: "preparing", notes: "Draft my statement",
    title: "Test Global Scholarship", provider: "Example University", destination_country: "Canada",
    application_deadline: "2027-03-01", official_url: "https://university.example/scholarship"
  }];
  let savedProfile = null;

  await page.route(`${API}/api/auth/me`, route =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
      user: { full_name: "Test Student", email: "student@example.test", country_of_residence: "Somalia" }
    }) })
  );
  await page.route(`${API}/api/student/membership`, route =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
      membership: { active: true, status: "active", type: "annual", plan_label: "Annual Premium", legacy: false, starts_at: "2026-11-28", expires_at: "2027-11-28T00:00:00.000Z", auto_renews: false },
      premium_features: ["saved_scholarships", "application_tracker", "deadline_watch", "private_application_notes", "personalised_recommendations"]
    }) })
  );
  await page.route(`${API}/api/student/saved`, route =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ scholarships: saved }) })
  );
  await page.route(`${API}/api/student/applications`, route =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ applications }) })
  );
  await page.route(`${API}/api/student/profile`, async route => {
    if (route.request().method() === "PATCH") {
      savedProfile = route.request().postDataJSON();
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
        profile: { full_name: savedProfile.full_name, email: "student@example.test",
          country_of_residence: savedProfile.country_of_residence,
          preferred_destinations: savedProfile.preferred_destinations }
      }) });
      return;
    }
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
      profile: { full_name: "Test Student", email: "student@example.test",
        country_of_residence: "Somalia", preferred_destinations: ["Canada"] }
    }) });
  });

  await page.goto("/dashboard.html");
  await expect(page.locator("#welcome")).toHaveText("Welcome, Test");
  await expect(page.locator("#membership-panel")).toContainText("Current plan: Annual Premium");
  await expect(page.locator("#membership-panel")).toContainText("active until 28 November 2027");
  await expect(page.locator("#saved-list")).toContainText("Test Global Scholarship");
  await page.locator("#apps-tab").click();
  await expect(page.locator("#apps-list textarea")).toHaveValue("Draft my statement");
  await page.locator("#profile-tab").click();
  await expect(page.locator("#profile-email")).toHaveValue("student@example.test");
  await page.locator("#profile-name").fill("Test Student Updated");
  await page.locator("#profile-country").fill("Somalia");
  await page.locator('#destination-options input[value="Canada"]').check();
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.locator("#status")).toContainText("profile and study preferences have been saved");
  expect(savedProfile).toMatchObject({
    full_name: "Test Student Updated",
    country_of_residence: "Somalia",
    preferred_destinations: ["Canada"]
  });
});

test("student can add a saved scholarship to the tracker, update it, save notes and remove the saved item", async ({ page }) => {
  const scholarship = {
    id: "scholarship-2", title: "Somalia Future Leaders Award", provider: "Example Institute",
    destination_country: "United Kingdom", application_deadline: "2027-05-15",
    official_url: "https://institute.example/future-leaders"
  };
  let savedItems = [{ ...scholarship }];
  let applications = [];
  const changes = [];

  await page.route(`${API}/api/auth/me`, route =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
      user: { full_name: "Test Student", email: "student@example.test", country_of_residence: "Somalia" }
    }) })
  );
  await page.route(`${API}/api/student/membership`, route =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
      membership: { active: true, status: "active", type: "annual", plan_label: "Annual Premium", legacy: false, starts_at: "2026-11-28", expires_at: "2027-11-28T00:00:00.000Z", auto_renews: false },
      premium_features: ["saved_scholarships", "application_tracker", "deadline_watch", "private_application_notes", "personalised_recommendations"]
    }) })
  );
  await page.route(`${API}/api/student/saved**`, async route => {
    const request = route.request();
    if (request.method() === "DELETE") {
      savedItems = [];
      changes.push({ method: "DELETE", url: request.url() });
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
      return;
    }
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ scholarships: savedItems }) });
  });
  await page.route(`${API}/api/student/applications**`, async route => {
    const request = route.request();
    if (request.method() === "POST") {
      const body = request.postDataJSON();
      expect(body).toMatchObject({ scholarship_id: "scholarship-2" });
      applications = [{ id: "application-2", scholarship_id: "scholarship-2", status: "interested",
        notes: "", ...scholarship }];
      changes.push({ method: "POST", body });
      await route.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify({ ok: true, id: "application-2" }) });
      return;
    }
    if (request.method() === "PATCH") {
      const body = request.postDataJSON();
      changes.push({ method: "PATCH", body });
      Object.assign(applications[0], body);
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
      return;
    }
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ applications }) });
  });
  await page.route(`${API}/api/student/profile`, route =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
      profile: { full_name: "Test Student", email: "student@example.test",
        country_of_residence: "Somalia", preferred_destinations: [] }
    }) })
  );

  await page.goto("/dashboard.html");
  await expect(page.locator("#saved-list")).toContainText("Somalia Future Leaders Award");
  await page.getByRole("button", { name: "Add to tracker" }).click();
  await expect(page.locator("#status")).toContainText("added to your application tracker");
  expect(changes.some(change => change.method === "POST")).toBeTruthy();

  await page.locator("#apps-tab").click();
  await expect(page.locator("#apps-list")).toContainText("Somalia Future Leaders Award");
  await page.getByLabel("Application status for Somalia Future Leaders Award").selectOption("submitted");
  await expect(page.locator("#status")).toContainText("Application status updated");
  await page.locator("#apps-list textarea").fill("Submitted the application and uploaded all documents.");
  await page.getByRole("button", { name: "Save notes" }).click();
  await expect(page.locator("#status")).toContainText("Your notes have been saved");
  expect(changes).toEqual(expect.arrayContaining([
    expect.objectContaining({ method: "PATCH", body: { status: "submitted" } }),
    expect.objectContaining({ method: "PATCH", body: { notes: "Submitted the application and uploaded all documents." } })
  ]));

  await page.locator("#saved-tab").click();
  await page.getByRole("button", { name: "Remove saved" }).click();
  await expect(page.locator("#saved-list")).toContainText("You have not saved any scholarships yet");
  expect(changes.some(change => change.method === "DELETE")).toBeTruthy();
});

test("free student can browse and manage profile but premium workspace stays locked", async ({ page }) => {
  await page.route(`${API}/api/auth/me`, route =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
      user: { full_name: "Free Student", email: "free@example.test", country_of_residence: "Kenya" }
    }) })
  );
  await page.route(`${API}/api/student/membership`, route =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
      membership: { active: false, status: "none", type: null, plan_label: null, legacy: false, starts_at: null, expires_at: null, auto_renews: false },
      premium_features: ["saved_scholarships", "application_tracker", "deadline_watch", "private_application_notes", "personalised_recommendations"]
    }) })
  );
  await page.route(`${API}/api/student/profile`, route =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
      profile: { full_name: "Free Student", email: "free@example.test", country_of_residence: "Kenya", preferred_destinations: [] }
    }) })
  );
  const premiumCalls = [];
  await page.route(`${API}/api/student/saved**`, route => {
    premiumCalls.push(route.request().url());
    return route.fulfill({ status: 402, contentType: "application/json", body: JSON.stringify({ code: "PREMIUM_MEMBERSHIP_REQUIRED", error: "Membership required." }) });
  });
  await page.route(`${API}/api/student/applications**`, route => {
    premiumCalls.push(route.request().url());
    return route.fulfill({ status: 402, contentType: "application/json", body: JSON.stringify({ code: "PREMIUM_MEMBERSHIP_REQUIRED", error: "Membership required." }) });
  });

  await page.goto("/dashboard.html");
  await expect(page.locator("#membership-panel")).toContainText("Current plan: Free");
  await expect(page.locator("#membership-panel")).toContainText("USD $3 per month or USD $20 per year");
  await expect(page.locator("#membership-panel")).not.toContainText("lifetime");
  await expect(page.locator("#profile-email")).toHaveValue("free@example.test");
  await expect(page.locator("#saved-tab")).toBeDisabled();
  await expect(page.locator("#apps-tab")).toBeDisabled();
  expect(premiumCalls).toHaveLength(0);
});

test("admin interface denies a signed-in student account", async ({ page }) => {
  await page.route(`${API}/api/auth/login`, route =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ user: { email: "student@example.test" } }) })
  );
  await page.route(`${API}/api/auth/me`, route =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
      user: { id: "student-1", email: "student@example.test", role: "student" }
    }) })
  );
  await page.goto("/admin.html");
  await page.locator("#email").fill("student@example.test");
  await page.locator("#password").fill("Test-Only-Password-123");
  await page.locator("#login-form button").click();
  await expect(page.locator("#login-message")).toContainText("does not have administrator permissions");
  await expect(page.locator("#admin-panel")).toBeHidden();
  await expect(page.locator("#login-panel")).toBeVisible();
});

test("admin dashboard loads mocked records and discovery metrics without publishing", async ({ page }) => {
  const calls = [];
  await page.route(`${API}/api/auth/login`, route =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) })
  );
  await page.route(`${API}/api/auth/me`, route =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
      user: { id: "admin-1", email: "admin@example.test", role: "admin" }
    }) })
  );
  await page.route(`${API}/api/admin/**`, async route => {
    const url = new URL(route.request().url());
    calls.push({ path: url.pathname, method: route.request().method() });
    const responses = {
      "/api/admin/scholarships": { scholarships: [] },
      "/api/admin/users": { users: [
        { full_name: "Test Student", email: "student@example.test", country_of_residence: "Somalia", role: "student", email_verified_at: null, membership_status: null, membership_entitlement: { active: false, state: "none" }, created_at: "2026-11-01" },
        { full_name: "Paid Student", email: "member@example.test", country_of_residence: "Kenya", role: "student", email_verified_at: "2026-11-01", membership_status: "active", membership_type: "annual", membership_ends_at: "2027-11-01T00:00:00.000Z", payment_status: "succeeded", membership_entitlement: { active: true, state: "active", expires_at: "2027-11-01T00:00:00.000Z" }, created_at: "2026-11-01" },
        { full_name: "Unpaid Student", email: "pending@example.test", country_of_residence: "Ghana", role: "student", email_verified_at: "2026-11-01", membership_status: "active", membership_type: "monthly", membership_ends_at: "2027-01-01T00:00:00.000Z", payment_status: "pending", membership_entitlement: { active: false, state: "unverified" }, created_at: "2026-11-01" },
        { full_name: "Refunded Student", email: "refunded@example.test", country_of_residence: "Uganda", role: "student", email_verified_at: "2026-11-01", membership_status: "active", membership_type: "annual", membership_ends_at: "2027-11-01T00:00:00.000Z", payment_status: "refunded", membership_entitlement: { active: false, state: "refunded" }, created_at: "2026-11-01" },
        { full_name: "Old Client Student", email: "old@example.test", country_of_residence: "Rwanda", role: "student", email_verified_at: "2026-11-01", membership_status: "active", membership_type: "monthly", created_at: "2026-11-01" }
      ], count: 5, has_more: false },
      "/api/admin/audit-logs": { audit_logs: [{ id: "audit-1", action: "scholarship.updated", target_type: "scholarship", target_id: "scholarship-1", actor_email: "admin@example.test", actor_name: "Test Admin", details_json: '{"changed_fields":["deadline"]}', created_at: "2026-11-02" }], count: 1, has_more: false },
      "/api/admin/discovery/sources": { sources: [] },
      "/api/admin/discovery/candidates": { candidates: [] },
      "/api/admin/discovery/runs": { runs: [] },
      "/api/admin/discovery/summary": {
        candidates: { pending: 2, needs_review: 1, accepted: 0, rejected: 0, duplicate: 0 },
        field_reviews: { approved: 3, rejected: 0, needs_follow_up: 1 },
        runs: { completed: 4, failed: 0, running: 0 }
      }
    };
    await route.fulfill({
      status: 200, contentType: "application/json",
      body: JSON.stringify(responses[url.pathname] || {})
    });
  });

  await page.goto("/admin.html");
  await page.locator("#email").fill("admin@example.test");
  await page.locator("#password").fill("Test-Only-Admin-Password-123");
  await page.locator("#login-form button").click();
  await expect(page.locator("#admin-panel")).toBeVisible();
  await expect(page.locator("#login-panel")).toBeHidden();
  await expect(page.locator("#list-message")).toContainText("0 record(s) loaded");
  await expect(page.locator("#source-message")).toContainText("0 source(s) registered");
  await expect(page.locator("#candidate-message")).toContainText("0 candidate(s) loaded");
  await expect(page.locator("#summary-message")).toContainText("Discovery metrics refreshed");
  await expect(page.locator("#admin-users")).toContainText("student@example.test");
  await expect(page.locator("#admin-users")).toContainText("Not verified");
  const userRow = email => page.locator("#admin-users tr").filter({ hasText: email });
  await expect(userRow("student@example.test")).toContainText("No membership");
  await expect(userRow("member@example.test")).toContainText("Annual Premium · Active · paid and verified · expires 2027-11-01");
  await expect(userRow("pending@example.test")).toContainText("Unverified");
  await expect(userRow("pending@example.test")).not.toContainText("Active");
  await expect(userRow("refunded@example.test")).toContainText("Inactive · payment refunded");
  // A row that only says "active", with no server entitlement decision, is never shown as active.
  await expect(userRow("old@example.test")).toContainText("Unverified · entitlement could not be confirmed");
  await expect(userRow("old@example.test")).not.toContainText("Active");
  await expect(page.locator("#admin-audit")).toContainText("scholarship.updated");
  await expect(page.locator("#admin-audit")).toContainText("admin@example.test");
  await expect(page.locator("#discovery-summary")).toContainText("Pending: 2");
  await expect(page.locator("#discovery-summary")).toContainText("Approved: 3");
  expect(calls.some(call => call.path === "/api/admin/scholarships" && call.method === "GET")).toBeTruthy();
  expect(calls.some(call => call.path === "/api/admin/discovery/summary" && call.method === "GET")).toBeTruthy();
  expect(calls.some(call => call.path === "/api/admin/users" && call.method === "GET")).toBeTruthy();
  expect(calls.some(call => call.path === "/api/admin/audit-logs" && call.method === "GET")).toBeTruthy();
  expect(calls.some(call => call.method === "POST" || call.method === "PATCH" || call.method === "DELETE")).toBeFalsy();

  await page.locator("#logout-button").click();
  await expect(page.locator("#login-panel")).toBeVisible();
  await expect(page.locator("#password")).toHaveValue("");
});

test("student dashboard deadline watch highlights deadlines within 30 days", async ({ page }) => {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + 5);
  const deadline = date.toISOString().slice(0, 10);
  const saved = [{ id: "deadline-scholarship", title: "Deadline Test Award", provider: "Example University",
    destination_country: "Canada", application_deadline: deadline, official_url: "https://university.example/deadline" }];
  await page.route(API + "/api/auth/me", route => route.fulfill({ status: 200, contentType: "application/json",
    body: JSON.stringify({ user: { full_name: "Test Student", email: "student@example.test" } }) }));
  await page.route(`${API}/api/student/membership`, route =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
      membership: { active: true, status: "active", type: "annual", plan_label: "Annual Premium", legacy: false, starts_at: "2026-11-28", expires_at: "2027-11-28T00:00:00.000Z", auto_renews: false },
      premium_features: ["saved_scholarships", "application_tracker", "deadline_watch", "private_application_notes", "personalised_recommendations"]
    }) })
  );
  await page.route(API + "/api/student/saved", route => route.fulfill({ status: 200, contentType: "application/json",
    body: JSON.stringify({ scholarships: saved }) }));
  await page.route(API + "/api/student/applications", route => route.fulfill({ status: 200, contentType: "application/json",
    body: JSON.stringify({ applications: [] }) }));
  await page.route(API + "/api/student/profile", route => route.fulfill({ status: 200, contentType: "application/json",
    body: JSON.stringify({ profile: { full_name: "Test Student", email: "student@example.test",
      country_of_residence: "Somalia", preferred_destinations: [] } }) }));
  await page.goto("/dashboard.html");
  await expect(page.locator("#deadline-list")).toContainText("Deadline Test Award");
  await expect(page.locator("#deadline-list")).toContainText("5 day(s) remaining");
  await expect(page.locator("#deadline-list a")).toHaveAttribute("href", "https://university.example/deadline");
});

test("homepage offers exactly the Monthly $3 and Annual $20 plans", async ({ page }) => {
  await page.goto("/index.html");
  await expect(page.locator("#membership .pricecard")).toHaveCount(2);
  await expect(page.locator("#plan-monthly")).toContainText("Monthly Plan");
  await expect(page.locator("#plan-monthly .price")).toHaveText("$3 / month");
  await expect(page.locator("#plan-annual")).toContainText("Annual Plan");
  await expect(page.locator("#plan-annual .price")).toHaveText("$20 / year");
  await expect(page.locator("#membership")).not.toContainText(/lifetime/i);
  await expect(page.locator("#membership")).toContainText("Payments are not enabled yet");
});
