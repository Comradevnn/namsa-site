import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { publishedPrograms } from "./content";

const BASE = "/namsa-site/resources/pathways/";
const pathways = [
  { slug: "cc-adtp-transfer", pillar: "cc_adtp_transfer", h1: "Community College & ADTP Transfer" },
  { slug: "university-transfer", pillar: "university_transfer", h1: "University Transfer (4-year to 4-year)" },
  { slug: "summer-programs", pillar: "summer", h1: "Summer Programs" },
  { slug: "study-abroad", pillar: "study_abroad", h1: "Study Abroad" },
  { slug: "exchange-programs", pillar: "exchange", h1: "Exchange Programs" },
  { slug: "undergraduate-research", pillar: "research", h1: "Undergraduate Research" },
];
const sizes = [
  { width: 1440, height: 900 },
  { width: 375, height: 812 },
];

for (const size of sizes) {
  for (const p of pathways) {
    test(`pathway ${p.slug} at ${size.width}x${size.height}`, async ({ page }) => {
      await page.setViewportSize(size);
      await page.goto(`${BASE}${p.slug}/`);

      await expect(page.getByRole("heading", { level: 1 })).toHaveText(p.h1);
      await expect(page.getByText(/^Checked \d{1,2} \w{3} \d{4}$/).first()).toBeVisible();

      // Sources at the bottom with at least one link, then the point of contact and the report line.
      const sources = page.locator("#sources");
      await expect(sources).toBeVisible();
      expect(await sources.locator("xpath=following-sibling::ul//a").count()).toBeGreaterThan(0);
      await expect(page.getByText("Point of contact:")).toBeVisible();
      await expect(page.getByRole("link", { name: "Report a problem" }).first()).toHaveAttribute(
        "href",
        "/namsa-site/resources/about/#report",
      );

      // The program list shows only once a program in the pillar is published.
      const listed = publishedPrograms.some((x) => x.pillar === p.pillar);
      await expect(page.getByRole("heading", { name: "Programs in this pathway" })).toHaveCount(listed ? 1 : 0);

      // Root-relative links in the copy carry the base path.
      const bare = await page
        .locator(".reading a[href^='/']")
        .evaluateAll((as) =>
          as.map((a) => a.getAttribute("href")).filter((h) => !h!.startsWith("/namsa-site/")),
        );
      expect(bare).toEqual([]);

      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      ).toBe(true);
      const results = await new AxeBuilder({ page }).analyze();
      expect(
        results.violations.filter((v) => v.impact === "serious" || v.impact === "critical"),
      ).toEqual([]);
    });
  }
}

test("the hub home links to every pathway page that exists", async ({ page }) => {
  await page.goto("/namsa-site/resources/");
  const hrefs = await page
    .locator("#pathways a")
    .evaluateAll((as) => as.map((a) => a.getAttribute("href")!));
  expect(hrefs).toHaveLength(6);
  for (const href of hrefs) {
    const res = await page.request.get(href);
    expect(res.status(), href).toBe(200);
  }
});
