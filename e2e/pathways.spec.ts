import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { readFileSync } from "node:fs";
import { MOVED_PATHWAYS } from "../src/lib/moved-pathways";
import { publishedPrograms } from "./content";

const BASE = "/namsa-site/resources/pathways/";
const pathways = [
  { slug: "transfer", pillar: "transfer", h1: "Transfer to a US university" },
  { slug: "summer", pillar: "summer", h1: "Summer research and courses" },
  { slug: "term-abroad", pillar: "term_abroad", h1: "A term abroad" },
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
  expect(hrefs).toHaveLength(3);
  for (const href of hrefs) {
    const res = await page.request.get(href);
    expect(res.status(), href).toBe(200);
  }
});

for (const [from, to] of Object.entries(MOVED_PATHWAYS)) {
  test(`the old address ${from} lands on ${to}`, async ({ page }) => {
    await page.goto(`${BASE}${from}/`);
    await expect(page).toHaveURL(new RegExp(`^http://[^/]+${BASE}${to}/$`));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(pathways.find((p) => p.slug === to)!.h1);
  });
}

test("the redirect pages carry the base path once and stay out of the sitemap and the search index", () => {
  const sitemap = readFileSync("dist/sitemap-0.xml", "utf8");
  for (const [from, to] of Object.entries(MOVED_PATHWAYS)) {
    const html = readFileSync(`dist/resources/pathways/${from}/index.html`, "utf8");
    expect(html, from).toMatch(new RegExp(`http-equiv="refresh" content="0;url=${BASE}${to}/"`));
    // Pagefind indexes only pages with this mark, because the hub's own pages carry it.
    expect(html, from).not.toContain("data-pagefind-body");
    expect(sitemap, from).not.toContain(`/pathways/${from}/`);
    expect(sitemap, to).toContain(`/pathways/${to}/`);
  }
});

for (const width of [1440, 1024, 768]) {
  test(`no word in a table breaks across lines at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    for (const p of pathways) {
      await page.goto(`${BASE}${p.slug}/`);
      const broken = await page.locator(".prose :is(th, td)").evaluateAll((cells) => {
        const out: string[] = [];
        for (const cell of cells) {
          const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
          for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            for (const word of (node.textContent ?? "").matchAll(/[A-Za-z0-9$,.]+/g)) {
              const range = document.createRange();
              range.setStart(node, word.index);
              range.setEnd(node, word.index + word[0].length);
              if (new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size > 1) out.push(word[0]);
            }
          }
        }
        return out;
      });
      expect(broken, p.slug).toEqual([]);
    }
  });
}
