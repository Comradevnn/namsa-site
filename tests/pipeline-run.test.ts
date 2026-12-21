// Whole pipeline runs with a fake reader (HANDOFF §17.8, §17.9): what is written where, and what is only proposed.
import { describe, expect, it } from "vitest";
import { evaluate } from "../pipeline/eval";
import { extract } from "../pipeline/extract";
import type { FetchResult } from "../pipeline/fetch";
import { reviewedPath, safeName, type Repo } from "../pipeline/files";
import { isDue, runPolicy, type PolicyReader } from "../pipeline/policy";
import { runPrograms } from "../pipeline/programs";
import { mayPublish } from "../pipeline/propose";
import { readPages } from "../pipeline/read";
import { MAX_BODY, fit, plain } from "../pipeline/report";
import { nextState } from "../pipeline/state";
import { isoWeek, weeklyDigest } from "../pipeline/digest";
import { trackerEvidence, trackerHash } from "../pipeline/trackers";
import { normalise } from "../pipeline/normalise";
import { programCheck } from "../src/lib/display-rule";
import { checksFileSchema, policySchema, programSchema, reviewedSourceSchema, updateSchema, type PolicyItem, type Program } from "../src/lib/schemas";

const TODAY = "2026-12-21";
const AT = "2026-12-21T15:00:00.000Z";
const URL = "https://www.example.edu/program/";
const filler = `<p>${"The program runs seminars and workshops for everyone who takes part. ".repeat(8)}</p>`;
const html = (...sentences: string[]) => `<html><head><title>Summer 2027</title></head><body><main>${sentences.map((s) => `<p>${s}</p>`).join("")}${filler}</main></body></html>`;
const OPEN = "International students are eligible to apply.";
const DUE = "The application deadline is February 1, 2027.";
const hashOf = (page: string) => extract(page, { today: TODAY }).evidenceHash;

const draft: Program = programSchema.parse({
  slug: "example",
  name: "Example Program",
  org: "Example University",
  pillar: "research",
  kind: "program",
  officialUrl: URL,
  summary: "Example Program, run by Example University.",
  deadlines: [],
  applicationStatus: "unknown",
  f1: { label: "unclear" },
  status: "draft",
  tags: [],
});
const published = (page: string, over: Partial<Program> = {}): Program => ({
  ...draft,
  status: "published",
  verifiedAt: "2026-12-01",
  approvedEvidenceHash: hashOf(page),
  f1: { label: "open", quote: OPEN, sourceUrl: URL, note: "Checked by phone." },
  deadlines: [{ label: "Main round", date: "2027-02-01", rolling: false, rawText: "February 1, 2027", quote: DUE }],
  ...over,
});
const repo = (over: Partial<Repo> = {}): Repo => ({ programs: [], policies: [], updates: [], sources: [], guides: [], checks: {}, runs: [], reviewed: {}, ...over });
const ok = (body: string, url = URL): FetchResult => ({ url, finalUrl: url, outcome: "ok", httpStatus: 200, body, fetcher: "fetch" });
const reader = (pages: Record<string, FetchResult | string>, data: unknown = { results: [] }): PolicyReader => ({
  page: (url) => {
    const p = pages[url];
    return Promise.resolve(p === undefined ? { url, outcome: "http_error", httpStatus: 404, fetcher: "fetch" } : typeof p === "string" ? ok(p, url) : p);
  },
  allowed: () => Promise.resolve(true),
  json: () => Promise.resolve({ outcome: "ok", httpStatus: 200, data }),
  sleep: () => Promise.resolve(),
});
const run = (r: Repo, pages: Record<string, FetchResult | string>) => runPrograms(r, reader(pages), { today: TODAY, at: AT });

describe("program check", () => {
  it("unchanged evidence: machine state only, nothing to review", async () => {
    const page = html(OPEN, DUE);
    const r = await run(repo({ programs: [published(page)] }), { [URL]: page });
    expect(r.files).toEqual({});
    expect(r.checks["program:example"]).toMatchObject({ lastOkAt: AT, latestEvidenceHash: hashOf(page), consecutiveFailures: 0 });
    expect(r.checks["program:example"]!.pendingSince).toBeUndefined();
    expect(programCheck(published(page), r.checks["program:example"])!.text).toBe("Checked 21 Dec 2026");
  });

  it("changed evidence: the site says so at once, and the change waits in the pull request", async () => {
    const before = html(OPEN, DUE);
    const program = published(before);
    const r = await run(repo({ programs: [program] }), { [URL]: html(OPEN, "The application deadline is February 15, 2027.") });
    expect(programCheck(program, r.checks["program:example"])!.kind).toBe("pending");
    const file = programSchema.parse(JSON.parse(r.files["src/content/programs/example.json"]!));
    expect(file.deadlines.map((d) => d.date)).toEqual(["2027-02-15"]);
    expect(file).toMatchObject({ status: "published", verifiedAt: TODAY, f1: { note: "Checked by phone." } }); // the approved label stays
    const update = updateSchema.parse(JSON.parse(r.files[`src/content/updates/${TODAY}-example.json`]!));
    expect(update.summary).toBe("Example Program: new date: application deadline 15 Feb 2027.");
    expect(r.body).toContain("| Deadlines | Main round: 1 Feb 2027 | Application deadline: 15 Feb 2027 |");
    expect(r.body).toContain("> The application deadline is February 15, 2027.");
  });

  it("keeps a volunteer's wording when only other sentences changed", async () => {
    const program = published(html(OPEN, DUE));
    const r = await run(repo({ programs: [program] }), { [URL]: html(OPEN, DUE, "The application fee is waived on request.") });
    const file = programSchema.parse(JSON.parse(r.files["src/content/programs/example.json"]!));
    expect(file.deadlines[0]!.label).toBe("Main round");
    expect(Object.keys(r.files)).toHaveLength(1); // no public change-log entry for wording alone
    expect(r.body).toContain("No fact changed");
  });

  it("proposes publishing a draft only on an explicit statement, or a hint that agrees with the research", async () => {
    const status = async (page: string, expectedF1?: string) => {
      const programs = [{ ...draft, ...(expectedF1 && { seedMeta: { expectedF1 } }) }];
      const r = await run(repo({ programs }), { [URL]: page });
      return programSchema.parse(JSON.parse(r.files["src/content/programs/example.json"]!)).status;
    };
    expect(await status(html(OPEN))).toBe("published");
    expect(await status(html(DUE))).toBe("draft");
    const hint = html("The program brings undergraduates from around the world to campus to apply their skills, whatever their visa.");
    expect(await status(hint)).toBe("draft");
    expect(await status(hint, "open")).toBe("published");
    expect(await status(hint, "restricted")).toBe("draft");
  });

  it("flags a label that disagrees with the research", async () => {
    const r = await run(repo({ programs: [{ ...draft, seedMeta: { expectedF1: "restricted" } }] }), { [URL]: html(OPEN) });
    expect(r.report.proposals[0]!.flags).toContain("disagrees_with_research");
  });

  it("a failed page changes no content and is listed after three failures", async () => {
    const page = html(OPEN, DUE);
    let checks = (await run(repo({ programs: [published(page)] }), { [URL]: page })).checks;
    for (let i = 0; i < 3; i++) {
      const r = await run(repo({ programs: [published(page)], checks }), {});
      checks = r.checks;
      expect(r.files).toEqual({});
      expect(r.report.manual).toHaveLength(i === 2 ? 1 : 0);
    }
    expect(programCheck(published(page), checks["program:example"])!.text).toBe("Couldn't check automatically since 21 Dec 2026. Use the official page.");
    expect(checksFileSchema.safeParse(checks).success).toBe(true);
  });

  it("a JavaScript shell is retried in a browser, then listed for a person", async () => {
    const shell = '<body><div id="root"></div></body>';
    const plainOnly = await run(repo({ programs: [draft] }), { [URL]: shell });
    expect(plainOnly.checks["program:example"]).toMatchObject({ fetcher: "browser", needsManualCheck: "js" });
    const withBrowser = await runPrograms(
      repo({ programs: [draft] }),
      { ...reader({ [URL]: shell }), browser: (url) => Promise.resolve({ ...ok(html(OPEN), url), fetcher: "browser" }) },
      { today: TODAY, at: AT },
    );
    expect(withBrowser.checks["program:example"]).toMatchObject({ fetcher: "browser", consecutiveFailures: 0 });
    expect(withBrowser.report.proposals[0]!.after.f1.label).toBe("open");
  });

  it("tells which guides cite a changed official page", async () => {
    const source = { id: "sits", kind: "guide_source" as const, label: "Study in the States", url: "https://www.example.gov/status", cadence: "weekly", relatesTo: [] };
    const guides = [{ slug: "maintaining-status", markdown: "See https://example.gov/status for more." }, { slug: "travel", markdown: "" }];
    const first = await run(repo({ sources: [source], guides }), { [source.url]: html("F-1 students must report a change of address within 10 days.") });
    const path = "data/reviewed/guide-sits.json";
    expect(first.body).not.toContain("Guide sources changed"); // a first look has nothing to compare with
    expect(first.checks["guide:sits"]!.pendingSince).toBeUndefined();
    const reviewed = { "guide:sits": reviewedSourceSchema.parse(JSON.parse(first.files[path]!)) };
    const second = await run(repo({ sources: [source], guides, reviewed, checks: first.checks }), { [source.url]: html("F-1 students must report a change of address within 14 days.") });
    expect(second.checks["guide:sits"]!.pendingSince).toBe(AT);
    expect(second.body).toMatch(/Cited by: maintaining\\-status\n/);
    expect(second.body).toContain("within 14 days");
    expect(second.body).toContain("within 10 days");
  });
});

describe("machine state", () => {
  const fail = (outcome: FetchResult["outcome"]): FetchResult => ({ url: URL, outcome, fetcher: "fetch" });
  it("keeps the first day a page differed, and drops it once approved", () => {
    const one = nextState(undefined, URL, { result: ok(""), evidenceHash: "b", approvedHash: "a" }, "2026-12-01T00:00:00Z");
    const two = nextState(one, URL, { result: ok(""), evidenceHash: "c", approvedHash: "a" }, "2026-12-08T00:00:00Z");
    expect(two.pendingSince).toBe("2026-12-01T00:00:00Z");
    expect(nextState(two, URL, { result: fail("timeout") }, AT)).toMatchObject({ pendingSince: "2026-12-01T00:00:00Z", latestEvidenceHash: "c", consecutiveFailures: 1 });
    expect(nextState(two, URL, { result: ok(""), evidenceHash: "c", approvedHash: "c" }, AT).pendingSince).toBeUndefined();
  });
  it("asks for a person after two blocks in a row, at once for robots, and starts afresh for a new address", () => {
    const one = nextState(undefined, URL, { result: fail("blocked") }, AT);
    expect(one.needsManualCheck).toBeUndefined();
    expect(nextState(one, URL, { result: fail("blocked") }, AT).needsManualCheck).toBe("blocked");
    expect(nextState(undefined, URL, { result: fail("robots") }, AT).needsManualCheck).toBe("robots");
    expect(nextState(one, "https://www.example.org/", { result: fail("timeout") }, AT).consecutiveFailures).toBe(1);
  });
});

describe("policy watch", () => {
  const item: PolicyItem = policySchema.parse({
    slug: "sample-rule",
    title: "Sample rule",
    status: "proposed",
    summary: "A made-up rule.",
    whoItAffects: "F-1 students",
    whatToDo: "Ask your DSO.",
    timeline: [{ date: "2026-10-01", event: "Proposed.", sourceUrl: null }],
    officialSources: [{ label: "Docket SAMPLE-2099-0001", url: "https://www.example.gov/rule" }],
    trackers: [],
    published: true,
    needsVerification: false,
    verifiedAt: "2026-12-01",
  });
  const fr = { id: "federal-register", kind: "federal_register_query" as const, label: "Federal Register", url: "https://www.federalregister.gov/api/v1/documents.json", cadence: "daily", relatesTo: ["*"], params: { agencies: ["sample"], terms: ["F-1"], since: "2026-12-01" } };
  const page = { id: "tracker", kind: "policy_page" as const, label: "Tracker", url: "https://www.example.org/tracker", cadence: "weekly", relatesTo: ["sample-rule"] };
  const doc = (n: string, title: string, docket: string[] = []) => ({ document_number: n, title, type: "Rule", abstract: "About F-1 students.", html_url: `https://www.federalregister.gov/d/${n}`, publication_date: "2026-12-18", effective_on: "2027-03-01", docket_ids: docket, agencies: [] });
  const watch = (r: Repo, pages: Record<string, string>, docs: unknown[] = []) => runPolicy(r, reader(pages, { results: docs }), { today: TODAY, at: AT });

  it("drafts a new document, unpublished, and marks it reviewed only through the pull request", async () => {
    const r = await watch(repo({ sources: [fr] }), {}, [doc("2099-1", "Sample rule for nonimmigrant students")]);
    const file = policySchema.parse(JSON.parse(r.files["src/content/policy/fr-2099-1.json"]!));
    expect(file).toMatchObject({ published: false, needsVerification: true, status: "final_not_yet_effective" });
    // Not merged yet, so the next run proposes it again; once merged, never again, even if the draft was deleted.
    expect(Object.keys((await watch(repo({ sources: [fr], checks: r.checks }), {}, [doc("2099-1", "Sample rule for nonimmigrant students")])).files)).toHaveLength(2);
    const reviewed = { "policy:federal-register": reviewedSourceSchema.parse(JSON.parse(r.files["data/reviewed/policy-federal-register.json"]!)) };
    expect((await watch(repo({ sources: [fr], reviewed }), {}, [doc("2099-1", "Sample rule for nonimmigrant students")])).files).toEqual({});
  });

  it("adds a timeline row to the item it belongs to, and never touches its status or summary", async () => {
    const r = await watch(repo({ sources: [fr], policies: [item] }), {}, [doc("2099-2", "A differently named final rule about F-1 students", ["SAMPLE-2099-0001"])]);
    const file = policySchema.parse(JSON.parse(r.files["src/content/policy/sample-rule.json"]!));
    expect(file.timeline).toHaveLength(2);
    expect({ ...file, timeline: item.timeline }).toEqual(item);
    expect(r.checks["policy:sample-rule"]!.pendingSince).toBe(AT);
    const after = await watch(repo({ sources: [fr], policies: [file], checks: r.checks }), {}, []);
    expect(after.checks["policy:sample-rule"]).toBeUndefined();
  });

  it("quotes what changed on a tracker page and only suggests a status", async () => {
    const old = html("The rule was proposed on October 1, 2026.");
    const units = trackerEvidence(normalise(old).lines);
    const reviewed = { "policy:tracker": { url: page.url, evidenceHash: trackerHash(units), reviewedAt: "2026-12-01", units } };
    const r = await watch(repo({ sources: [page], policies: [item], reviewed }), { [page.url]: html("The court vacated the rule on December 18, 2026.") });
    expect(Object.keys(r.files)).toEqual(["data/reviewed/policy-tracker.json"]);
    expect(r.body).toContain("> The court vacated the rule on December 18, 2026.");
    expect(r.body).toContain("> The rule was proposed on October 1, 2026.");
    expect(r.body).toContain("`vacated`");
    expect(r.checks["policy:tracker"]!.pendingSince).toBe(AT);
  });

  it("leaves weekly pages alone until they are due", () => {
    const checks = (day: string) => ({ "policy:tracker": { url: page.url, fetcher: "fetch" as const, lastFetchedAt: day, consecutiveFailures: 0 } });
    expect(isDue(page, checks("2026-12-18T00:00:00Z"), TODAY)).toBe(false);
    expect(isDue(page, checks("2026-12-15T00:00:00Z"), TODAY)).toBe(true);
    expect(isDue(page, {}, TODAY)).toBe(true);
  });

  it("reads a page again every run while its change waits for review", () => {
    const state = { url: page.url, fetcher: "fetch" as const, lastFetchedAt: "2026-12-20T00:00:00Z", lastOkAt: "2026-12-20T00:00:00Z", latestEvidenceHash: "x", consecutiveFailures: 0 };
    expect(isDue(page, { "policy:tracker": state }, TODAY, true)).toBe(false);
    expect(isDue(page, { "policy:tracker": state }, TODAY, false)).toBe(true);
    expect(isDue(page, { "policy:tracker": { ...state, pendingSince: "2026-12-20T00:00:00Z" } }, TODAY, true)).toBe(true);
  });
});

describe("the pull request's text", () => {
  it("shows page text word for word without letting it act", () => {
    const evil = "@someone see [this](https://evil.example) <img src=x> `code` #1 | cell";
    const out = plain(evil);
    expect(out).not.toMatch(/@someone|<img|\]\(|https:\/\//);
    expect(out).toContain("&lt;img src=x&gt;");
  });
  it("fits GitHub's limit and says when it was cut", () => {
    const body = fit(Array.from({ length: 5000 }, () => "a line of twenty chars or so"));
    expect(body.length).toBeLessThan(MAX_BODY + 300);
    expect(body).toContain("cut to fit GitHub's limit");
  });
  it("only ever builds safe file names", () => {
    expect(reviewedPath("guide:a-b")).toBe("data/reviewed/guide-a-b.json");
    for (const bad of ["../x", "a/b", "A", "", "a..b"]) expect(() => safeName(bad)).toThrow();
  });
});

describe("weekly digest", () => {
  const page = html(OPEN, DUE);
  it("carries approved changes and near deadlines, and no draft", () => {
    const near = published(page, { deadlines: [{ label: "Application deadline", date: "2027-01-05", rolling: false, rawText: "", quote: "" }] });
    const update = { date: "2026-12-20", entityType: "program" as const, sourceUrl: URL };
    const text = weeklyDigest(
      repo({
        programs: [near, { ...near, slug: "hidden", name: "Hidden", status: "draft" }],
        updates: [
          { ...update, entitySlug: "example", summary: "Example Program is now listed." },
          { ...update, entitySlug: "hidden", summary: "Hidden is now listed." },
        ],
      }),
      TODAY,
    )!;
    expect(text).toContain("- Example Program is now listed. https://");
    expect(text).toContain("- 5 Jan 2027: Example Program, application deadline (Open to F-1 students).");
    expect(text).not.toContain("Hidden");
    expect(weeklyDigest(repo(), TODAY)).toBeUndefined();
    // A message can't carry the site's warning, so a page that has changed since is left out.
    const changed = { url: URL, fetcher: "fetch" as const, lastFetchedAt: AT, latestEvidenceHash: "other", pendingSince: AT, consecutiveFailures: 0 };
    const listed = repo({ programs: [near] });
    expect(weeklyDigest(listed, TODAY)).toContain("5 Jan 2027");
    expect(weeklyDigest(listed, TODAY, { "program:example": changed })).toBeUndefined();
  });
  it("names ISO weeks", () => {
    expect([isoWeek("2026-12-21"), isoWeek("2027-01-01"), isoWeek("2027-01-04")]).toEqual(["2026-W52", "2026-W53", "2027-W01"]);
  });
});

describe("rule eval on the saved pages", () => {
  const rows = evaluate();
  it("has no wrong open or restricted label", () => {
    expect(rows.length).toBeGreaterThanOrEqual(10);
    expect(rows.filter((r) => r.verdict === "wrong")).toEqual([]);
  });
});

describe("what a merge may publish", () => {
  const f1 = (over: object) => ({ label: "open" as const, strong: true, flags: [], matches: [], ...over });
  it("needs a firm sentence, and never overrules NAMSA's research or a condition", () => {
    expect(mayPublish({}, f1({}))).toBe(true);
    expect(mayPublish({}, f1({ strong: false }))).toBe(false);
    expect(mayPublish({ seedMeta: { expectedF1: "open" } }, f1({ strong: false }))).toBe(true);
    expect(mayPublish({ seedMeta: { expectedF1: "restricted" } }, f1({}))).toBe(false);
    expect(mayPublish({ seedMeta: { expectedF1: "open" } }, f1({ flags: ["conditional"] }))).toBe(false);
    expect(mayPublish({}, f1({ label: "unclear" }))).toBe(false);
  });
});

describe("the headless browser is as polite as the fetcher", () => {
  const shell: FetchResult = { url: "https://app.example.org/", outcome: "ok", httpStatus: 200, body: "<div id=root></div>", fetcher: "fetch" };
  const read = async (finalUrl: string) => {
    const steps: string[] = [];
    const pages = await readPages([{ key: "k", url: shell.url, prefer: "browser" }], {
      page: async () => shell,
      allowed: async (url) => (steps.push(`robots ${url}`), !url.includes("private")),
      browser: async (url) => (steps.push(`load ${url}`), { ...shell, finalUrl, fetcher: "browser" }),
      sleep: async (ms) => void steps.push(`wait ${ms}`),
    });
    return { steps, outcome: pages.get("k")!.result.outcome };
  };
  it("waits between robots.txt and the page, and refuses a redirect to a closed path", async () => {
    expect((await read(shell.url)).steps).toEqual(["wait 1000", `robots ${shell.url}`, "wait 1000", `load ${shell.url}`]);
    expect((await read("https://app.example.org/private")).outcome).toBe("robots");
  });
});
