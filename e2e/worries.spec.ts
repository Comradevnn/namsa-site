import { readdirSync, readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { test, expect, type Page } from "@playwright/test";

// Every worry page there is, read from the content folder.
const BASE = "/namsa-site/resources/worries/";
const DIR = "src/content/pages/worries";
const worries = readdirSync(DIR).map((file) => {
  const text = readFileSync(`${DIR}/${file}`, "utf8");
  return { slug: /^slug: *"?([\w-]+)/m.exec(text)![1]!, danger: /^ +danger: *true/m.test(text) };
});
const HEADINGS = ["Right now", "This week", "Whom to ask", "What the rule says", "What we don't know"];

const showsHelp = async (page: Page) => {
  const help = page.getByRole("note", { name: "Help now" });
  await expect(help).toHaveCount(1);
  await expect(help.getByRole("link", { name: "911" })).toHaveAttribute("href", "tel:911");
  await expect(help.getByRole("link", { name: "988", exact: true })).toHaveAttribute("href", "tel:988");
  await expect(help.getByRole("link", { name: "text", exact: true })).toHaveAttribute("href", "sms:988");
  await expect(help).toContainText("In danger now? Call 911.");
  await expect(help).toContainText("Thinking of ending your life, or scared for a friend? Call or text 988, day or night. It's free and confidential.");
  return help;
};
/** Each width once: the desktop project takes the wide ones, the phone project the narrow one. */
const fitsAndPassesAxe = async (page: Page, project: string) => {
  await page.locator(".fact details").evaluateAll((all) => all.forEach((d) => ((d as HTMLDetailsElement).open = true)));
  for (const width of project === "mobile" ? [375] : [1440, 1280, 1024, 768]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), String(width)).toBe(true);
    if (width === 1440 || width === 375) expect((await new AxeBuilder({ page }).analyze()).violations, String(width)).toEqual([]);
  }
};
const top = async (page: Page, selector: string) => (await page.locator(selector).boundingBox())!.y;

for (const { slug, danger } of worries) {
  test(`${slug} has its shape, the two numbers and a way on`, async ({ page }) => {
    expect((await page.goto(`${BASE}${slug}/`))!.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(page.locator(".doc-flow > h2")).toHaveText(HEADINGS.map((h) => new RegExp(`^${h.replace("'", "['’]")}$`)));
    await showsHelp(page);
    // Above everything where someone may be in danger, after the last section elsewhere.
    expect((await top(page, ".help-now")) < (await top(page, "h1"))).toBe(danger);
    if (!danger) expect(await top(page, ".help-now")).toBeGreaterThan(await top(page, "#what-we-dont-know"));
    await expect(page.locator("h2#right-now + ol > li").first()).toBeVisible();
    // Someone on a phone at night taps a number: each one in a step or a row is a link.
    const plain = await page.locator(".doc-flow > ol > li, .doc-flow > ul > li").evaluateAll((all) =>
      all.flatMap((li) => {
        const copy = li.cloneNode(true) as HTMLElement;
        // A quote stays as its page has it; the line above it has the number to tap.
        copy.querySelectorAll("a[href^='tel:'], .quotes").forEach((a) => a.remove());
        return copy.textContent!.match(/\+1 \d{3} \d{3} \d{4}|\d{3}-\d{3}-\d{4}/g) ?? [];
      }),
    );
    expect(plain).toEqual([]);
    const others = page.getByRole("region", { name: "Other worries" });
    await expect(others.getByRole("link", { name: "All worries" })).toHaveAttribute("href", BASE);
    await expect(others.locator(`a[href="${BASE}${slug}/"]`)).toHaveCount(0);
    if (worries.length > 1) expect(await others.getByRole("listitem").count()).toBeGreaterThan(0);
  });
  test(`${slug} fits and is accessible`, async ({ page }, info) => {
    await page.goto(`${BASE}${slug}/`);
    await fitsAndPassesAxe(page, info.project.name);
  });
}

test("the index leads to every worry, with the two numbers on top", async ({ page }, info) => {
  await page.goto(BASE);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Something is worrying me");
  await showsHelp(page);
  expect(await top(page, ".help-now")).toBeLessThan(await top(page, "h1"));
  const hrefs = await page.locator(".worry-rows a").evaluateAll((all) => all.map((a) => a.getAttribute("href")));
  expect([...hrefs].sort()).toEqual(worries.map((w) => `${BASE}${w.slug}/`).sort());
  await fitsAndPassesAxe(page, info.project.name);
});
