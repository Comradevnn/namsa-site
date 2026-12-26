import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

// The three topic pages and their fact lists, at every width the design names.
const BASE = "/namsa-site/resources/";
const topics = [
  { path: "sponsors/", h1: "Money and sponsors", menu: "Money", fact: "#f-penang-zakat-grant" },
  { path: "work-at-home/", h1: "Work at home", menu: "Work at home", fact: "#f-khazanah-trainee" },
  { path: "malaysian-offices/", h1: "Malaysian offices and papers", menu: "Offices & papers", fact: "#f-us-tax-return" },
];

for (const t of topics) {
  test(`${t.path} has its title, its menu mark and its facts`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(BASE + t.path);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(t.h1);
    await expect(page.locator(".nav-wide a[aria-current='page']")).toHaveText(t.menu);
    const fact = page.locator(t.fact);
    await expect(fact.getByRole("heading", { level: 3 }).getByRole("link")).toHaveAttribute("href", /^https:/);
    await expect(fact.getByText(/^Read on|^Checked by/)).toBeVisible();
    const first = page.getByRole("navigation", { name: "On this page" }).getByRole("link").first();
    await expect(page.locator((await first.getAttribute("href"))!)).toBeVisible();
  });

  for (const width of [1440, 1280, 1024, 768, 375]) {
    test(`${t.path} fits and is accessible at ${width}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(BASE + t.path);
      // Open quotes are the longest text on the page.
      await page.locator(".fact details").evaluateAll((all) => all.forEach((d) => ((d as HTMLDetailsElement).open = true)));
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      const bad = (await new AxeBuilder({ page }).analyze()).violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      expect(bad).toEqual([]);
    });
  }
}

test("campus/ gives each university its own section, reached from its name", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(BASE + "campus/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("On your campus");
  const ids = await page.locator(".reading h2[id]").evaluateAll((all) => all.map((h) => h.id));
  expect(ids).toEqual(["arizona-state", "harvard", "iowa-state", "ohio-state", "penn-state", "purdue", "uc-berkeley", "uc-san-diego", "ucla", "wisconsin-madison"]);
  for (const id of ids) await expect(page.locator(`#${id} ~ .facts`).first().locator(`[id^="f-${id}-"]`).first()).toBeVisible();
  await page.getByRole("navigation", { name: "On this page" }).getByRole("link", { name: "Purdue" }).click();
  await expect(page.locator("#purdue")).toBeInViewport();
  // On a phone the contents are folded away, so the names stand in the text too.
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(BASE + "campus/");
  await page.locator(".reading p").getByRole("link", { name: "UCLA", exact: true }).click();
  await expect(page.locator("#ucla")).toBeInViewport();
});

for (const width of [1440, 1280, 1024, 768, 375]) {
  test(`campus/ fits and is accessible at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(BASE + "campus/");
    await page.locator(".fact details").evaluateAll((all) => all.forEach((d) => ((d as HTMLDetailsElement).open = true)));
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const bad = (await new AxeBuilder({ page }).analyze()).violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(bad).toEqual([]);
  });
}

test("a fact with a date to come shows it with a hint", async ({ page }) => {
  await page.goto(BASE + "pathways/summer/");
  const dates = page.locator(".fact .date");
  // The dates on file run out in the spring; the unit tests hold the rules for good.
  test.skip((await dates.count()) === 0, "no fact on this page has a date to come");
  await expect(dates.first()).toHaveText(/^\d{1,2} \w{3} \d{4}$/);
  await expect(page.locator(".fact .rel").first()).toHaveText(/^(in \d+ days|today|tomorrow|yesterday|\d+ days ago)$/);
});

test("a Malay quote opens with its English beside it", async ({ page }) => {
  await page.goto(BASE + "sponsors/");
  const fact = page.locator("#f-mara-overseas");
  const quote = fact.locator("[lang='ms']").first();
  await expect(quote).toBeHidden();
  await fact.locator("summary").click();
  await expect(quote).toBeVisible();
  await expect(fact.getByText(/^In English: .+ \(our words\)$/).first()).toBeVisible();
});

test("the offices' phone numbers can be called and never break", async ({ page }) => {
  for (const width of [1440, 1024, 768, 375]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(BASE + "malaysian-offices/");
    const phones = page.locator("table a[href^='tel:+1']");
    await expect(phones).toHaveCount(6);
    const ministry = page.locator("main li a[href^='tel:+603']");
    await expect(ministry).toHaveCount(2);
    for (const phone of [...(await phones.all()), ...(await ministry.all())]) expect((await phone.boundingBox())!.height, String(width)).toBeLessThan(30);
  }
});

test("the menu takes one row at 1024", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto(BASE);
  const tops = await page.locator(".nav-wide a").evaluateAll((as) => as.map((a) => Math.round(a.getBoundingClientRect().top)));
  expect(tops).toHaveLength(9);
  expect(new Set(tops).size).toBe(1);
});
