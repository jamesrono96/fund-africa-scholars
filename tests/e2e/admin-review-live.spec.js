// Administrator review, end to end with the real admin page, the real Worker API and a real
// SQLite database built from db/schema.sql and the migrations (including the seeded queue).
// Only the password sign-in call is stubbed; the session itself is a real database session.
import { test, expect } from "@playwright/test";
import http from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import worker from "../../worker/index.js";
import { database, d1, addStudent } from "../support/real-db.js";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8" };
const TITLE = "Undergraduate Africa Scholarship (2027 entry)";
let server, origin, sqlite, adminToken;

test.beforeAll(async () => {
  sqlite = database();
  adminToken = addStudent(sqlite, "review-admin", { role: "admin" });
  server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, origin);
      if (url.pathname.startsWith("/api/")) {
        const headers = new Headers();
        for (const [key, value] of Object.entries(req.headers)) if (typeof value === "string") headers.set(key, value);
        const chunks = []; for await (const chunk of req) chunks.push(chunk);
        const hasBody = !["GET", "HEAD"].includes(req.method);
        const response = await worker.fetch(new Request(url, { method: req.method, headers, body: hasBody ? Buffer.concat(chunks) : undefined }), { DB: d1(sqlite), APP_ORIGIN: origin });
        res.writeHead(response.status, Object.fromEntries(response.headers));
        res.end(Buffer.from(await response.arrayBuffer()));
        return;
      }
      const file = normalize(join(ROOT, url.pathname === "/" ? "index.html" : url.pathname));
      if (!file.startsWith(ROOT)) { res.writeHead(403).end(); return; }
      res.writeHead(200, { "content-type": TYPES[extname(file)] || "application/octet-stream" }).end(await readFile(file));
    } catch { res.writeHead(404).end("Not found"); }
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  origin = "http://127.0.0.1:" + server.address().port;
});
test.afterAll(async () => { await new Promise(resolve => server.close(resolve)); });

test("an administrator reviews a waiting scholarship, confirms it and it appears in the free directory", async ({ page, context }) => {
  await context.addCookies([{ name: "fas_session", value: adminToken, url: origin }]);
  await page.addInitScript(base => { window.FAS_API_BASE = base; }, origin);
  await page.route(origin + "/api/auth/login", route => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) }));
  page.on("dialog", dialog => dialog.accept());

  await page.goto(origin + "/admin.html");
  await page.locator("#email").fill("review-admin@example.test");
  await page.locator("#password").fill("not-used-in-this-test");
  await page.locator("#login-form button").click();

  const cards = page.locator("#candidates article");
  await expect(cards).toHaveCount(6);
  await expect(page.locator("#candidate-message")).toContainText("6 opportunities ready for review · 0 published");
  await expect(page.locator("#logout-button")).toBeVisible();

  const card = cards.filter({ hasText: TITLE });
  await expect(card.getByRole("link", { name: "Open official scholarship page" })).toHaveAttribute("href", /stir\.ac\.uk/);
  await expect(card).toContainText("Awaiting your confirmation");

  // Publishing is refused until the administrator confirms the details.
  await card.getByLabel("Eligibility summary (shown to all visitors)").fill("Undergraduate applicants living in Africa at the time of application.");
  await card.getByLabel("Undergraduate").check();
  await card.getByLabel("Funding type").selectOption("tuition_only");
  await card.getByRole("button", { name: "Confirm & publish" }).click();
  expect(sqlite.prepare("SELECT COUNT(*) AS n FROM scholarships").get().n).toBe(0);

  await card.getByLabel("I opened the official page today and these details match it.").check();
  await card.getByRole("button", { name: "Confirm & publish" }).click();
  await expect(page.locator("#candidate-message")).toContainText("is verified and published to students");
  await expect(cards.filter({ hasText: TITLE })).toContainText("Published to students · verified");
  const row = sqlite.prepare("SELECT verification_status, publication_status FROM scholarships").get();
  expect(row).toEqual({ verification_status: "verified", publication_status: "published" });

  // A free visitor now sees it, without the school name or the application link.
  const visitor = await context.browser().newContext();
  const directory = await visitor.newPage();
  await directory.addInitScript(base => { window.FAS_API_BASE = base; }, origin);
  await directory.goto(origin + "/directory.html");
  const listing = directory.locator("#results .card");
  await expect(listing).toHaveCount(1);
  await expect(listing).toContainText(TITLE);
  expect((await directory.content()).toLowerCase()).not.toContain("stir.ac.uk");
  await visitor.close();

  // Rejecting another opportunity removes it from the inbox and creates nothing.
  const other = cards.filter({ hasText: "Reach Oxford Scholarship" });
  await other.getByRole("button", { name: "Reject" }).click();
  await expect(cards).toHaveCount(5);
  expect(sqlite.prepare("SELECT COUNT(*) AS n FROM scholarships").get().n).toBe(1);

  // Withdrawing the published one hides it from students again and keeps the record.
  await cards.filter({ hasText: TITLE }).getByRole("button", { name: "Withdraw from students" }).click();
  await expect(page.locator("#candidate-message")).toContainText("Withdrawn from students");
  expect(sqlite.prepare("SELECT publication_status FROM scholarships").get().publication_status).toBe("draft");
});
