// The worry pages: the schema, the shape every page must have, their order, and what our own words may never say.
import { readdirSync, readFileSync } from "node:fs";
import { parseFrontmatter } from "@astrojs/markdown-remark";
import { describe, expect, it } from "vitest";
import { buildList, questionsFor } from "../src/lib/counsellor";
import { feedFacts } from "../src/lib/list-calendar";
import { FACT_TOPICS, factSchema, pageSchema, WORRY_PARTS } from "../src/lib/schemas";
import { byPart, cutWorry, otherWorries, PART_LABELS, readWorry, toWorry, type Worry } from "../src/lib/worries";

const DIR = "src/content/pages/worries";
const files = readdirSync(DIR).map((file) => {
  const { frontmatter, content } = parseFrontmatter(readFileSync(`${DIR}/${file}`, "utf8"));
  return { file, content, data: pageSchema.parse(frontmatter) };
});

const page = {
  slug: "w",
  title: "Can I?",
  description: "D",
  lastVerified: "2026-12-25",
  reviewEveryDays: 60,
  sources: [],
  worry: { part: "school", say: ["drop a class"] },
};
const fact = {
  slug: "f",
  title: "F",
  org: "Org",
  topic: "worry",
  answer: "yes",
  who: "Everyone on F-1",
  for: { field: ["life"] },
  says: [{ quote: "Ask first.", lang: "en", url: "https://example.org/", source: "Org" }],
  dates: [{ label: "Closes", date: "2027-01-10", url: "https://example.org/" }],
  readOn: "2026-12-25",
  status: "published",
};
const sections: Record<string, string> = {
  "Right now": "1. **Stop.** Do\n   nothing.\n\n2. Write.",
  "This week": "- Rest.",
  "Whom to ask": "- The office.",
  "What the rule says": "<!-- facts: a -->",
  "What we don't know": "- Much.",
};
const body = (over: Record<string, string> = {}, lead = "Not alone.") =>
  `# Can I?\n\n${lead}\n\n${Object.entries({ ...sections, ...over }).map(([h, text]) => `## ${h}\n\n${text}\n`).join("\n")}`;

describe("the schema", () => {
  it("takes a worry with its part and words, not in danger unless it says so", () => {
    expect(pageSchema.parse(page).worry).toEqual({ part: "school", say: ["drop a class"], danger: false });
    for (const worry of [{ part: "love", say: ["x"] }, { part: "school", say: [] }, { part: "school" }, { part: "school", say: ["x"], extra: 1 }])
      expect(pageSchema.safeParse({ ...page, worry }).success).toBe(false);
    expect(pageSchema.safeParse({ ...page, worry: undefined }).success).toBe(true);
  });
  it('lets a fact be about a worry, and never "also" about one or about a wish', () => {
    expect(factSchema.parse(fact).topic).toBe("worry");
    expect(factSchema.safeParse({ ...fact, also: ["money"] }).success).toBe(false);
    expect(factSchema.safeParse({ ...fact, topic: "money", also: ["worry"] }).success).toBe(false);
  });
  it("keeps a worry's facts out of the counsellor and the feeds", () => {
    const facts = [factSchema.parse(fact)];
    for (const after of [...FACT_TOPICS, "closing" as const]) {
      const { coming, anyTime, notForYou } = buildList(facts, { after }, "2026-12-25");
      expect([...coming, ...anyTime, ...notForYou], after).toEqual([]);
      expect(questionsFor(facts, { after }), after).not.toContain("field");
    }
    expect(feedFacts(facts, new Set())).toEqual([]);
  });
});

describe("readWorry", () => {
  it("gives the lead and the five sections, without editor notes, on Windows line ends too", () => {
    const read = readWorry(body({ "This week": "- Rest.\n<!-- a note -->" }).replaceAll("\n", "\r\n"), "p.md");
    expect(read.lead).toBe("Not alone.");
    expect(read.sections).toEqual({ ...sections });
  });
  it("lets a plain paragraph follow the steps", () => {
    expect(() => readWorry(body({ "Right now": "1. a\n2. b\n\nIs the email real?\nAsk." }), "p.md")).not.toThrow();
  });
  it.each([
    ["no title", body().replace("# Can I?\n", ""), /title/],
    ["no lead", body({}, ""), /lead/],
    ["only a note as lead", body({}, "<!-- todo -->"), /lead/],
    ["an empty section", body({ "This week": "" }), /"This week" is empty/],
    ["a heading too many", body({ More: "x" }), /headings must be exactly/],
    ["a heading missing", body().replace("## This week", ""), /headings must be exactly/],
    ["headings out of order", body().replace("## This week", "## X").replace("## Whom to ask", "## This week").replace("## X", "## Whom to ask"), /headings must be exactly/],
    ["bullets for steps", body({ "Right now": "- Stop." }), /numbered list/],
    ["four steps", body({ "Right now": "1. a\n2. b\n3. c\n4. d" }), /one to three/],
    ["text before the steps", body({ "Right now": "First:\n\n1. a" }), /open with a numbered list/],
    ["a second list", body({ "Right now": "1. a\n\nThen:\n\n1. b" }), /only list/],
    ["no facts", body({ "What the rule says": "Ask." }), /at least one fact list/],
    ["facts elsewhere", body({ "This week": "<!-- facts: b -->" }), /only under/],
    ["facts in the lead", body({}, "Hi.\n\n<!-- facts: b -->"), /only under/],
  ])("stops on %s, with the page's name", (_, text, why) => {
    expect(() => readWorry(text, "p.md")).toThrow(why);
    expect(() => readWorry(text, "p.md")).toThrow(/^p\.md: /);
  });
});

describe("cutWorry", () => {
  it("cuts before and after whom to ask, and loses nothing", () => {
    const { upToWeek, whom, rules } = cutWorry(body().replaceAll("\n", "\r\n"));
    expect(whom).toBe("## Whom to ask\n\n- The office.\n\n");
    expect(rules).toMatch(/^## What the rule says\n[\s\S]+## What we don't know\n/);
    expect(upToWeek + whom + rules).toBe(body());
  });
});

describe("the order", () => {
  const w = (slug: string, part: Worry["part"], order = 1): Worry => ({ slug, title: slug, part, order, danger: false });
  const all = [w("h", "heart"), w("s2", "school", 2), w("m", "money"), w("s1", "school")];
  it("groups by part, in the parts' own order, without empty ones", () => {
    expect(byPart(all).map((g) => [g.label, g.worries.map((x) => x.slug)])).toEqual([["School", ["s1", "s2"]], ["Money", ["m"]], ["Family and friends", ["h"]]]);
    expect(Object.keys(PART_LABELS)).toEqual([...WORRY_PARTS]);
  });
  it("offers the same part, or everything else when the worry is alone in it", () => {
    expect(otherWorries(all, "s1").map((x) => x.slug)).toEqual(["s2"]);
    expect(otherWorries(all, "m").map((x) => x.slug)).toEqual(["s1", "s2", "h"]);
  });
  it("stops on a page without its worry", () => {
    expect(() => toWorry({ slug: "x", title: "X" })).toThrow(/^x: /);
  });
});

describe.each(files)("$file", ({ file, content, data }) => {
  it("has its worry, its own file name and the shape of a worry page", () => {
    expect(`${toWorry(data).slug}.md`).toBe(file);
    expect(() => readWorry(content, file)).not.toThrow();
  });
  it("promises nothing", () => {
    expect([data.title, data.description, content].join("\n")).not.toMatch(/you are eligible|you qualify|don['’]t worry|you['’]ll be fine|guaranteed/i);
  });
  it("sets 911, 988 and 211 in bold in the first steps, which is what makes them links", () => {
    const steps = readWorry(content, file).sections["Right now"].replace(/\*\*(911|988|211)[.,]?\*\*/g, "");
    expect(steps).not.toMatch(/\b(?:911|988|211)\b/);
  });
  it.runIf(["school", "status", "work"].includes(data.worry?.part ?? ""))("sends the student to the international office at once", () => {
    const { lead, sections } = readWorry(content, file);
    expect(`${lead}\n${sections["Right now"]}`).toMatch(/international\s+(?:student\s+)?office/i);
  });
});
