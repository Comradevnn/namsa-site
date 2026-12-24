// The pathway pages, the programs that belong to them, and the old addresses that must keep working.
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { MOVED_PATHWAYS, pathwayRedirects } from "../src/lib/moved-pathways";
import { PILLARS, programSchema } from "../src/lib/schemas";

const PAGES = "src/content/pages/pathways";
const PROGRAMS = "src/content/programs";
const field = (text: string, name: string) => new RegExp(`^${name}: *"?([^"\\r\\n]+)"?`, "m").exec(text)?.[1];
const pages = readdirSync(PAGES).map((f) => {
  const text = readFileSync(`${PAGES}/${f}`, "utf8");
  return { slug: field(text, "slug")!, pillar: field(text, "pillar")! };
});
const slugs = pages.map((p) => p.slug);

describe("pathways", () => {
  it("has one page for each pillar", () => {
    expect(pages.map((p) => p.pillar).sort()).toEqual([...PILLARS].sort());
  });
  it("has a page for the pillar of every program", () => {
    const files = readdirSync(PROGRAMS).filter((f) => f.endsWith(".json"));
    expect(files.length).toBeGreaterThan(1);
    for (const f of files) {
      const program = programSchema.parse(JSON.parse(readFileSync(`${PROGRAMS}/${f}`, "utf8")));
      expect(pages.map((p) => p.pillar), f).toContain(program.pillar);
    }
  });
});

describe("old pathway addresses", () => {
  it("cover exactly the six old pages and lead only to pages that exist", () => {
    expect(Object.keys(MOVED_PATHWAYS).sort()).toEqual([
      "cc-adtp-transfer",
      "exchange-programs",
      "study-abroad",
      "summer-programs",
      "undergraduate-research",
      "university-transfer",
    ]);
    for (const [from, to] of Object.entries(MOVED_PATHWAYS)) {
      expect(slugs).toContain(to);
      expect(slugs).not.toContain(from);
    }
  });
  it("carry the base path once, with and without one", () => {
    const old = "/resources/pathways/study-abroad/";
    expect(pathwayRedirects("/")[old]).toBe("/resources/pathways/term-abroad/");
    expect(pathwayRedirects("/namsa-site/")[old]).toBe("/namsa-site/resources/pathways/term-abroad/");
  });
  it("send the old calendar feeds to the new ones for good on Vercel", () => {
    const { redirects } = JSON.parse(readFileSync("vercel.json", "utf8")) as { redirects: unknown };
    expect(redirects).toEqual(
      Object.entries(MOVED_PATHWAYS).map(([from, to]) => ({
        source: `/resources/calendar/${from}.ics`,
        destination: `/resources/calendar/${to}.ics`,
        statusCode: 301,
      })),
    );
  });
});
