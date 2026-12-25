import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { linkCategorySchema, policySchema, programSchema, sourceSchema } from "../src/lib/schemas";
import { isApproved, mapLinks, mapPolicy, mapProgram, mapSources, replacedLinkUrls, serialize, type SeedProgram } from "../scripts/seed";

const seed: SeedProgram = {
  slug: "gilman",
  name: "Gilman Scholarship",
  org: "US Department of State",
  pillar: "term_abroad",
  kind: "scholarship",
  officialUrl: "https://www.gilmanscholarship.org/",
  findHint: "gilman",
  ccFriendly: true,
  expectedF1: "restricted",
  researchNotes: "Only U.S. citizens are eligible.",
  researchQuote: "only U.S. citizens or U.S. nationals are eligible to apply",
  tags: ["paid"],
};

describe("mapProgram", () => {
  it("makes a draft that validates", () => {
    const m = mapProgram(seed);
    expect(m.outcome).toBe("ok");
    if (m.outcome !== "ok") return;
    expect(m.program.status).toBe("draft");
    expect(programSchema.safeParse(m.program).success).toBe(true);
  });
  it("leaves out a null officialUrl", () => {
    const m = mapProgram({ ...seed, officialUrl: null });
    expect(m).toMatchObject({ outcome: "left_out", slug: "gilman" });
  });
  it("never puts research text in a rendered quote field", () => {
    const m = mapProgram(seed);
    if (m.outcome !== "ok") throw new Error("expected ok");
    const p = m.program as Record<string, unknown>;
    expect(p.f1).toEqual({ label: "unclear" });
    expect(p.cost).toBeUndefined();
    expect(p.stipend).toBeUndefined();
    expect(p.applicationStatusQuote).toBeUndefined();
    expect(p.deadlines).toEqual([]);
    const { seedMeta, ...rendered } = p;
    expect(JSON.stringify(rendered)).not.toContain("U.S. citizens");
    expect(seedMeta).toMatchObject({ expectedF1: "restricted", researchQuote: seed.researchQuote });
  });
  it("reports an unsafe slug as invalid", () => {
    expect(mapProgram({ ...seed, slug: "../x" }).outcome).toBe("invalid");
  });
});

describe("isApproved", () => {
  it("keeps anything a volunteer approved", () => {
    expect(isApproved({ status: "published" })).toBe(true);
    expect(isApproved({ status: "draft", verifiedAt: "2026-12-01" })).toBe(true);
    expect(isApproved({ status: "draft", approvedEvidenceHash: "abc" })).toBe(true);
    expect(isApproved({ published: true })).toBe(true);
    expect(isApproved({ published: false, verifiedAt: "2026-12-01" })).toBe(true);
    expect(isApproved({ status: "draft" })).toBe(false);
    expect(isApproved({ published: false })).toBe(false);
  });
});

describe("mapPolicy, mapLinks, mapSources", () => {
  const item = {
    slug: "x-rule",
    title: "X",
    status: "proposed",
    summary: "s",
    whoItAffects: "F-1 students",
    whatToDo: "Talk to your DSO.",
    timeline: [{ date: "2026-01-02", event: "e", sourceUrl: null }],
    officialSources: [],
    trackers: [],
    needsVerification: true,
    verificationNotes: "n",
  };
  it("forces published false", () => {
    const m = mapPolicy({ ...item, published: true });
    if (m.outcome !== "ok") throw new Error("expected ok");
    expect(m.item.published).toBe(false);
    expect(policySchema.safeParse(m.item).success).toBe(true);
    expect(m.item.needsVerification).toBe(true);
    expect(m.item.verificationNotes).toBe("n");
  });
  it("drops verify flags from links and sources", () => {
    const l = mapLinks([{ id: "a", title: "A", links: [{ label: "L", url: "https://a.example/", org: "O", official: true, note: "n", verify: true }] }]);
    expect(l.errors).toEqual([]);
    expect(JSON.stringify(l.links)).not.toContain("verify");
    expect(linkCategorySchema.safeParse(l.links[0]).success).toBe(true);
    const s = mapSources([{ id: "s", kind: "policy_page", label: "S", url: "https://s.example/", cadence: "daily", relatesTo: ["*"], verify: true }]);
    expect(s.errors).toEqual([]);
    expect(JSON.stringify(s.sources)).not.toContain("verify");
    expect(sourceSchema.safeParse(s.sources[0]).success).toBe(true);
  });
  it("finds replaced link URLs in the editor notes", () => {
    expect(replacedLinkUrls("- 2026-12-21 · links · LA · changed · new URL https://a.example/x; note now")).toEqual(["https://a.example/x"]);
  });
});

describe("serialize", () => {
  it("is deterministic: 2-space JSON with a final newline", () => {
    const m = mapProgram(seed);
    if (m.outcome !== "ok") throw new Error("expected ok");
    const a = serialize(m.program);
    const b = serialize(mapProgram(seed).outcome === "ok" ? (mapProgram(seed) as { program: unknown }).program : null);
    expect(a).toBe(b);
    expect(a.endsWith("}\n")).toBe(true);
    expect(a).toContain('\n  "slug"');
  });
});

describe("the policy seed", () => {
  it("says what the policy files say, so a second import never brings back older words", () => {
    const { items } = JSON.parse(readFileSync("data/seed/policy-items.seed.json", "utf8")) as { items: Record<string, unknown>[] };
    for (const item of items) {
      const file = JSON.parse(readFileSync(`src/content/policy/${String(item.slug)}.json`, "utf8")) as Record<string, unknown>;
      if (file.published === true) continue; // approved by a volunteer: the import leaves it alone
      for (const key of Object.keys(item)) expect(file[key], `${String(item.slug)}: ${key}`).toEqual(item[key]);
    }
  });
});
