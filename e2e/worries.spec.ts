import { readdirSync, readFileSync } from "node:fs";
import { parseFrontmatter } from "@astrojs/markdown-remark";
import AxeBuilder from "@axe-core/playwright";
import { test, expect, type Page } from "@playwright/test";
import { AFTER } from "../src/lib/counsellor-page";
import { pageSchema } from "../src/lib/schemas";
import { blanksOf, shownBlank, splitBlanks, type WorryMessage } from "../src/lib/worry-messages";

// Every worry page there is, read from the content folder.
const BASE = "/namsa-site/resources/worries/";
const DIR = "src/content/pages/worries";
const worries = readdirSync(DIR).map((file) => {
  const text = readFileSync(`${DIR}/${file}`, "utf8");
  const { slug, worry } = pageSchema.parse(parseFrontmatter(text).frontmatter);
  return { slug, danger: worry!.danger, messages: worry!.messages, list: worry!.list };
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

const field = (page: Page) => page.getByRole("searchbox", { name: "What is it about?" });
const rows = (page: Page) => page.locator(".worry-rows li:visible");
const status = (page: Page) => page.locator("#worry-count");
const filled = (text: string, typed: Record<string, string> = {}) =>
  splitBlanks(text).map((p) => (p.kind === "text" ? p.text : shownBlank(p.blank, typed[p.blank]))).join("");

test("typing a word leaves the pages about it, and nothing leaves the page", async ({ page }, info) => {
  await page.goto(BASE);
  const asked: string[] = [];
  page.on("request", (r) => asked.push(r.url()));
  await expect(field(page)).toHaveAccessibleDescription("A word is enough: rent, visa, sad, gaji");
  await field(page).pressSequentially("Évict");
  await expect(status(page)).toHaveText("1 page found");
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page).getByRole("link")).toHaveAttribute("href", `${BASE}landlord/`);
  await expect(page.locator("#worry-parts h2:visible")).toHaveText(["Home"]);
  await fitsAndPassesAxe(page, info.project.name);
  await field(page).press("Enter");
  expect(page.url()).toMatch(/\/resources\/worries\/$/);
  expect(asked).toEqual([]);
  expect(await page.evaluate(() => [localStorage.length, sessionStorage.length, document.cookie])).toEqual([0, 0, ""]);
  await field(page).fill("");
  await expect(rows(page)).toHaveCount(worries.length);
  await expect(status(page)).toHaveText("");
  await expect(page.locator("#worry-parts h2").first()).toHaveText("School");
});

test("a whole sentence finds the closest pages, and says that they are only that", async ({ page }, info) => {
  await page.goto(BASE);
  await field(page).fill("will i lose my visa if i drop one class");
  await expect(status(page)).toHaveText("These 3 pages come closest.");
  await expect(rows(page).first().getByRole("link")).toHaveAttribute("href", `${BASE}below-full-time/`);
  await expect(page.locator("#worry-none")).toBeVisible();
  await fitsAndPassesAxe(page, info.project.name);
  await field(page).fill("lost my passport");
  await expect(status(page)).toHaveText("");
  await page.getByRole("link", { name: /^A passport that is lost/ }).click();
  await expect(page).toHaveURL(/\/resources\/malaysian-offices\/$/);
});

test("nothing found says so, and offers a person and the whole list", async ({ page }, info) => {
  await page.goto(BASE);
  await field(page).fill("zebra");
  await expect(status(page)).toHaveText("We have no page for that yet.");
  await expect(rows(page)).toHaveCount(0);
  await fitsAndPassesAxe(page, info.project.name);
  const office = (await page.getByRole("link", { name: "Ask your international office" }).getAttribute("href"))!;
  await expect(page.locator("#worry-none")).toContainText("In danger? Call 911.");
  // By keyboard alone: past the two numbers and the office, back to the full list, with the field ready again.
  await field(page).focus();
  for (let i = 0; i < 4; i++) await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "See all worries" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(field(page)).toBeFocused();
  await expect(field(page)).toHaveValue("");
  await expect(rows(page)).toHaveCount(worries.length);
  await page.goto(office);
  await expect(page.locator(new URL(page.url()).hash)).toBeVisible();
});

const withMessages = worries.filter((w): w is typeof w & { messages: WorryMessage[] } => w.messages !== undefined);
for (const { slug, messages } of withMessages)
  test(`${slug}: a message is filled by keyboard and copied`, async ({ page, context }, info) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto(`${BASE}${slug}/`);
    await expect(page.locator(".contents a", { hasText: "A message you can copy" })).toHaveCount(2); // the column and its folded twin
    const section = page.getByRole("region", { name: "A message you can copy" });
    await expect(section).toContainText("Nothing here is sent or saved. Paste it into your own email.");
    expect(await top(page, "#this-week")).toBeLessThan(await top(page, "#message"));
    expect(await top(page, "#message")).toBeLessThan(await top(page, "#whom-to-ask"));
    for (const [i, m] of messages.entries()) {
      const box = section.getByRole("group", { name: m.to, exact: true }).nth(messages.slice(0, i).filter((x) => x.to === m.to).length);
      const text = box.locator("[data-text]");
      // A closed row: it opens with the keyboard.
      await expect(text).toBeHidden();
      await box.locator("summary").focus();
      await page.keyboard.press("Enter");
      await expect(text).toBeVisible();
      const copied = () => page.evaluate(async () => (await navigator.clipboard.readText()).replaceAll("\r\n", "\n"));
      expect(await text.textContent()).toBe(m.text);
      const button = box.getByRole("button", { name: "Copy the message" });
      await button.click();
      await expect(box.getByRole("status")).toHaveText("Copied");
      expect(await copied()).toBe(m.text);

      const blanks = blanksOf(m);
      const typed = Object.fromEntries(blanks.map((b, n) => [b, n === 0 ? "<b>Aina</b> [x] $&" : `word ${n}`]));
      await box.getByRole("textbox").first().focus();
      for (const blank of blanks) {
        await expect(box.getByLabel(blank, { exact: true })).toBeFocused();
        await page.keyboard.type(typed[blank]!);
        await page.keyboard.press("Tab");
      }
      await expect(box.getByRole("status")).toHaveText("");
      await expect(button).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(box.getByRole("status")).toHaveText("Copied");
      expect(await copied()).toBe(filled(m.text, typed));
      if (m.subject) await expect(box.locator(".subject")).toHaveText(`Subject: ${filled(m.subject, typed)}`);
      await expect(box.locator("b")).toHaveCount(0);
    }
    await fitsAndPassesAxe(page, info.project.name);
  });

test("a browser that won't copy leaves the message selected", async ({ page }) => {
  test.skip(withMessages.length === 0, "no page has a message yet");
  await page.addInitScript(() => Object.defineProperty(navigator, "clipboard", { value: undefined }));
  const { slug, messages } = withMessages[0]!;
  await page.goto(`${BASE}${slug}/`);
  await page.locator("[data-message] summary").first().click();
  await page.getByRole("button", { name: "Copy the message" }).first().click();
  await expect(page.locator(".do [role='status']").first()).toContainText("copy it yourself");
  expect((await page.evaluate(() => getSelection()!.toString())).slice(0, 20)).toBe(messages[0]!.text.slice(0, 20));
});

for (const { slug, list } of worries.filter((w) => w.list))
  test(`${slug} leads on to its list`, async ({ page }) => {
    await page.goto(`${BASE}${slug}/`);
    expect(await top(page, "#whom-to-ask")).toBeLessThan(await top(page, ".to-list"));
    expect(await top(page, ".to-list")).toBeLessThan(await top(page, "#what-the-rule-says"));
    await page.getByRole("link", { name: `See what there is: ${AFTER[list!]}` }).click();
    await expect(page.getByRole("radio", { name: AFTER[list!], exact: true })).toBeChecked();
  });

const WEATHER = "https://www.weather.gov/";
const leave = (page: Page) => page.getByRole("link", { name: "Leave this page" });
for (const path of ["", `${worries[0]!.slug}/`])
  test(`the way out of ${path || "the index"} is always in reach and leaves no way back`, async ({ page }, info) => {
    await page.route(`${WEATHER}**`, (route) => route.fulfill({ contentType: "text/html", body: "<h1>Weather</h1>" }));
    await page.goto("/namsa-site/resources/");
    await page.goto(BASE + path);
    await expect(leave(page)).toHaveAttribute("href", WEATHER);
    await expect(page.getByText("It opens the weather. Your browser still remembers this page.")).toHaveCount(1);
    for (const [width, height] of info.project.name === "mobile" ? [[375, 812]] : [[1440, 900], [1280, 680], [1280, 600], [1024, 768]]) {
      await page.setViewportSize({ width: width!, height: height! });
      for (const share of [0, 0.5, 1]) {
        await page.evaluate((s) => window.scrollTo(0, document.documentElement.scrollHeight * s), share);
        await expect(leave(page), `${width}x${height} at ${share}`).toBeInViewport({ ratio: 1 });
      }
      // At the very end nothing lies under it.
      const covered = await page.evaluate(() => {
        const bar = document.querySelector(".leave-in")!.getBoundingClientRect();
        return [...document.querySelectorAll("main :is(h1, h2, h3, p, li, summary), footer :is(p, li, a)")]
          .filter((el) => !el.closest(".leave"))
          .filter((el) => {
            const r = el.getBoundingClientRect();
            return r.width > 0 && r.left < bar.right && r.right > bar.left && r.top < bar.bottom && r.bottom > bar.top;
          })
          .map((el) => el.textContent!.trim().slice(0, 40));
      });
      expect(covered, `${width}x${height}`).toEqual([]);
      // Nor does it ever cover what the keyboard stands on.
      await page.evaluate(() => window.scrollTo(0, 0));
      await leave(page).focus();
      for (let i = 0; i < 40; i++) {
        await page.keyboard.press("Tab");
        const hidden = await page.evaluate(() => {
          const el = document.activeElement!;
          if (el === document.body || el.closest(".leave")) return false;
          const bar = document.querySelector(".leave-in")!.getBoundingClientRect();
          return [...el.getClientRects()].some((r) => r.left < bar.right && r.right > bar.left && r.top < bar.bottom && r.bottom > bar.top);
        });
        expect(hidden, `${width}x${height}, tab ${i + 1}: ${await page.evaluate(() => document.activeElement!.textContent!.trim().slice(0, 40))}`).toBe(false);
      }
    }
    await leave(page).click();
    await expect(page).toHaveURL(WEATHER);
    await page.goBack();
    await expect(page).toHaveURL("/namsa-site/resources/");
  });

test("the hub home and the counsellor have the second door", async ({ page }) => {
  await page.goto("/namsa-site/resources/");
  const door = page.getByRole("region", { name: "Something is worrying me" });
  expect(await top(page, ".after")).toBeLessThan(await top(page, ".worry-door"));
  const size = (name: string) => page.getByRole("heading", { level: 2, name }).evaluate((h) => getComputedStyle(h).fontSize);
  expect(await size("Something is worrying me")).toBe(await size("What are you after?"));
  await door.getByRole("link", { name: "Falling behind, no money, a letter you don't understand, or just not okay." }).click();
  await expect(page).toHaveURL(BASE);
  await page.goto("/namsa-site/resources/counsellor/");
  await page.getByRole("link", { name: "Something is worrying me" }).click();
  await expect(page).toHaveURL(BASE);
});

test("on paper a worry page keeps what helps and drops what is tapped", async ({ page }) => {
  const { slug, messages } = withMessages[0] ?? worries[0]!;
  await page.goto(`${BASE}${slug}/`);
  if (messages) await page.locator("[data-message] summary").first().click();
  if (messages) await page.locator("[data-fills]").first().fill("Aina");
  await page.emulateMedia({ media: "print" });
  for (const kept of ["h1", "#right-now", "#this-week", "#whom-to-ask", "#what-the-rule-says", ".help-now", ".fact"]) await expect(page.locator(kept).first(), kept).toBeVisible();
  for (const gone of [".site-header", ".site-footer", ".contents", ".leave", ".other-worries", ".to-list", ".fields", ".do", "input", "button"])
    expect(await page.locator(gone).evaluateAll((all) => all.filter((el) => el.getClientRects().length > 0).length), gone).toBe(0);
  if (messages) await expect(page.locator("[data-message]").first()).toContainText("Aina");
  const rule = page.locator(".fact h3 a").first();
  expect(await rule.evaluate((a) => getComputedStyle(a, "::after").content)).toContain((await rule.getAttribute("href"))!);
  // Printing opens the quotes and closes them again.
  await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
  await expect(page.locator(".fact .quotes").first()).toBeVisible();
  await expect(page.locator("[data-text]:visible")).toHaveCount(messages?.length ?? 0);
  // On a landscape sheet too, the text has its full line, not the contents column's place (200px).
  await page.setViewportSize({ width: 1120, height: 800 });
  expect((await page.locator(".doc-flow").boundingBox())!.width).toBeGreaterThan(500);
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  await expect(page.locator(".fact details[open]")).toHaveCount(0);
});

test.describe("without scripts", () => {
  test.use({ javaScriptEnabled: false });
  test("the whole list, the plain message and the way out are there, and nothing that wouldn't work", async ({ page }) => {
    await page.route(`${WEATHER}**`, (route) => route.fulfill({ contentType: "text/html", body: "<h1>Weather</h1>" }));
    await page.goto(BASE);
    await expect(field(page)).toBeHidden();
    await expect(rows(page)).toHaveCount(worries.length);
    const { slug, messages } = withMessages[0] ?? worries[0]!;
    await page.goto(`${BASE}${slug}/`);
    if (messages) {
      expect(await page.locator("[data-text]").first().textContent()).toBe(messages[0]!.text);
      await page.locator("[data-message] summary").first().click();
      await expect(page.locator("[data-text]").first()).toBeVisible();
      await expect(page.locator(".messages input:visible, .messages button:visible")).toHaveCount(0);
    }
    await leave(page).click();
    await expect(page).toHaveURL(WEATHER);
  });
});
