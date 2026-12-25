// The fact lists inside page bodies: the split, the rendered page, the list itself, and "Closing next".
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import FactList from "../src/components/FactList.astro";
import { closingNext } from "../src/lib/closing-next";
import { factsOn, splitFacts } from "../src/lib/fact-sections";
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
const list = async (facts: Fact[], today = TODAY) => {
  const html = await (await AstroContainer.create()).renderToString(FactList, { props: { facts, today } });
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
  it("show every published fact once, as a fact or in a table", () => {
    const shown = ["src/content/pages/pathways", "src/content/pages/topics"].flatMap(read).flatMap(([f, text]) => factsOn(splitFacts(text, f, published)));
    expect([...shown, ...IN_TABLES].sort()).toEqual([...published].sort());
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
    const facts = [fact({ slug: "no", answer: "no", ...soon }), fact({ slug: "tax", topic: "papers", ...soon }), fact({ slug: "nowhere", ...soon }), fact({ dates: [date("2026-12-23")] })];
    const restricted = make("r", { f1: { label: "restricted", quote: "US citizens only.", sourceUrl: "https://example.org/" } });
    expect(closingNext(facts, selectPublished([restricted, make("draft", { status: "draft" })], {}), pages, TODAY)).toEqual([]);
  });
  it("stops at six", () => {
    const facts = Array.from({ length: 8 }, (_, i) => fact({ slug: `s${i}`, dates: [date("2027-01-10")] }));
    expect(closingNext(facts, [], new Map(facts.map((f) => [f.slug, "/resources/x/"])), TODAY)).toHaveLength(6);
  });
});
