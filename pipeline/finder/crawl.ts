// The finder's crawl: from the start pages of official sites, best link first, it keeps the plain text of the
// pages that may concern a Malaysian student. It proposes nothing and publishes nothing. What it reads is
// untrusted: only text is kept, and every file name is made from an id of ours or a hash.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { isoDay } from "../../src/lib/dates";
import type { createFetcher, FetchResult } from "../fetch";
import { safeName, toJson } from "../files";
import { normalise } from "../normalise";
import { readPages } from "../read";
import { Frontier, isPdf, isTrap, linksOf, pageKey, type Waiting } from "./frontier";
import type { PdfReader } from "./pdf";
import { bareHost, isInside, type Site } from "./sites";
import type { FinderPage, Lang } from "./types";

const MAX_BROWSER = 5;
const MAX_PDFS = 8;
const BROWSERS_AT_ONCE = 2;

const waitingSchema = z.strictObject({ url: z.url(), text: z.string(), from: z.url(), score: z.number(), depth: z.number() });
const visitSchema = waitingSchema.extend({
  /**
   * ok: the text is kept. js: a page that needs a browser (what text it has is kept). duplicate: the same page
   * or text under another address. left: sent on to an address outside the site. skipped: sent on to a login or
   * the like. The rest is what went wrong.
   */
  outcome: z.enum(["ok", "js", "pdf", "duplicate", "left", "skipped", "blocked", "robots", "http_error", "timeout", "network", "too_large", "not_html", "not_pdf", "unchanged"]),
  finalUrl: z.url().optional(),
  readOn: z.iso.date(),
  /** sha256 of the text; the page's file is named after it. */
  hash: z.string().regex(/^[0-9a-f]{64}$/).optional(),
  lang: z.enum(["en", "ms"]).optional(),
  /** Counts towards the cap: a request was made for it. */
  loaded: z.boolean(),
  pdf: z.boolean().optional(),
  browser: z.boolean().optional(),
});
const stateSchema = z.strictObject({ site: z.string(), day: z.iso.date(), visits: z.array(visitSchema), queue: z.array(waitingSchema) });
export type Visit = z.infer<typeof visitSchema>;
export type SiteState = z.infer<typeof stateSchema>;

export interface Store {
  load(siteId: string): SiteState | undefined;
  save(state: SiteState): void;
  savePage(siteId: string, hash: string, page: FinderPage): void;
  /** Forgets one site: its state and its pages. */
  clear(siteId: string): void;
}

export interface CrawlDeps {
  fetcher: Pick<ReturnType<typeof createFetcher>, "page" | "pdf" | "allowed">;
  store: Store;
  browser?: (url: string) => Promise<FetchResult>;
  /** Left out when this computer can't read PDFs. */
  pdfText?: PdfReader;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
}
export interface CrawlOptions {
  maxPages?: number;
  minutes?: number;
  fresh?: boolean;
}

export type Why = "robots" | "blocked" | "network" | "pdf" | "js";
export interface ByHand {
  url: string;
  why: Why;
  /** What the link that led there was called. */
  text: string;
}
export interface SiteResult {
  id: string;
  /** Pages whose text is kept. */
  read: number;
  waiting: number;
  /** Why it stopped: nothing left, the page cap, or the time cap. */
  stopped: "done" | "pages" | "time";
  byHand: ByHand[];
  /** Start pages that gave no text, and what happened to them. */
  badStarts: { url: string; outcome: Visit["outcome"]; finalUrl?: string }[];
}

const MALAY = new Set("dan yang untuk dengan dari daripada adalah ini itu atau pada akan tidak oleh kepada dalam boleh bagi serta di ke".split(" "));
const ENGLISH = new Set("the and of to for with is are or by be this that from will you your on at an".split(" "));

/** A guess from the small words; `fallback` settles a tie. */
export function guessLang(text: string, fallback: Lang): Lang {
  let ms = 0;
  let en = 0;
  for (const word of text.toLowerCase().match(/\p{L}+/gu) ?? []) {
    if (MALAY.has(word)) ms++;
    else if (ENGLISH.has(word)) en++;
  }
  return ms === en ? fallback : ms > en ? "ms" : "en";
}

type Hosts = Pick<Site, "start" | "hosts">;

/** Whether an address is on a host of the list, `www.` or not. */
export function listedHosts(sites: Hosts[]): (address: string) => boolean {
  const hosts = new Set(sites.flatMap((s) => [...s.start.map((u) => bareHost(new URL(u))), ...(s.hosts ?? []).map((h) => h.replace(/^www\./, ""))]));
  return (address) => hosts.has(bareHost(new URL(address)));
}

/** Refuses every host that isn't on the list, so a redirect can't take the bot anywhere else. */
export function onlyListedHosts(sites: Hosts[], fetchImpl: typeof fetch = fetch): typeof fetch {
  const isListed = listedHosts(sites);
  return async (input, init) => {
    if (!isListed(input instanceof Request ? input.url : String(input))) throw new Error("Not a listed host");
    return fetchImpl(input, init);
  };
}

/** At most `size` pieces of work at once; the rest wait their turn. */
function queueFor(size: number) {
  let free = size;
  const line: (() => void)[] = [];
  return async <T>(work: () => Promise<T>): Promise<T> => {
    if (free > 0) free--;
    else await new Promise<void>((resolve) => line.push(resolve));
    try {
      return await work();
    } finally {
      const next = line.shift();
      if (next) next();
      else free++;
    }
  };
}

type Found = Omit<Visit, keyof Waiting | "readOn"> & { page?: { title: string; lines: string[] }; links?: ReturnType<typeof linksOf> };

function whyByHand(visit: Visit): Why | undefined {
  switch (visit.outcome) {
    case "robots":
    case "blocked":
    case "pdf":
    case "js":
      return visit.outcome;
    case "timeout":
    case "network":
      return "network";
    case "too_large":
      return visit.pdf ? "pdf" : "network";
    default:
      return undefined; // read, a dead link, or outside the site
  }
}

function resultOf(site: Site, state: SiteState, stopped: SiteResult["stopped"]): SiteResult {
  const byHand = state.visits
    .flatMap((v) => {
      const why = whyByHand(v);
      return why ? [{ url: v.finalUrl ?? v.url, why, text: v.text, score: v.score }] : [];
    })
    .sort((a, b) => b.score - a.score)
    .map(({ url, why, text }) => ({ url, why, text }));
  const badStarts = state.visits
    .filter((v) => v.depth === 0 && !v.hash && v.outcome !== "duplicate")
    .map(({ url, outcome, finalUrl }) => ({ url, outcome, ...(finalUrl ? { finalUrl } : {}) }));
  return { id: site.id, read: state.visits.filter((v) => v.hash).length, waiting: state.queue.length, stopped, byHand, badStarts };
}

export async function crawl(sites: Site[], deps: CrawlDeps, options: CrawlOptions = {}): Promise<SiteResult[]> {
  const now = deps.now ?? Date.now;
  const maxPages = options.maxPages ?? 40;
  const deadline = now() + (options.minutes ?? 30) * 60_000;
  const today = isoDay(new Date(now()));
  const inBrowser = queueFor(BROWSERS_AT_ONCE);
  const late = () => now() >= deadline;

  /** Undefined when the time ran out before the page could be read properly. */
  async function readHtml(entry: Waiting, site: Site, browserLeft: boolean): Promise<Found | undefined> {
    const first = await deps.fetcher.page(entry.url);
    const outside = leftSite(first.finalUrl, entry, site);
    if (outside) return outside;
    const at = first.finalUrl ? { finalUrl: first.finalUrl } : {};
    if (first.outcome !== "ok") return { outcome: first.outcome, loaded: first.outcome !== "robots", ...at };

    let html = first.body ?? "";
    let finalUrl = first.finalUrl ?? entry.url;
    let page = normalise(html);
    // Many short pages are only a list of links; the few browser loads go to those that look worth it.
    const needsBrowser = page.jsShell && entry.score > 0;
    let rendered = false;
    let used = false;
    let landed: string | undefined;
    if (needsBrowser && browserLeft && deps.browser) {
      const outcome = await inBrowser(async () => {
        if (late()) return undefined;
        const read = await readPages([{ key: "page", url: entry.url, prefer: "fetch" }], {
          page: async () => first,
          allowed: deps.fetcher.allowed,
          browser: async (url) => {
            used = true;
            const result = await deps.browser!(url);
            rendered = result.outcome === "ok";
            landed = result.finalUrl;
            return result;
          },
          sleep: deps.sleep,
        });
        return read.get("page")!.result;
      });
      if (!outcome) return undefined;
      const gone = leftSite(landed, entry, site);
      if (gone) return { ...gone, browser: used };
      if (outcome.outcome !== "ok") return { outcome: outcome.outcome, loaded: true, browser: used, ...(outcome.finalUrl ? { finalUrl: outcome.finalUrl } : at) };
      if (rendered) {
        html = outcome.body ?? "";
        finalUrl = outcome.finalUrl ?? finalUrl;
        page = normalise(html);
      }
    }
    const unread = page.lines.length === 0 || (needsBrowser && !rendered);
    return {
      outcome: unread && entry.score > 0 ? "js" : "ok",
      loaded: true,
      finalUrl,
      ...(used ? { browser: true } : {}),
      ...(page.lines.length > 0 ? { page } : {}),
      links: linksOf(html, finalUrl),
    };
  }

  async function readPdf(entry: Waiting, site: Site): Promise<Found> {
    if (!deps.pdfText) return { outcome: "pdf", loaded: false, pdf: true };
    const { outcome, finalUrl, bytes } = await deps.fetcher.pdf(entry.url);
    const outside = leftSite(finalUrl, entry, site);
    if (outside) return { ...outside, pdf: true };
    const base = { loaded: outcome !== "robots", pdf: true, ...(finalUrl ? { finalUrl } : {}) };
    if (outcome !== "ok") return { ...base, outcome };
    const lines = await deps.pdfText(bytes!);
    return lines?.length ? { ...base, outcome: "ok", page: { title: lines[0]!.slice(0, 200), lines } } : { ...base, outcome: "pdf" };
  }

  async function visit(entry: Waiting, site: Site, left: { browser: boolean; pdfs: boolean }): Promise<Found | undefined> {
    try {
      if (isPdf(entry.url)) return await readPdf(entry, site);
      const found = await readHtml(entry, site, left.browser);
      // Some PDFs hide behind an address like /download?id=3.
      if (found?.outcome === "not_html" && entry.score > 0 && left.pdfs && deps.pdfText) {
        const pdf = await readPdf(entry, site);
        return pdf.outcome === "not_pdf" ? found : pdf;
      }
      return found;
    } catch {
      return { outcome: "network", loaded: true }; // a page so odd that it can't be read
    }
  }

  async function crawlSite(site: Site): Promise<SiteResult> {
    const before = options.fresh ? undefined : deps.store.load(site.id);
    const resumed = before?.day === today ? before : undefined;
    if (!resumed) deps.store.clear(site.id);
    const visits = resumed?.visits ?? [];
    const frontier = new Frontier(site);
    for (const v of visits) for (const url of [v.url, v.finalUrl]) if (url) frontier.markOpened(url);
    for (const w of resumed?.queue ?? []) frontier.put(w);
    frontier.addStarts();
    const state = (): SiteState => ({ site: site.id, day: today, visits, queue: frontier.waiting() });
    const count = (what: (v: Visit) => boolean | undefined) => visits.filter(what).length;

    let stopped: SiteResult["stopped"] = "done";
    for (;;) {
      const left = { browser: count((v) => v.browser) < MAX_BROWSER, pdfs: count((v) => v.pdf) < MAX_PDFS };
      if (count((v) => v.loaded) >= maxPages) stopped = "pages";
      else if (late()) stopped = "time";
      if (stopped !== "done") break;
      const entry = frontier.next({ pdfs: left.pdfs });
      if (!entry) break;

      const found = await visit(entry, site, left);
      if (!found) {
        frontier.reopen(entry); // nothing recorded: the page waits for the next run
        stopped = "time";
        break;
      }
      const { page, links, ...facts } = found;
      const done: Visit = { ...entry, ...facts, readOn: isoDay(new Date(now())) };
      const text = page?.lines.join("\n") ?? "";
      const hash = createHash("sha256").update(text).digest("hex");
      const finalKey = pageKey(done.finalUrl ?? done.url);
      const known = visits.some((v) => v.hash && (v.hash === hash || pageKey(v.finalUrl ?? v.url) === finalKey));
      if (page && known) done.outcome = "duplicate";
      else if (page) {
        done.hash = hash;
        done.lang = guessLang(text, site.lang[0]!);
        deps.store.savePage(site.id, hash, { url: done.url, ...(done.finalUrl ? { finalUrl: done.finalUrl } : {}), readOn: done.readOn, title: page.title, lines: page.lines });
      }
      visits.push(done);
      if (done.finalUrl) frontier.markOpened(done.finalUrl);
      for (const link of links ?? []) frontier.add({ ...link, from: done.finalUrl ?? done.url }, entry.depth + 1);
      deps.store.save(state());
    }
    const final = state();
    deps.store.save(final);
    return resultOf(site, final, stopped);
  }

  return Promise.all(sites.map(crawlSite));
}

/** A redirect out of the site is not kept; neither is one to a login, a search and the like. */
function leftSite(finalUrl: string | undefined, entry: Waiting, site: Site): Found | undefined {
  if (finalUrl === undefined || pageKey(finalUrl) === pageKey(entry.url)) return undefined;
  if (!isInside(finalUrl, site)) return { outcome: "left", loaded: true, finalUrl };
  return isTrap({ url: finalUrl, text: "" }) ? { outcome: "skipped", loaded: true, finalUrl } : undefined;
}

/** State and pages as JSON files: `state/<site>.json` and `pages/<site>/<hash>.json`. */
export function fileStore(root: string): Store {
  const stateFile = (id: string) => join(root, "state", `${safeName(id)}.json`);
  const pagesDir = (id: string) => join(root, "pages", safeName(id));
  const write = (file: string, data: unknown) => {
    // Through a second file, so a run that is cut off never leaves half a file.
    writeFileSync(`${file}.tmp`, toJson(data), "utf8");
    renameSync(`${file}.tmp`, file);
  };
  return {
    load(id) {
      if (!existsSync(stateFile(id))) return undefined;
      try {
        return stateSchema.parse(JSON.parse(readFileSync(stateFile(id), "utf8")));
      } catch {
        return undefined; // unreadable: the site starts over
      }
    },
    save(state) {
      mkdirSync(join(root, "state"), { recursive: true });
      write(stateFile(state.site), state);
    },
    savePage(id, hash, page) {
      mkdirSync(pagesDir(id), { recursive: true });
      write(join(pagesDir(id), `${safeName(hash)}.json`), page);
    },
    clear(id) {
      rmSync(stateFile(id), { force: true });
      rmSync(pagesDir(id), { recursive: true, force: true });
    },
  };
}
