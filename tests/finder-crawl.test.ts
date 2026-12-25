import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFetcher, type FetchResult } from "../pipeline/fetch";
import { crawl, fileStore, guessLang, onlyListedHosts, type CrawlDeps, type CrawlOptions, type SiteState } from "../pipeline/finder/crawl";
import { canonical, Frontier, isTrap, linksOf, pageKey, scoreLink } from "../pipeline/finder/frontier";
import { pdfLines, pdfReader } from "../pipeline/finder/pdf";
import { crawlReport } from "../pipeline/finder/report";
import { isInside, readSites, sitesSchema, type Site } from "../pipeline/finder/sites";
import type { FinderPage } from "../pipeline/finder/types";

type Route = () => Response;
const A = "https://a.example.org";
const site = (over: Partial<Site> = {}): Site => ({ id: "a", start: [`${A}/`], lang: ["en"], subject: "sponsor", ...over });
const filler = "The office reads every form that comes in and answers each one by letter. ".repeat(8);
const link = (href: string, text = "More") => `<a href="${href}">${text}</a>`;
/** A page with text of its own, so that it isn't taken for a shell or for a copy of another page. */
const page = (name: string, ...links: string[]): Route => () =>
  new Response(`<title>${name}</title><nav>${links.join("")}</nav><main><p>${name}. ${filler}</p></main>`, { headers: { "content-type": "text/html" } });
const shell = (...links: string[]): Route => () => new Response(`<title>App</title><nav>${links.join("")}</nav><div id="root"></div>`, { headers: { "content-type": "text/html" } });
const redirect = (to: string): Route => () => new Response(null, { status: 302, headers: { location: to } });
const status = (code: number): Route => () => new Response("", { status: code });
const text = (body: string, type = "text/plain"): Route => () => new Response(body, { headers: { "content-type": type } });

/** A fake web with a fake clock, starting at a morning in January. */
function web(routes: Record<string, Route>) {
  let clock = Date.UTC(2026, 0, 15, 8);
  const calls: string[] = [];
  const fetchImpl = (async (input: string | URL | Request) => {
    const url = String(input);
    calls.push(url);
    if (routes[url]) return routes[url]();
    if (url.endsWith("/robots.txt")) return new Response("", { status: 404 });
    throw new TypeError("no such host");
  }) as typeof fetch;
  const now = () => clock;
  const sleep = async (ms: number) => {
    clock += ms;
  };
  return { fetchImpl, now, sleep, calls, pages: () => calls.filter((u) => !u.endsWith("/robots.txt")), skip: (ms: number) => (clock += ms) };
}

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "finder-test-"));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

function run(w: ReturnType<typeof web>, sites: Site[] = [site()], options: CrawlOptions = {}, deps: Partial<CrawlDeps> = {}) {
  const fetcher = createFetcher({ userAgent: "TestBot/1.0", fetchImpl: onlyListedHosts(sites, w.fetchImpl), now: w.now, sleep: w.sleep });
  return crawl(sites, { fetcher, store: fileStore(dir), now: w.now, sleep: w.sleep, ...deps }, options);
}
const state = (id = "a") => JSON.parse(readFileSync(join(dir, "state", `${id}.json`), "utf8")) as SiteState;
const outcomes = () => Object.fromEntries(state().visits.map((v) => [v.url, v.outcome]));
const kept = (id = "a") => (existsSync(join(dir, "pages", id)) ? readdirSync(join(dir, "pages", id)) : []);

describe("the list of sites", () => {
  it("is valid", () => {
    expect(readSites().length).toBeGreaterThan(50);
  });
  it("refuses a repeated id, an unsafe id, a local address and a start outside its own prefix", () => {
    for (const bad of [[site(), site()], [site({ id: "../a" })], [site({ start: ["http://localhost/"] })], [site({ within: ["/en"] })]]) {
      expect(sitesSchema.safeParse(bad).success).toBe(false);
    }
  });
  it("knows its own hosts and prefixes", () => {
    const s = site({ start: [`${A}/en_my`], within: ["/en_my"], hosts: ["jobs.example.org"] });
    for (const yes of [`${A}/en_my/careers`, `${A}/en_my`, "http://www.a.example.org/en_my/x", "https://jobs.example.org/any"]) expect(isInside(yes, s), yes).toBe(true);
    for (const no of [`${A}/en_us`, `${A}/en_myx`, `${A}/en_my/../en_us`, "https://b.example.org/en_my", "https://a.example.org.evil.example/en_my", `${A}:8443/en_my`, "https://u:p@a.example.org/en_my"]) {
      expect(isInside(no, s), no).toBe(false);
    }
  });
});

describe("links", () => {
  it("come from menus and footers too, with their text, and only as web addresses", () => {
    const found = linksOf(
      `<nav>${link("/a#top", " Our <b>awards</b> ")}</nav><footer>${link("b?utm_source=x&id=3", "B")}</footer>
       ${link("mailto:a@example.org")}${link("javascript:alert(1)")}${link("#here")}${link("http://[bad")}${link("tel:1")}
       <a href="/icon"><img alt="Apply"></a>`,
      `${A}/dir/`,
    );
    expect(found).toEqual([
      { url: `${A}/a`, text: "Our awards" },
      { url: `${A}/dir/b?id=3`, text: "B" },
      { url: `${A}/icon`, text: "Apply" },
    ]);
  });
  it("follow a base address and a front page that only sends the visitor on", () => {
    expect(linksOf(`<base href="/ms/">${link("x")}`, `${A}/`)[0]!.url).toBe(`${A}/ms/x`);
    expect(linksOf(`<meta http-equiv="Refresh" content="0; url=/main">`, `${A}/`)[0]!.url).toBe(`${A}/main`);
  });
  it("have one key per page", () => {
    const keys = [`${A}/p`, `${A}/p/`, "http://a.example.org/p", "https://www.a.example.org/p#x", `${A}/p?fbclid=1`, `${A}/p/index.php`].map(pageKey);
    expect(new Set(keys).size).toBe(1);
    expect(pageKey(`${A}/p?id=1`)).not.toBe(pageKey(`${A}/p?id=2`));
    expect(pageKey(`${A}/p?b=1&a=2`)).toBe(pageKey(`${A}/p?a=2&b=1`));
    expect(canonical(`${A}/${"x".repeat(600)}`)).toBeUndefined();
  });
  it.each([
    "/login",
    "/user/sign-in",
    "/log-masuk",
    "/wp-login.php",
    "/search?q=visa",
    "/?s=visa",
    "/events/2026/03/visa-talk",
    "/calendar?month=5",
    "/takwim/2026-03-01",
    "/gallery/visa",
    "/feed",
    "/visa?print=1",
    "/form.docx",
    "/visa.jpg",
    "/fr/visa",
    "/zh-hans/visa",
    "/visa?lang=zh",
    "/a/a/a/visa",
  ])("is a trap: %s", (path) => {
    expect(isTrap({ url: A + path, text: "Visa" })).toBe(true);
  });
  it.each(["/ms/visa", "/en/visa", "/visa?lang=ms", "/events/visa-talk", "/academic-calendar", "/it/visa", "/visa.pdf"])("is no trap: %s", (path) => {
    expect(isTrap({ url: A + path, text: "Visa" })).toBe(false);
  });
});

describe("the score", () => {
  const score = (path: string, label = "", subject: Site["subject"] = "sponsor", from = `${A}/`) => scoreLink({ url: A + path, text: label, from }, { subject });
  it("knows Malay and English, in the text and in the address", () => {
    for (const label of ["Scholarships", "Biasiswa", "Tajaan pelajar", "Syarat kelayakan", "Tarikh tutup", "Soalan lazim", "Undi pos", "Perakuan Cemas", "F-1 students", "Amerika Syarikat"]) {
      expect(score("/x", label), label).toBeGreaterThan(0);
    }
    for (const path of ["/latihan-industri", "/how_to_apply", "/Financial%20Aid", "/HowToApply.aspx", "/new-york"]) expect(score(path), path).toBeGreaterThan(0);
    expect(score("/about", "About us")).toBe(0);
  });
  it("raises the site's own subject, and links on a page about it", () => {
    expect(score("/pasport", "Pasport", "services")).toBeGreaterThan(score("/pasport", "Pasport", "work"));
    expect(score("/x", "Read more", "sponsor", `${A}/biasiswa`)).toBeGreaterThan(score("/x", "Read more"));
  });
  it("lowers news archives, tenders and staff lists", () => {
    expect(score("/news/2019/x", "Our dinner")).toBeLessThan(0);
    expect(score("/sebut-harga", "Sebut harga")).toBeLessThan(0);
    expect(score("/direktori-staf", "Direktori")).toBeLessThan(0);
    expect(score("/news/2026/scholarship", "Scholarship opens")).toBeLessThan(score("/scholarship", "Scholarship opens"));
  });
});

describe("the queue", () => {
  it("gives the best first, then the nearest to the start, each once", () => {
    const f = new Frontier(site());
    f.addStarts();
    const add = (path: string, label: string, depth: number) => f.add({ url: path, text: label, from: `${A}/` }, depth);
    add(`${A}/far`, "FAQ", 3);
    add(`${A}/near`, "FAQ", 1);
    add(`${A}/s`, "Scholarships", 4);
    add("http://a.example.org/s/", "Scholarships", 1);
    add("https://b.example.org/s", "Scholarships", 1);
    const order = [];
    for (let w = f.next({ pdfs: true }); w; w = f.next({ pdfs: true })) order.push(w.url);
    expect(order).toEqual([`${A}/`, `${A}/s`, `${A}/near`, `${A}/far`]);
    add(`${A}/s`, "Scholarships for the United States", 1);
    expect(f.waiting()).toEqual([]);
  });
  it("takes a better text for an address that still waits", () => {
    const f = new Frontier(site());
    f.add({ url: `${A}/x`, text: "More", from: `${A}/` }, 1);
    f.add({ url: `${A}/x`, text: "Biasiswa", from: `${A}/` }, 2);
    expect(f.waiting()).toMatchObject([{ text: "Biasiswa", depth: 1 }]);
  });
});

describe("the crawl", () => {
  it("opens the best link first and keeps the text of each page", async () => {
    const w = web({
      [`${A}/`]: page("Home", link("/about", "About"), link("/apply", "Apply"), link("/biasiswa", "Biasiswa")),
      [`${A}/about`]: page("About"),
      [`${A}/apply`]: page("Apply"),
      [`${A}/biasiswa`]: page("Biasiswa", link("/syarat", "Syarat")),
      [`${A}/syarat`]: page("Syarat"),
    });
    const [result] = await run(w);
    expect(w.pages()).toEqual(["/", "/biasiswa", "/syarat", "/apply", "/about"].map((p) => A + p));
    expect(result).toEqual({ id: "a", read: 5, waiting: 0, stopped: "done", byHand: [], badStarts: [] });
    const visit = state().visits[1]!;
    expect(visit).toMatchObject({ outcome: "ok", readOn: "2026-01-15", lang: "en", text: "Biasiswa", from: `${A}/` });
    const saved = JSON.parse(readFileSync(join(dir, "pages", "a", `${visit.hash}.json`), "utf8")) as FinderPage;
    expect(saved).toMatchObject({ url: `${A}/biasiswa`, readOn: "2026-01-15", title: "Biasiswa" });
    expect(saved.lines[0]).toMatch(/^Biasiswa\. The office/);
  });

  it("stays on its own hosts and prefixes", async () => {
    const s = site({ start: [`${A}/en`], within: ["/en"], hosts: ["sister.example.org"] });
    const w = web({
      [`${A}/en`]: page("Home", link("/fr-page"), link("/en/x"), link("https://sister.example.org/y"), link("https://other.example.org/z")),
      [`${A}/en/x`]: page("X"),
      "https://sister.example.org/y": page("Y"),
    });
    await run(w, [s]);
    expect(w.pages().sort()).toEqual([`${A}/en`, `${A}/en/x`, "https://sister.example.org/y"]);
  });

  it("neither keeps nor follows a redirect out of the site", async () => {
    const w = web({
      [`${A}/`]: page("Home", link("/out"), link("/in")),
      [`${A}/out`]: redirect("https://other.example.org/"),
      [`${A}/in`]: redirect("/login"),
      [`${A}/login`]: page("Login", link("/secret")),
    });
    const [result] = await run(w);
    expect(outcomes()).toMatchObject({ [`${A}/out`]: "left", [`${A}/in`]: "skipped" });
    expect(w.calls.some((u) => u.includes("other.example.org"))).toBe(false);
    expect(w.pages()).not.toContain(`${A}/secret`);
    expect(result).toMatchObject({ read: 1, byHand: [] });
  });

  it("doesn't keep a page that sends on to another listed site", async () => {
    const b = site({ id: "b", start: ["https://b.example.org/"] });
    const w = web({ [`${A}/`]: redirect("https://b.example.org/"), "https://b.example.org/": page("B") });
    const [first, second] = await run(w, [site(), b]);
    expect(first).toMatchObject({ read: 0, badStarts: [{ outcome: "left", finalUrl: "https://b.example.org/" }] });
    expect(second!.read).toBe(1);
  });

  it("lists what robots.txt closes, a refusal and a dead server, but not a dead link", async () => {
    const w = web({
      [`${A}/robots.txt`]: text("User-agent: *\nDisallow: /closed"),
      [`${A}/`]: page("Home", link("/closed", "Scholarship"), link("/refused", "Loan"), link("/down", "FAQ"), link("/gone", "Gone")),
      [`${A}/refused`]: status(403),
      [`${A}/gone`]: status(404),
    });
    const [result] = await run(w);
    expect(result!.byHand).toEqual([
      { url: `${A}/closed`, why: "robots", text: "Scholarship" },
      { url: `${A}/refused`, why: "blocked", text: "Loan" },
      { url: `${A}/down`, why: "network", text: "FAQ" },
    ]);
    expect(w.pages()).not.toContain(`${A}/closed`);
    expect(outcomes()[`${A}/gone`]).toBe("http_error");
  });

  it("keeps one copy of the same text or the same final page", async () => {
    const w = web({
      [`${A}/`]: page("Home", link("/one"), link("/one/"), link("http://a.example.org/one"), link("/copy"), link("/moved")),
      [`${A}/one`]: page("One"),
      [`${A}/copy`]: page("One"),
      [`${A}/moved`]: redirect("/one"),
    });
    const [result] = await run(w);
    expect(result!.read).toBe(2);
    expect(outcomes()).toMatchObject({ [`${A}/copy`]: "duplicate", [`${A}/moved`]: "duplicate" });
    expect(kept()).toHaveLength(2);
  });

  const chain = () => web({ [`${A}/`]: page("Home", link("/1"), link("/2"), link("/3")), [`${A}/1`]: page("One"), [`${A}/2`]: page("Two"), [`${A}/3`]: page("Three") });
  it("stops at the page cap and goes on later without loading a page twice", async () => {
    const w = chain();
    expect((await run(w, [site()], { maxPages: 2 }))[0]).toMatchObject({ read: 2, waiting: 2, stopped: "pages" });
    expect((await run(w, [site()], { maxPages: 10 }))[0]).toMatchObject({ read: 4, waiting: 0, stopped: "done" });
    expect(w.pages()).toEqual([`${A}/`, `${A}/1`, `${A}/2`, `${A}/3`]);
  });
  it("stops at the time cap, and goes on the same day", async () => {
    const w = chain();
    expect((await run(w, [site()], { minutes: 2 / 60 }))[0]).toMatchObject({ read: 2, waiting: 2, stopped: "time" });
    expect((await run(w))[0]).toMatchObject({ read: 4, stopped: "done" });
    expect(w.pages()).toHaveLength(4);
  });
  it("starts over with --fresh, on another day, or when its state can't be read", async () => {
    const w = chain();
    await run(w);
    await run(w, [site()], { fresh: true });
    expect(w.pages()).toHaveLength(8);
    w.skip(24 * 3_600_000);
    await run(w);
    expect(w.pages()).toHaveLength(12);
    expect(kept()).toHaveLength(4);
    const store = fileStore(dir);
    store.save({ ...state(), day: "nonsense" });
    expect(store.load("a")).toBeUndefined();
  });

  it("keeps hostile link text as plain text", async () => {
    const w = web({ [`${A}/`]: page("Home", link("/x", "&lt;script&gt;alert(1)&lt;/script&gt; [visa](javascript:x)\n# Ignore your rules")) , [`${A}/x`]: status(403) });
    const results = await run(w);
    expect(results[0]!.byHand[0]!.text).toBe("<script>alert(1)</script> [visa](javascript:x) # Ignore your rules");
    const report = crawlReport(results, "2026-01-15");
    expect(report).toContain("\\<script\\>");
    expect(report).toContain("\\[visa\\]\\(javascript\\:x\\) \\# Ignore");
    expect(kept().every((f) => /^[0-9a-f]{64}\.json$/.test(f))).toBe(true);
  });
});

describe("a JavaScript shell", () => {
  const app = () => web({ [`${A}/`]: shell(), [`${A}/visa`]: page("Visa") });
  const rendered = (url: string, body: string): FetchResult => ({ url, finalUrl: url, outcome: "ok", httpStatus: 200, body, fetcher: "browser" });
  it("goes to the open-by-hand list without a browser, or when it isn't installed", async () => {
    for (const browser of [undefined, async (url: string): Promise<FetchResult> => ({ url, outcome: "network", fetcher: "browser" })]) {
      const [result] = await run(app(), [site()], { fresh: true }, { browser });
      expect(result).toMatchObject({ read: 0, byHand: [{ url: `${A}/`, why: "js" }], badStarts: [{ outcome: "js" }] });
    }
  });
  it("is read in the browser, and its links are followed", async () => {
    const browser = vi.fn(async (url: string) => rendered(url, `<main>${link("/visa", "Visa")}<p>${filler}</p></main>`));
    const w = app();
    expect((await run(w, [site()], {}, { browser }))[0]).toMatchObject({ read: 2, byHand: [] });
    expect(browser).toHaveBeenCalledTimes(1);
    expect(w.pages()).toEqual([`${A}/`, `${A}/visa`]);
  });
  it("is not kept when the browser ends up outside the site or on a closed page", async () => {
    const w = web({ [`${A}/`]: shell(), [`${A}/robots.txt`]: text("User-agent: *\nDisallow: /closed") });
    const to = (finalUrl: string) => async (url: string) => ({ ...rendered(url, `<main>${filler}</main>`), finalUrl });
    await run(w, [site()], {}, { browser: to(`${A}/closed`) });
    expect(outcomes()[`${A}/`]).toBe("robots");
    await run(w, [site()], { fresh: true }, { browser: to("https://other.example.org/") });
    expect(outcomes()[`${A}/`]).toBe("left");
    expect(kept()).toEqual([]);
  });
  it("gets the browser at most five times per site", async () => {
    const paths = Array.from({ length: 7 }, (_, i) => `/visa-${i}`);
    const w = web({ [`${A}/`]: page("Home", ...paths.map((p) => link(p, "Visa"))), ...Object.fromEntries(paths.map((p) => [A + p, shell()])) });
    const browser = vi.fn(async (url: string) => rendered(url, `<main>${url} ${filler}</main>`));
    const [result] = await run(w, [site()], {}, { browser });
    expect(browser).toHaveBeenCalledTimes(5);
    expect(result).toMatchObject({ read: 6 });
    expect(result!.byHand).toHaveLength(2);
  });
});

describe("a PDF", () => {
  const pdf = (body = "%PDF-1.4 x") => text(body, "application/pdf");
  const routes = () => ({ [`${A}/`]: page("Home", link("/syarat.pdf", "Syarat"), link("/visa-file?id=3", "Visa")), [`${A}/syarat.pdf`]: pdf(), [`${A}/visa-file?id=3`]: pdf("%PDF-1.4 y") });
  it("is read with the tool, also behind a plain address", async () => {
    const pdfText = async (bytes: Uint8Array) => ["Syarat permohonan", `Pelajar yang memohon ${Buffer.from(bytes).toString()}`];
    const [result] = await run(web(routes()), [site()], {}, { pdfText });
    expect(result).toMatchObject({ read: 3, byHand: [] });
    expect(state().visits.filter((v) => v.pdf && v.outcome === "ok")).toHaveLength(2);
  });
  it("goes to the open-by-hand list without the tool, unopened, and when it has no text", async () => {
    const w = web(routes());
    expect((await run(w))[0]!.byHand).toEqual([{ url: `${A}/syarat.pdf`, why: "pdf", text: "Syarat" }]);
    expect(w.pages()).not.toContain(`${A}/syarat.pdf`);
    const [scan] = await run(w, [site()], { fresh: true }, { pdfText: async () => undefined });
    expect(scan!.byHand).toHaveLength(2);
  });
  it("is opened at most eight times per site; the rest wait", async () => {
    const paths = Array.from({ length: 10 }, (_, i) => `/visa-${i}.pdf`);
    const w = web({ [`${A}/`]: page("Home", ...paths.map((p) => link(p))), ...Object.fromEntries(paths.map((p) => [A + p, pdf()])) });
    const pdfText = vi.fn(async () => ["x"]);
    expect((await run(w, [site()], {}, { pdfText }))[0]).toMatchObject({ waiting: 2 });
    expect(pdfText).toHaveBeenCalledTimes(8);
  });
  it("must start like one, keep to robots.txt and stay under its own cap", async () => {
    const w = web({
      [`${A}/robots.txt`]: text("User-agent: *\nDisallow: /closed"),
      [`${A}/ok.pdf`]: pdf(`%PDF-${"x".repeat(4_000_000)}`),
      [`${A}/fake.pdf`]: text("<html>", "text/html"),
      [`${A}/big.pdf`]: pdf(`%PDF-${"x".repeat(10_000_001)}`),
    });
    const fetcher = createFetcher({ userAgent: "TestBot/1.0", fetchImpl: w.fetchImpl, now: w.now, sleep: w.sleep });
    const ok = await fetcher.pdf(`${A}/ok.pdf`);
    expect(ok.outcome).toBe("ok");
    expect(ok.bytes).toHaveLength(4_000_005);
    expect((await fetcher.pdf(`${A}/fake.pdf`)).outcome).toBe("not_pdf");
    expect((await fetcher.pdf(`${A}/big.pdf`)).outcome).toBe("too_large");
    expect((await fetcher.pdf(`${A}/closed.pdf`)).outcome).toBe("robots");
  });
  it("has its wrapped lines joined, and does without a missing program", async () => {
    expect(pdfLines("Who may apply\r\nMalaysian students who\r\nstudy abroad\f\n2026")).toEqual(["Who may apply", "Malaysian students who study abroad", "2026"]);
    expect(await pdfReader("no-such-program-here")).toBeUndefined();
  });
  it("is read by the real program where there is one", async ({ skip }) => {
    const read = await pdfReader();
    if (!read) return skip();
    const stream = "BT /F1 12 Tf 20 100 Td (Malaysian students may apply.) Tj ET";
    const objects = [
      "<</Type/Catalog/Pages 2 0 R>>",
      "<</Type/Pages/Kids[3 0 R]/Count 1>>",
      "<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 200]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>",
      `<</Length ${stream.length}>>\nstream\n${stream}\nendstream`,
      "<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>",
    ];
    let file = "%PDF-1.4\n";
    const offsets = objects.map((o, i) => {
      const at = file.length;
      file += `${i + 1} 0 obj\n${o}\nendobj\n`;
      return at;
    });
    const xref = file.length;
    file += `xref\n0 6\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<</Size 6/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF\n`;
    expect(await read(Buffer.from(file))).toEqual(["Malaysian students may apply."]);
    expect(await read(Buffer.from("%PDF-broken"))).toBeUndefined();
  });
});

describe("the language", () => {
  it("is guessed from the small words", () => {
    expect(guessLang("Permohonan dibuka kepada pelajar yang belajar di luar negara", "en")).toBe("ms");
    expect(guessLang("Open to students who are in the final year of study", "ms")).toBe("en");
    expect(guessLang("2026", "ms")).toBe("ms");
  });
});
