// The fact lists inside page bodies: the split, the rendered page, the list itself, and "Closing next".
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import FactList from "../src/components/FactList.astro";
import { CAMPUS_IDS } from "../src/lib/campuses";
import { closingNext } from "../src/lib/closing-next";
import { factHomes, factsOn, splitFacts } from "../src/lib/fact-sections";
import { renderBody, renderMarkdown } from "../src/lib/markdown-sections";
import { selectPublished } from "../src/lib/program-directory";
import { loadFixturePrograms } from "../src/lib/program-fixtures";
import { factSchema, type Fact, type Program } from "../src/lib/schemas";

const TODAY = "2026-12-24";
const known = new Set(["a", "b", "c"]);
const base = {
  slug: "a",
  title: "Fact A",
  org: "Org",
  topic: "summer",
  answer: "yes",
  who: "Second years",
  says: [{ quote: "Anyone may apply.", lang: "en", url: "https://example.org/a", source: "Example" }],
  readOn: TODAY,
  status: "published",
};
const fact = (more: Record<string, unknown> = {}): Fact => factSchema.parse({ ...base, ...more });
const date = (day: string, label = "Closes") => ({ label, date: day, url: "https://example.org/dates" });
const list = async (facts: Fact[], today = TODAY, asWritten = false) => {
  const html = await (await AstroContainer.create()).renderToString(FactList, { props: { facts, today, asWritten } });
  return html.replace(/ data-astro-cid-\w+/g, "").replace(/<!--.*?-->/g, "").replace(/\s+/g, " ");
};

describe("splitFacts", () => {
  it("cuts the body at each list and keeps the order", () => {
    expect(splitFacts("# T\r\n\r\nHi.\r\n\r\n<!-- facts: b, a -->\r\n\r\n## Next\r\n<!--facts:c-->", "p.md", known)).toEqual([
      { kind: "markdown", markdown: "# T\n\nHi." },
      { kind: "facts", slugs: ["b", "a"] },
      { kind: "markdown", markdown: "## Next" },
      { kind: "facts", slugs: ["c"] },
    ]);
  });
  it("leaves other comments alone", () => {
    expect(splitFacts("Hi.\n<!-- a note -->", "p.md", known)).toEqual([{ kind: "markdown", markdown: "Hi.\n<!-- a note -->" }]);
  });
  it("stops with the page's name on a slug that may not show, or shows twice", () => {
    expect(() => splitFacts("<!-- facts: a, draft -->", "p.md", known)).toThrow(/p\.md.*"draft" is not a published fact/);
    expect(() => splitFacts("<!-- facts: a -->\n\n<!-- facts: b, a -->", "p.md", known)).toThrow(/p\.md.*"a".*twice/);
    expect(() => splitFacts("<!-- facts: a, -->", "p.md", known)).toThrow(/p\.md/);
  });
  it("stops on a list it would otherwise lose", () => {
    expect(() => splitFacts("Text <!-- facts: a -->", "p.md", known)).toThrow(/p\.md.*line of its own/);
    expect(() => splitFacts("<!-- facts:\na -->", "p.md", known)).toThrow(/line of its own/);
  });
});

describe("the rule on a card", () => {
  const worries = readdirSync("src/content/pages/worries").map((file) => readFileSync(`src/content/pages/worries/${file}`, "utf8"));
  const named = [...new Set(worries.flatMap((body) => [...body.matchAll(/<!-- facts: (.*?) -->/g)].flatMap((m) => m[1]!.split(",").map((s) => s.trim()))))];
  it("stands on every fact of a worry page, and the line under it says something else", () => {
    expect(named.length).toBeGreaterThan(50);
    for (const slug of named) {
      const f = factSchema.parse(JSON.parse(readFileSync(`src/content/facts/${slug}.json`, "utf8")));
      expect(f.rule, slug).toMatch(/[.]$/);
      expect(f.gives, slug).not.toBe(f.rule);
    }
  });
  it("is read without opening anything, and the page's own words stay folded", async () => {
    const html = await list([fact({ rule: "Ask before you leave." })]);
    expect(html.indexOf("Ask before you leave.")).toBeGreaterThan(-1);
    expect(html.indexOf("Ask before you leave.")).toBeLessThan(html.indexOf("<details"));
    expect(html.indexOf("Anyone may apply.")).toBeGreaterThan(html.indexOf("<details"));
    expect(await list([fact()])).not.toContain('class="rule"');
  });
});

describe("factHomes", () => {
  it("keeps a topic page as a fact's home, and takes the first worry page for the others", () => {
    const homes = factHomes([
      { file: "worries/b.md", route: "/b/", facts: ["shared", "both"] },
      { file: "worries/a.md", route: "/a/", facts: ["both"] },
      { file: "topics/z.md", route: "/z/", facts: ["shared"] },
    ]);
    expect(Object.fromEntries(homes)).toEqual({ shared: "/z/", both: "/a/" });
  });
});

describe("renderBody", () => {
  it("keeps headings, base links and tables around a list, and drops editor notes", async () => {
    const { parts, headings } = await renderBody("# T\n\n[x](/resources/)\n\n## One\n\n<!-- facts: a -->\n\n## Two\n\n<!-- note -->\n\n| | A | B |\n|---|---|---|\n| Phone | +1 202 572 9700 | x |", "p.md", [fact()], "/base/");
    expect(parts.map((p) => p.kind)).toEqual(["html", "facts", "html"]);
    expect(headings.map((h) => [h.depth, h.slug])).toEqual([[1, "t"], [2, "one"], [2, "two"]]);
    const html = JSON.stringify(parts).replaceAll('\\"', '"');
    expect(html).toContain('href="/base/resources/"');
    expect(html).toContain('<h2 id="two">');
    expect(html).toContain('<a href="tel:+12025729700"><span class="keep">+1 202 572 9700</span></a>');
    expect(html).not.toContain("note");
  });
  it("refuses two headings with one id", async () => {
    await expect(renderBody("## One\n\n<!-- facts: a -->\n\n## One", "p.md", [fact()])).rejects.toThrow(/p\.md.*"one"/);
  });
  it("leaves phone numbers in plain text alone", async () => {
    expect(await renderMarkdown("Call +1 202 572 9700.")).not.toContain("tel:");
  });
  it("links them in a list, with the country in front, and 911, 988 and 211 in bold", async () => {
    const html = (await renderMarkdown("1. **911**, or text **988.** Not 911.\n2. Call 1-866-487-9243 or **800-656-4673.**\n- The Embassy, +1 202 375 4396. The ministry: +603 8000 8000.")).replace(/<\/?span[^>]*>/g, "");
    for (const [href, text] of [["911", "911"], ["988", "988"], ["+18664879243", "1-866-487-9243"], ["+18006564673", "800-656-4673"], ["+12023754396", "+1 202 375 4396"], ["+60380008000", "+603 8000 8000"]])
      expect(html).toContain(`<a href="tel:${href}">${text}</a>`);
    expect(html).toContain("Not 911.");
    expect(html.match(/tel:/g)).toHaveLength(6);
  });
  it("leaves dates, amounts and longer numbers alone", async () => {
    expect(await renderMarkdown("- 2026-12-25, I-94, 1-800-985-30599, 123-456-7890-1, US$800")).not.toContain("tel:");
  });
});

describe("the pages", () => {
  const read = (dir: string) => readdirSync(dir).map((f) => [f, readFileSync(`${dir}/${f}`, "utf8")] as const);
  const published = new Set(
    read("src/content/facts").map(([, t]) => JSON.parse(t) as Fact).filter((f) => f.status === "published").map((f) => f.slug),
  );
  /** Shown as rows of a table: the three offices, the Malaysian colleges, and the SPM rules of US universities. */
  const IN_TABLES = [
    ...["office-washington", "office-new-york", "office-los-angeles"],
    ...["taylors-adtp", "sunway-adtp", "inti-american-program", "mckl-adtp", "ucsi-adtp"],
    "spm-to-us",
  ];
  const shownIn = (...dirs: string[]) => dirs.flatMap((d) => read(`src/content/pages/${d}`)).flatMap(([f, text]) => factsOn(splitFacts(text, f, published)));
  const onTopics = [...shownIn("pathways", "topics"), ...IN_TABLES];
  it("show every published fact, as a fact or in a table", () => {
    expect([...new Set([...onTopics, ...shownIn("worries")])].sort()).toEqual([...published].sort());
  });
  it("show no fact on two topic or pathway pages, and a worry's facts on none", () => {
    expect(new Set(onTopics).size).toBe(onTopics.length);
    const worries = read("src/content/facts").map(([, t]) => JSON.parse(t) as Fact).filter((f) => f.topic === "worry").map((f) => f.slug);
    expect(onTopics.filter((slug) => worries.includes(slug))).toEqual([]);
  });
  it("give every campus we have read its own section, with its own facts and no others", () => {
    const facts = read("src/content/facts").map(([, t]) => JSON.parse(t) as Fact);
    const [, ...sections] = readFileSync("src/content/pages/topics/campus.md", "utf8").split(/^## /m);
    expect(sections.map((s) => /\{#([\w-]+)\}/.exec(s)?.[1])).toEqual([...CAMPUS_IDS]);
    for (const section of sections) {
      const id = /\{#([\w-]+)\}/.exec(section)![1];
      const own = facts.filter((f) => f.campus === id).map((f) => f.slug);
      expect(own.length, id).toBeGreaterThan(3);
      expect(own.length, id).toBeLessThanOrEqual(10); // only what is different there
      expect(factsOn(splitFacts(section, "campus.md", published)).sort(), id).toEqual(own.sort());
    }
    // What is said of one campus stands under its name and nowhere else.
    const campus = new Set(facts.filter((f) => f.campus).map((f) => f.slug));
    const others = ["pathways", "topics", "worries"].flatMap((d) => read(`src/content/pages/${d}`)).filter(([f]) => f !== "campus.md");
    expect(others.flatMap(([f, text]) => factsOn(splitFacts(text, f, published))).filter((slug) => campus.has(slug))).toEqual([]);
  });
});

describe("FactList", () => {
  it("puts the soonest date first and says what has none", async () => {
    const html = await list([
      fact({ slug: "none", title: "None", nextRound: "In June, yearly." }),
      fact({ slug: "any", title: "Any", rolling: true, rank: 1 }),
      fact({ slug: "late", title: "Late", dates: [date("2027-03-01", "Fall"), date("2027-11-01", "Spring")] }),
      fact({ slug: "soon", title: "Soon", dates: [date("2027-01-15")], rolling: true }),
    ]);
    const order = ['id="f-soon"', 'id="f-late"', 'id="f-any"', 'id="f-none"'].map((s) => html.indexOf(s));
    expect(order.every((n) => n >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(html).toContain('data-rel="2027-01-15">in 22 days<');
    expect(html).toContain("for as long as there are places");
    expect(html).toMatch(/Then:<\/span> <time.*1 Nov 2027<\/time> Spring/);
    expect(html).toContain("Any time");
    expect(html).toContain("No date yet");
    expect(html).toContain("In June, yearly.");
  });
  it("keeps the page's own order when the page asks for it", async () => {
    const facts = [fact({ slug: "z", title: "Z last by name" }), fact({ slug: "a", title: "A dated", dates: [date("2027-01-15")] })];
    expect((await list(facts, TODAY, true)).match(/id="f-\w+"/g)).toEqual(['id="f-z"', 'id="f-a"']);
    expect((await list(facts)).match(/id="f-\w+"/g)).toEqual(['id="f-a"', 'id="f-z"']);
  });
  it("has no date column when nothing is dated, or every date is over", async () => {
    const html = await list([fact({ dates: [date("2026-12-01")] })]);
    expect(html).not.toContain('class="when"');
    expect(html).toContain("Next round: not announced.");
  });
  it("shows the quotes as stored, a Malay one with our English, each with its page", async () => {
    const html = await list([
      fact({
        says: [base.says[0], { quote: "Warganegara Malaysia", lang: "ms", english: "Malaysian citizens", url: "https://example.org/ms", source: "Borang" }],
        dates: [{ ...date("2027-01-15"), quote: "Apply by January 15." }],
      }),
    ]);
    expect(html).toContain('href="https://example.org/a" rel="noopener"');
    expect(html).toContain("“Anyone may apply.”");
    expect(html).toMatch(/<p lang="ms">“Warganegara Malaysia”<\/p>.*In English: Malaysian citizens.*\(our words\).*href="https:\/\/example.org\/ms"/);
    expect(html).toMatch(/“Apply by January 15\.”.*href="https:\/\/example.org\/dates"/);
  });
  it("marks ask and no in words, and yes not at all", async () => {
    expect(await list([fact({ answer: "ask" })])).toContain("Ask first");
    expect(await list([fact({ answer: "no" })])).toContain("Not for us");
    expect(await list([fact()])).not.toMatch(/Ask first|Not for us/);
  });
  it("warns with a sign and words once the reading is old", async () => {
    expect(await list([fact()], "2027-06-01")).toMatch(/class="read stale"> ?<svg.*check the page first/);
  });
  it("makes a phone number in a fact one you can tap", async () => {
    const html = await list([fact({ gives: "Call 1-866-487-9243 today", first: "Or the Embassy: +1 202 375 4396." })]);
    expect(html).toContain('Call <a href="tel:+18664879243"><span class="keep">1-866-487-9243</span></a> today');
    expect(html).toContain('<a href="tel:+12023754396">');
  });
  it("prints text from the research as text", async () => {
    const html = await list([fact({ who: "<b>x</b>", says: [{ ...base.says[0], quote: "<script>1</script>" }] })]);
    expect(html).not.toMatch(/<b>|<script>/);
  });
});

describe("closingNext", () => {
  const program = loadFixturePrograms().find((p) => p.slug === "example-research-internship")!;
  const make = (slug: string, over: Partial<Program> = {}) => ({
    ...program,
    slug,
    name: slug,
    approvedEvidenceHash: "h",
    deadlines: [{ label: "Closes", date: "2027-01-10", rolling: false, rawText: "", quote: "" }],
    ...over,
  });
  const pages = new Map(["a", "b", "tax", "no"].map((s) => [s, "/resources/sponsors/"]));
  it("counts a fact and its program once, soonest first", () => {
    const facts = [fact({ dates: [date("2027-02-01")], gives: "Money" }), fact({ slug: "b", title: "B", program: "p", dates: [date("2027-01-10"), date("2027-05-01")] })];
    expect(closingNext(facts, selectPublished([make("p"), make("q")], {}), pages, TODAY).map((i) => [i.title, i.date, i.route])).toEqual([
      ["B", "2027-01-10", "/resources/sponsors/#f-b"],
      ["q", "2027-01-10", "/resources/programs/?p=q#p-q"],
      ["Fact A", "2027-02-01", "/resources/sponsors/#f-a"],
    ]);
  });
  it("leaves out what only someone still in Malaysia can use", () => {
    const soon = { dates: [date("2027-01-10")] };
    const facts = [fact({ for: { stage: ["malaysia"] }, ...soon }), fact({ slug: "b", title: "B", for: { stage: ["malaysia", "university"] }, ...soon })];
    expect(closingNext(facts, [], pages, TODAY).map((i) => i.title)).toEqual(["B"]);
  });
  it("leaves out what isn't for us, tax forms, facts without a page, and dates that are over", () => {
    const soon = { dates: [date("2027-01-10")] };
    const facts = [fact({ slug: "no", answer: "no", ...soon }), fact({ slug: "tax", topic: "papers", ...soon }), fact({ slug: "nowhere", ...soon }), fact({ slug: "b", topic: "worry", ...soon }), fact({ dates: [date("2026-12-23")] })];
    const restricted = make("r", { f1: { label: "restricted", quote: "US citizens only.", sourceUrl: "https://example.org/" } });
    expect(closingNext(facts, selectPublished([restricted, make("draft", { status: "draft" })], {}), pages, TODAY)).toEqual([]);
  });
  it("stops at six", () => {
    const facts = Array.from({ length: 8 }, (_, i) => fact({ slug: `s${i}`, dates: [date("2027-01-10")] }));
    expect(closingNext(facts, [], new Map(facts.map((f) => [f.slug, "/resources/x/"])), TODAY)).toHaveLength(6);
  });
});
