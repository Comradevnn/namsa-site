import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { publishedPolicies, updates } from "./content";

const sizes = [
  { width: 1440, height: 900 },
  { width: 1280, height: 800 },
  { width: 1024, height: 768 },
  { width: 768, height: 1024 },
  { width: 375, height: 812 },
];

for (const size of sizes) {
  test(`hub home works at ${size.width}x${size.height}`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.goto("/namsa-site/resources/");
    await expect(
      page.getByRole("heading", { level: 1, name: "For Malaysian students in the US" }),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: /Find a program/ })).toHaveCount(0);

    await expect(page.getByRole("heading", { level: 2, name: "What are you after?" })).toBeVisible();
    await expect(page.locator(".after a")).toHaveCount(8);
    await expect(page.locator(".after a").first()).toHaveAttribute("href", "/namsa-site/resources/counsellor/#after=summer");
    await expect(page.getByRole("heading", { level: 2, name: "All pages" })).toBeVisible();
    const pathways = page.locator("#pathways a");
    expect(await pathways.evaluateAll((as) => as.map((a) => a.getAttribute("href")!.replace("/namsa-site/resources/", "")))).toEqual([
      "pathways/summer/",
      "sponsors/",
      "work-at-home/",
      "pathways/term-abroad/",
      "pathways/transfer/",
      "malaysian-offices/",
      "campus/",
    ]);

    await expect(page.getByRole("heading", { name: "Closing next" })).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Add all deadlines to your calendar" }),
    ).toBeVisible();
    if (updates.length === 0) await expect(page.getByText("Nothing has changed yet.")).toBeVisible();
    if (publishedPolicies.length === 0) {
      await expect(page.getByText("Policy items appear here once a NAMSA volunteer has reviewed them.")).toBeVisible();
    }
    await expect(
      page.getByRole("heading", { name: "Get deadlines in your calendar" }),
    ).toBeVisible();

    const fits = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    );
    expect(fits).toBe(true);

    if (size.width === 1440) {
      const panel = await page.getByRole("heading", { name: "Closing next" }).boundingBox();
      const index = await page.locator(".after").boundingBox();
      expect(panel).not.toBeNull();
      expect(index).not.toBeNull();
      expect(panel!.y).toBeLessThan(900);
      // Every answer shows without scrolling.
      expect(index!.y + index!.height).toBeLessThanOrEqual(900);
      expect(panel!.x).toBeGreaterThan(index!.x + index!.width);
    }

    const results = await new AxeBuilder({ page }).analyze();
    const bad = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(bad).toEqual([]);
  });
}

test("each line of Closing next leads to a place that exists", async ({ page }) => {
  await page.goto("/namsa-site/resources/");
  const hrefs = await page.locator(".closing .rows a").evaluateAll((as) => as.map((a) => a.getAttribute("href")!));
  expect(hrefs.length).toBeLessThanOrEqual(6);
  for (const href of hrefs) {
    await page.goto(href);
    await expect(page.locator(new URL(page.url()).hash), href).toBeVisible();
  }
});

test("body links on the hub home carry the base path", async ({ page }) => {
  await page.goto("/namsa-site/resources/");
  await expect(page.getByRole("link", { name: "How the hub works" })).toHaveAttribute(
    "href",
    "/namsa-site/resources/about/",
  );
  await expect(
    page.getByRole("link", { name: "Immigration & Status", exact: true }),
  ).toHaveAttribute("href", "/namsa-site/resources/immigration/");
});
