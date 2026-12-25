import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { byWhen, comingDates, factRead, factWhen, selectFacts, withApprovedDates } from "../src/lib/facts";
import { factSchema, type Fact, type Program } from "../src/lib/schemas";

const dir = "src/content/facts/";
const facts = readdirSync(dir).map((f) => factSchema.parse(JSON.parse(readFileSync(dir + f, "utf8"))));
const base = {
  slug: "x",
  title: "X",
  org: "Org",
  topic: "work",
  answer: "yes",
  who: "Anyone",
  says: [{ quote: "Malaysians may apply.", lang: "en", url: "https://example.org/", source: "Org" }],
  readOn: "2026-12-24",
  status: "published",
};
const fact = (more: Record<string, unknown> = {}): Fact => factSchema.parse({ ...base, ...more });
const date = (day: string, label = "Closes") => ({ label, date: day, url: "https://example.org/dates" });

describe("the facts on file", () => {
  it("each has a slug of its own, a reason, and a quote from an https page", () => {
    expect(new Set(facts.map((f) => f.slug)).size).toBe(facts.length);
    for (const f of facts) {
      expect(f.who.length, f.slug).toBeGreaterThan(5);
      for (const s of f.says) expect(s.url, f.slug).toMatch(/^https:\/\/[^/]+\.[^/]+/);
    }
  });

  it("never sends anyone to a site that turned into something else", () => {
    const all = JSON.stringify(facts);
    for (const bad of ["emwashingtondc.com", "axiatafoundation.com"]) expect(all).not.toContain(bad);
  });

  it("names a real program where it says so", () => {
    const programs = readdirSync("src/content/programs/").map((f) => f.replace(/\.json$/, ""));
    for (const f of facts) if (f.program) expect(programs, f.slug).toContain(f.program);
  });

  it("never tells students what they are, only what the page says", () => {
    for (const f of facts) {
      const ours = [f.title, f.who, f.gives, f.first, f.nextRound, ...f.needs, ...f.ask].join(" ");
      expect(ours, f.slug).not.toMatch(/you are eligible|you qualify|you will get|guaranteed/i);
    }
  });

  it("never shows a date's Malay sentence without its English", () => {
    const malay = /\b(?:permohonan|sehingga|hingga|mulai|sebelum|tarikh|tutup)\b/i;
    for (const f of facts) for (const d of f.dates) if (d.quote && malay.test(d.quote)) expect(f.says.some((s) => s.quote.includes(d.quote!) && s.english), f.slug).toBe(true);
  });

  it("gives every fact without a coming date something true to say", () => {
    for (const f of facts.filter((x) => x.answer !== "no" && x.topic !== "papers")) {
      const when = factWhen(f, "2028-01-01");
      expect(when.kind, f.slug).not.toBe("date");
      if (f.dates.length > 0) expect(when.kind === "date" ? "" : when.text, f.slug).not.toBe("");
    }
  });
});

describe("the schema", () => {
  it("refuses a quote that has swallowed a page", () => {
    const quote = (length: number) => ({ says: [{ quote: "a".repeat(length), lang: "en", url: "https://example.org/", source: "Org" }] });
    expect(() => fact(quote(700))).not.toThrow();
    expect(() => fact(quote(701))).toThrow(/not a page/);
  });
  it("wants a gloss for a Malay quote and refuses plain http", () => {
    expect(() => fact({ says: [{ quote: "Warganegara Malaysia", lang: "ms", url: "https://example.org/", source: "Org" }] })).toThrow(/gloss/);
    expect(() => fact({ says: [{ ...base.says[0], url: "http://example.org/" }] })).toThrow(/https/);
  });
  it("wants at least one quote, a real state and no unknown field", () => {
    expect(() => fact({ says: [] })).toThrow();
    expect(() => fact({ for: { state: ["XX"] } })).toThrow(/US state/);
    expect(() => fact({ visa: "F-1" })).toThrow();
  });
});

describe("when", () => {
  it("shows the soonest date still to come, on its own day too", () => {
    const f = fact({ dates: [date("2027-03-01", "Fall"), date("2027-01-15", "Priority")] });
    expect(factWhen(f, "2027-01-15")).toMatchObject({ kind: "date", date: "2027-01-15", label: "Priority" });
    expect(factWhen(f, "2027-01-16")).toMatchObject({ date: "2027-03-01" });
    expect(comingDates(f, "2027-03-02")).toEqual([]);
  });
  it("never shows a date that is over as coming", () => {
    expect(factWhen(fact({ dates: [date("2026-12-31")] }), "2027-01-01")).toEqual({ kind: "none", text: "Next round: not announced." });
    expect(factWhen(fact({ dates: [date("2026-12-31")], nextRound: "In June, yearly." }), "2027-01-01")).toEqual({ kind: "none", text: "In June, yearly." });
    expect(factWhen(fact({ dates: [date("2027-01-15")], rolling: true }), "2027-02-01")).toMatchObject({ kind: "rolling", text: expect.stringMatching(/while there are places/) });
  });
  it("sorts by date, then by rank", () => {
    const list = [fact({ slug: "a", rank: 2 }), fact({ slug: "b", dates: [date("2027-03-01")] }), fact({ slug: "c", rank: 1 }), fact({ slug: "d", dates: [date("2027-01-01")] })];
    expect(list.sort(byWhen("2026-12-24")).map((f) => f.slug)).toEqual(["d", "b", "c", "a"]);
  });
});

describe("what may show", () => {
  it("drops drafts and archived facts", () => {
    expect(selectFacts([fact(), fact({ status: "draft" }), fact({ status: "archived" })])).toHaveLength(1);
  });
  it("says when it was read, and after 120 days to check the page first", () => {
    expect(factRead(fact(), "2026-12-24")).toEqual({ text: "Read on 24 Dec 2026", stale: false });
    expect(factRead(fact(), "2027-04-23").stale).toBe(false);
    expect(factRead(fact(), "2027-04-24")).toEqual({ text: "Read on 24 Dec 2026: check the page first", stale: true });
  });
  it('says "checked" only with a volunteer\'s date', () => {
    expect(factRead(fact({ verifiedAt: "2027-01-05" }), "2027-01-06").text).toBe("Checked by a NAMSA volunteer on 5 Jan 2027");
    expect(factRead(fact({ verifiedAt: "2026-12-01" }), "2027-01-06").text).toBe("Read on 24 Dec 2026");
  });
  it("lets an approved program's dates win, and a draft's never", () => {
    const f = fact({ program: "p", dates: [date("2027-01-15")], nextRound: "Old words." });
    const p = { slug: "p", status: "published", officialUrl: "https://example.org/p", deadlines: [{ label: "Applications", date: "2027-01-22", rolling: false, rawText: "", quote: "By January 22." }] } as unknown as Program;
    expect(factWhen(withApprovedDates(f, [p]), "2027-01-01")).toMatchObject({ date: "2027-01-22" });
    expect(factWhen(withApprovedDates(f, [{ ...p, status: "draft" }]), "2027-01-01")).toMatchObject({ date: "2027-01-15" });
    expect(withApprovedDates(f, [{ ...p, deadlines: [] }])).toBe(f);
  });
});
