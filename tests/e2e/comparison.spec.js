import { test, expect } from "@playwright/test";

const API = "https://api.fundafricascholars.com";
const scholarships = [1, 2, 3, 4].map((n) => ({
  id: `compare-${n}`,
  title: `Opportunity ${n}`,
  provider: `University ${n}`,
  destination_country: n % 2 ? "Canada" : "United Kingdom",
  study_levels: JSON.stringify(["Masters"]),
  subject_areas: JSON.stringify(["Computer Science"]),
  application_deadline: `2027-0${n}-30`,
  funding_type: n % 2 ? "fully_funded" : "partially_funded",
  funding_details: n % 2 ? "Tuition and living costs" : "Tuition support",
  eligibility_summary: "Open to eligible African applicants.",
  official_url: `https://university${n}.example/scholarships`,
  source_checked_at: "2026-11-28"
}));

test("students can compare up to three scholarships and clear the comparison", async ({ page }) => {
  await page.addInitScript((items) => {
    window.FAS_API_BASE = window.location.origin;
    const originalFetch = window.fetch.bind(window);
    window.fetch = (input, options) => {
      const url = typeof input === "string" ? input : input.url;
      if (url.includes("/api/scholarships")) {
        return Promise.resolve(new Response(JSON.stringify({ scholarships: items, has_more: false }), {
          status: 200, headers: { "content-type": "application/json" }
        }));
      }
      if (url.includes("/api/student/recommendations")) {
        return Promise.resolve(new Response(JSON.stringify({ error: "Sign in required" }), {
          status: 401, headers: { "content-type": "application/json" }
        }));
      }
      return originalFetch(input, options);
    };
  }, scholarships);

  page.on("pageerror", error => console.log("DIRECTORY_PAGE_ERROR:", error.message));
  await page.goto("/directory.html");
  await expect(page.getByRole("heading", { name: "Opportunity 1" })).toBeVisible();
  const compareButtons = page.getByRole("button", { name: /Add Opportunity/ });
  await page.getByRole("button", { name: "Add Opportunity 1 to comparison" }).click();
  await page.getByRole("button", { name: "Add Opportunity 2 to comparison" }).click();
  await page.getByRole("button", { name: "Add Opportunity 3 to comparison" }).click();

  await expect(page.getByRole("heading", { name: "Compare scholarships" })).toBeVisible();
  await expect(page.locator("#comparison-table")).toContainText("Opportunity 1");
  await expect(page.locator("#comparison-table")).toContainText("Canada");
  await expect(page.locator("#comparison-table")).toContainText("Tuition and living costs");
  await expect(page.locator("#comparison-table a").first()).toHaveAttribute("rel", "noopener noreferrer");

  await page.getByRole("button", { name: "Add Opportunity 4 to comparison" }).click();
  await expect(page.locator("#compare-status")).toContainText("up to three");
  await expect(page.locator("#comparison-table")).not.toContainText("Opportunity 4");

  await page.getByRole("button", { name: "Clear comparison" }).click();
  await expect(page.locator("#compare-panel")).toBeHidden();
});
