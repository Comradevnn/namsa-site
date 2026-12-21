// Runs against `astro dev` with NAMSA_FIXTURES=1. The policy items and updates are made up.
import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const BASE = "/namsa-site/resources/";

async function serious(page: Page) {
  const results = await new AxeBuilder({ page }).analyze();
  return results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
}
const fits = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

for (const width of [1440, 375]) {
  test(`policy cards at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(BASE + "immigration/");
    await expect(page.getByText("Sample policy items for design review. Not real policy items.")).toBeVisible();
    await expect(page.locator("article.policy-card")).toHaveCount(4);
    const pending = page.locator("#policy-example-campus-parking-fee");
    await expect(pending.getByText("A source changed on 17 Dec 2026. Update pending review.")).toBeVisible();
    await expect(pending.getByRole("link", { name: /^Example Agency/ })).toBeVisible();
    await expect(page.locator("#policy-example-unpublished-item")).toHaveCount(0);
    await expect(page.getByText("Sample unpublished item that must never appear")).toHaveCount(0);
    await pending.locator("summary", { hasText: "Timeline" }).click();
    await expect(pending.getByText("Sample proposal published; sample comments open.")).toBeVisible();
    expect(await fits(page)).toBe(true);
    expect(await serious(page)).toEqual([]);
  });

  test(`updates grouped by month at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(BASE + "updates/");
    await expect(page.getByText("Sample updates for design review. Not real updates.")).toBeVisible();
    await expect(page.locator(".log h2")).toHaveText(["December 2026", "November 2026"]);
    await expect(page.locator(".log li")).toHaveCount(5);
    await expect(page.getByText("an entry about the unpublished item")).toHaveCount(0);
    expect(await fits(page)).toBe(true);
    expect(await serious(page)).toEqual([]);
  });
}
