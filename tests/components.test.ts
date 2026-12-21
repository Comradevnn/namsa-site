import { describe, expect, it } from "vitest";
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import EligibilityMark from "../src/components/EligibilityMark.astro";
import DeadlineList from "../src/components/DeadlineList.astro";
import PathwayIndex from "../src/components/PathwayIndex.astro";
import ChangeList from "../src/components/ChangeList.astro";
import FactPlate from "../src/components/FactPlate.astro";
import FactRow from "../src/components/FactRow.astro";
import Header from "../src/components/Header.astro";
import EligibilityBadge from "../src/components/EligibilityBadge.astro";
import { programCheck } from "../src/lib/display-rule";

async function render(
  component: Parameters<AstroContainer["renderToString"]>[0],
  props: Record<string, unknown> = {},
) {
  const container = await AstroContainer.create();
  return container.renderToString(component, { props });
}

describe("EligibilityMark", () => {
  const cases = [
    ["open", "Open to F-1 students", "M5 12.5l4.5 4.5L19 7.5"],
    ["restricted", "US citizens / PRs only", "rect"],
    ["check_with_program", "Depends: check with program", "M12 11v5"],
    ["unclear", "Not stated: ask the program", "M9.5 9.5"],
  ] as const;
  for (const [label, text, iconMark] of cases) {
    it(`${label}: icon and words`, async () => {
      const html = await render(EligibilityMark, { label });
      expect(html).toContain(text);
      expect(html).toContain("<svg");
      expect(html).toContain(iconMark);
      expect(html).toContain(`elig-${label}`);
    });
  }
  it("compact shrinks but keeps the words", async () => {
    const html = await render(EligibilityMark, { label: "open", compact: true });
    expect(html).toContain("compact");
    expect(html).toContain("Open to F-1 students");
  });
});

describe("DeadlineList", () => {
  const items = [
    {
      date: "2027-03-01",
      programName: "Later Program",
      programSlug: "later",
      deadlineLabel: "Final",
      f1Label: "unclear",
    },
    {
      date: "2027-02-01",
      programName: "Sooner <b>Program</b>",
      programSlug: "sooner",
      deadlineLabel: "Priority",
      f1Label: "open",
    },
  ];
  it("renders rows sorted by date with the date in its own cell", async () => {
    const html = await render(DeadlineList, { items, today: "2027-01-20" });
    expect(html).toContain("1 Feb 2027");
    expect(html).toContain("in 12 days");
    expect(html.indexOf("Sooner")).toBeLessThan(html.indexOf("Later Program"));
    expect(html).toMatch(/<time[^>]*datetime="2027-02-01"/);
    expect(html).toContain("/resources/programs/?p=sooner");
    expect(html).toContain("/resources/calendar/programs/sooner.ics");
    expect(html).toContain("Open to F-1 students");
    expect(html).toContain("Not stated: ask the program");
    expect(html).not.toContain("No deadlines to show yet");
  });
  it("escapes program names", async () => {
    const html = await render(DeadlineList, { items, today: "2027-01-20" });
    expect(html).not.toContain("<b>Program</b>");
    expect(html).toContain("&lt;b&gt;");
  });
  it("says so plainly when empty and keeps the calendar links", async () => {
    const html = await render(DeadlineList, { items: [], today: "2027-01-20" });
    expect(html).toContain(
      "No deadlines to show yet. Deadlines appear here once NAMSA volunteers approve the first program checks.",
    );
    expect(html).toContain("/resources/calendar/all.ics");
    expect(html).toContain("Add all deadlines to your calendar");
    expect(html).toContain("/resources/subscribe/");
    expect(html).toContain("How calendar feeds work");
  });
});

describe("PathwayIndex", () => {
  it("lists pathways by order with their hooks and links", async () => {
    const html = await render(PathwayIndex, {
      pathways: [
        { slug: "b", title: "Second", hook: "Hook two.", order: 2 },
        { slug: "a", title: "First", hook: "Hook one.", order: 1 },
      ],
    });
    expect(html).toContain('id="pathways"');
    expect(html.indexOf("First")).toBeLessThan(html.indexOf("Second"));
    expect(html).toContain("/resources/pathways/a/");
    expect(html).toContain("Hook one.");
  });
});

describe("ChangeList", () => {
  it("shows the empty state and the updates link", async () => {
    const html = await render(ChangeList, { items: [] });
    expect(html).toContain(
      "Nothing has changed yet. Approved changes are listed here with their date.",
    );
    expect(html).toContain("See the updates page");
    expect(html).toContain("/resources/updates/");
  });
  it("lists items with a formatted date", async () => {
    const html = await render(ChangeList, {
      items: [{ date: "2027-02-01", summary: "A change", href: "/resources/updates/#x" }],
    });
    expect(html).toContain("1 Feb 2027");
    expect(html).toContain("A change");
  });
});

describe("FactPlate", () => {
  it("renders its title and rows as a definition list", async () => {
    const container = await AstroContainer.create();
    const html = await container.renderToString(FactPlate, {
      props: { title: "Deadline" },
      slots: {
        default: await container.renderToString(FactRow, {
          props: { label: "Date", mono: true },
          slots: { default: "1 Feb 2027" },
        }),
      },
    });
    expect(html).toContain("<dl");
    expect(html).toContain("Deadline");
    expect(html).toContain("1 Feb 2027");
  });
});

describe("Header", () => {
  it("renders the wide nav and the menu, each labelled Main, and marks the current page", async () => {
    const html = await render(Header, { current: "/resources/programs/" });
    expect(html.match(/aria-label="Main"/g)).toHaveLength(2);
    expect(html).toContain('<details class="menu');
    expect(html).toContain('aria-current="page"');
    expect(html).toContain("/resources/#pathways");
    expect(html).toContain("mynamsa.org");
  });
});

describe("EligibilityBadge", () => {
  const program = { status: "published" as const, approvedEvidenceHash: "sha256:aaa", verifiedAt: "2026-11-02" };
  const ok = { url: "https://example.org/", fetcher: "fetch" as const, lastFetchedAt: "2026-12-20T06:00:00Z", lastOkAt: "2026-12-20T06:00:00Z", latestEvidenceHash: "sha256:aaa", consecutiveFailures: 0 };
  const official = "https://www.example.edu/surf/";

  it("shows the label, the verbatim quote, the source link and Checked <date>", async () => {
    const quote = "International students are eligible to apply.";
    const html = await render(EligibilityBadge, {
      f1: { label: "open", quote, sourceUrl: "https://www.example.edu/surf/eligibility" },
      officialUrl: official,
      check: programCheck(program, ok),
    });
    expect(html).toContain("Open to F-1 students");
    expect(html).toContain(quote);
    expect(html).toContain("href=\"https://www.example.edu/surf/eligibility\"");
    expect(html).toContain("Source: example.edu");
    expect(html).toMatch(/Checked <time[^>]*datetime="2026-12-20"[^>]*>20 Dec 2026<\/time>/);
    expect(html).toContain("data-check=\"checked\"");
  });

  it("unclear: no quote, links the official page", async () => {
    const html = await render(EligibilityBadge, { f1: { label: "unclear" }, officialUrl: official, check: programCheck(program, ok) });
    expect(html).toContain("Not stated: ask the program");
    expect(html).toContain("Official page: example.edu");
    expect(html).not.toContain("<blockquote");
  });

  it("a changed page warns in words, not colour alone", async () => {
    const check = programCheck(program, { ...ok, latestEvidenceHash: "sha256:bbb", pendingSince: "2026-12-14" });
    const html = await render(EligibilityBadge, { f1: { label: "unclear" }, officialUrl: official, check });
    expect(html).toContain("This page changed on");
    expect(html).toContain("Update pending review; check the official page.");
    expect(html).toMatch(/class="elig-check warn[^"]*"/);
  });

  it("escapes crawled text", async () => {
    const html = await render(EligibilityBadge, {
      f1: { label: "open", quote: "<script>alert(1)</script>Open to all.", sourceUrl: official },
      officialUrl: official,
      check: programCheck(program, ok),
    });
    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).toContain("&lt;script&gt;");
  });
});
