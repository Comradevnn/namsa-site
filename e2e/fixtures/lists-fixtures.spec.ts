// Runs against the dev server with made-up programs: a filled pathway page, and the hub home's "Closing next".
import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

for (const [name, path, anchor] of [
  ["pathway page", "/namsa-site/resources/pathways/summer/", "#programs-in-this-pathway"],
] as const) {
  for (const width of [1440, 375]) {
    test(`filled ${name} at ${width}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(path);
      await expect(page.locator(anchor).first()).toBeVisible();
      const line = page.locator(".program-line").first();
      // Every label keeps its source link and checked state (HANDOFF §2.2), and both next steps are there.
      await expect(line.locator(".elig-source")).toBeVisible();
      await expect(line.locator(".elig-check")).toBeVisible();
      await expect(line.getByRole("link", { name: /^Official page ?: / })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      const bad = (await new AxeBuilder({ page }).analyze()).violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      expect(bad).toEqual([]);
    });
  }
}

test("an approved program without a fact stands in Closing next", async ({ page }) => {
  await page.goto("/namsa-site/resources/");
  await expect(page.locator('.closing a[href*="/resources/programs/?p=example-"]').first()).toBeVisible();
});

test("hints follow the visitor's own day, not the build's", async ({ page }) => {
  await page.goto("/namsa-site/resources/");
  const hint = page.locator(".closing [data-rel]").first();
  const date = (await hint.getAttribute("data-rel"))!;
  await page.clock.setFixedTime(new Date(`${date}T12:00:00`));
  await page.reload();
  await expect(hint).toHaveText("today");
});

test("the pathway list is in the page's contents", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/namsa-site/resources/pathways/summer/");
  await expect(page.getByRole("link", { name: "Programs in this pathway" }).first()).toHaveAttribute(
    "href",
    "#programs-in-this-pathway",
  );
});
