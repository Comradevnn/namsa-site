import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import fs from "node:fs";

const BASE = "/namsa-site/resources/";
const sizes = [
  { width: 1440, height: 900 },
  { width: 375, height: 812 },
];

async function serious(page: Page) {
  const results = await new AxeBuilder({ page }).analyze();
  return results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
}

// Whatever is really unpublished must never show, as volunteers publish items one by one.
const read = <T>(dir: string): T[] =>
  fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .map((f) => JSON.parse(fs.readFileSync(`${dir}/${f}`, "utf8")) as T);
const drafts = read<{ title: string; published: boolean }>("src/content/policy").filter((p) => !p.published);
const logged = read("src/content/updates").length;

for (const size of sizes) {
  test(`updates page at ${size.width}x${size.height}`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.goto(BASE + "updates/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Updates");
    if (logged === 0) {
      await expect(
        page.getByText("Nothing has changed yet. Approved changes will be listed here with their date and source."),
      ).toBeVisible();
    }
    await expect(page.getByRole("heading", { name: "Follow the changes" })).toBeVisible();
    await expect(page.locator('link[type="application/rss+xml"]')).toHaveCount(2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect(await serious(page)).toEqual([]);
  });

  test(`immigration tracker at ${size.width}x${size.height} shows no draft`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.goto(BASE + "immigration/");
    await expect(page.getByRole("link", { name: "Follow the tracker by RSS", exact: true })).toHaveAttribute(
      "href",
      `${BASE}immigration/feed.xml`,
    );
    const text = await page.locator("main").innerText();
    for (const d of drafts) expect(text).not.toContain(d.title);
    expect(await serious(page)).toEqual([]);
  });
}

for (const feed of ["updates/feed.xml", "immigration/feed.xml"]) {
  test(`${feed} answers as XML with no draft`, async ({ request }) => {
    const res = await request.get(BASE + feed);
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toContain("xml");
    const body = await res.text();
    expect(body).toContain("<rss");
    for (const d of drafts) expect(body).not.toContain(d.title);
  });
}
