import { describe, expect, it } from "vitest";
import { latestPolicyDate, policyRoute, selectPolicies } from "../src/lib/policy";
import { pageRoute, programRoute, selectUpdates, type UpdateTargets } from "../src/lib/updates";
import { absoluteUrl } from "../src/lib/site-url";
import type { PolicyItem, UpdateEntry } from "../src/lib/schemas";

const item = (over: Partial<PolicyItem>): PolicyItem => ({
  slug: "example-rule",
  title: "Example rule",
  status: "proposed",
  summary: "What the example rule would do.",
  whoItAffects: "F-1 students",
  whatToDo: "Ask your DSO.",
  timeline: [],
  officialSources: [{ label: "Example source", url: "https://www.example.org/rule" }],
  trackers: [],
  published: true,
  verifiedAt: "2026-12-01",
  needsVerification: false,
  ...over,
});
const row = (date: string) => ({ date, event: "Something happened.", sourceUrl: null });

describe("selectPolicies", () => {
  it("drops items that are not published", () => {
    const shown = selectPolicies([item({ slug: "a", published: false }), item({ slug: "b" })], [], {});
    expect(shown.map((p) => p.item.slug)).toEqual(["b"]);
  });

  it("puts the most recent development first, then goes by title", () => {
    const shown = selectPolicies(
      [
        item({ slug: "old", title: "Old", timeline: [row("2026-01-05"), row("2025-03-01")] }),
        item({ slug: "z", title: "Zed", timeline: [row("2026-11-01")] }),
        item({ slug: "a", title: "Alpha", timeline: [row("2026-02-01"), row("2026-11-01")] }),
      ],
      [],
      {},
    );
    expect(shown.map((p) => p.item.slug)).toEqual(["a", "z", "old"]);
  });

  it("carries the pending note of a related source", () => {
    const sources = [{ id: "tracker", kind: "policy_page" as const, relatesTo: ["example-rule"] }];
    const checks = {
      "policy:tracker": {
        url: "https://www.example.org/",
        fetcher: "fetch" as const,
        lastFetchedAt: "2026-12-20T00:00:00Z",
        pendingSince: "2026-12-10T00:00:00Z",
        consecutiveFailures: 0,
      },
    };
    expect(selectPolicies([item({})], sources, checks)[0]!.check.pending?.text).toBe(
      "A source changed on 10 Dec 2026. Update pending review.",
    );
  });

  it("dates an item without a timeline by its review", () => {
    expect(latestPolicyDate(item({}))).toBe("2026-12-01");
    expect(policyRoute("example-rule")).toBe("/resources/immigration/#policy-example-rule");
  });
});

describe("selectUpdates", () => {
  const entry = (over: Partial<UpdateEntry>): UpdateEntry => ({
    date: "2026-12-01",
    entityType: "program",
    entitySlug: "shown",
    summary: "The deadline changed.",
    sourceUrl: "https://www.example.org/",
    ...over,
  });
  const targets: UpdateTargets = {
    programs: new Set(["shown"]),
    policies: new Set(["rule"]),
    pages: new Map([["working-on-f1", "/resources/immigration/working-on-f1/"]]),
  };

  it("drops entries about anything that is not published", () => {
    const shown = selectUpdates(
      [
        entry({}),
        entry({ entitySlug: "draft-program" }),
        entry({ entityType: "policy", entitySlug: "unpublished-rule" }),
        entry({ entityType: "page", entitySlug: "no-such-page" }),
      ],
      targets,
    );
    expect(shown.map((u) => u.entry.entitySlug)).toEqual(["shown"]);
  });

  it("lists the newest first and points at the thing that changed", () => {
    const shown = selectUpdates(
      [
        entry({ date: "2026-11-01" }),
        entry({ date: "2026-12-05", entityType: "policy", entitySlug: "rule" }),
        entry({ date: "2026-12-03", entityType: "page", entitySlug: "working-on-f1" }),
      ],
      targets,
    );
    expect(shown.map((u) => u.route)).toEqual([
      "/resources/immigration/#policy-rule",
      "/resources/immigration/working-on-f1/",
      "/resources/programs/?p=shown#p-shown",
    ]);
  });
});

describe("routes", () => {
  it("maps content files to their pages", () => {
    expect(pageRoute("home.md", "home")).toBe("/resources/");
    expect(pageRoute("root.md", "root")).toBe("/");
    expect(pageRoute("about.md", "about")).toBe("/resources/about/");
    expect(pageRoute("immigration/index.md", "immigration")).toBe("/resources/immigration/");
    expect(pageRoute("immigration\\travel-and-visas.md", "travel-and-visas")).toBe("/resources/immigration/travel-and-visas/");
    expect(pageRoute("topics/sponsors.md", "sponsors")).toBe("/resources/sponsors/");
    expect(pageRoute("pathways/term-abroad.md", "term-abroad")).toBe("/resources/pathways/term-abroad/");
    expect(pageRoute("worries\\below-full-time.md", "below-full-time")).toBe("/resources/worries/below-full-time/");
  });

  it("builds full addresses with and without a base path", () => {
    expect(absoluteUrl("/resources/updates/feed.xml", "https://owner.github.io/namsa-site/")).toBe(
      "https://owner.github.io/namsa-site/resources/updates/feed.xml",
    );
    expect(absoluteUrl("/resources/", "https://namsa.dev/")).toBe("https://namsa.dev/resources/");
    expect(programRoute("a-b")).toBe("/resources/programs/?p=a-b#p-a-b");
  });
});
