import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { publishedPrograms } from "./content";

const URL = "/namsa-site/resources/programs/";

async function clean(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations.filter((v) => v.impact === "serious" || v.impact === "critical")).toEqual([]);
}

// Until the first program is approved, the real page is the honest empty state.
test("programs directory: empty state with the three pathways", async ({ page }) => {
  test.skip(publishedPrograms.length > 0, "programs are published");
  await page.goto(URL);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Programs");
  await expect(page.getByText("Programs appear here once a NAMSA volunteer has checked each one")).toBeVisible();
  const pathways = page.locator("#pathways a.pathway");
  await expect(pathways).toHaveCount(3);
  await expect(pathways.first()).toHaveAttribute("href", /\/namsa-site\/resources\/pathways\/[a-z-]+\/$/);
  // No filters and no count when there is nothing to filter.
  await expect(page.locator("#program-filters")).toHaveCount(0);
  await expect(page.locator("#result-count")).toHaveCount(0);
  await expect(page.getByRole("search", { name: "Filter programs" })).toBeHidden();
  await expect(page.getByText("Sample programs for design review")).toHaveCount(0);
  await clean(page);
});

test("programs directory: every published program is listed", async ({ page }) => {
  test.skip(publishedPrograms.length === 0, "nothing is published yet");
  await page.goto(URL);
  await expect(page.locator("article.program-row")).toHaveCount(publishedPrograms.length);
  await expect(page.locator("article.program-row .elig-badge.compact .elig-check")).toHaveCount(publishedPrograms.length);
  await clean(page);
});

test("programs directory: the built page has no inline script and no sample data", async ({ page, request }) => {
  const html = await (await request.get(URL)).text();
  const inline = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)].filter(
    (m) => !/\bsrc=/.test(m[1] ?? "") && (m[2] ?? "").trim() !== "",
  );
  expect(inline).toEqual([]);
  expect(html).not.toContain("example.edu");
  expect(html).not.toContain("Sample programs");
  await page.goto(URL);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});

test("an unknown ?p= slug just shows the page", async ({ page }) => {
  await page.goto(`${URL}?p=no-such-program`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Programs");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
});
