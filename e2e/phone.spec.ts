import { expect, test } from "@playwright/test";

// What a phone (375 wide) must not lose: every column of a table, the menu and the search box.
const BASE = "/namsa-site/resources/";
const PAGES = [
  "immigration/working-on-f1/",
  "immigration/maintaining-status/",
  "pathways/cc-adtp-transfer/",
  "pathways/university-transfer/",
  "pathways/exchange-programs/",
  "pathways/study-abroad/",
];

test.use({ viewport: { width: 375, height: 812 } });

for (const path of PAGES) {
  test(`${path} shows its tables whole on a phone`, async ({ page }) => {
    await page.goto(BASE + path);
    const regions = page.locator(".table-scroll");
    expect(await regions.count()).toBeGreaterThan(0);
    const hidden = await regions.evaluateAll((els) => els.filter((e) => e.scrollWidth > e.clientWidth).map((e) => e.getAttribute("aria-label")));
    expect(hidden).toEqual([]);
  });
}

test("a stacked table keeps each value in one flow of text, beside its column name", async ({ page }) => {
  await page.goto(BASE + "immigration/working-on-f1/");
  const cell = page.getByRole("row", { name: /^CPT/ }).getByRole("cell").nth(2);
  await expect(cell).toHaveText("Your DSO, on your I-20, for a specific employer and dates");
  await expect(cell).toHaveAttribute("data-label", "Who approves");
  // The code sits inside the sentence, not on a line or in a column of its own.
  const [cellBox, codeBox] = [(await cell.boundingBox())!, (await cell.locator(".keep").boundingBox())!];
  expect(codeBox.x).toBeGreaterThan(cellBox.x + 100);
  expect(cellBox.height).toBeLessThan(80);
});

test("the menu button and the search box share a row, and the open menu lists every link", async ({ page }) => {
  await page.goto(BASE);
  const button = page.locator("header details.menu > summary");
  const search = page.getByRole("searchbox", { name: "Search the hub" });
  const before = (await button.boundingBox())!;
  expect(Math.abs((await search.boundingBox())!.y - before.y)).toBeLessThan(6);
  expect((await button.locator("svg").boundingBox())!.width).toBeGreaterThan(14);
  await button.click();
  await expect(page.locator("header details.menu nav a")).toHaveCount(7);
  await expect(page.locator("header details.menu nav a").last()).toBeVisible();
  const after = (await button.boundingBox())!;
  expect([after.x, after.y]).toEqual([before.x, before.y]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
