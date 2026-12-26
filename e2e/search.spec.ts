import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const SEARCH = "/namsa-site/resources/search/";
const GUIDE = "/namsa-site/resources/immigration/working-on-f1/";
const sizes = [
  { width: 1440, height: 900 },
  { width: 375, height: 812 },
];

test("a query in the URL shows results with base-path links", async ({ page }) => {
  const csp: string[] = [];
  page.on("console", (m) => {
    if (m.text().includes("Content Security Policy")) csp.push(m.text());
  });
  await page.goto(`${SEARCH}?q=CPT`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Search the hub");
  const link = page.locator(`#search a[href="${GUIDE}"]`).first();
  await expect(link).toBeVisible();
  expect(csp).toEqual([]);
});

test("the header search box lands on the search page with results", async ({ page }) => {
  await page.goto("/namsa-site/resources/");
  await page.locator("#hub-search").fill("CPT");
  await page.locator("#hub-search").press("Enter");
  await expect(page).toHaveURL(/\/resources\/search\/\?q=CPT/);
  await expect(page.locator("#search a[href^='/namsa-site/resources/']").first()).toBeVisible();
});

test("a word from a fact finds its page", async ({ page }) => {
  await page.goto(`${SEARCH}?q=zakat`);
  await expect(page.locator('#search a[href^="/namsa-site/resources/sponsors/"]').first()).toBeVisible();
});

test("what students call their university finds its page", async ({ page }) => {
  await page.goto(`${SEARCH}?q=UCSD`);
  await expect(page.locator('#search a[href^="/namsa-site/resources/campus/uc-san-diego/"]').first()).toBeVisible();
});

for (const size of sizes) {
  test(`search page at ${size.width}x${size.height}: no overflow, axe clean`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.goto(`${SEARCH}?q=CPT`);
    await expect(page.locator(`#search a[href="${GUIDE}"]`).first()).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
    const results = await new AxeBuilder({ page }).analyze();
    expect(
      results.violations.filter((v) => v.impact === "serious" || v.impact === "critical"),
    ).toEqual([]);
  });
}
