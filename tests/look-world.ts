// A made-up web for the weekly look: what each address holds, a clock that only waiting moves, and a memory folder per test.
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach } from "vitest";
import { createFetcher } from "../pipeline/fetch";
import { listedHosts, onlyListedHosts } from "../pipeline/finder/crawl";
import { look, type LookOptions } from "../pipeline/finder/look";
import { fileMemory, shortHash } from "../pipeline/finder/memory";
import type { Site } from "../pipeline/finder/sites";
import { factSchema, type Fact } from "../src/lib/schemas";

export const A = "https://a.example.org";
export const F = "https://facts.example.org";
export const filler = "The office reads every form that comes in and answers each one by letter. ".repeat(8);
export const welcome = ["Eligibility", "Malaysian citizen", "Currently pursuing a degree at a local or overseas university"];
export const site = (over: Partial<Site> = {}): Site => ({ id: "a", start: [`${A}/`], lang: ["en"], subject: "sponsor", ...over });
export const fact = (more: Record<string, unknown> = {}): Fact =>
  factSchema.parse({
    slug: "example", title: "Example", org: "Example", topic: "money", answer: "yes", who: "Anyone", readOn: "2026-12-24", status: "published",
    says: [{ quote: "Malaysian citizen", lang: "en", url: `${F}/p`, source: "Example" }],
    ...more,
  });

/** What a server holds: text lines and links with an ETag, a status, a redirect, or no answer. */
export interface Held {
  /** A function for a page that differs at every visit. */
  lines?: string[] | (() => string[]);
  links?: string[];
  raw?: string;
  type?: string;
  status?: number;
  to?: string;
  down?: true;
  noTag?: true;
}
export class World {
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
    const body = `<title>${new URL(url).pathname}</title><nav>${(h.links ?? []).map((l) => `<a href="${l}">x</a>`).join("")}</nav><main>${[...(typeof h.lines === "function" ? h.lines() : (h.lines ?? [])), `${url} ${filler}`].map((l) => `<p>${l}</p>`).join("")}</main>`;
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
export const forget = () => rmSync(dir, { recursive: true });
export const memoryFile = (name: string) => join(dir, name);

export async function run(w: World, facts: Fact[], sites: Site[], options: LookOptions & { maxRequests?: number; silentAfter?: number; minutes?: number; stopBeforeReport?: boolean } = {}) {
  const hosts = [...sites, { start: facts.flatMap((f) => [...f.says, ...f.dates].map((s) => s.url)) }];
  const now = () => w.clock;
  const fetcher = createFetcher({ userAgent: "TestBot/1.0", fetchImpl: onlyListedHosts(hosts, w.fetchImpl), now, sleep: async (ms) => void (w.clock += ms), concurrency: 10, silentAfter: options.silentAfter ?? 2 });
  const deadline = w.clock + (options.minutes ?? 1e6) * 60_000;
  const out = () => w.clock >= deadline || fetcher.stats().requests >= (options.maxRequests ?? 3000);
  const { result, remember } = await look(facts, sites, fileMemory(dir), { fetcher, isListed: listedHosts(hosts), today: w.day, out, now }, { ...options, now });
  if (!options.stopBeforeReport) remember();
  return result;
}
export const factPages = () => fileMemory(dir).factPages().pages;
export const memoryOf = (id = "a") => fileMemory(dir).site(id);
export const files = () => ["pages.json", ...(existsSync(join(dir, "sites")) ? readdirSync(join(dir, "sites")) : []).map((f) => `sites/${f}`)].map((f) => readFileSync(join(dir, f), "utf8"));
export const sitemap = (...pages: [path: string, date?: string][]): Held => ({ raw: `<urlset>${pages.map(([p, d]) => `<url><loc>${A}${p}</loc>${d ? `<lastmod>${d}</lastmod>` : ""}</url>`).join("")}</urlset>` });
