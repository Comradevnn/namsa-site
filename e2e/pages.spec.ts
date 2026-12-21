import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const BASE = "/namsa-site/";
const sizes = [
  { width: 1440, height: 900 },
  { width: 375, height: 812 },
];

async function clean(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations.filter((v) => v.impact === "serious" || v.impact === "critical")).toEqual([]);
}

for (const size of sizes) {
  test.describe(`${size.width}x${size.height}`, () => {
    test.use({ viewport: size });

    test("about", async ({ page }) => {
      await page.goto(`${BASE}resources/about/`);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("About the NAMSA Resource Hub");
      await expect(page.locator("#bot")).toBeVisible();
      await expect(page.locator("#bot")).toHaveText("Our crawler");
      await expect(page.locator("#report")).toBeVisible();
      // The GitHub report link stays hidden until site.publish is true (no OWNER/... URL ships).
      await expect(page.getByRole("link", { name: "Open a report on GitHub" })).toHaveCount(0);
      expect(await page.content()).not.toContain("github.com/OWNER");
      await expect(
        page.getByText("Don't include personal immigration details, such as your SEVIS ID, visa or I-20 details."),
      ).toBeVisible();
      if (size.width >= 1200) {
        const nav = page.getByRole("navigation", { name: "On this page" });
        await expect(nav.getByRole("link", { name: "Our crawler" })).toHaveAttribute("href", "#bot");
        await expect(nav).not.toContainText("{#");
      }
      await clean(page);
    });

    test("subscribe", async ({ page }) => {
      await page.goto(`${BASE}resources/subscribe/`);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Get updates");
      await expect(page.locator("code", { hasText: "/namsa-site/resources/calendar/all.ics" })).toBeVisible();
      await expect(page.locator("code", { hasText: "/resources/updates/feed.xml" })).toBeVisible();
      expect(await page.locator("code", { hasText: ".ics" }).count()).toBe(7);
      await clean(page);
    });

    test("404", async ({ page }) => {
      await page.goto(`${BASE}404.html`);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Page not found");
      await expect(page.getByRole("main").getByRole("link", { name: "Programs" })).toHaveAttribute("href", "/namsa-site/resources/programs/");
      await clean(page);
    });
  });
}

test("robots.txt names the sitemap", async ({ request }) => {
  const res = await request.get(`${BASE}robots.txt`);
  expect(res.ok()).toBe(true);
  expect(await res.text()).toContain("Sitemap:");
});

test("a page head carries canonical and Open Graph tags", async ({ page }) => {
  await page.goto(`${BASE}resources/about/`);
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", /About the NAMSA Resource Hub/);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /^https?:\/\/.+\/resources\/about\/$/);
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", /^https?:\/\/.+\.png$/);
});
