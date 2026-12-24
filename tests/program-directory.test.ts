import { describe, expect, it } from "vitest";
import {
  DEFAULT_FILTERS,
  compareByDeadline,
  countLabel,
  filterItems,
  groupByDeadline,
  itemFromData,
  itemToData,
  monthTitle,
  nextDeadline,
  selectPublished,
  showCptHint,
  sortItems,
  toItem,
  type DirectoryItem,
} from "../src/lib/program-directory";
import { loadFixtureChecks, loadFixturePrograms } from "../src/lib/program-fixtures";
import { PILLARS, type Program } from "../src/lib/schemas";

const TODAY = "2027-01-20";
const d = (date: string | null, rolling = false) => ({ label: "L", date, rolling, rawText: "", quote: "" });

function item(over: Partial<DirectoryItem> & { slug: string }): DirectoryItem {
  return {
    name: over.slug,
    search: over.slug,
    pillar: "summer",
    f1: "open",
    ccFriendly: false,
    paid: false,
    applicationStatus: "open",
    kind: "none",
    nextDate: "",
    ...over,
  };
}
const dated = (slug: string, nextDate: string, over: Partial<DirectoryItem> = {}) =>
  item({ slug, kind: "date", nextDate, ...over });

describe("nextDeadline", () => {
  it("takes the earliest date on or after today and skips past dates", () => {
    const r = nextDeadline([d("2027-01-01"), d("2027-03-01"), d("2027-01-20"), d("2027-02-01")], TODAY);
    expect(r).toEqual({ kind: "date", date: "2027-01-20", label: "L" });
  });
  it("skips every past date and says which one passed last", () => {
    expect(nextDeadline([d("2026-12-01"), d("2026-11-01")], TODAY)).toEqual({ kind: "none", passed: "2026-12-01" });
  });
  it("falls back to rolling, and ignores null dates", () => {
    expect(nextDeadline([d(null, true), d("2026-01-01")], TODAY)).toEqual({ kind: "rolling" });
  });
  it("prefers an upcoming date over a rolling one", () => {
    expect(nextDeadline([d(null, true), d("2027-05-01")], TODAY).kind).toBe("date");
  });
  it("is none with no deadlines", () => {
    expect(nextDeadline([], TODAY)).toEqual({ kind: "none" });
  });
});

describe("grouping and sorting", () => {
  const items = [
    item({ slug: "zz-none", name: "Zeta" }),
    dated("b", "2027-02-10", { name: "Bravo" }),
    item({ slug: "roll", name: "Roll", kind: "rolling" }),
    dated("a", "2027-02-03", { name: "Alpha" }),
    dated("c", "2027-01-25", { name: "Charlie" }),
    dated("d", "2028-01-05", { name: "Delta" }),
    item({ slug: "aa-none", name: "Able" }),
  ];
  it("groups by month, then rolling, then no date, each in order", () => {
    const groups = groupByDeadline(items);
    expect(groups.map((g) => g.title)).toEqual([
      "January 2027",
      "February 2027",
      "January 2028",
      "Rolling deadlines",
      "No upcoming date listed",
    ]);
    expect(groups[1]!.items.map((i) => i.slug)).toEqual(["a", "b"]);
    expect(groups[4]!.items.map((i) => i.name)).toEqual(["Able", "Zeta"]);
  });
  it("formats month titles", () => {
    expect(monthTitle("2027-01")).toBe("January 2027");
    expect(monthTitle("2026-12")).toBe("December 2026");
  });
  it("sorts by name A to Z, flat", () => {
    expect(sortItems(items, "name").map((i) => i.name)).toEqual(["Able", "Alpha", "Bravo", "Charlie", "Delta", "Roll", "Zeta"]);
  });
  it("sorts by deadline with ties by name and does not mutate", () => {
    const copy = [...items];
    const sorted = sortItems(items, "deadline");
    expect(items).toEqual(copy);
    expect(sorted.map((i) => i.slug).slice(0, 3)).toEqual(["c", "a", "b"]);
    expect(compareByDeadline(dated("x", "2027-02-03", { name: "A" }), dated("y", "2027-02-03", { name: "B" }))).toBeLessThan(0);
  });
});

describe("filters", () => {
  const items = [
    dated("open-cc", "2027-02-01", { name: "Alpha Camp", search: "alpha camp example college a summer course", ccFriendly: true, f1: "open", pillar: "summer" }),
    dated("restricted", "2027-04-01", { f1: "restricted", pillar: "transfer", paid: true, applicationStatus: "closed" }),
    item({ slug: "depends", f1: "check_with_program", pillar: "term_abroad", kind: "rolling", applicationStatus: "unknown" }),
    item({ slug: "unclear", f1: "unclear", pillar: "summer" }),
  ];
  const run = (over: Partial<typeof DEFAULT_FILTERS>) =>
    filterItems(items, { ...DEFAULT_FILTERS, ...over }, TODAY).map((i) => i.slug);

  it("returns everything with the default filters", () => {
    expect(run({})).toHaveLength(4);
  });
  it("searches every word across name, organisation and summary", () => {
    expect(run({ q: "alpha college" })).toEqual(["open-cc"]);
    expect(run({ q: "  ALPHA  " })).toEqual(["open-cc"]);
    expect(run({ q: "alpha nothing" })).toEqual([]);
  });
  it("open to F-1 only", () => {
    expect(run({ f1Only: true })).toEqual(["open-cc"]);
  });
  it("pathway and F-1 label checkboxes", () => {
    expect(run({ pillars: ["summer"] })).toEqual(["open-cc", "unclear"]);
    expect(run({ pillars: ["summer", "transfer"] })).toHaveLength(3);
    expect(run({ f1Labels: ["restricted", "unclear"] })).toEqual(["restricted", "unclear"]);
  });
  it("CC-friendly and paid", () => {
    expect(run({ ccFriendly: true })).toEqual(["open-cc"]);
    expect(run({ paid: true })).toEqual(["restricted"]);
  });
  it("application status", () => {
    expect(run({ status: "closed" })).toEqual(["restricted"]);
    expect(run({ status: "unknown" })).toEqual(["depends"]);
  });
  it("deadline window counts from the given today and drops undated programs", () => {
    expect(run({ window: 30 })).toEqual(["open-cc"]);
    expect(run({ window: 60 })).toEqual(["open-cc"]);
    expect(run({ window: 90 })).toEqual(["open-cc", "restricted"]);
  });
  it("a deadline exactly at the window edge is included, one day past is not", () => {
    const edge = [dated("edge", "2027-02-19"), dated("past", "2027-02-20")];
    const got = filterItems(edge, { ...DEFAULT_FILTERS, window: 30 }, TODAY).map((i) => i.slug);
    expect(got).toEqual(["edge"]);
  });
  it("combines filters", () => {
    expect(run({ pillars: ["summer"], f1Only: true, ccFriendly: true })).toEqual(["open-cc"]);
    expect(run({ pillars: ["transfer"], f1Only: true })).toEqual([]);
  });
});

describe("item data attributes", () => {
  const program = loadFixturePrograms().find((p) => p.slug === "example-summer-session")!;
  it("round-trips through data attributes", () => {
    const original = toItem(program, "2026-12-21");
    const attrs = itemToData(original);
    const dataset = Object.fromEntries(Object.entries(attrs).map(([k, v]) => [k.replace(/^data-/, ""), v]));
    expect(itemFromData(dataset)).toEqual(original);
    expect(original.kind).toBe("date");
    expect(original.nextDate).toBe("2027-02-15");
  });
});

describe("selectPublished", () => {
  const base = loadFixturePrograms()[0]!;
  const withStatus = (slug: string, status: Program["status"]): Program => ({ ...base, slug, status });
  it("drops drafts and archived programs, keeps published ones with their check", () => {
    const programs = [withStatus("pub", "published"), withStatus("dr", "draft"), withStatus("ar", "archived")];
    const out = selectPublished(programs, {});
    expect(out.map((p) => p.program.slug)).toEqual(["pub"]);
    expect(out[0]!.check.kind).toBe("not_checked_yet");
  });
  it("keeps drafts out even when the bot has a check for them", () => {
    const checks = {
      "program:dr": { url: "https://www.example.edu/", fetcher: "fetch" as const, lastFetchedAt: "2026-12-01T00:00:00Z", consecutiveFailures: 0 },
    };
    expect(selectPublished([withStatus("dr", "draft")], checks)).toEqual([]);
  });
  it("shows all four display-rule states for the fixtures", () => {
    const kinds = new Set(selectPublished(loadFixturePrograms(), loadFixtureChecks()).map((p) => p.check.kind));
    expect(kinds).toEqual(new Set(["checked", "pending", "unreachable", "not_checked_yet"]));
  });
});

describe("small helpers", () => {
  it("counts", () => {
    expect(countLabel(12)).toBe("12 programs");
    expect(countLabel(1)).toBe("1 program");
    expect(countLabel(0)).toBe("0 programs");
  });
  it("the CPT hint needs paid, off-campus and an open F-1 label", () => {
    const f = (label: Program["f1"]["label"]) => ({ label });
    expect(showCptHint({ paid: true, offCampus: true, f1: f("open") })).toBe(true);
    expect(showCptHint({ paid: true, offCampus: true, f1: f("unclear") })).toBe(false);
    expect(showCptHint({ paid: true, f1: f("open") })).toBe(false);
    expect(showCptHint({ offCampus: true, f1: f("open") })).toBe(false);
  });
});

describe("fixtures", () => {
  const programs = loadFixturePrograms();
  it("are eight fake programs covering every pillar and label, on example domains", () => {
    expect(programs).toHaveLength(8);
    expect(new Set(programs.map((p) => p.pillar))).toEqual(new Set(PILLARS));
    expect(new Set(programs.map((p) => p.f1.label)).size).toBe(4);
    for (const p of programs) expect(new URL(p.officialUrl).hostname).toMatch(/(^|\.)example\.(edu|org)$/);
    expect(programs.filter((p) => showCptHint(p))).toHaveLength(1);
  });
});
