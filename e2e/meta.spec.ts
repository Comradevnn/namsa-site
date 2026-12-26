import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";

for (const [name, path] of [
  ["root page", "/namsa-site/"],
  ["hub home", "/namsa-site/resources/"],
]) {
  test(`${name} shows its checked state under the h1`, async ({ page }) => {
    await page.goto(path!);
    await expect(page.locator("h1 + .page-meta, h1 ~ .page-meta").first()).toContainText(/Checked \d/);
    await expect(page.locator(".page-meta time").first()).toHaveAttribute("datetime", /^\d{4}-\d{2}-\d{2}$/);
  });
}

for (const [name, path] of [
  ["404", "/namsa-site/404.html"],
  ["search", "/namsa-site/resources/search/"],
]) {
  test(`${name} is noindex with no canonical or og:url`, async ({ page }) => {
    await page.goto(path!);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex");
    await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);
    await expect(page.locator('meta[property="og:url"]')).toHaveCount(0);
  });
}

test("an indexed page keeps its canonical and has no noindex", async ({ page }) => {
  await page.goto("/namsa-site/resources/");
  await expect(page.locator('link[rel="canonical"]')).toHaveCount(1);
  await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
});

test("the sitemap leaves out search and 404", () => {
  const xml = ["sitemap-0.xml"].map((f) => readFileSync(`dist/${f}`, "utf8")).join("");
  for (const page of ["", "sponsors/", "work-at-home/", "malaysian-offices/", "campus/", "campus/ohio-state/"]) expect(xml).toContain(`/resources/${page}</loc>`);
  expect(xml).not.toMatch(/resources\/search\//);
  expect(xml).not.toMatch(/\/404\//);
});

test("editor comments do not ship in built pages", () => {
  for (const f of ["about", "subscribe", "sponsors", "work-at-home", "malaysian-offices", "campus", "campus/ohio-state", "campus/harvard", "pathways/summer", "pathways/term-abroad", "pathways/transfer"]) {
    expect(readFileSync(`dist/resources/${f}/index.html`, "utf8")).not.toContain("<!--");
  }
});
