import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createFetcher, type FetcherOptions } from "../pipeline/fetch";
import { scoreLink } from "../pipeline/finder/frontier";
import type { LookResult } from "../pipeline/finder/look";
import { datesPassed } from "../pipeline/finder/look-facts";
import { lookReport } from "../pipeline/finder/look-report";
import { fileMemory, shortHash } from "../pipeline/finder/memory";
import { worthALook, type Look } from "../pipeline/finder/propose";
import { ownDates, parseSitemap, readSitemaps } from "../pipeline/finder/sitemap";
import type { Site } from "../pipeline/finder/sites";
import { factSchema } from "../src/lib/schemas";

const A = "https://a.example.org";
const B = "https://b.example.org";
const today = "2027-02-01";
type Route = (headers: Headers) => Response | Promise<Response>;
const ok = (body: string | Uint8Array, headers: Record<string, string> = {}): Route => () => new Response(body as BodyInit, { headers: { "content-type": "text/html", ...headers } });
const status = (code: number, headers = {}): Route => () => new Response(null, { status: code, headers });

function web(routes: Record<string, Route>, options: Partial<FetcherOptions> = {}) {
  let clock = 0;
  const calls: { url: string; headers: Headers }[] = [];
  const fetchImpl = (async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = String(input);
    const headers = new Headers(init.headers);
    calls.push({ url, headers });
    if (routes[url]) return routes[url](headers);
    if (url.endsWith("/robots.txt")) return new Response("", { status: 404 });
    throw new TypeError("no such host");
  }) as typeof fetch;
  const fetcher = createFetcher({ userAgent: "TestBot/1.0", fetchImpl, now: () => clock, sleep: async (ms) => void (clock += ms), ...options });
  return { fetcher, calls, urls: () => calls.map((c) => c.url) };
}

describe("asking only for what changed", () => {
  const known = { url: `${A}/p`, etag: '"1"', lastModified: "Mon, 01 Feb 2027 00:00:00 GMT" };
  it("sends the validators, and a 304 is unchanged; without validators a 304 is an error", async () => {
    const { fetcher, calls } = web({ [`${A}/p`]: status(304) });
    expect((await fetcher.page(`${A}/p`, known)).outcome).toBe("unchanged");
    expect(calls[1]!.headers.get("if-none-match")).toBe('"1"');
    expect(calls[1]!.headers.get("if-modified-since")).toBe(known.lastModified);
    expect((await fetcher.page(`${A}/p`)).outcome).toBe("http_error");
    expect((await fetcher.pdf(`${A}/p`, known)).outcome).toBe("unchanged");
  });
  it("never sends them to another hop", async () => {
    const { fetcher, calls } = web({ [`${A}/p`]: status(302, { location: `${B}/q` }), [`${B}/q`]: ok("x") });
    await fetcher.page(`${A}/p`, known);
    await fetcher.page(`${A}/p`, { ...known, url: `${B}/q` });
    expect(calls.filter((c) => c.headers.has("if-none-match")).map((c) => c.url)).toEqual([`${A}/p`, `${B}/q`]);
  });
  it("hands on short printable validators only, and counts requests and bytes", async () => {
    const { fetcher } = web({ [`${A}/p`]: ok("12345", { etag: '"x"', "last-modified": "y" }), [`${A}/q`]: ok("", { etag: "x".repeat(201), "last-modified": "\u00e9" }) });
    expect(await fetcher.page(`${A}/p`)).toMatchObject({ etag: '"x"', lastModified: "y" });
    const bad = await fetcher.page(`${A}/q`);
    expect([bad.etag, bad.lastModified]).toEqual([undefined, undefined]);
    expect(fetcher.stats()).toEqual({ requests: 3, bytes: 5 });
  });
  it("drops a Last-Modified that is only the time of the visit", async () => {
    const at = { "last-modified": "Mon, 01 Feb 2027 10:00:00 GMT" };
    const { fetcher } = web({ [`${A}/p`]: ok("x", { ...at, date: "Mon, 01 Feb 2027 10:00:02 GMT" }), [`${A}/q`]: ok("x", { ...at, date: "Tue, 02 Feb 2027 10:00:00 GMT" }) });
    expect((await fetcher.page(`${A}/p`)).lastModified).toBeUndefined();
    expect((await fetcher.page(`${A}/q`)).lastModified).toBe(at["last-modified"]);
  });
  it("tells a silent robots.txt from one that forbids", async () => {
    const down = web({});
    const silent = { [`${A}/robots.txt`]: () => Promise.reject(new TypeError("down")) };
    expect(await web(silent).fetcher.page(`${A}/p`)).toMatchObject({ outcome: "robots", silent: true });
    expect((await web({ [`${A}/robots.txt`]: status(503) }).fetcher.robots(A)).silent).toBe(true);
    const no = await web({ [`${A}/robots.txt`]: ok("User-agent: *\nDisallow: /") }).fetcher.page(`${A}/p`);
    expect(no.outcome).toBe("robots");
    expect(no.silent).toBeUndefined();
    expect(down.calls).toHaveLength(0);
  });
  it("asks a host nothing more after two failures in a row, and an answer in between starts the count again", async () => {
    const { fetcher, urls } = web({ [`${A}/ok`]: ok("x") }, { silentAfter: 2 });
    for (const path of ["/1", "/ok", "/2", "/3", "/4", "/ok"]) await fetcher.page(A + path);
    expect(urls().slice(1)).toEqual(["/1", "/ok", "/2", "/3"].map((p) => A + p));
  });
  it("counts one slow page once, though it was asked twice, and says when it didn't ask at all", async () => {
    const slow = () => new Promise<Response>(() => undefined);
    const { fetcher, urls } = web({ [`${A}/slow`]: slow, [`${A}/slower`]: slow, [`${A}/ok`]: ok("x") }, { silentAfter: 2, timeoutMs: 5 });
    expect(await fetcher.page(`${A}/slow`)).toMatchObject({ outcome: "timeout" });
    expect((await fetcher.page(`${A}/ok`)).outcome).toBe("ok");
    for (const path of ["/slow", "/slower"]) expect((await fetcher.page(A + path)).skipped).toBeUndefined();
    expect(await fetcher.page(`${A}/ok`)).toMatchObject({ outcome: "network", skipped: true });
    expect(urls().filter((u) => u.endsWith("/ok"))).toHaveLength(1);
  });
  it("reads a sitemap plain or packed, up to 10 MB unpacked", async () => {
    const { fetcher } = web({ [`${A}/1`]: ok("<urlset>"), [`${A}/2`]: ok(gzipSync("<urlset>")), [`${A}/3`]: ok(gzipSync(Buffer.alloc(10_000_001))), [`${A}/4`]: ok(new Uint8Array(10_000_001)) });
    expect((await fetcher.sitemap(`${A}/1`)).body).toBe("<urlset>");
    expect((await fetcher.sitemap(`${A}/2`)).body).toBe("<urlset>");
    expect((await fetcher.sitemap(`${A}/3`)).outcome).toBe("too_large");
    expect((await fetcher.sitemap(`${A}/4`)).outcome).toBe("too_large");
  });
});

describe("a sitemap", () => {
  const site: Site = { id: "a", start: [`${A}/en`], within: ["/en"], lang: ["en"], subject: "sponsor" };
  const url = (loc: string, date?: string) => `<url><loc>${loc}</loc>${date ? `<lastmod>${date}</lastmod>` : ""}</url>`;
  const read = (routes: Record<string, Route>) => {
    const w = web(routes);
    return readSitemaps(site, w.fetcher, today, () => false).then((map) => ({ map, urls: w.urls() }));
  };
  it("is scanned for its addresses and days; pictures, entities and stray tags are nothing", () => {
    const xml = `<!DOCTYPE x [<!ENTITY e SYSTEM "file:///etc/passwd">]><urlset>
      <url><loc> <![CDATA[${A}/en/1?a=1&b=2]]> </loc><image:image><image:loc>${A}/x.jpg</image:loc></image:image><lastmod>2027-01-05T10:00:00Z</lastmod></url>
      ${url(`${A}/en/2?a=1&amp;b=2`)}<url><loc>&e;</loc></url><loc>${A}/en/stray</loc><url></url></urlset>`;
    expect(parseSitemap(xml).pages).toEqual([{ url: `${A}/en/1?a=1&b=2`, date: "2027-01-05" }, { url: `${A}/en/2?a=1&b=2` }, { url: "&e;" }]);
  });
  it("with a million entries, or a million open tags, ends quickly", () => {
    expect(parseSitemap(url(`${A}/en/1`).repeat(100_000))).toMatchObject({ more: true, pages: { length: 50_000 } });
    const began = Date.now();
    expect(parseSitemap("<url><loc".repeat(1_000_000)).pages).toEqual([]);
    expect(Date.now() - began).toBeLessThan(3000);
  });
  it("has days worth something only when they differ from page to page", () => {
    const dates = (...d: string[]) => ownDates(d.map((date, i) => ({ url: String(i), date })), today).map((p) => p.date);
    expect(dates("2027-01-05", "2027-01-05", "2027-01-05")).toEqual([undefined, undefined, undefined]);
    expect(dates("2027-01-05", "2027-01-05", "2027-01-05", "2026-01-01")).toEqual([undefined, undefined, undefined, "2026-01-01"]);
    expect(dates("2027-01-05", "2026-01-01")).toEqual(["2027-01-05", "2026-01-01"]);
    expect(dates("2099-01-01", "2026-01-01")).toEqual([undefined, "2026-01-01"]);
  });
  it("index that names itself, other hosts and files is followed once, newest first, inside the site", async () => {
    const entry = (loc: string, date: string) => `<sitemap><loc>${loc}</loc><lastmod>${date}</lastmod></sitemap>`;
    const { map, urls } = await read({
      [`${A}/robots.txt`]: ok(`Sitemap: ${A}/index.xml\nSitemap: ${B}/index.xml`),
      [`${A}/index.xml`]: ok(entry(`${A}/index.xml`, "2027-01-31") + entry("file:///etc/passwd", "2027-01-30") + entry(`${B}/s.xml`, "2027-01-29") + entry(`${A}/old.xml`, "2020-01-01") + entry(`${A}/new.xml`, "2027-01-28")),
      [`${A}/new.xml`]: ok(url(`${A}/en/new`) + url(`${A}/fr/new`) + url(`${B}/en/x`)),
      [`${A}/old.xml`]: ok(url(`${A}/en/old`)),
    });
    expect(urls).toEqual([`${A}/robots.txt`, `${A}/index.xml`, `${A}/new.xml`, `${A}/old.xml`]);
    const [index, fresh, old] = ["index", "new", "old"].map((name) => shortHash(`${A}/${name}.xml`));
    expect(map).toEqual({ pages: [{ url: `${A}/en/new`, file: fresh }, { url: `${A}/en/old`, file: old }], files: [index, fresh, old], partial: false, silent: false });
  });
  it("of more than ten files is read in part, and says so", async () => {
    const files = Array.from({ length: 12 }, (_, i) => `${A}/${i}.xml`);
    const { map, urls } = await read({ [`${A}/sitemap.xml`]: ok(files.map((f) => `<sitemap><loc>${f}</loc></sitemap>`).join("")), ...Object.fromEntries(files.map((f) => [f, ok(url(`${f}/x`))])) });
    expect(urls).toHaveLength(11);
    expect(map.partial).toBe(true);
  });
  it("that is missing is no failure; one that doesn't answer is", async () => {
    expect((await read({ [`${A}/sitemap.xml`]: status(404) })).map).toEqual({ pages: [], files: [], partial: false, silent: false });
    expect((await read({})).map).toMatchObject({ failed: "silent", partial: true, silent: false });
  });
});

describe("the memory", () => {
  let dir: string;
  beforeEach(() => void (dir = mkdtempSync(join(tmpdir(), "look-test-"))));
  afterEach(() => rmSync(dir, { recursive: true, force: true }));
  it("comes back as it was, with its keys in order and no temporary file left", () => {
    const page = { failures: 0, findings: [] };
    fileMemory(dir).saveFactPages({ pages: { b: page, a: page }, passed: {} });
    fileMemory(dir).saveSite("a", { failures: 1, known: ["bbbbbbbbbbbb", "aaaaaaaaaaaa"], pages: {} });
    expect(Object.keys(fileMemory(dir).factPages().pages)).toEqual(["a", "b"]);
    expect(fileMemory(dir).site("a").known).toEqual(["aaaaaaaaaaaa", "bbbbbbbbbbbb"]);
    expect(readdirSync(dir).sort()).toEqual(["pages.json", "sites"]);
    expect(() => fileMemory(dir).site("../a")).toThrow();
  });
  it("that can't be read starts afresh and says so", () => {
    mkdirSync(join(dir, "sites"));
    writeFileSync(join(dir, "pages.json"), "{");
    writeFileSync(join(dir, "sites", "a.json"), JSON.stringify({ failures: 0, known: [], pages: {}, looked: "yesterday" }));
    const memory = fileMemory(dir);
    expect(memory.factPages()).toEqual({ pages: {}, passed: {} });
    expect(memory.site("a")).toEqual({ failures: 0, known: [], pages: {} });
    expect(memory.broken).toEqual(["pages.json", "sites/a.json"]);
    expect(readFileSync(join(dir, "pages.json"), "utf8")).toBe("{");
  });
});

const fact = (more: Record<string, unknown> = {}) =>
  factSchema.parse({
    slug: "example", title: "Example", org: "Example", topic: "money", answer: "yes", who: "Anyone", readOn: "2026-12-24", status: "published",
    says: [{ quote: "Malaysian citizen", lang: "en", url: `${A}/p`, source: "Example" }],
    ...more,
  });

describe("dates that have passed", () => {
  const dates = [{ label: "Second round", date: "2027-01-31", url: `${A}/dates` }, { label: "First round", date: "2026-12-01", url: `${A}/p` }];
  it("are told once, by the last one and its page", () => {
    const one = datesPassed([fact({ dates })], {}, today);
    expect(one.news).toEqual([{ slug: "example", title: "Example", label: "Second round", date: "2027-01-31", url: `${A}/dates` }]);
    expect(datesPassed([fact({ dates })], one.passed, today)).toEqual({ news: [], passed: one.passed });
  });
  it("are no news while one is to come, on its own day, or when there is no last date", () => {
    for (const f of [fact({ dates: [...dates, { label: "x", date: today, url: `${A}/p` }] }), fact({ dates, rolling: true }), fact({ dates, answer: "no" }), fact({ dates, status: "archived" }), fact()]) {
      expect(datesPassed([f], {}, today).news).toEqual([]);
    }
  });
});

describe("a site's own words", () => {
  it("raise a link, and make a page worth a look with the line they stand in", () => {
    const words = ["maiden voyage"];
    expect(scoreLink({ url: `${A}/maiden-voyage`, text: "", from: `${A}/` }, { subject: "sponsor", words })).toBeGreaterThan(0);
    const page = { url: `${A}/x`, readOn: today, title: "News", lines: ["Our Maiden-Voyage grant opens."], subject: "sponsor" as const };
    expect(worthALook([page], new Set(), today)).toEqual([]);
    expect(worthALook([{ ...page, words }], new Set(), today)[0]).toMatchObject({ fact: { quote: "Our Maiden-Voyage grant opens." }, plain: false });
  });
});

describe("the report", () => {
  const empty: LookResult = { today, factPages: [], factPagesLeft: 0, passed: [], sites: [], looks: [], byHand: [], broken: [], minutes: 1.25, requests: 12, bytes: 3_400_000 };
  const looks = (site: string, n: number) => Array.from({ length: n }, (_, i): Look & { site: string } => ({
    site, plain: true, but: { but: "Doubt", quoted: false }, fact: { quote: "Malaysian citizen" },
    page: { url: `https://${site}.example.org/${i}`, readOn: today, title: `${site}${i} @someone <img src=x>`, lines: [], subject: "sponsor" },
  }));
  it("says in one line that there is nothing, and what it cost", () => {
    const { body, changed } = lookReport(empty);
    expect(changed).toBe(false);
    expect(body).toMatch(/Nothing new/);
    expect(body).not.toMatch(/^## /m);
    expect(body.trimEnd().split("\n").at(-1)).toMatch(/1\.\d minutes, 12 requests, 3\.4 MB\./);
  });
  it("shows ten new pages at most, three from one site, and counts the rest", () => {
    const { body, changed } = lookReport({ ...empty, looks: ["a", "b", "c", "d"].flatMap((s) => looks(s, 5)) });
    expect(changed).toBe(true);
    const count = (s: string) => body.split(`https://${s}.example.org/`).length - 1;
    expect(["a", "b", "c", "d"].map(count)).toEqual([3, 3, 3, 1]);
    expect(body).toMatch(/and 10 more, in `looks\.json`/);
    expect(body.replace(/(?<!`)(`+)(?!`)[^\n]*?(?<!`)\1(?!`)/g, "")).not.toMatch(/@someone|<img/);
  });
  it("keeps apart a silent site, one that forbids, and one silent for longer than three looks", () => {
    const site = (id: string, why: "silent" | "robots", inARow: number) => ({ id, first: false, read: 0, waiting: 0, cut: false, failed: { why, inARow } });
    const { body, changed } = lookReport({ ...empty, sites: [site("quiet", "silent", 2), site("closed", "robots", 5), site("lost", "silent", 4)] });
    expect(changed).toBe(false);
    expect(body).toMatch(/quiet `: didn't answer/);
    expect(body).toMatch(/closed `: its robots\.txt asks us to stay away/);
    expect(body).toMatch(/Gone for 3 weeks\?\s+- the site ` lost `: no answer 4 looks running/);
    const lost = site("lost", "silent", 3);
    const third = lookReport({ ...empty, sites: [{ ...lost, failed: { ...lost.failed, fresh: true } }] });
    expect(third.changed).toBe(true);
    expect(third.body).toMatch(/New on this list[^\n]*\s+- \[ \] the site ` lost `: no answer 3 looks running/);
  });
  const closed = { slug: "example", why: "closed or stopped, by" };
  it("tells a finding once in full; later in one line without the page's words, and that is no news", () => {
    const at = { url: `${A}/p`, slugs: ["example"] };
    const fresh = lookReport({ ...empty, factPages: [{ ...at, findings: [{ ...closed, since: today, seen: "We are closed." }] }] });
    expect(fresh.changed).toBe(true);
    expect(fresh.body).toMatch(/- \[ \] ` example `[^\n]*\n {2}- closed or stopped: ` We are closed\. `/);
    const old = { ...closed, since: "2027-01-10" };
    const later = lookReport({ ...empty, factPages: [{ ...at, findings: [old, old] }] });
    expect(later.changed).toBe(false);
    expect(later.body).toMatch(/Nothing new since[^\n]*\n\n## 4\. Told before and still so\n\n- ` example `, `[^`]+`: closed or stopped, since 10 Jan 2027\n/);
    const both = lookReport({ ...empty, factPages: [{ ...at, findings: [old, { ...closed, since: today, seen: "Closed again." }] }] });
    expect(both.changed).toBe(true);
    expect(both.body).toMatch(/Closed again/);
  });
  it("stays under GitHub's limit", () => {
    const many = Array.from({ length: 40 }, (_, i) => ({ url: `${A}/${i}`, slugs: ["example"], findings: Array.from({ length: 5 }, () => ({ ...closed, since: today, seen: "x".repeat(400) })) }));
    const { body } = lookReport({ ...empty, factPages: many });
    expect(body.length).toBeLessThan(65_000);
  });
});
