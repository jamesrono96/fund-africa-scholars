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

test("an administrator accepts a candidate, verifies it and publishes it in separate steps", async ({ page, context }) => {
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
  const officialLink = card.getByRole("link", { name: "Open official scholarship page" });
  await expect(officialLink).toHaveAttribute("href", /stir\.ac\.uk/);
  await expect(card).toContainText("Awaiting your review");
  const officialUrl = await officialLink.getAttribute("href");

  await card.getByLabel("Public listing title (do not name the school/provider)").fill("Undergraduate Africa Scholarship");
  await card.getByLabel("Eligibility summary (shown to all visitors)").fill("Undergraduate applicants living in Africa at the time of application.");
  await card.getByLabel("Undergraduate").check();
  await card.getByLabel("Funding type").selectOption("tuition_only");

  // The official-page confirmation is required before a draft can be accepted.
  await card.getByRole("button", { name: "Accept & save draft" }).click();
  expect(sqlite.prepare("SELECT COUNT(*) AS n FROM scholarships").get().n).toBe(0);

  await card.getByLabel("I opened the official page today and these details match it.").check();
  await card.getByRole("button", { name: "Accept & save draft" }).click();
  await expect(page.locator("#candidate-message")).toContainText("accepted and saved as an unpublished draft");

  const acceptedCard = cards.filter({ hasText: TITLE });
  await expect(acceptedCard).toContainText("Accepted · draft saved; evidence checks still required");
  const checklist = acceptedCard.locator("details").filter({ hasText: "Verification checklist" });
  await expect(checklist.locator("summary")).toContainText("0/7 complete");
  await checklist.locator("summary").click();
  await expect(checklist.locator("select")).toHaveCount(7);

  const excerpts = [
    "The official provider page identifies this scholarship.",
    "The current application intake and award details are shown.",
    "Applicants must be living in Africa at the time of application.",
    "This award is open to undergraduate applicants.",
    "The award offers eligible students £5,000 per year towards annual fees.",
    "The official page does not publish a separate scholarship deadline.",
    "No separate application is required."
  ];
  for (let i = 0; i < 7; i++) {
    await checklist.locator("select").nth(i).selectOption(i === 5 ? "not_applicable" : "confirmed");
    await checklist.locator('input[type="url"]').nth(i).fill(officialUrl);
    await checklist.locator("textarea").nth(i).fill(excerpts[i]);
  }
  await checklist.getByRole("button", { name: "Save all checklist items" }).click();
  await expect(page.locator("#candidate-message")).toContainText("All seven evidence checks saved");
  const completeChecklist = cards.filter({ hasText: TITLE }).locator("details").filter({ hasText: "Verification checklist" });
  await expect(completeChecklist.locator("summary")).toContainText("7/7 complete");

  await cards.filter({ hasText: TITLE }).getByRole("button", { name: "Mark verified" }).click();
  await expect(cards.filter({ hasText: TITLE })).toContainText("Verified · ready for separate publication");
  await cards.filter({ hasText: TITLE }).getByRole("button", { name: "Publish separately" }).click();
  await expect(cards.filter({ hasText: TITLE })).toContainText("Published to students · verified");
  const row = sqlite.prepare("SELECT verification_status, publication_status FROM scholarships").get();
  expect(row).toEqual({ verification_status: "verified", publication_status: "published" });

  // A free visitor sees the public-safe title, not the full institution-bearing title.
  const visitor = await context.browser().newContext();
  const directory = await visitor.newPage();
  await directory.addInitScript(base => { window.FAS_API_BASE = base; }, origin);
  await directory.goto(origin + "/directory.html");
  const listing = directory.locator("#results .card");
  await expect(listing).toHaveCount(1);
  await expect(listing).toContainText("Undergraduate Africa Scholarship");
  expect((await directory.content()).toLowerCase()).not.toContain("stir.ac.uk");
  expect((await directory.content()).toLowerCase()).not.toContain("university of stirling");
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
