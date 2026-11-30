import { test, expect } from "@playwright/test";

const publicPages = [
  "/",
  "/404.html",
  "/account.html",
  "/admin.html",
  "/dashboard.html",
  "/directory.html",
  "/forgot-password.html",
  "/reset-password.html",
  "/scholarship.html",
  "/verify-email.html"
];

const viewports = [
  { name: "small phone", width: 360, height: 800 },
  { name: "standard phone", width: 390, height: 844 },
  { name: "large phone", width: 430, height: 932 },
  { name: "tablet portrait", width: 768, height: 1024 },
  { name: "small laptop", width: 1024, height: 768 },
  { name: "desktop", width: 1440, height: 900 }
];

test.describe("responsive page smoke checks", () => {
  for (const item of publicPages) {
    for (const viewport of viewports) {
      test(`${item} renders at ${viewport.name} width without page overflow`, async ({ page }) => {
        await page.setViewportSize({ width: viewport.width, height: viewport.height });
        await page.goto(item, { waitUntil: "domcontentloaded" });
        await expect(page.locator("body")).toBeVisible();
        const dimensions = await page.evaluate(() => ({
          viewport: document.documentElement.clientWidth,
          content: document.documentElement.scrollWidth
        }));
        expect(
          dimensions.content - dimensions.viewport,
          `${item} should not overflow horizontally at ${viewport.width}px`
        ).toBeLessThanOrEqual(1);
      });
    }
  }

  test("home page exposes registration and student portal access on phone", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await expect(page.getByRole("link", { name: "Register / sign in" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Explore opportunities" })).toBeVisible();
    await page.route("https://api.fundafricascholars.com/api/auth/me", route =>
      route.fulfill({ status: 401, contentType: "application/json", body: JSON.stringify({ error: "Not signed in." }) })
    );
    await page.getByRole("link", { name: "Register / sign in" }).click();
    await expect(page).toHaveURL(/mode=register/);
    await expect(page.locator("#register-form")).toBeVisible();
  });

  test("directory exposes registration navigation on phone", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/directory.html");
    await expect(page.getByRole("link", { name: "Register / sign in" })).toBeVisible();
  });

  test("account form exposes labelled sign-in fields and accessible status on phone", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/account.html", { waitUntil: "domcontentloaded" });
    await expect(page.getByLabel("Email address").first()).toBeVisible();
    await expect(page.getByLabel("Password", { exact: true })).toBeVisible();
    await expect(page.locator("#auth-message")).toHaveAttribute("aria-live", "polite");
  });

  test("registration requires country and automatically displays its phone calling code", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/account.html?mode=register", { waitUntil: "domcontentloaded" });
    const country = page.locator("#country");
    await expect(country).toHaveAttribute("required", "");
    await expect(country.locator("option")).toHaveCount(124);
    await country.selectOption({ label: "Kenya" });
    await expect(page.locator("#phone-prefix")).toHaveValue("+254");
    await expect(page.locator("#register-phone")).toHaveAttribute("required", "");
    await country.selectOption({ label: "Somalia" });
    await expect(page.locator("#phone-prefix")).toHaveValue("+252");
    await country.selectOption({ label: "United States" });
    await expect(page.locator("#phone-prefix")).toHaveValue("+1");
  });

  test("scholarship directory exposes labelled search filters and live status on phone", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/directory.html", { waitUntil: "domcontentloaded" });
    await expect(page.getByLabel("Keyword or subject")).toBeVisible();
    await expect(page.getByLabel("Destination country")).toBeVisible();
    await expect(page.locator("#status")).toHaveAttribute("aria-live", "polite");
  });
});
