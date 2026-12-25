import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createFetcher } from "../pipeline/fetch";
import { listedHosts, onlyListedHosts } from "../pipeline/finder/crawl";
import { look, type LookOptions } from "../pipeline/finder/look";
import { NEW_DATE } from "../pipeline/finder/look-facts";
import { fileMemory, MOST_KNOWN, shortHash } from "../pipeline/finder/memory";
import type { Site } from "../pipeline/finder/sites";
import { factSchema, type Fact } from "../src/lib/schemas";

const A = "https://a.example.org";
const F = "https://facts.example.org";
const filler = "The office reads every form that comes in and answers each one by letter. ".repeat(8);
const welcome = ["Eligibility", "Malaysian citizen", "Currently pursuing a degree at a local or overseas university"];
const site = (over: Partial<Site> = {}): Site => ({ id: "a", start: [`${A}/`], lang: ["en"], subject: "sponsor", ...over });
const fact = (more: Record<string, unknown> = {}): Fact =>
  factSchema.parse({
    slug: "example", title: "Example", org: "Example", topic: "money", answer: "yes", who: "Anyone", readOn: "2026-12-24", status: "published",
    says: [{ quote: "Malaysian citizen", lang: "en", url: `${F}/p`, source: "Example" }],
    ...more,
  });

/** What a server holds: text lines and links with an ETag, a status, a redirect, or no answer. */
interface Held {
  lines?: string[];
  links?: string[];
  raw?: string;
  type?: string;
  status?: number;
  to?: string;
  down?: true;
  noTag?: true;
}
class World {
  day = "2027-02-01";
  clock = 0;
  calls: { url: string; asked: boolean; status: number }[] = [];
  constructor(readonly held: Record<string, Held>) {}
  readonly fetchImpl = (async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = String(input);
    const tag = new Headers(init.headers).get("if-none-match");
    const h = this.held[url] ?? { status: 404 };
    const reply = (status: number, body: string | null, headers: Record<string, string> = {}) => {
      this.calls.push({ url, asked: tag !== null, status });
      return new Response(body, { status, headers });
    };
    if (h.down) {
      this.calls.push({ url, asked: tag !== null, status: 0 });
      throw new TypeError("down");
    }
    if (h.to) return reply(302, null, { location: h.to });
    if (h.status) return reply(h.status, null);
    if (h.raw !== undefined) return reply(200, h.raw, { "content-type": h.type ?? "text/plain" });
    const body = `<title>${new URL(url).pathname}</title><nav>${(h.links ?? []).map((l) => `<a href="${l}">x</a>`).join("")}</nav><main>${[...(h.lines ?? []), `${url} ${filler}`].map((l) => `<p>${l}</p>`).join("")}</main>`;
    const etag = `"${shortHash(`${A}/${encodeURIComponent(body).slice(0, 400)}`)}${body.length}"`;
    if (tag === etag) return reply(304, null);
    return reply(200, body, { "content-type": "text/html", ...(h.noTag ? {} : { etag }) });
  }) as typeof fetch;
  /** Pages read in full, and asked for with validators, since the last call. */
  take() {
    const pages = this.calls.filter((c) => !/robots\.txt|\.xml$/.test(c.url));
    this.calls = [];
    return { full: pages.filter((c) => c.status === 200).map((c) => c.url), asked: pages.filter((c) => c.asked).map((c) => c.url), all: pages.map((c) => c.url) };
  }
}

let dir: string;
beforeEach(() => void (dir = mkdtempSync(join(tmpdir(), "look-test-"))));
afterEach(() => rmSync(dir, { recursive: true, force: true }));

function run(w: World, facts: Fact[], sites: Site[], options: LookOptions & { maxRequests?: number; silentAfter?: number } = {}) {
  const hosts = [...sites, { start: facts.flatMap((f) => [...f.says, ...f.dates].map((s) => s.url)) }];
  const now = () => w.clock;
  const fetcher = createFetcher({ userAgent: "TestBot/1.0", fetchImpl: onlyListedHosts(hosts, w.fetchImpl), now, sleep: async (ms) => void (w.clock += ms), concurrency: 10, silentAfter: options.silentAfter ?? 2 });
  const out = () => fetcher.stats().requests >= (options.maxRequests ?? 3000);
  return look(facts, sites, fileMemory(dir), { fetcher, isListed: listedHosts(hosts), today: w.day, out, now }, { ...options, now });
}
const factPages = () => fileMemory(dir).factPages().pages;
const memoryOf = (id = "a") => fileMemory(dir).site(id);
const files = () => ["pages.json", ...(existsSync(join(dir, "sites")) ? readdirSync(join(dir, "sites")) : []).map((f) => `sites/${f}`)].map((f) => readFileSync(join(dir, f), "utf8"));
const sitemap = (...pages: [path: string, date?: string][]): Held => ({ raw: `<urlset>${pages.map(([p, d]) => `<url><loc>${A}${p}</loc>${d ? `<lastmod>${d}</lastmod>` : ""}</url>`).join("")}</urlset>` });

describe("pages behind facts", () => {
  it("a 304 keeps an old finding alive, without remembering the page's words", async () => {
    const w = new World({ [`${F}/p`]: { lines: ["Applications for 2027 are closed.", ...welcome] } });
    const first = await run(w, [fact()], []);
    expect(first.factPages[0]!.findings).toEqual([expect.objectContaining({ why: "closed or stopped, by", seen: "Applications for 2027 are closed." })]);
    expect(files()[0]).not.toMatch(/2027 are closed/);
    w.take();
    w.day = "2027-02-08";
    const second = await run(w, [fact()], []);
    expect(w.take()).toEqual({ full: [], asked: [`${F}/p`], all: [`${F}/p`] });
    expect(second.factPages[0]!.findings).toEqual([{ slug: "example", why: "closed or stopped, by", since: "2027-02-01", words: expect.stringMatching(/^[0-9a-f]{12}$/) }]);
    expect(Object.values(factPages())[0]).toMatchObject({ read: "2027-02-01", confirmed: "2027-02-08" });
  });
  it("another closing on the same page is news again", async () => {
    const w = new World({ [`${F}/p`]: { lines: ["Applications for 2027 are closed.", ...welcome] } });
    await run(w, [fact()], []);
    w.day = "2027-02-08";
    w.held[`${F}/p`] = { lines: ["Applications for 2027 are closed.", "The programme has been discontinued.", ...welcome] };
    expect((await run(w, [fact()], [])).factPages[0]!.findings.map((f) => f.since)).toEqual(["2027-02-01", "2027-02-08"]);
  });
  it("a lost quote is found, and gone from the list once it is back", async () => {
    const w = new World({ [`${F}/p`]: { lines: ["Eligibility"] } });
    expect((await run(w, [fact()], [])).factPages[0]!.findings).toEqual([{ slug: "example", why: "no longer on", quote: "Malaysian citizen", since: w.day }]);
    w.held[`${F}/p`] = { lines: welcome };
    expect((await run(w, [fact()], [])).factPages[0]!.findings).toEqual([]);
  });
  it("an edited fact is a new question: the page is read in full", async () => {
    const w = new World({ [`${F}/p`]: { lines: welcome } });
    await run(w, [fact()], []);
    w.take();
    const edited = fact({ says: [{ quote: "Open to everyone", lang: "en", url: `${F}/p`, source: "Example" }] });
    const { factPages: pages } = await run(w, [edited], []);
    expect(w.take()).toMatchObject({ full: [`${F}/p`], asked: [] });
    expect(pages[0]!.findings).toMatchObject([{ why: "no longer on", quote: "Open to everyone" }]);
  });
  it("a new date for applying is found, until it is over", async () => {
    const w = new World({ [`${F}/p`]: { lines: [...welcome, "The closing date is 5 February 2027."] } });
    expect((await run(w, [fact()], [])).factPages[0]!.findings).toMatchObject([{ why: NEW_DATE, date: "2027-02-05" }]);
    w.day = "2027-02-08";
    expect((await run(w, [fact()], [])).factPages[0]!.findings).toEqual([]);
  });
  it("the quote of a coming date counts, that of a past one doesn't", async () => {
    const w = new World({ [`${F}/p`]: { lines: welcome }, [`${F}/dates`]: {} });
    const dated = fact({ dates: [{ label: "Closes", date: "2027-02-05", quote: "Apply by 5 February.", url: `${F}/dates` }] });
    const found = async () => (await run(w, [dated], [])).factPages.flatMap((p) => p.findings);
    expect(await found()).toMatchObject([{ why: "no longer on", quote: "Apply by 5 February." }]);
    w.day = "2027-02-08";
    expect(await found()).toEqual([]);
  });
  it("a page that differs at every visit is no news while our quotes stand", async () => {
    const w = new World({ [`${F}/p`]: { lines: [...welcome, "Visitor 1"], noTag: true } });
    await run(w, [fact()], []);
    w.held[`${F}/p`]!.lines = [...welcome, "Visitor 2"];
    expect((await run(w, [fact()], [])).factPages[0]!.findings).toEqual([]);
  });
  it("a page not found is a finding; a page for a browser, a refusal and another site are not", async () => {
    const urls = ["gone", "shell", "blocked", "moved"].map((p) => `${F}/${p}`);
    const w = new World({ [urls[1]!]: { raw: '<div id="root"></div>', type: "text/html" }, [urls[2]!]: { status: 403 }, [urls[3]!]: { to: "https://evil.example/x" } });
    const facts = urls.map((url, i) => fact({ slug: `f${i}`, says: [{ quote: "Malaysian citizen", lang: "en", url, source: "x" }] }));
    const { factPages: pages } = await run(w, facts, []);
    const by = Object.fromEntries(pages.map((p) => [p.url.split("/").at(-1), p]));
    expect(by.gone!.findings).toMatchObject([{ slug: "f0", why: "page not found:" }]);
    expect(by.shell).toMatchObject({ findings: [], failed: { why: "js", inARow: 1 } });
    expect(by.blocked).toMatchObject({ findings: [], failed: { why: "blocked" } });
    expect(by.moved).toMatchObject({ findings: [], failed: { why: "moved", to: "https://evil.example/x" } });
    expect(w.calls.some((c) => c.url.includes("evil"))).toBe(false);
  });
  const many = (...paths: string[]) => paths.map((p) => fact({ slug: `f${p}`, says: [{ quote: "Malaysian citizen", lang: "en", url: `${F}/${p}`, source: "x" }] }));
  it("a host that falls silent is asked twice; what we knew stays, and the pages not asked are left for next time", async () => {
    const w = new World(Object.fromEntries([1, 2, 3, 4].map((i) => [`${F}/${i}`, { lines: ["x"] }])));
    const facts = many("1", "2", "3", "4");
    await run(w, facts, []);
    const before = factPages();
    w.take();
    for (const h of Object.values(w.held)) h.down = true;
    const { factPages: pages, factPagesLeft } = await run(w, facts, []);
    expect(w.take().all).toHaveLength(2);
    expect(factPagesLeft).toBe(2);
    expect(pages.map((p) => p.failed)).toEqual(Array(2).fill({ why: "silent", inARow: 1 }));
    expect(pages.every((p) => p.findings.length === 1)).toBe(true);
    expect(Object.values(factPages()).map((p) => p.failures).sort()).toEqual([0, 0, 1, 1]);
    expect(Object.entries(factPages()).map(([k, p]) => [k, { ...p, failures: 0 }])).toEqual(Object.entries(before));
  });
  it("pages that never answer don't keep us from the others on their host", async () => {
    const facts = many("1", "2", "3", "4");
    const w = new World({ [`${F}/1`]: { down: true }, [`${F}/2`]: { down: true }, [`${F}/3`]: { lines: welcome }, [`${F}/4`]: { lines: welcome } });
    await run(w, facts, []);
    w.take();
    w.day = "2027-02-08";
    await run(w, facts, []);
    expect(w.take().full).toEqual([`${F}/3`, `${F}/4`]);
  });
  it("believes a server's 'not changed' for eight weeks, then reads the page itself", async () => {
    const w = new World({ [`${F}/p`]: { lines: welcome } });
    await run(w, [fact()], []);
    w.take();
    w.day = "2027-03-29";
    await run(w, [fact()], []);
    expect(w.take()).toMatchObject({ full: [], asked: [`${F}/p`] });
    w.day = "2027-04-05";
    await run(w, [fact()], []);
    expect(w.take()).toMatchObject({ full: [`${F}/p`], asked: [] });
    expect(Object.values(factPages())[0]).toMatchObject({ read: "2027-04-05" });
  });
  it("what a spent budget leaves stays as it was, and goes first next time", async () => {
    const facts = [1, 2, 3].map((i) => fact({ slug: `f${i}`, says: [{ quote: "Malaysian citizen", lang: "en", url: `${F}/${i}`, source: "x" }] }));
    const w = new World(Object.fromEntries([1, 2, 3].map((i) => [`${F}/${i}`, { lines: welcome }])));
    expect((await run(w, facts, [], { maxRequests: 2 })).factPagesLeft).toBe(2);
    expect(Object.keys(factPages())).toEqual(["facts.example.org/1"]);
    w.take();
    w.day = "2027-02-08";
    await run(w, facts, [], { maxRequests: 3 });
    expect(w.take().all).toEqual([`${F}/2`, `${F}/3`]);
    expect(factPages()["facts.example.org/1"]!.confirmed).toBe("2027-02-01");
  });
  it("forgets a page no fact stands on, but not in a trial of other addresses", async () => {
    const w = new World({ [`${F}/p`]: { lines: welcome } });
    await run(w, [fact()], []);
    await run(w, [fact()], [], { wanted: () => false });
    expect(Object.keys(factPages())).toHaveLength(1);
    await run(w, [], []);
    expect(factPages()).toEqual({});
  });
});

describe("new pages on a site with a sitemap", () => {
  const world = () =>
    new World({
      [`${A}/sitemap.xml`]: sitemap(["/scholarships/one", "2026-05-01"], ["/scholarships/two", "2026-06-01"], ["/about", "2026-07-01"]),
      [`${A}/scholarships/one`]: { lines: welcome },
      [`${A}/scholarships/two`]: {},
    });
  it("the first look lists nothing, unless it is asked to", async () => {
    const w = world();
    const first = await run(w, [], [site()]);
    expect(first).toMatchObject({ looks: [], sites: [{ id: "a", first: true, read: 2 }] });
    expect(memoryOf()).toMatchObject({ looked: w.day, by: "sitemap", known: [`${A}/scholarships/one`, `${A}/scholarships/two`].map(shortHash).sort() });
    rmSync(dir, { recursive: true });
    expect((await run(w, [], [site()], { listFirst: true })).looks.map((l) => l.page.url)).toEqual([`${A}/scholarships/one`]);
  });
  it("a second look on an unchanged world reads nothing in full and writes the same files, but for the days", async () => {
    const w = world();
    w.held[`${F}/p`] = { lines: welcome };
    await run(w, [fact()], [site()]);
    const before = files();
    w.take();
    w.day = "2027-02-08";
    const second = await run(w, [fact()], [site()]);
    expect(w.take().full).toEqual([]);
    expect(second).toMatchObject({ looks: [], sites: [{ first: false }] });
    const noDays = (s: string) => s.replace(/"(confirmed|looked)": "[\d-]+"/g, "$1");
    expect(files().map(noDays)).toEqual(before.map(noDays));
    expect(files()).not.toEqual(before);
  });
  it("lists a page it didn't know, and one that changed since, once", async () => {
    const w = world();
    await run(w, [], [site()]);
    w.take();
    w.day = "2027-02-08";
    w.held[`${A}/scholarships/two`] = { lines: ["Who may apply", ...welcome.slice(1)] };
    w.held[`${A}/scholarships/new`] = { lines: ["Eligibility", "Malaysian citizens studying at any university overseas"] };
    w.held[`${A}/sitemap.xml`] = sitemap(["/scholarships/one", "2026-05-01"], ["/scholarships/two", "2027-02-05"], ["/scholarships/new"]);
    const second = await run(w, [], [site()]);
    expect(second.looks.map((l) => l.page.url).sort()).toEqual([`${A}/scholarships/new`, `${A}/scholarships/two`]);
    expect(w.take().all.sort()).toEqual([`${A}/scholarships/new`, `${A}/scholarships/two`]);
    w.day = "2027-02-15";
    expect((await run(w, [], [site()])).looks).toEqual([]);
    expect(w.take().all).toEqual([]);
  });
  it("a page that changed on the day of the last look is read again", async () => {
    const w = world();
    await run(w, [], [site()]);
    w.take();
    w.held[`${A}/scholarships/two`] = { lines: ["Who may apply", ...welcome.slice(1)] };
    w.held[`${A}/sitemap.xml`] = sitemap(["/scholarships/one", "2026-05-01"], ["/scholarships/two", w.day]);
    w.day = "2027-02-08";
    expect((await run(w, [], [site()])).looks.map((l) => l.page.url)).toEqual([`${A}/scholarships/two`]);
  });
  it("new pages that turn us away don't keep us from the others", async () => {
    const w = world();
    await run(w, [], [site()]);
    w.held[`${A}/sitemap.xml`] = sitemap(["/malaysia/scholarships/x"], ["/malaysia/scholarships/y"], ["/scholarships/new"]);
    w.held[`${A}/malaysia/scholarships/x`] = w.held[`${A}/malaysia/scholarships/y`] = { status: 403 };
    w.held[`${A}/scholarships/new`] = { lines: ["Eligibility", "Malaysian citizens studying at any university overseas"] };
    expect((await run(w, [], [site()])).sites[0]!.failed).toEqual({ why: "blocked", inARow: 1 });
    expect((await run(w, [], [site()])).looks.map((l) => l.page.url)).toEqual([`${A}/scholarships/new`]);
  });
  it("a day that all pages share says nothing", async () => {
    const w = world();
    await run(w, [], [site()]);
    w.take();
    w.day = "2027-02-08";
    w.held[`${A}/sitemap.xml`] = sitemap(["/scholarships/one", "2027-02-07"], ["/scholarships/two", "2027-02-07"], ["/about", "2027-02-07"]);
    await run(w, [], [site()]);
    expect(w.take().all).toEqual([]);
  });
  it("reads twenty pages at most; the others stay new for the next look", async () => {
    const w = world();
    await run(w, [], [site()]);
    const paths = Array.from({ length: 25 }, (_, i) => `/scholarships/n${i}`);
    for (const p of paths) w.held[A + p] = {};
    w.held[`${A}/sitemap.xml`] = sitemap(...paths.map((p): [string] => [p]));
    w.take();
    expect((await run(w, [], [site()])).sites[0]).toMatchObject({ read: 20, waiting: 5, cut: false });
    const one = w.take().all;
    expect((await run(w, [], [site()])).sites[0]).toMatchObject({ read: 5, waiting: 0 });
    expect(new Set([...one, ...w.take().all]).size).toBe(25);
  });
  it("a spent budget leaves a site untouched at its first look, and never marks an unread page as seen", async () => {
    const w = world();
    expect((await run(w, [], [site()], { maxRequests: 3 })).sites[0]).toMatchObject({ cut: true });
    expect(memoryOf()).toEqual({ failures: 0, known: [], pages: {} });
    await run(w, [], [site()]);
    w.held[`${A}/sitemap.xml`] = sitemap(["/scholarships/x"], ["/scholarships/y"]);
    w.held[`${A}/scholarships/x`] = w.held[`${A}/scholarships/y`] = {};
    expect((await run(w, [], [site()], { maxRequests: 3 })).sites[0]).toMatchObject({ cut: true, waiting: 1 });
    expect(memoryOf()).toMatchObject({ cut: true });
    expect(memoryOf().known).toHaveLength(3);
    w.take();
    await run(w, [], [site()]);
    expect(w.take().all).toHaveLength(1);
    expect(memoryOf().cut).toBeUndefined();
  });
  it("remembers two thousand addresses, and the ones without room are never news", async () => {
    const w = world();
    const paths = Array.from({ length: MOST_KNOWN + 50 }, (_, i): [string] => [`/scholarships/p${i}`]);
    w.held[`${A}/sitemap.xml`] = sitemap(...paths);
    await run(w, [], [site()]);
    expect(memoryOf().known).toHaveLength(MOST_KNOWN);
    w.take();
    const again = await run(w, [], [site()]);
    expect(again.sites[0]).toMatchObject({ first: false, read: 0, waiting: 0 });
    expect(w.take().all).toEqual([]);
  });
  it("a site that asks for a long pause gets three minutes, and its first look still counts", async () => {
    const w = world();
    const paths = Array.from({ length: 30 }, (_, i) => `/scholarships/n${i}`);
    for (const p of paths) w.held[A + p] = {};
    w.held[`${A}/robots.txt`] = { raw: "User-agent: *\nCrawl-delay: 30" };
    w.held[`${A}/sitemap.xml`] = sitemap(...paths.slice(0, 20).map((p): [string] => [p]));
    const { sites } = await run(w, [], [site()]);
    expect(sites[0]).toMatchObject({ first: true, cut: false });
    expect(sites[0]!.read).toBeGreaterThan(1);
    expect(w.clock).toBeLessThanOrEqual(210_000);
    expect(memoryOf().known).toHaveLength(20);
    w.held[`${A}/sitemap.xml`] = sitemap(...paths.map((p): [string] => [p]));
    const second = (await run(w, [], [site()])).sites[0]!;
    expect(second).toMatchObject({ first: false, cut: false });
    expect(second.read + second.waiting).toBe(10);
  });
  it("sitemap files take half of a site's time at most, so that pages have their turn", async () => {
    const w = world();
    w.held[`${A}/robots.txt`] = { raw: "User-agent: *\nCrawl-delay: 30" };
    w.held[`${A}/sitemap.xml`] = { raw: `<sitemapindex>${Array.from({ length: 9 }, (_, i) => `<sitemap><loc>${A}/s${i}.xml</loc></sitemap>`).join("")}</sitemapindex>` };
    for (let i = 0; i < 9; i++) w.held[`${A}/s${i}.xml`] = sitemap([`/scholarships/n${i}`]);
    for (let i = 0; i < 9; i++) w.held[`${A}/scholarships/n${i}`] = {};
    expect((await run(w, [], [site()])).sites[0]!.read).toBeGreaterThan(0);
    expect(memoryOf().partial).toBe(true);
  });
  it("a sitemap out of reach for a week is a failure, not a new site", async () => {
    const w = world();
    await run(w, [], [site()]);
    const before = memoryOf();
    w.held[`${A}/sitemap.xml`] = { status: 403 };
    expect((await run(w, [], [site()])).sites[0]!.failed).toEqual({ why: "blocked", inARow: 1 });
    expect(memoryOf()).toEqual({ ...before, failures: 1 });
  });
});

describe("new pages on a site without a sitemap", () => {
  const world = () => new World({ [`${A}/`]: { links: ["/scholarships", "/about"] }, [`${A}/scholarships`]: { links: ["/scholarships/old"] }, [`${A}/scholarships/old`]: {} });
  it("come from the start pages and the best pages, asked again with their validators", async () => {
    const w = world();
    expect((await run(w, [], [site()])).sites[0]).toMatchObject({ first: true, read: 3 });
    w.take();
    expect((await run(w, [], [site()])).looks).toEqual([]);
    expect(w.take()).toMatchObject({ full: [], asked: { length: 3 }, all: { length: 3 } });
    w.held[`${A}/scholarships`]!.links!.push("/scholarships/new");
    w.held[`${A}/scholarships/new`] = { lines: welcome };
    expect((await run(w, [], [site()])).looks.map((l) => l.page.url)).toEqual([`${A}/scholarships/new`]);
    w.take();
    expect((await run(w, [], [site()])).looks).toEqual([]);
    expect(w.take().full).toEqual([]);
  });
  it("links nobody got to come back, though their page hasn't changed since", async () => {
    const w = world();
    await run(w, [], [site()]);
    const more = Array.from({ length: 25 }, (_, i) => `/scholarships/n${i}`);
    for (const p of more) w.held[A + p] = {};
    w.held[`${A}/scholarships`]!.links!.push(...more);
    const read = new Set<string>();
    for (let i = 0; i < 3; i++) {
      w.take();
      await run(w, [], [site()]);
      for (const u of w.take().all) read.add(u);
    }
    expect(more.filter((p) => !read.has(A + p))).toEqual([]);
  });
  it("tells a site that is silent from one that forbids, and learns nothing false from either", async () => {
    const w = world();
    await run(w, [], [site()]);
    const before = memoryOf();
    w.held[`${A}/robots.txt`] = { down: true };
    expect((await run(w, [], [site()])).sites[0]!.failed).toEqual({ why: "silent", inARow: 1 });
    expect((await run(w, [], [site()])).sites[0]!.failed).toEqual({ why: "silent", inARow: 2 });
    w.held[`${A}/robots.txt`] = { raw: "User-agent: *\nDisallow: /" };
    expect((await run(w, [], [site()])).sites[0]!.failed).toEqual({ why: "robots", inARow: 3 });
    expect(memoryOf()).toEqual({ ...before, failures: 3 });
  });
  it("a first look whose start page fails learns nothing", async () => {
    const w = new World({ [`${A}/`]: { status: 500 } });
    expect((await run(w, [], [site()])).sites[0]!.failed).toEqual({ why: "trouble", inARow: 1 });
    expect(memoryOf().looked).toBeUndefined();
  });
});
