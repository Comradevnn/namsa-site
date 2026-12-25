// The short lists that show programs and changes outside the directory (HANDOFF §2, §6, §8).
import { describe, expect, it } from "vitest";
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import ChangeList from "../src/components/ChangeList.astro";
import PathwayPrograms from "../src/components/PathwayPrograms.astro";
import { pathwayPrograms, selectPublished, splitByAccess, upcomingDeadlines } from "../src/lib/program-directory";
import { loadFixturePrograms, withCurrentDeadlines } from "../src/lib/program-fixtures";
import type { Program } from "../src/lib/schemas";

const TODAY = "2027-01-20";
const base = loadFixturePrograms().find((p) => p.slug === "example-research-internship")!;
const deadline = (date: string | null, label = "Application deadline") => ({
  label,
  date,
  rolling: date === null,
  rawText: "",
  quote: "",
});
const make = (slug: string, over: Partial<Program> = {}): Program => ({
  ...base,
  slug,
  name: slug,
  approvedEvidenceHash: "h",
  deadlines: [deadline("2027-02-01")],
  ...over,
});
const restricted: Program["f1"] = {
  label: "restricted",
  quote: "Applicants must be U.S. citizens.",
  sourceUrl: "https://www.example.org/rules/",
};

async function render(component: Parameters<AstroContainer["renderToString"]>[0], props: Record<string, unknown>) {
  const html = await (await AstroContainer.create()).renderToString(component, { props });
  return html.replace(/ data-astro-cid-\w+/g, "").replace(/\s+/g, " ");
}

describe("upcomingDeadlines", () => {
  it("lists every dated deadline in the window, soonest first, and no draft", () => {
    const published = selectPublished(
      [
        make("late", { deadlines: [deadline("2027-03-22")] }),
        make("edge", { deadlines: [deadline("2027-03-21")] }),
        make("two", { deadlines: [deadline("2027-02-10", "Final"), deadline("2027-01-20", "Priority"), deadline("2027-01-19")] }),
        make("rolling", { deadlines: [deadline(null)] }),
        make("draft", { status: "draft" }),
      ],
      {},
    );
    expect(upcomingDeadlines(published, TODAY, 60).map((d) => `${d.program.slug} ${d.date} ${d.label}`)).toEqual([
      "two 2027-01-20 Priority",
      "two 2027-02-10 Final",
      "edge 2027-03-21 Application deadline",
    ]);
  });
});

describe("pathwayPrograms and splitByAccess", () => {
  it("keeps one pathway's programs by next deadline and names the restricted ones apart", () => {
    const published = selectPublished(
      [
        make("b", { deadlines: [deadline("2027-04-01")] }),
        make("a", { deadlines: [deadline("2027-02-01")], f1: restricted }),
        make("other", { pillar: "transfer" }),
      ],
      {},
    );
    const list = pathwayPrograms(published, "summer", TODAY);
    expect(list.map((p) => p.program.slug)).toEqual(["a", "b"]);
    const { possible, restricted: only } = splitByAccess(list);
    expect(possible.map((p) => p.program.slug)).toEqual(["b"]);
    expect(only.map((p) => p.program.slug)).toEqual(["a"]);
  });
});

describe("PathwayPrograms", () => {
  it("leads with what F-1 students may apply to and labels the rest", async () => {
    const programs = selectPublished([make("only", { f1: restricted }), make("mine"), make("open-ended", { deadlines: [deadline(null)] })], {});
    const html = await render(PathwayPrograms, { id: "list", programs, today: TODAY });
    const order = [">mine<", ">open-ended<", "For US citizens and permanent residents only", ">only<"].map((s) => html.indexOf(s));
    expect(order.every((n) => n > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(html).toContain("Rolling");
    expect(html).toContain("https://www.example.org/rules/");
    expect(html).not.toContain("Sample programs");
  });
});

describe("ChangeList", () => {
  const update = (n: number) => ({
    entry: {
      date: `2027-02-0${n}`,
      entityType: "program" as const,
      entitySlug: "x",
      summary: `Change ${n} <i>`,
      sourceUrl: "https://www.example.org/page/",
    },
    route: "/resources/programs/?p=x#p-x",
  });
  it("shows the empty state and the updates link", async () => {
    const html = await render(ChangeList, { updates: [] });
    expect(html).toContain("Nothing has changed yet. Approved changes are listed here with their date.");
    expect(html).toContain("/resources/updates/");
  });
  it("lists the newest entries with date, link and source", async () => {
    const html = await render(ChangeList, { updates: [1, 2, 3].map(update), max: 2 });
    expect(html).toContain("1 Feb 2027");
    expect(html).toContain("Change 1 &lt;i&gt;");
    expect(html).toContain("/resources/programs/?p=x#p-x");
    expect(html).toContain("Source: example.org");
    expect(html).not.toContain("Change 3");
  });
});

describe("sample deadlines", () => {
  it("move with the calendar and leave rolling ones alone", () => {
    const [moved] = withCurrentDeadlines([make("x", { deadlines: [deadline("2027-02-01"), deadline(null)] })], "2026-12-31");
    expect(moved!.deadlines.map((x) => x.date)).toEqual(["2027-02-11", null]);
  });
});
