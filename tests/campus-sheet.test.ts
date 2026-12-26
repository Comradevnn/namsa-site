import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { Visit, Walk } from "../pipeline/finder/campus-crawl";
import { chooseSentences, SHEET_MAX, withoutMenus } from "../pipeline/finder/campus-choose";
import { measure, topicOfSlug } from "../pipeline/finder/campus-measure";
import { lastSheetPages, makeSheet, newsMarkdown, remakeSheet, sheetHtml, sheetMarkdown } from "../pipeline/finder/campus-sheet";
import { campusStore, pageFile, parsePageFile, type Saved } from "../pipeline/finder/campus-store";
import { TOPICS } from "../pipeline/finder/campus-topics";
import type { FinderPage } from "../pipeline/finder/types";
import { campus, saved, TODAY } from "./campus-world";

const CPT = "https://intl.example.edu/cpt";
const HALAL = "https://dining.example.edu/halal";
const FEE = "Students must pay a CPT fee of $100 at least 10 business days before the start date.";
const LIMIT = "CPT is only authorized for one semester at a time.";
const MEAL = "Halal meals are served at North Hall from 5 p.m. to 8 p.m. every day.";
const pages = (): FinderPage[] => [saved(CPT, "CPT", ["Curricular Practical Training", FEE, LIMIT, "We like our garden."]), saved(HALAL, "Halal food", [MEAL])];
const walked = (list: FinderPage[], visits: Visit[] = []): Walk => ({ pages: list, visits: [...list.map((p): Visit => ({ url: p.url, text: "", purpose: "again", outcome: "read" })), ...visits], seen: [], left: [], cut: false });
const make = (w: Walk, before: Saved = { pages: [] }, today = TODAY) => makeSheet(campus, { walk: w, today, minutes: 1, requests: 9 }, before);
const first = (): Saved => make(walked(pages()));
const texts = (s: Saved) => Object.values(s.sheet!.topics).flatMap((l) => l.flatMap((p) => p.sentences.map((x) => x.text)));

describe("the sentences", () => {
  it("stand word for word on the page, once, and leave out what says nothing", () => {
    const { sheet } = first();
    const all = texts({ sheet, pages: [] });
    expect(all).toEqual(expect.arrayContaining([FEE, LIMIT, MEAL]));
    expect(all).not.toContain("We like our garden.");
    expect(new Set(all).size).toBe(all.length);
    const whole = pages().flatMap((p) => p.lines).join("\n");
    for (const t of all) expect(whole).toContain(t);
  });
  it("never fill more than the sheet holds", () => {
    const many = Array.from({ length: 60 }, (_, n) => saved(`https://intl.example.edu/${TOPICS[n % 15]}-${n}`, `${TOPICS[n % 15]} insurance winter break`, Array.from({ length: 40 }, (_, i) => `Students must pay $${n}${i} for insurance, tax, CPT or OPT within ${i} days of page ${n}.`)));
    const count = Object.values(chooseSentences(many, TODAY)).flatMap((l) => l.flatMap((p) => p.sentences)).length;
    expect(count).toBeGreaterThan(200);
    expect(count).toBeLessThanOrEqual(SHEET_MAX);
  });
  it("stand for a page about a topic even when none of them names it", () => {
    const lines = ["Questions about the menus?", "Tell the cook what you need, and the kitchen changes the dish.", "Read more"];
    const { halal } = chooseSentences([saved("https://dining.example.edu/halal-options", "Halal options", lines)], TODAY);
    expect(halal.flatMap((p) => p.sentences.map((x) => x.text))).toEqual([lines[1]]);
  });
  it("show the line a bare item needs", () => {
    const topics = chooseSentences([saved(CPT, "CPT", ["To request CPT you must have:", "An offer letter from the employer", "A form signed within 30 days"])], TODAY);
    expect(topics.cpt[0]!.sentences).toContainEqual({ text: "A form signed within 30 days", context: "To request CPT you must have:" });
  });
  it("are never a menu or a footer, but a long rule on every page stays", () => {
    const rule = "All international students must report a new address to the office within 10 days of moving to it, every time.";
    const list = Array.from({ length: 5 }, (_, i) => saved(`https://intl.example.edu/cpt-${i}`, `CPT ${i}`, ["Submit a CPT question within 5 days", rule, `CPT part ${i} must be done by May ${i + 1}, 2027.`]));
    expect(withoutMenus(list)[0]!.lines).toEqual([rule, "CPT part 0 must be done by May 1, 2027."]);
    expect(withoutMenus(list.slice(0, 3))[0]!.lines).toHaveLength(3);
    expect(JSON.stringify(chooseSentences(list, TODAY))).not.toContain("Submit a CPT question");
  });
});

describe("the page", () => {
  const nasty = `Students must pay $5 for CPT <script>alert("x")</script> & 'more' before May 1, 2027.`;
  const { sheet } = make(walked([saved(CPT, "<img src=x onerror=alert(1)>", [nasty])], [{ url: "https://x.example.edu/a", text: "<b>Tax</b>", purpose: "tax", outcome: "blocked" }]));
  it("escapes everything from the web and runs no script", () => {
    const html = sheetHtml(sheet!);
    expect(html).not.toMatch(/<script|<img|<b>/);
    expect(html).toContain("&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &#39;more&#39;");
    expect(html).toContain("default-src 'none'");
    expect(html).toContain('name="viewport"');
  });
  it("lists refusals and empty topics", () => {
    expect(sheetMarkdown(sheet!)).toMatch(/## Refused us, open by hand\n\n- `https:\/\/x\.example\.edu\/a`.*turned our reader away\. Tax help/);
    expect(sheet!.nothing).toContain("halal");
    expect(sheet!.nothing).not.toContain("cpt");
  });
  it("claims nothing in its own words", () => {
    const own = make(walked([saved(CPT, "T", ["$5 on May 1, 2027 for CPT within 3 days, 2 hours."])])).sheet;
    for (const out of [sheetHtml(own), sheetMarkdown(own)]) expect(out).not.toMatch(/you may|you can|eligible|you qualify/i);
  });
});

describe("a second run", () => {
  const second = (list: FinderPage[], visits: Visit[] = []) => make(walked(list, visits), first(), "2027-03-01").sheet;
  it("reads the last sheet's pages first", () => expect(lastSheetPages(first()).map((p) => p.url)).toEqual([CPT, HALAL]));
  it("says nothing new for the same pages", () => {
    const sheet = second(pages());
    expect(sheet.news).toMatchObject({ added: [], changed: [], gone: [], notRead: [] });
    expect(newsMarkdown(sheet)).toContain("Nothing new since 1 Feb 2027.");
  });
  it("tells a new sentence, a new page and a changed number", () => {
    const [cpt, halal] = pages();
    const more = "Students must finish the CPT workshop at least 5 days before they apply.";
    const list = [{ ...cpt!, lines: [cpt!.lines[0]!, FEE.replace("$100", "$150"), LIMIT, more] }, halal!, saved("https://intl.example.edu/tax", "Tax help", ["Nonresident students must file Form 8843 by April 15, 2027."])];
    const { news } = second(list);
    expect(news!.changed).toEqual([{ url: CPT, was: FEE, now: FEE.replace("$100", "$150") }]);
    expect(news!.added.map((n) => [n.text, n.newPage])).toEqual([[more, false], ["Nonresident students must file Form 8843 by April 15, 2027.", true]]);
    expect(news!.gone).toEqual([]);
  });
  it("doesn't call a page new that was there before and is only read now", () => {
    const url = "https://intl.example.edu/tax";
    const before = { ...first(), log: { visits: [], seen: [url] } };
    const { sheet } = make(walked([...pages(), saved(url, "Tax help", ["Nonresident students must file Form 8843 by April 15, 2027."])]), before, "2027-03-01");
    expect(sheet.news).toMatchObject({ added: [], firstRead: [{ url, sentences: 1 }] });
    expect(newsMarkdown(sheet)).toContain("Nothing new since");
    expect(sheetMarkdown(sheet)).toContain("Form 8843");
  });
  it("tells what is gone: the sentence, or the page", () => {
    const [cpt] = pages();
    const { news } = second([{ ...cpt!, lines: [cpt!.lines[0]!, FEE] }], [{ url: HALAL, text: "", purpose: "again", outcome: "gone" }]);
    expect(news!.gone).toEqual([{ url: CPT, text: LIMIT, why: "no longer on the page" }, { url: HALAL, text: MEAL, why: "page not found" }]);
  });
  it.each(["blocked", "silent", "slow"] as const)("keeps the sentences of a page that was %s, with their day", (outcome) => {
    const sheet = second([pages()[0]!], [{ url: HALAL, text: "", purpose: "again", outcome }]);
    expect(sheet.news).toMatchObject({ gone: [], notRead: [HALAL] });
    expect(sheet.topics.halal[0]).toMatchObject({ readOn: TODAY, notRead: true, sentences: [{ text: MEAL }] });
    expect(sheetHtml(sheet)).toContain("not read this time");
  });
});

describe("what is kept on this computer", () => {
  const dir = mkdtempSync(join(tmpdir(), "campus-test-"));
  afterEach(() => rmSync(dir, { recursive: true, force: true }));
  it("comes back as it was, and makes the same sheet again without the web", () => {
    const store = campusStore("example", dir);
    const { sheet, pages: list } = make(walked(pages()));
    store.savePages(list, { visits: [], seen: [] });
    store.saveSheet(sheet, { "sheet.md": "", "sheet.html": "", "news.md": "" });
    const back = store.load();
    expect(back.pages).toEqual(expect.arrayContaining(list));
    expect(remakeSheet(campus, back)!.topics).toEqual(sheet.topics);
    store.savePages(list.slice(0, 1), { visits: [], seen: [] });
    expect(store.load().pages).toHaveLength(1);
  });
  it("has the shape the quote check reads", () => {
    const p = { ...saved(CPT, "A\nB", ["one", "two"]), finalUrl: `${CPT}/` };
    expect(pageFile(p)).toBe(`URL: ${CPT}\nFINAL: ${CPT}/\nREAD: ${TODAY}\nTITLE: A B\n\none\ntwo\n`);
    expect(parsePageFile(pageFile(p))).toEqual({ ...p, title: "A B" });
  });
});

describe("the measure", () => {
  it("knows a card's topic from its slug", () => {
    const of = (rest: string) => topicOfSlug(`example-${rest}`, "example");
    expect(["a-level", "asia-grant", "fellowship", "tuition-help", "grant", "visa-fund", "tax-codes", "malaysian-group", "cafe"].map(of)).toEqual(["a-level", "study-money", "study-money", "aid", "aid", "emergency", "tax", "group", "other"]);
  });
  it("counts cards, quotes and pages, and says why a quote is missing", () => {
    const { sheet, pages: list } = make(walked(pages()));
    const log = { visits: [{ url: "https://intl.example.edu/no", text: "", purpose: "opt", outcome: "blocked" } as Visit], seen: ["https://intl.example.edu/seen"] };
    const says = (quote: string, url = CPT) => ({ quote, url });
    const r = measure(
      [
        { slug: "example-cpt", says: [says(`${LIMIT} And more.`), says("We like our garden."), says("Gone since then, this whole sentence.")] },
        { slug: "example-halal", says: [says("Halal meals", CPT), says("Halal meals", HALAL)] },
        { slug: "example-opt", says: [says("x".repeat(40), "https://intl.example.edu/no"), says("y".repeat(40), "https://intl.example.edu/seen"), says("z".repeat(40), "https://intl.example.edu/never")] },
      ],
      "example", sheet, log, list,
    );
    expect(r.cards.map((c) => [c.topic, c.right, c.quotes])).toEqual([["cpt", 1, 3], ["halal", 1, 2], ["opt", 0, 3]]);
    expect(r.cards.flatMap((c) => c.misses.map((m) => m.why))).toEqual(["page read but sentence not chosen", "sentence not on the page any more", "sentence not on the page any more", "refused or no answer", "page seen but not opened", "page never seen"]);
    expect([r.keyPages, r.pagesRead]).toEqual([5, 2]);
  });
});
