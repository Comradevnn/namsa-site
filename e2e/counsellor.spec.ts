import { readdirSync, readFileSync } from "node:fs";
import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { CAMPUS_IDS, CAMPUSES, fitsStage } from "../src/lib/campuses";
import { buildList, type Answers } from "../src/lib/counsellor";
import { answersInWords, QUESTIONS, writeAnswers } from "../src/lib/counsellor-page";
import type { Fact } from "../src/lib/schemas";

// "Your list" on the built site. What each list holds is worked out by the same rules for the page's own day, so these
// tests stay true as dates pass; tests/counsellor.test.ts holds the rules themselves.
const URL_ = "/namsa-site/resources/counsellor/";
const dir = "src/content/facts/";
const facts = readdirSync(dir)
  .map((f) => ({ also: [], for: {}, dates: [], rolling: false, rank: 50, ...JSON.parse(readFileSync(dir + f, "utf8")) }) as Fact)
  .filter((f) => f.status === "published");

const AINA: Answers = { after: "summer", stage: "university", year: "second", field: "life", sponsor: "jpa", state: "CA" };
const WEI_JIE: Answers = { after: "work", stage: "university", year: "final", field: "engineering", sponsor: "self", state: "IA" };
const PRIYA: Answers = { after: "money", stage: "malaysia", year: "first" };

/** Taps each answer, as a student would. */
async function tap(page: Page, answers: Answers) {
  for (const { key, ask, options } of QUESTIONS) {
    const value = answers[key];
    if (value === undefined) continue;
    if (key !== "after" && !(await page.locator("#narrow").evaluate((d: HTMLDetailsElement) => d.open))) await page.locator("#narrow > summary").click();
    if (key === "state" || key === "campus") await page.getByLabel(ask).selectOption({ label: options[value]! });
    else await page.getByRole("group", { name: ask }).locator("label", { hasText: new RegExp(`^\\s*${options[value]!.replace("?", "\\?")}\\s*$`) }).click();
  }
}

const slugs = (page: Page, section: string) => page.locator(`#${section} > .lines > .fact`).evaluateAll((all) => all.map((li) => li.id.slice(2)));

async function expectList(page: Page, answers: Answers) {
  const today = await page.locator("#your-list").evaluate((root) => {
    const d = new Date();
    const local = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const built = root.dataset.today!;
    return local > built ? local : built;
  });
  // The campuses' cards come in a file of their own, a moment after the page.
  await expect(page.locator("#your-list")).toHaveAttribute("data-campus-state", "here");
  const list = buildList(facts, answers, today);
  const of = (items: Fact[]) => items.map((f) => f.slug);
  expect(await slugs(page, "s-first")).toEqual(of(list.first));
  expect(await slugs(page, "s-coming")).toEqual(of(list.coming));
  expect(await slugs(page, "s-campus")).toEqual(of(list.atCampus));
  expect(await slugs(page, "s-any")).toEqual(of(list.anyTime));
  await expect(page.locator("#s-not li")).toHaveCount(list.notForYou.length);
  await expect(page.locator("#s-not > .lines > li")).toHaveCount(Math.min(5, list.notForYou.length));
  return list;
}

const fits = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

for (const size of [
  { width: 1440, height: 900 },
  { width: 375, height: 812 },
]) {
  test.describe(`three students at ${size.width}`, () => {
    test.use({ viewport: size });

    test("Aina: summer research, with JPA first and her consulate last", async ({ page }) => {
      await page.goto(URL_);
      await tap(page, AINA);
      expect(new URL(page.url()).hash).toBe(writeAnswers(AINA));
      const { first } = await expectList(page, AINA);
      expect(first.map((f) => f.slug)).toEqual(["jpa-rules"]);
      await expect(page.locator("#s-first")).toContainText("Email your international office before you apply.");
      await expect(page.locator("#s-first").getByRole("link", { name: "How work permission works" })).toHaveAttribute("href", "/namsa-site/resources/immigration/working-on-f1/");
      const people = page.locator("#s-ask");
      await expect(people.locator("li:visible strong")).toHaveText(["Your international office", "JPA", "Consulate General of Malaysia, Los Angeles", "NAMSA"]);
      await expect(people.getByRole("link", { name: "+1 213 892 1238" })).toHaveAttribute("href", "tel:+12138921238");
      await expect(page.locator("#your-list")).not.toContainText(/you are eligible|you qualify/i);
    });

    test("Wei Jie: work, without anyone's sponsor", async ({ page }) => {
      await page.goto(URL_);
      await tap(page, WEI_JIE);
      await expectList(page, WEI_JIE);
      await expect(page.locator("#s-first")).toBeHidden();
      await expect(page.locator("#s-ask li:visible strong")).toHaveText(["Your international office", "Consulate General of Malaysia, New York", "NAMSA"]);
    });

    test("Priya: money, still in Malaysia, so no US state is asked", async ({ page }) => {
      await page.goto(URL_);
      await tap(page, PRIYA);
      await expectList(page, PRIYA);
      await expect(page.getByLabel("Which US state do you live in?")).toBeHidden();
      await expect(page.locator("#any-office")).toBeVisible();
      // She has no international office in the US yet.
      await expect(page.locator("#s-ask li:visible strong")).toHaveText(["Your college's transfer adviser", "MACEE, Kuala Lumpur", "Malaysian offices in the US", "NAMSA"]);
    });
  });
}

test("the home page's eight answers open the list with that answer given", async ({ page }) => {
  await page.goto("/namsa-site/resources/");
  await expect(page.locator(".after a")).toHaveCount(8);
  await page.getByRole("link", { name: "Summer research", exact: true }).click();
  await expect(page).toHaveURL(`${URL_}#after=summer`);
  await expect(page.getByRole("radio", { name: "Summer research" })).toBeChecked();
  // Folded away on a phone, but still set to "Skip".
  await expect(page.locator("input[name='stage'][value='']")).toBeChecked();
  await expectList(page, { after: "summer" });
  // The arrow beside a link is drawn once, in the layout: a card taken out of the template has to find it.
  const arrow = page.locator("#your-list .fact h3 a use").first();
  expect(await arrow.evaluate((use) => (use as SVGUseElement).getBBox().width)).toBeGreaterThan(10);
});

test("works by keyboard alone", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(URL_);
  // The skip link moves the focus and leaves the address alone.
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(page.locator("#main")).toBeFocused();
  expect(new URL(page.url()).hash).toBe("");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("radio", { name: "Summer research" })).toBeFocused();
  const pill = page.locator(".pill", { hasText: "Summer research" });
  expect(await pill.evaluate((p) => getComputedStyle(p).outlineStyle)).toBe("solid");
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("radio", { name: "Money" })).toBeChecked();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("group", { name: "Where are you now?" }).getByRole("radio", { name: "Skip" })).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(page).toHaveURL(/#after=money&stage=malaysia$/);
  await expectList(page, { after: "money", stage: "malaysia" });
});

test("Back takes back the last tap, and reload and leaving keep the list", async ({ page }) => {
  await page.goto(URL_);
  await tap(page, { after: "work", stage: "university" });
  await page.goBack();
  await expect(page).toHaveURL(/#after=work$/);
  await expectList(page, { after: "work" });
  await page.goForward();
  await expect(page.getByRole("radio", { name: "US university", exact: true })).toBeChecked();
  await page.reload();
  await expectList(page, { after: "work", stage: "university" });
  await page.goto("/namsa-site/resources/about/");
  await page.goBack();
  await expect(page.getByRole("status")).toContainText("on your list");
  await expectList(page, { after: "work", stage: "university" });
});

test("Clear empties the answers, the list and the address", async ({ page }) => {
  await page.goto(URL_ + writeAnswers(AINA));
  await expect(page.locator("#s-any")).toBeVisible();
  await page.getByRole("button", { name: "Clear my answers" }).click();
  await expect(page).toHaveURL(URL_);
  await expect(page.locator("#start")).toBeVisible();
  await expect(page.locator("#s-any")).toBeHidden();
  await expect(page.locator("input[name='after']:checked")).toHaveCount(0);
  await expect(page.locator("input[name='after']").first()).toBeFocused();
});

test("a # with nonsense or markup in it does nothing", async ({ page }) => {
  const trouble: string[] = [];
  page.on("dialog", (d) => { trouble.push(d.message()); void d.dismiss(); });
  page.on("pageerror", (e) => trouble.push(e.message));
  for (const hash of ["#main", "#after=visa", "#after=constructor", "#%E0%A4%A", "#after=<img src=x onerror=alert(1)>", "#stage=university&name=<script>alert(1)</script>"]) {
    await page.goto("about:blank");
    await page.goto(URL_ + hash);
    await expect(page.locator("#start")).toBeVisible();
    await expect(page.locator("#s-coming, #s-any, #s-not").filter({ visible: true })).toHaveCount(0);
    await expect(page.locator("main img")).toHaveCount(0);
  }
  await page.goto("about:blank");
  await page.goto(`${URL_}#after=work&year=<b>x</b>&state=IA`);
  await expectList(page, { after: "work", state: "IA" });
  expect(trouble).toEqual([]);
});

test("nothing leaves the browser and nothing is stored while answering", async ({ page, context }) => {
  await page.goto(URL_);
  await page.waitForLoadState("networkidle");
  const sent: string[] = [];
  page.on("request", (r) => { if (!r.url().startsWith("blob:")) sent.push(r.url()); });
  await tap(page, AINA);
  await page.locator("#s-any summary").first().click();
  await page.getByRole("button", { name: "Clear my answers" }).click();
  await tap(page, WEI_JIE);
  await page.waitForTimeout(300);
  expect(sent).toEqual([]);
  expect(await page.evaluate(() => [localStorage.length, sessionStorage.length, document.cookie])).toEqual([0, 0, ""]);
  expect(await context.cookies()).toEqual([]);
});

test("the campuses' cards: one file for everybody, asked for before any answer", async ({ page }) => {
  const asked: string[][] = [];
  for (const hash of ["", "#after=money&stage=university&state=CA&campus=ucla", "#after=money&stage=graduate&state=MA&campus=mit"]) {
    const urls: string[] = [];
    const note = (r: { url(): string }) => urls.push(r.url());
    page.on("request", note);
    await page.goto("about:blank");
    await page.goto(`${URL_}${hash}`);
    await expect(page.locator("#your-list")).toHaveAttribute("data-campus-state", "here");
    page.off("request", note);
    asked.push(urls.map((u) => u.replace(/#.*$/, "")).filter((u) => u.includes("/resources/")));
  }
  expect(asked[0]!.filter((u) => u.endsWith("/resources/counsellor/campus-cards/"))).toHaveLength(1);
  // The same requests whoever asks: nothing in them says which university.
  expect(asked[1]).toEqual(asked[0]);
  expect(asked[2]).toEqual(asked[0]);
  await expect(page.locator("#s-campus #f-mit-insurance")).toBeVisible();
});

test("the campuses' cards don't load: the list stands, and the campus's own page is a tap away", async ({ page }) => {
  await page.route("**/campus-cards/", (route) => route.abort());
  await page.goto(`${URL_}#after=money&stage=university&state=CA&campus=ucla`);
  await expect(page.locator("#campus-lost")).toBeVisible();
  await expect(page.locator("#campus-wait")).toBeHidden();
  await expect(page.locator("#s-campus .fact")).toHaveCount(0);
  await expect(page.locator("#s-campus").getByRole("link", { name: "All we found at UCLA" })).toBeVisible();
  await expect(page.locator("#s-coming .fact").first()).toBeVisible();
});

test("a campus's cards aren't in the page itself, so it stays light", () => {
  const html = readFileSync("dist/resources/counsellor/index.html", "utf8");
  expect(html).not.toContain("f-ucla-emergency-loan");
  expect(html.length).toBeLessThan(700_000);
  expect(readFileSync("dist/sitemap-0.xml", "utf8")).not.toContain("campus-cards");
});

test("a sponsor we don't know, and nothing to show, still says whom to ask", async ({ page }) => {
  await page.goto(`${URL_}#after=sponsor&sponsor=other`);
  await expect(page.locator("#s-first")).toContainText("Write to your sponsor before you say yes to a job, a program, or a change of course or university.");
  await expect(page.getByText("We don't know of anything for this yet.")).toBeVisible();
  await expect(page.locator("#s-ask li:visible strong").nth(1)).toHaveText("Your sponsor");
  // A bond starts after the degree, so a graduate reads it too.
  await page.goto("about:blank");
  await page.goto(`${URL_}#after=work&stage=graduated&sponsor=other`);
  await expect(page.locator("#s-first")).toContainText("Write to your sponsor");
});

test("MARA: its rule where we know it, whom to write to where we don't", async ({ page }) => {
  const note = page.getByText("Write to MARA before you say yes to a job, a program or a grant.");
  await page.goto(`${URL_}#after=work&stage=university&sponsor=mara`);
  await expect(note).toBeVisible();
  await expect(page.locator("#f-mara-change-course")).toHaveCount(0);
  await page.goto("about:blank");
  await page.goto(`${URL_}#after=transfer&stage=community_college&sponsor=mara`);
  await expect(page.locator("#s-first #f-mara-change-course")).toBeVisible();
  await expect(note).toBeHidden();
});

test("no passport left: the emergency line first, then the offices, and tax forms last", async ({ page }) => {
  await page.goto(`${URL_}#after=papers&stage=university&state=NY`);
  await expect(page.locator("#urgent").getByRole("link", { name: "+1 202 375 4396" })).toHaveAttribute("href", "tel:+12023754396");
  await expect(page.locator("#urgent")).toContainText("Go to the police first, then call your office.");
  expect(await page.locator("#sections > section:visible").evaluateAll((all) => all.map((s) => s.id))).toEqual(["s-any", "s-coming", "s-not", "s-ask"]);
  await page.getByRole("group", { name: "What are you after?" }).locator("label", { hasText: "Work" }).click();
  await expect(page.locator("#urgent")).toBeHidden();
  expect(await page.locator("#s-coming + #s-campus + #s-any").count()).toBe(1);
});

test("a question about someone's own status goes to a person, not to the list", async ({ page }) => {
  await page.goto(URL_);
  await expect(page.locator(".rail")).toContainText("A question about your own visa or status? This list can't answer it, but your international office can.");
  await expect(page.locator(".rail").getByRole("link", { name: "Getting help" })).toHaveAttribute("href", "/namsa-site/resources/immigration/getting-help/");
});

test("a list with nothing on it still leads on", async ({ page }) => {
  await page.goto(`${URL_}#after=term_abroad&stage=graduated`);
  await expect(page.getByText("We don't know of anything for this yet.")).toBeVisible();
  await expect(page.locator(".more:visible").getByRole("link")).toHaveAttribute("href", "/namsa-site/resources/pathways/term-abroad/");
  // Someone who can still go is sent to the office that knows the partners.
  await page.goto("about:blank");
  await page.goto(`${URL_}#after=term_abroad&stage=graduate`);
  await expect(page.getByText("We don't know of anything for this yet.")).toBeHidden();
  await expect(page.locator("#s-ask li:visible strong").first()).toHaveText("Your study abroad office");
});

test("once its deadline has passed, a line no longer says what to do for it, and the home page drops it", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2027-01-16T12:00:00"));
  await page.goto(`${URL_}#after=summer&field=life`);
  const cshl = page.locator("#f-cshl-urp");
  await expect(cshl).toBeVisible();
  test.skip((await cshl.locator("time").count()) > 0, "this fact has new dates");
  await expect(cshl).toContainText("Next round");
  await expect(cshl).not.toContainText("letters this week");
  await page.goto("/namsa-site/resources/");
  for (const day of await page.locator("[data-closing]:visible time").evaluateAll((all) => all.map((t) => (t as HTMLTimeElement).dateTime))) expect(day >= "2027-01-16").toBe(true);
});

test("dates follow the visitor's own day, long after the page was built", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2027-03-20T12:00:00"));
  await page.goto(`${URL_}#after=term_abroad`);
  const list = await expectList(page, { after: "term_abroad" });
  test.skip(!list.coming.some((f) => f.slug === "ies-abroad-aid"), "this fact has new dates");
  const ies = page.locator("#f-ies-abroad-aid");
  await expect(ies.locator(".date")).toHaveText("1 Apr 2027");
  await expect(ies.locator(".rel")).toHaveText("in 12 days");
  await expect(ies.locator(".when .label")).toHaveText("Other summer programs");
  await expect(ies.getByText("Then:").locator("..")).toHaveText("Then: 1 May 2027 Fall · 1 Nov 2027 Spring 2028");
  // All its dates are over: it moves down and says so.
  await page.clock.setFixedTime(new Date("2028-01-02T12:00:00"));
  await page.reload();
  await expect(page.locator("#s-any #f-ies-abroad-aid")).toContainText("Next round");
  await expect(ies.locator("time")).toHaveCount(0);
});

test("work: what a student may do in the US comes first, and leads to the guide", async ({ page }) => {
  await page.goto(`${URL_}#after=work&stage=university&year=third&sponsor=self`);
  const here = page.locator("#s-here");
  await expect(here.getByRole("heading", { level: 2 })).toHaveText("Work in the US");
  await expect(here.locator("li:visible a")).toHaveText(["A job on campus", "CPT", "OPT"]);
  // Above every job in Malaysia.
  const top = async (selector: string) => (await page.locator(selector).boundingBox())!.y;
  expect(await top("#s-here")).toBeLessThan(Math.min(...(await Promise.all(["#s-coming", "#s-any"].map(async (s) => ((await page.locator(s).isVisible()) ? top(s) : Infinity))))));
  // Just graduated: OPT and its extension. Still in Malaysia: nothing of the kind.
  await page.goto(`${URL_}#after=work&stage=graduated`);
  await expect(here.locator("li:visible a")).toHaveText(["OPT", "STEM OPT"]);
  await page.goto(`${URL_}#after=work&stage=malaysia`);
  await expect(page.locator("#s-ask")).toBeVisible();
  await expect(here).toBeHidden();
  await page.goto(`${URL_}#after=work&stage=university`);
  const parts = await here.locator("a").evaluateAll((links) => links.map((a) => (a as HTMLAnchorElement).hash.slice(1)));
  await here.getByRole("link", { name: "CPT", exact: true }).click();
  await expect(page.locator("#cpt")).toBeInViewport();
  for (const id of parts) await expect(page.locator(`#${id}`), id).toHaveCount(1);
});

const namesFor = (stage: Answers["stage"]) => CAMPUS_IDS.filter((id) => fitsStage(id, stage)).map((id) => CAMPUSES[id].name);

test("a community college student is offered the colleges, and a university student the universities", async ({ page }) => {
  await page.goto(`${URL_}#after=transfer&stage=community_college&campus=ucla`);
  if (!(await page.locator("#narrow").evaluate((d: HTMLDetailsElement) => d.open))) await page.locator("#narrow > summary").click();
  const which = page.getByLabel("Which campus?");
  await expect(which.locator("option")).toHaveText(["Skip, or not here", ...namesFor("community_college")]);
  await expect(which).toHaveValue(""); // UCLA in an old address is no answer here
  await which.selectOption(CAMPUSES["green-river"].name);
  await expect(page.getByLabel("Which US state do you live in?")).toHaveValue("WA");
  await expectList(page, { after: "transfer", stage: "community_college", state: "WA", campus: "green-river" });
  await page.getByRole("group", { name: "Where are you now?" }).locator("label", { hasText: "US university" }).click();
  await expect(which.locator("option")).toHaveText(["Skip, or not here", ...namesFor("university")]);
  await expect(which).toHaveValue("");
  await expect(page.locator("#s-campus")).toBeHidden();
  await page.goBack();
  await expect(which).toHaveValue("green-river");
});

test("a campus: asked without a state, its own lines, and the way to all of them", async ({ page }) => {
  await page.goto(`${URL_}#after=money&stage=university&year=third&sponsor=self`);
  // On a phone the questions are folded into one line.
  if (!(await page.locator("#narrow").evaluate((d: HTMLDetailsElement) => d.open))) await page.locator("#narrow > summary").click();
  const which = page.getByLabel("Which campus?");
  const state = page.getByLabel("Which US state do you live in?");
  await expect(state).toHaveValue("");
  await expect(which.locator("option")).toHaveText(["Skip, or not here", ...namesFor("university")]);
  await expect(page.locator("#s-campus")).toBeHidden();
  await which.selectOption("Ohio State");
  // The campus settles the state, and with it the Malaysian office.
  await expect(state).toHaveValue("OH");
  await expect(page.locator('[data-office="office-washington"]')).toBeVisible();
  expect(new URL(page.url()).hash).toContain("campus=ohio-state");
  const own = page.locator("#s-campus");
  await expect(own.getByRole("heading", { level: 2 })).toHaveText("At Ohio State");
  await expectList(page, { after: "money", stage: "university", year: "third", sponsor: "self", state: "OH", campus: "ohio-state" });
  await expect(own.locator("#f-ohio-state-grant")).toBeVisible();
  const all = own.getByRole("link", { name: "All we found at Ohio State" });
  await expect(all).toHaveAttribute("href", /\/namsa-site\/resources\/campus\/ohio-state\/$/);
  await expect(all).toHaveAttribute("data-address", /\/resources\/campus\/ohio-state\/$/);
  // Another state: the campus is no longer an answer.
  await state.selectOption("MA");
  await expect(own).toBeHidden();
  await expect(which).toHaveValue("");
  expect(new URL(page.url()).hash).not.toContain("campus");
  await page.goBack();
  await expect(own).toBeVisible();
  await all.click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Ohio State, Columbus");
});

test("the calendar file holds the dates the list shows", async ({ page }) => {
  await page.goto(`${URL_}#after=closing`);
  const shown = await page.locator("#s-coming time").count();
  test.skip(shown === 0, "no date is coming up");
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Add the dates to my calendar" }).click()]);
  expect(download.suggestedFilename()).toBe("my-namsa-dates.ics");
  const text = readFileSync(await download.path(), "utf8");
  expect(text.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
  expect(text.match(/^BEGIN:VEVENT/gm)).toHaveLength(shown);
  expect(text).toContain("Read on ");
});

test("on paper: the answers in one line, the list, and links with their address", async ({ page }) => {
  await page.goto(URL_ + writeAnswers(AINA));
  await expect(page.locator("#s-any")).toBeVisible();
  await page.evaluate(() => { window.print = () => { document.body.dataset.printed = "yes"; }; });
  await page.getByRole("button", { name: "Print" }).click();
  await expect(page.locator("body")).toHaveAttribute("data-printed", "yes");
  await page.emulateMedia({ media: "print" });
  await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
  for (const gone of [".site-header", ".site-footer", ".rail", "#actions"]) await expect(page.locator(gone)).toBeHidden();
  await expect(page.locator("#print-answers")).toHaveText(answersInWords(AINA));
  await expect(page.locator("#print-answers")).toBeVisible();
  await expect(page.locator("#your-list details:not([open])")).toHaveCount(0);
  expect(await page.locator("#s-any h3 a").first().evaluate((a) => getComputedStyle(a, "::after").content)).toContain("https://");
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  await expect(page.locator("#your-list details[open]")).toHaveCount(0);
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });
  test("the page leads to the pages with the same facts", async ({ page }) => {
    await page.goto(URL_);
    const words = page.locator(".no-script p");
    await expect(words).toBeVisible();
    await expect(words).toHaveText("This list needs JavaScript. The same facts are on these pages:");
    await expect(page.locator(".no-script a")).toHaveCount(7);
    await expect(page.locator(".no-script a").first()).toHaveAttribute("href", /^\/namsa-site\/resources\//);
    await expect(page.locator("form#questions")).toBeHidden();
  });
});

test("the search finds the page, but not the facts on it", async ({ page }) => {
  await page.goto("/namsa-site/resources/search/?q=your+own+short+list");
  await expect(page.locator(`#search a[href^="${URL_}"]`).first()).toBeVisible();
  await page.goto("/namsa-site/resources/search/?q=zakat");
  await expect(page.locator('#search a[href^="/namsa-site/resources/sponsors/"]').first()).toBeVisible();
  await expect(page.locator(`#search a[href^="${URL_}"]`)).toHaveCount(0);
});

for (const width of [1440, 1280, 1024, 768, 375]) {
  test(`a full list fits and is accessible at ${width}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width, height: 900 });
    await page.goto(URL_);
    expect(await fits(page)).toBe(true);
    await tap(page, AINA);
    await page.locator("#your-list details").evaluateAll((all) => all.forEach((d) => ((d as HTMLDetailsElement).open = true)));
    expect(await fits(page)).toBe(true);
    const bad = (await new AxeBuilder({ page }).analyze()).violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(bad).toEqual([]);
  });
}
