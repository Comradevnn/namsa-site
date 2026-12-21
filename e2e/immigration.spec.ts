import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { publishedPolicies } from "./content";

const BASE = "/namsa-site/resources/immigration/";
const pages = [
  { path: "", h1: "Immigration & Status" },
  { path: "maintaining-status/", h1: "F-1 basics: staying in status" },
  { path: "transferring-schools/", h1: "Transferring schools on F-1" },
  { path: "working-on-f1/", h1: "Working on F-1" },
  { path: "travel-and-visas/", h1: "Travel & visas" },
  { path: "after-graduation/", h1: "After graduation" },
  { path: "getting-help/", h1: "Getting help" },
];
const banner =
  "This hub doesn't answer questions about your own immigration status. Your school's international student office (your DSO) is the authority on your SEVIS record. Talk to them before you act.";
const sizes = [
  { width: 1440, height: 900 },
  { width: 375, height: 812 },
];

for (const size of sizes) {
  for (const p of pages) {
    test(`immigration/${p.path || "(landing)"} at ${size.width}x${size.height}`, async ({
      page,
    }) => {
      await page.setViewportSize(size);
      await page.goto(BASE + p.path);

      await expect(page.getByText(banner)).toBeVisible();
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(p.h1);

      // Checked state near the top.
      const checked = page.getByText(/^Checked \d{1,2} \w{3} \d{4}$/).first();
      await expect(checked).toBeVisible();
      const h1Box = (await page.getByRole("heading", { level: 1 }).boundingBox())!;
      const checkedBox = (await checked.boundingBox())!;
      expect(checkedBox.y - h1Box.y).toBeLessThan(260);

      // Contents: a column at PC width, a closed details on a phone.
      if (size.width >= 1200) {
        const nav = page.getByRole("navigation", { name: "On this page" });
        await expect(nav).toBeVisible();
        const navBox = (await nav.boundingBox())!;
        const textBox = (await page.locator(".reading").boundingBox())!;
        expect(navBox.x + navBox.width).toBeLessThanOrEqual(textBox.x);
      } else {
        const details = page.locator("details.contents-narrow");
        await expect(details).toBeVisible();
        expect(await details.evaluate((d) => (d as HTMLDetailsElement).open)).toBe(false);
        await expect(details.locator("summary")).toHaveText("On this page");
      }

      // Sources list at the bottom, then the report line.
      const sources = page.locator("#sources");
      await expect(sources).toBeVisible();
      expect(await sources.locator("xpath=following-sibling::ul//a").count()).toBeGreaterThan(0);
      const report = page.getByRole("link", { name: "Report a problem" }).first();
      await expect(report).toHaveAttribute("href", "/namsa-site/resources/about/#report");
      const srcY = (await sources.boundingBox())!.y;
      const repY = (await report.boundingBox())!.y;
      expect(repY).toBeGreaterThan(srcY);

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

test("landing puts the tracker and the links directory under their own headings", async ({
  page,
}) => {
  await page.goto(BASE);
  const changing = page.locator("section", {
    has: page.getByRole("heading", { level: 2, name: "What's changing" }),
  });
  await expect(
    changing.getByRole("heading", { name: "Policy tracker", exact: true }),
  ).toBeVisible();
  if (publishedPolicies.length === 0) await expect(
    changing.getByText(
      "No policy items are published yet. Each one appears here after a NAMSA volunteer has checked it against its official sources.",
    ),
  ).toBeVisible();
  const official = page.locator("section", {
    has: page.getByRole("heading", { level: 2, name: "Official sources" }),
  });
  expect(await official.getByRole("heading", { level: 3 }).count()).toBeGreaterThan(0);
  await expect(official.locator("aside.callout-important .callout-title")).toHaveText("Important");
  await expect(page.getByRole("link", { name: "Transferring schools on F-1" })).toHaveAttribute(
    "href",
    "/namsa-site/resources/immigration/transferring-schools/",
  );
});

test("a guide shows its callouts with labels", async ({ page }) => {
  await page.goto(BASE + "working-on-f1/");
  await expect(page.locator("aside.callout-caution .callout-title")).toHaveText("Caution");
  await expect(page.locator("aside.callout-note .callout-title")).toHaveText("Note");
});
