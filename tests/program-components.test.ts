import { describe, expect, it } from "vitest";
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import ProgramRow from "../src/components/ProgramRow.astro";
import ProgramFacts from "../src/components/ProgramFacts.astro";
import ProgramFilters from "../src/components/ProgramFilters.astro";
import { programCheck } from "../src/lib/display-rule";
import { loadFixtureChecks, loadFixturePrograms } from "../src/lib/program-fixtures";
import type { Program } from "../src/lib/schemas";

const TODAY = "2026-12-21";
const programs = loadFixturePrograms();
const checks = loadFixtureChecks();
const bySlug = (slug: string) => programs.find((p) => p.slug === slug)!;
const checkOf = (p: Program) => programCheck(p, checks[`program:${p.slug}`])!;

async function render(component: Parameters<AstroContainer["renderToString"]>[0], props: Record<string, unknown>) {
  const container = await AstroContainer.create();
  return container.renderToString(component, { props });
}
const decode = (s: string) =>
  s
    .replace(/ data-astro-cid-\w+/g, "")
    .replace(/&#39;|&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const facts = (p: Program) => render(ProgramFacts, { program: p, check: checkOf(p), today: TODAY });
const row = (p: Program) =>
  render(ProgramRow, { program: p, check: checkOf(p), pathway: { slug: "x", title: "Pathway X" }, today: TODAY });

describe("ProgramFacts", () => {
  const badge = [
    ["open", "example-summer-session", "Open to F-1 students"],
    ["restricted", "example-transfer-scholarship", "US citizens / PRs only"],
    ["check_with_program", "example-study-abroad-grant", "Depends: check with program"],
    ["unclear", "example-exchange-partner", "Not stated: ask the program"],
  ] as const;
  for (const [label, slug, text] of badge) {
    it(`${label}: badge text, source link, quote and checked state`, async () => {
      const p = bySlug(slug);
      const html = decode(await facts(p));
      expect(html).toContain(text);
      expect(html).toContain(p.f1.sourceUrl ?? p.officialUrl);
      expect(html).toContain(checkOf(p).text.replace(/ \d{1,2} \w{3} \d{4}.*/, ""));
      if (p.f1.quote) expect(html).toContain(`<p>${p.f1.quote}</p>`);
    });
  }

  it("shows every quote exactly as stored", async () => {
    const p = bySlug("example-summer-session");
    const html = decode(await facts(p));
    for (const q of [p.f1.quote, p.cost?.quote, ...p.deadlines.map((x) => x.quote)]) {
      expect(html).toContain(`<p>${q}</p>`);
    }
  });

  it("keeps an apostrophe in a quote verbatim and escapes markup in it", async () => {
    const p = bySlug("example-summer-session");
    const quote = "Students' visiting status <b>& more</b> applies. ";
    const html = await facts({ ...p, f1: { ...p.f1, quote } });
    expect(html).toContain("&lt;b&gt;&amp; more&lt;/b&gt;");
    expect(html).not.toContain("<b>");
    expect(decode(html)).toContain(`<p>${quote}</p>`);
  });

  it("lists dates in mono with a relative hint, rolling and no-date deadlines in words", async () => {
    const dated = await facts(bySlug("example-summer-session"));
    expect(dated).toContain("15 Feb 2027");
    expect(dated).toContain("in 56 days");
    expect(dated).toMatch(/<time[^>]*datetime="2027-02-15"/);
    expect(await facts(bySlug("example-study-abroad-grant"))).toContain("Rolling");
    expect(await facts(bySlug("example-exchange-partner"))).toContain("No deadline given");
    const noCost: Program = { ...bySlug("example-summer-session"), cost: undefined };
    const html = await facts({ ...noCost, deadlines: [{ label: "Fall", date: null, rolling: false, rawText: "", quote: "" }] });
    expect(html).toContain("No date given");
    expect(html).not.toContain('class="quote"');
  });

  it("states the application status in words, with its quote", async () => {
    expect(await facts(bySlug("example-cc-transfer-guarantee"))).toContain("Open now");
    expect(decode(await facts(bySlug("example-cc-transfer-guarantee")))).toContain("The application is now open for fall transfer.");
    expect(await facts(bySlug("example-research-fellowship"))).toContain("Closed");
    expect(await facts(bySlug("example-research-internship"))).toContain("Opens soon");
    expect(await facts(bySlug("example-exchange-partner"))).toContain("Not stated: check the official page");
  });

  it("shows the CPT hint only for paid, off-campus programs open to F-1 students", async () => {
    const hint = "Paid and off-campus? You'll usually need CPT; ask your DSO";
    const p = bySlug("example-research-internship");
    const yes = decode(await facts(p));
    expect(yes).toContain(hint);
    expect(yes).toContain("/resources/immigration/working-on-f1/");
    for (const q of [
      { ...p, paid: false },
      { ...p, offCampus: false },
      { ...p, f1: { label: "unclear" as const } },
      { ...p, f1: { ...p.f1, label: "restricted" as const } },
    ]) {
      expect(decode(await facts(q))).not.toContain("CPT");
    }
  });

  it("has an Official page button with the external icon", async () => {
    const p = bySlug("example-summer-session");
    const html = await facts(p);
    expect(html).toContain(`href="${p.officialUrl}"`);
    expect(html).toContain("Official page");
    expect(html).toContain("#icon-external");
  });

  it("shows cost, stipend, location and format when present", async () => {
    const html = await facts(bySlug("example-summer-session"));
    expect(html).toContain("$1,200 per course");
    expect(html).toContain("Example City");
    expect(html).toContain("In person");
    expect(await facts(bySlug("example-research-internship"))).toContain("$7,500 for ten weeks");
  });
});

describe("ProgramRow", () => {
  it("is an article with the data attributes the island filters on", async () => {
    const html = await row(bySlug("example-summer-session"));
    expect(html).toContain('id="p-example-summer-session"');
    expect(html).toContain("<article");
    expect(html).toContain('data-slug="example-summer-session"');
    expect(html).toContain('data-pillar="summer"');
    expect(html).toContain('data-f1="open"');
    expect(html).toContain('data-cc="1"');
    expect(html).toContain('data-next="2027-02-15"');
  });
  it("links the name to ?p= with the row anchor, through the base path helper", async () => {
    const html = await row(bySlug("example-summer-session"));
    expect(html).toContain('href="/resources/programs/?p=example-summer-session#p-example-summer-session"');
  });
  it("shows the next deadline, org, pathway, compact badge, source and checked state", async () => {
    const html = decode(await row(bySlug("example-cc-transfer-guarantee")));
    expect(html).toContain("28 Dec 2026");
    expect(html).toContain("in 7 days");
    expect(html).toContain("Example Community College · Pathway X");
    expect(html).toContain("Open to F-1 students");
    expect(html).toContain("compact");
    expect(html).toContain("Source: www.example.edu".replace("www.", ""));
    expect(html).toContain("Checked");
    // The row never shows the quote itself; the facts below it do.
    expect(html).toContain("CC-friendly");
    expect(html).toContain("All facts and quotes");
    expect(html).toContain("<details");
  });
  it("says Rolling or No date listed when there is no upcoming date", async () => {
    expect(await row(bySlug("example-study-abroad-grant"))).toContain("Rolling");
    const none = await row(bySlug("example-exchange-partner"));
    expect(none).toContain("No date listed");
    expect(none).not.toContain("CC-friendly");
  });
  it("always has the Official page link and cost or stipend text", async () => {
    const p = bySlug("example-research-internship");
    const html = await row(p);
    expect(html).toContain(`href="${p.officialUrl}"`);
    expect(html).toContain("Official page");
    expect(html).toContain("$7,500 for ten weeks");
    expect(await row(bySlug("example-summer-session"))).toContain("$1,200 per course");
  });
  it("warns on a changed or unreachable page instead of claiming a check", async () => {
    const changed = decode(await row(bySlug("example-transfer-scholarship")));
    expect(changed).toContain("This page changed on");
    expect(changed).toContain("Update pending review");
    expect(decode(await row(bySlug("example-summer-session")))).toContain("Couldn't check automatically since");
  });
  it("escapes program text", async () => {
    const p = bySlug("example-summer-session");
    const html = await row({ ...p, name: `<b>x</b>" onfocus="alert(1)` });
    expect(html).toContain("&lt;b&gt;x&lt;/b&gt;");
    expect(html).not.toContain('onfocus="alert(1)');
  });
});

describe("ProgramFilters", () => {
  it("renders hidden, with real labels and the badge wording", async () => {
    const html = await render(ProgramFilters, { pathways: [{ pillar: "summer", title: "Summer Programs" }] });
    expect(html).toMatch(/id="program-filters"[^>]*hidden/);
    expect(html).toContain('for="f-q"');
    expect(html).toContain("Open to F-1 students only");
    for (const t of ["Open to F-1 students", "US citizens / PRs only", "Depends: check with program", "Not stated: ask the program"]) {
      expect(html).toContain(t);
    }
    expect(html).toContain("Summer Programs");
    for (const t of ["CC-friendly", "Paid", "In the next 30 days", "Name, A to Z", "Reset filters"]) expect(html).toContain(t);
  });
});

describe("Add to calendar on rows and facts", () => {
  const feed = "/resources/calendar/programs/example-summer-session.ics";
  it("sits in the row's side column, above the official page link", async () => {
    const html = await row(bySlug("example-summer-session"));
    const side = html.slice(html.indexOf('class="side"'), html.indexOf('class="more"'));
    expect(side).toContain(feed);
    expect(side.indexOf("Add to calendar")).toBeLessThan(side.indexOf('class="official"'));
  });
  it("sits beside the Official page button, with no id for the drawer to duplicate", async () => {
    const html = await facts(bySlug("example-summer-session"));
    expect(html.slice(html.indexOf('class="go"'))).toContain(feed);
    expect(html).not.toMatch(/\sid="/);
  });
  it("is left out when there is no upcoming date", async () => {
    expect(await row(bySlug("example-exchange-partner"))).not.toContain("Add to calendar");
    expect(await facts(bySlug("example-study-abroad-grant"))).not.toContain("Add to calendar");
  });
});
