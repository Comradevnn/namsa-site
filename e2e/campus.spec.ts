import { readdirSync, readFileSync } from "node:fs";
import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { CAMPUS_IDS, CAMPUSES, campusRoute, campusState, campusTitle, type Campus } from "../src/lib/campuses";
import type { Fact } from "../src/lib/schemas";

// "On your campus": the way in, and a page for each university.
const WAY_IN = "/namsa-site/resources/campus/";
const pageOf = (id: Campus) => `/namsa-site${campusRoute(id)}`;
/**
 * Looked at closely, at every width: one of each kind (only facts; our own sentences as well; a date to come), and the
 * campuses added last. The others are opened once, and the content, unit and link checks hold their facts.
 */
const CLOSELY: Campus[] = ["ohio-state", "arizona-state", "tulsa", "oklahoma", "central-oklahoma", "purdue-indianapolis"];

const facts = readdirSync("src/content/facts").map((f) => JSON.parse(readFileSync(`src/content/facts/${f}`, "utf8")) as Fact).filter((f) => f.status === "published");
const widths = (project: string) => (project === "mobile" ? [375] : [1440, 1280, 1024, 768]);

async function fitsAndIsAccessible(page: Page, width: number) {
  // Open quotes are the longest text on the page.
  await page.locator(".fact details").evaluateAll((all) => all.forEach((d) => ((d as HTMLDetailsElement).open = true)));
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), String(width)).toBe(true);
  const bad = (await new AxeBuilder({ page }).analyze()).violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(bad, String(width)).toEqual([]);
}

test("the way in names every campus with its state, and each leads to its page", async ({ page }) => {
  await page.goto(WAY_IN);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("On your campus");
  const rows = page.getByRole("list", { name: "Universities" }).getByRole("link");
  expect((await rows.allTextContents()).map((t) => t.replace(/\s+/g, " ").trim())).toEqual(CAMPUS_IDS.map((id) => `${CAMPUSES[id].name} ${campusState(id)}`));
  expect(await rows.evaluateAll((all) => all.map((a) => a.getAttribute("href")))).toEqual(CAMPUS_IDS.map(pageOf));
  await rows.filter({ hasText: /^\s*Purdue\s+Indiana\s*$/ }).click(); // not Purdue in Indianapolis
  await expect(page).toHaveURL(new RegExp(`${pageOf("purdue")}$`));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Purdue, West Lafayette");
  await page.getByRole("link", { name: "All campuses" }).click();
  await expect(page).toHaveURL(new RegExp(`${WAY_IN}$`));
});

test("a few letters find a campus, and nothing typed goes anywhere", async ({ page }) => {
  await page.goto(WAY_IN);
  const field = page.getByRole("searchbox", { name: "Which university?" });
  const rows = page.locator("[data-campus]:visible");
  await field.fill("asu");
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText("Arizona State");
  await expect(page.locator("#campus-count")).toHaveText("1 university");
  await field.fill("hogwarts");
  await expect(rows).toHaveCount(0);
  await expect(page.locator("#campus-count")).toHaveText("We haven't read that one yet.");
  await expect(page.getByRole("heading", { name: "Yours isn't here?" })).toBeVisible();
  await field.fill("");
  await expect(rows).toHaveCount(CAMPUS_IDS.length);
  expect(new URL(page.url()).search + new URL(page.url()).hash).toBe("");
});

test("an address from when all campuses shared a page still arrives", async ({ page }) => {
  await page.goto(`${WAY_IN}#penn-state`);
  await expect(page).toHaveURL(new RegExp(`${pageOf("penn-state")}$`));
  await page.goto(`${WAY_IN}#f-ohio-state-grant`);
  await expect(page).toHaveURL(new RegExp(`${pageOf("ohio-state")}#f-ohio-state-grant$`));
  await expect(page.locator("#f-ohio-state-grant")).toBeInViewport();
});

test.describe("without scripts", () => {
  test.use({ javaScriptEnabled: false });
  test("the way in is the whole list, and an old address stops at its row", async ({ page }) => {
    await page.goto(`${WAY_IN}#ucla`);
    await expect(page.locator("#campus-find")).toBeHidden();
    await expect(page.locator("[data-campus]:visible")).toHaveCount(CAMPUS_IDS.length);
    await expect(page.locator("#ucla")).toBeInViewport();
  });
});

test("the way in fits and is accessible", async ({ page }, info) => {
  for (const width of widths(info.project.name)) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(WAY_IN);
    await fitsAndIsAccessible(page, width);
    for (const row of await page.locator("[data-campus] a").all()) expect((await row.boundingBox())!.height, String(width)).toBeGreaterThanOrEqual(44);
  }
});

for (const id of CLOSELY)
  test(`${id}: its facts, the contents, and every width`, async ({ page }, info) => {
    test.slow(); // four widths, each read by axe: 10 seconds alone, more than 30 on a busy machine
    for (const width of widths(info.project.name)) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(pageOf(id));
      if (width === 1440) {
        const contents = page.getByRole("navigation", { name: "On this page" }).getByRole("link");
        const ids = await page.locator(".fact").evaluateAll((all) => all.map((li) => `#${li.id}`));
        expect(await contents.evaluateAll((all) => all.map((a) => a.getAttribute("href")))).toEqual(ids);
        await contents.last().click();
        await expect(page.locator(ids.at(-1)!)).toBeInViewport();
      }
      await expect(page.getByText(/^Checked \d/).first()).toBeVisible();
      await fitsAndIsAccessible(page, width);
    }
  });

// A dozen to a test, side by side: one test for all of them took longer with every campus, until it ran out of time.
const DOZEN = 12;
for (let from = 0; from < CAMPUS_IDS.length; from += DOZEN) {
  const some = CAMPUS_IDS.slice(from, from + DOZEN);
  test(`every campus's page opens with its own facts and no error: ${some[0]} to ${some.at(-1)}`, async ({ page }, info) => {
    test.skip(info.project.name === "mobile", "the same pages");
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    for (const id of some) {
      expect((await page.goto(pageOf(id)))!.status(), id).toBe(200);
      await expect(page.getByRole("heading", { level: 1 }), id).toHaveText(campusTitle(id));
      const shown = await page.locator(".fact").evaluateAll((all) => all.map((li) => li.id.slice(2)));
      expect(shown.sort(), id).toEqual(facts.filter((f) => f.campus === id).map((f) => f.slug).sort());
    }
    expect(errors).toEqual([]);
  });
}
