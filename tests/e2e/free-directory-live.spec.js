// Free directory, end to end with nothing mocked: the real pages talk to the real Worker
// API, which reads a real SQLite database built from db/schema.sql and the migrations.
import { test, expect } from "@playwright/test";
import http from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import worker from "../../worker/index.js";
import { database, d1, addStudent, addMembership, iso } from "../support/real-db.js";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8" };
const PROVIDER = "Zephyrfield University";
const PUBLIC_TITLE = "Global Leaders Scholarship in Public Health";
const APPLY_URL = "https://apply.zephyrfield.example/scholarships/award";
const FUNDING = "Tuition, flights and a 1,450 monthly stipend";
let server, origin, sqlite, memberToken;

test.beforeAll(async () => {
  sqlite = database();
  const insert = sqlite.prepare(`INSERT INTO scholarships (id, title, public_title, provider, destination_country, study_levels, subject_areas,
    funding_type, funding_details, eligibility_summary, application_deadline, official_url, source_checked_at,
    verification_status, publication_status) VALUES (?, ?, ?, ?, 'Canada', '["Masters"]', '["Public Health"]', 'fully_funded', ?, ?, ?, ?, '2026-11-28', ?, 'published')`);
  insert.run("live-verified", "Global Leaders Masters Award", PUBLIC_TITLE, PROVIDER, FUNDING, "Open to citizens of African countries.", iso(60).slice(0, 10), APPLY_URL, "verified");
  insert.run("live-unverified", "Unchecked Draft Award", "Unchecked Draft Award", PROVIDER, FUNDING, "Not yet verified.", iso(60).slice(0, 10), APPLY_URL, "pending");
  memberToken = addStudent(sqlite, "live-member");
  addMembership(sqlite, "live-member", { type: "monthly", amount: 300, endsAt: iso(20) });

  server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, origin);
      if (url.pathname.startsWith("/api/")) {
        const headers = new Headers();
        for (const [key, value] of Object.entries(req.headers)) if (typeof value === "string") headers.set(key, value);
        const response = await worker.fetch(new Request(url, { method: req.method, headers }), { DB: d1(sqlite), APP_ORIGIN: origin });
        res.writeHead(response.status, Object.fromEntries(response.headers));
        res.end(Buffer.from(await response.arrayBuffer()));
        return;
      }
      const file = normalize(join(ROOT, url.pathname === "/" ? "index.html" : url.pathname));
      if (!file.startsWith(ROOT)) { res.writeHead(403).end(); return; }
      const body = await readFile(file);
      res.writeHead(200, { "content-type": TYPES[extname(file)] || "application/octet-stream" }).end(body);
    } catch { res.writeHead(404).end("Not found"); }
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  origin = "http://127.0.0.1:" + server.address().port;
});

test.afterAll(async () => { await new Promise(resolve => server.close(resolve)); });

// Records every API response body so the test can prove what actually reached the browser.
async function open(page, path) {
  const bodies = [];
  page.on("response", async response => {
    if (response.url().includes("/api/")) bodies.push(await response.text().catch(() => ""));
  });
  await page.addInitScript(base => { window.FAS_API_BASE = base; }, origin);
  await page.goto(origin + path);
  return bodies;
}

function expectNoProtectedData(text) {
  for (const secret of [PROVIDER, "zephyrfield", "1,450"]) expect(text.toLowerCase()).not.toContain(secret.toLowerCase());
}

test("a free visitor browses the directory and opens an individual verified listing", async ({ page }) => {
  const bodies = await open(page, "/directory.html");
  const card = page.locator("#results .card");
  await expect(card).toHaveCount(1);
  await expect(card).toContainText(PUBLIC_TITLE);
  await expect(card).toContainText("Canada");
  await expect(card).toContainText("Open to citizens of African countries.");
  await expect(card).toContainText("School or provider: Premium members only");
  await expect(page.locator("#results")).not.toContainText("Unchecked Draft Award");
  await expect(page.locator("#status")).toContainText("USD $3 per month or USD $20 per year");

  await card.getByRole("link", { name: PUBLIC_TITLE, exact: true }).click();
  await expect(page).toHaveURL(/scholarship\.html\?id=live-verified/);
  await expect(page.getByRole("heading", { name: PUBLIC_TITLE })).toBeVisible();
  await expect(page.locator("#facts")).toContainText("Open for applications");
  await expect(page.locator("#eligibility")).toHaveText("Open to citizens of African countries.");
  await expect(page.locator("#funding")).toContainText("Available to Premium members");
  await expect(page.locator("#official-link")).toBeHidden();
  await expect(page.locator("#official-link")).toHaveAttribute("href", "#");
  await expect(page.locator("#upgrade-note")).toContainText("Payments are not enabled yet");

  expectNoProtectedData(await page.content());
  expect(bodies.length).toBeGreaterThan(1);
  for (const body of bodies) expectNoProtectedData(body);
});

test("a free visitor cannot open a published listing that has not been verified", async ({ page }) => {
  const bodies = await open(page, "/scholarship.html?id=live-unverified");
  await expect(page.getByRole("heading", { name: "Scholarship unavailable" })).toBeVisible();
  await expect(page.locator("#status")).toContainText("Scholarship not found");
  for (const body of bodies) expectNoProtectedData(body);
});

test("an active Premium member sees the provider, funding details and official application link", async ({ page, context }) => {
  await context.addCookies([{ name: "fas_session", value: memberToken, url: origin }]);
  await open(page, "/scholarship.html?id=live-verified");
  await expect(page.locator("#provider")).toHaveText(PROVIDER);
  await expect(page.locator("#funding")).toHaveText(FUNDING);
  await expect(page.locator("#official-link")).toHaveAttribute("href", APPLY_URL);
  await expect(page.locator("#official-link")).toBeVisible();
});

test("the free directory fits a phone screen without sideways scrolling", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, "/directory.html");
  await expect(page.locator("#results .card")).toHaveCount(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
