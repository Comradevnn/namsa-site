import { describe, expect, it } from "vitest";
import {
  checksFileSchema,
  linkCategorySchema,
  pageSchema,
  policySchema,
  programSchema,
  runsFileSchema,
  sourceSchema,
  updateSchema,
} from "../src/lib/schemas";

const program = {
  slug: "gilman",
  name: "Gilman",
  org: "State Dept",
  pillar: "study_abroad",
  kind: "scholarship",
  officialUrl: "https://example.org/gilman",
  summary: "A scholarship.",
  deadlines: [{ label: "Fall", date: "2027-03-01", rolling: false, rawText: "March 1, 2027", quote: "Apply by March 1, 2027." }],
  applicationStatus: "open",
  f1: { label: "restricted", quote: "Must be a U.S. citizen.", sourceUrl: "https://example.org/elig" },
  status: "draft",
  tags: [],
};
const policy = {
  slug: "duration-of-status",
  title: "Duration of status",
  status: "proposed",
  summary: "A proposed rule.",
  whoItAffects: "F-1 students",
  whatToDo: "Talk to your DSO.",
  timeline: [{ date: "2025-08-28", event: "Proposed", sourceUrl: null }],
  officialSources: [{ label: "FR", url: "https://www.federalregister.gov/x" }],
  trackers: [],
  published: false,
  needsVerification: true,
};
const page = {
  slug: "home",
  title: "Home",
  description: "d",
  lastVerified: new Date("2026-10-09"),
  reviewEveryDays: 180,
  sources: [],
};

describe("pageSchema", () => {
  it("accepts a YAML Date and a string, normalising to Date", () => {
    expect(pageSchema.parse(page).lastVerified).toBeInstanceOf(Date);
    const r = pageSchema.parse({ ...page, lastVerified: "2026-10-09" });
    expect(r.lastVerified.toISOString()).toBe("2026-10-09T00:00:00.000Z");
    expect(r.verify).toEqual([]);
  });
  it("rejects bad dates, unknown keys and non-positive review periods", () => {
    expect(pageSchema.safeParse({ ...page, lastVerified: "2026-13-40" }).success).toBe(false);
    expect(pageSchema.safeParse({ ...page, extra: 1 }).success).toBe(false);
    expect(pageSchema.safeParse({ ...page, reviewEveryDays: 0 }).success).toBe(false);
    expect(pageSchema.safeParse({ ...page, pillar: "nope" }).success).toBe(false);
  });
});

describe("programSchema", () => {
  it("accepts a valid draft", () => {
    expect(programSchema.safeParse(program).success).toBe(true);
  });
  it("rejects summary over 280 characters", () => {
    expect(programSchema.safeParse({ ...program, summary: "x".repeat(281) }).success).toBe(false);
    expect(programSchema.safeParse({ ...program, summary: "x".repeat(280) }).success).toBe(true);
  });
  it("rejects a bad deadline date and null is allowed", () => {
    const bad = { ...program, deadlines: [{ ...program.deadlines[0], date: "03/01/2027" }] };
    expect(programSchema.safeParse(bad).success).toBe(false);
    const nul = { ...program, deadlines: [{ ...program.deadlines[0], date: null }] };
    expect(programSchema.safeParse(nul).success).toBe(true);
  });
  it("requires f1 quote and sourceUrl unless unclear", () => {
    for (const label of ["open", "restricted", "check_with_program"]) {
      expect(programSchema.safeParse({ ...program, f1: { label } }).success).toBe(false);
    }
    expect(programSchema.safeParse({ ...program, f1: { label: "unclear" } }).success).toBe(true);
  });
  it("requires verifiedAt and approvedEvidenceHash when published", () => {
    expect(programSchema.safeParse({ ...program, status: "published" }).success).toBe(false);
    expect(programSchema.safeParse({ ...program, status: "published", verifiedAt: "2026-12-01" }).success).toBe(false);
    expect(
      programSchema.safeParse({ ...program, status: "published", verifiedAt: "2026-12-01", approvedEvidenceHash: "abc" }).success,
    ).toBe(true);
  });
  it("rejects unknown keys and allows nulls in seedMeta", () => {
    expect(programSchema.safeParse({ ...program, nope: 1 }).success).toBe(false);
    const seedMeta = { expectedF1: null, researchNotes: null, researchQuote: null, findHint: "x" };
    expect(programSchema.safeParse({ ...program, seedMeta }).success).toBe(true);
  });
});

describe("policySchema", () => {
  it("accepts a valid item", () => {
    expect(policySchema.safeParse(policy).success).toBe(true);
  });
  it("rejects summary over 700, bad status, and published without verifiedAt", () => {
    expect(policySchema.safeParse({ ...policy, summary: "x".repeat(701) }).success).toBe(false);
    expect(policySchema.safeParse({ ...policy, status: "maybe" }).success).toBe(false);
    expect(policySchema.safeParse({ ...policy, needsVerification: false, published: true }).success).toBe(false);
    expect(policySchema.safeParse({ ...policy, needsVerification: false, published: true, verifiedAt: "2026-12-01" }).success).toBe(true);
  });
  it("rejects a bad timeline date and unknown keys", () => {
    expect(policySchema.safeParse({ ...policy, timeline: [{ date: "Aug 2025", event: "x", sourceUrl: null }] }).success).toBe(false);
    expect(policySchema.safeParse({ ...policy, extra: true }).success).toBe(false);
  });
});

describe("updateSchema", () => {
  const u = { date: "2026-12-21", entityType: "program", entitySlug: "gilman", summary: "s", sourceUrl: "https://example.org" };
  it("validates", () => {
    expect(updateSchema.safeParse(u).success).toBe(true);
    expect(updateSchema.safeParse({ ...u, entityType: "other" }).success).toBe(false);
    expect(updateSchema.safeParse({ ...u, date: "2026-02-30" }).success).toBe(false);
  });
});

describe("links and sources", () => {
  it("validates a link category and rejects verify", () => {
    const cat = { id: "status", title: "T", links: [{ label: "L", url: "https://a.gov/", org: "DHS", official: true }] };
    expect(linkCategorySchema.safeParse(cat).success).toBe(true);
    expect(linkCategorySchema.safeParse({ ...cat, links: [{ ...cat.links[0], verify: true }] }).success).toBe(false);
  });
  it("validates a source", () => {
    const s = { id: "x", kind: "policy_page", label: "L", url: "https://a.org/", cadence: "daily", relatesTo: ["*"] };
    expect(sourceSchema.safeParse(s).success).toBe(true);
    expect(sourceSchema.safeParse({ ...s, kind: "rss" }).success).toBe(false);
  });
});

describe("machine state", () => {
  const entry = { url: "https://a.org/", fetcher: "fetch", lastFetchedAt: "2026-12-21T00:00:00Z", consecutiveFailures: 0 };
  it("validates checks keyed by source id", () => {
    expect(checksFileSchema.safeParse({ "program:gilman": entry, "policy:x": { ...entry, needsManualCheck: null } }).success).toBe(true);
    expect(checksFileSchema.safeParse({ gilman: entry }).success).toBe(false);
    expect(checksFileSchema.safeParse({ "program:g": { ...entry, needsManualCheck: "other" } }).success).toBe(false);
  });
  it("limits runs to 20", () => {
    const run = { startedAt: "2026-12-21T00:00:00Z", stream: "programs", fetched: 1, changed: 0, failures: 0, manualChecks: 0 };
    expect(runsFileSchema.safeParse(Array(20).fill(run)).success).toBe(true);
    expect(runsFileSchema.safeParse(Array(21).fill(run)).success).toBe(false);
    expect(runsFileSchema.safeParse([{ ...run, stream: "x" }]).success).toBe(false);
  });
});

describe("what may be published", () => {
  const ready = { ...policy, published: true, needsVerification: false, verifiedAt: "2026-12-01" };
  it("takes a checked policy item with an official source", () => {
    expect(policySchema.safeParse(ready).success).toBe(true);
  });
  it("refuses one that still needs verification or has no official source", () => {
    expect(policySchema.safeParse({ ...ready, needsVerification: true }).success).toBe(false);
    expect(policySchema.safeParse({ ...ready, officialSources: [] }).success).toBe(false);
  });
  it("refuses links that aren't web addresses", () => {
    for (const officialUrl of ["javascript:alert(1)", "data:text/html,x", "file:///etc/passwd"]) {
      expect(programSchema.safeParse({ ...program, officialUrl }).success).toBe(false);
    }
  });
});
