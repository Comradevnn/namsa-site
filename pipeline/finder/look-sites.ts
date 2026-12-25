// New pages on the official sites. The first look at a site only learns what is there; later ones read what is new.
import { canonical, isPdf, isTrap, linksOf, pageKey, scoreLink } from "./frontier";
import { readPage, type LookDeps, type Why } from "./look-read";
import { MOST_KNOWN, shortHash, type SiteMemory, type SitePage } from "./memory";
import type { ReadPage } from "./propose";
import { readSitemaps } from "./sitemap";
import { bareHost, isInside, type Site } from "./sites";

/** Every page asked for counts, changed or not. */
export const PAGES_A_SITE = 20;
/** For sites that ask for a long pause between requests: one of them would otherwise take the whole run. */
const SITE_MS = 180_000;
/** Without a sitemap: start pages and best pages asked again for links we don't know. */
const ASKED_AGAIN = 10;
const MOST_PAGES = 40;
const START_SCORE = 1000;
/** A site that turns us away, or falls silent, this often in a row is left alone. */
const REFUSALS = 2;

export interface SiteLook {
  id: string;
  /** A first look, or the first in a new way: nothing on it counts as new. */
  first: boolean;
  /** Pages whose text was read. */
  read: number;
  news: ReadPage[];
  /** New pages kept for the next look. */
  waiting: number;
  /** Time or requests ran out. */
  cut: boolean;
  failed?: { why: Why; inARow: number };
  memory: SiteMemory;
}

interface Met {
  url: string;
  score: number;
  date?: string;
  /** The page of the site that links to it. */
  from?: string;
  /** It gave no answer last time. */
  last?: boolean;
}

const order = (a: Met, b: Met) => Number(a.last ?? false) - Number(b.last ?? false) || b.score - a.score || (b.date ?? "").localeCompare(a.date ?? "");
function best(all: Iterable<Met>): Met | undefined {
  let top: Met | undefined;
  for (const m of all) if (!top || order(m, top) < 0) top = m;
  return top;
}

/** The best addresses as short hashes, and the best score that found no room. */
function remember(met: Map<string, Met>, unread: Map<string, Met>, old: SiteMemory): Pick<SiteMemory, "known" | "floor"> {
  const left = new Set([...unread.values()].map((m) => shortHash(m.url)));
  const ranked = [...met].filter(([key]) => !unread.has(key)).map(([, m]) => ({ hash: shortHash(m.url), score: m.score }));
  ranked.sort((a, b) => b.score - a.score || (a.hash < b.hash ? -1 : 1));
  const here = new Set(ranked.map((r) => r.hash));
  const known = [...here, ...old.known.filter((h) => !here.has(h) && !left.has(h))].slice(0, MOST_KNOWN);
  const floor = ranked[MOST_KNOWN]?.score ?? old.floor;
  return { known, ...(floor === undefined ? {} : { floor }) };
}

export async function lookAtSite(site: Site, old: SiteMemory, deps: LookDeps): Promise<SiteLook> {
  const { today, out, now = Date.now } = deps;
  const began = now();
  const spent = (part = 1) => now() - began >= SITE_MS * part;
  const none = { id: site.id, first: old.looked === undefined, read: 0, news: [], waiting: 0 };
  const untouched = (): SiteLook => ({ ...none, cut: true, memory: old });
  const failure = (why: Why, noAnswer = old.noAnswer): SiteLook => ({ ...none, cut: false, failed: { why, inARow: old.failures + 1 }, memory: { ...old, ...(noAnswer?.length ? { noAnswer } : {}), failures: old.failures + 1 } });

  if (out()) return untouched();
  const map = await readSitemaps(site, deps.fetcher, today, () => out() || spent(0.5));
  if (out()) return untouched();
  if (map.silent) return failure("silent");

  const secure = new Set(site.start.filter((s) => s.startsWith("https:")).map((s) => bareHost(new URL(s))));
  const knownBefore = new Set(old.known);
  const noAnswer = new Set(old.noAnswer);
  /** Everything of interest seen at this look, and what of it is new and not read yet. */
  const met = new Map<string, Met>();
  const unread = new Map<string, Met>();
  let first = old.looked === undefined;

  function meet(link: { url: string; text: string; date?: string; from?: string }): void {
    const address = canonical(link.url);
    if (!address || !isInside(address, site)) return;
    const at = new URL(address);
    if (secure.has(bareHost(at))) at.protocol = "https:";
    const key = pageKey(at.href);
    const score = scoreLink({ url: at.href, text: link.text, from: link.from ?? at.href }, site);
    if (score <= 0 || (met.get(key)?.score ?? 0) >= score) return;
    const entry: Met = { url: at.href, score, ...(link.date ? { date: link.date } : {}), ...(link.from ? { from: link.from } : {}) };
    const metBefore = met.has(key);
    met.set(key, entry);
    if (metBefore && !unread.has(key)) return; // read already, or no news
    const changed = old.looked !== undefined && link.date !== undefined && link.date >= old.looked;
    // Where we never saw the whole list, an address we don't know may be an old one: its own date settles it.
    const surelyOld = (map.partial || old.partial) && link.date !== undefined && !changed;
    const unknown = !knownBefore.has(shortHash(at.href)) && score > (old.floor ?? 0) && !surelyOld;
    if (first || changed || unknown) unread.set(key, noAnswer.has(shortHash(at.href)) ? { ...entry, last: true } : entry);
  }

  for (const page of map.pages) meet({ ...page, text: "" });
  const by = met.size > 0 ? "sitemap" : "links";
  // A sitemap that is only out of reach this week is no reason to learn the site anew.
  if (by === "links" && old.by === "sitemap" && map.failed) return failure(map.failed);
  if (!first && by !== old.by) {
    first = true;
    for (const [key, m] of met) unread.set(key, m);
  }

  const pages: Record<string, SitePage> = { ...old.pages };
  const news: ReadPage[] = [];
  const texts = new Set(Object.values(old.pages).map((p) => p.text));
  let asked = 0;
  let read = 0;
  let answered = 0;
  let refusals = 0;
  let last: Why = "unreadable";
  let bareShell = false;
  let startRead = false;

  /** False when the page has to wait for another look. */
  async function open(url: string, score: number, isNews: boolean): Promise<boolean> {
    asked++;
    const before = pages[url];
    const reading = await readPage(url, before?.waiting ? undefined : before, deps);
    if (reading.kind === "skipped") {
      last = "silent";
      refusals = REFUSALS;
      return false;
    }
    if (reading.kind === "failed") {
      last = reading.why;
      const waits = last === "silent" || last === "blocked" || last === "trouble";
      const refused = last === "silent" || last === "blocked";
      refusals = refused ? refusals + 1 : 0;
      if (!refused) answered++;
      return !waits;
    }
    refusals = 0;
    answered++;
    if (reading.kind === "unchanged") {
      if (score === START_SCORE) startRead = true;
      return true;
    }
    read++;
    const { page, known, html, shell } = reading;
    if (page.finalUrl && (!isInside(page.finalUrl, site) || isTrap({ url: page.finalUrl, text: "" }))) {
      last = "moved";
      return true;
    }
    if (score === START_SCORE) startRead = true;
    if (shell) bareShell = true;
    const isSame = texts.has(known.text);
    texts.add(known.text);
    pages[url] = { ...known, score };
    if (isNews && !isSame && page.lines.length > 0) news.push({ ...page, subject: site.subject, words: site.words });
    if (by === "links" && html !== undefined) for (const link of linksOf(html, page.finalUrl ?? url)) meet({ ...link, from: url });
    return true;
  }
  const stopped = () => out() || spent() || refusals >= REFUSALS;

  const next = () => best([...unread.values()].filter((m) => deps.pdfText || !isPdf(m.url)));
  let asksLeft = 0;
  if (by === "links") {
    const starts = site.start.map((s) => canonical(s)!);
    const again = first
      ? []
      : Object.entries(old.pages)
          .filter(([url]) => !starts.includes(url))
          .sort(([, a], [, b]) => Number(b.waiting ?? false) - Number(a.waiting ?? false) || b.score - a.score)
          .map(([url]) => url);
    const asks = [...starts, ...again.slice(0, Math.max(0, ASKED_AGAIN - starts.length))];
    asksLeft = asks.length;
    for (const url of asks) {
      if (stopped()) break;
      asksLeft--;
      await open(url, starts.includes(url) ? START_SCORE : old.pages[url]!.score, first);
      unread.delete(pageKey(url));
      met.set(pageKey(url), met.get(pageKey(url)) ?? { url, score: START_SCORE });
    }
  }
  const failed = new Map<string, Met>();
  while (asked < PAGES_A_SITE && !stopped()) {
    const page = next();
    if (!page) break;
    const key = pageKey(page.url);
    unread.delete(key);
    if (!(await open(page.url, page.score, true))) failed.set(key, page);
  }
  for (const [key, m] of failed) unread.set(key, { ...m, last: true });
  const noAnswerNow = [...unread.values()].filter((m) => m.last).map((m) => shortHash(m.url)).sort();
  const cut = out() && !spent() && (asksLeft > 0 || (asked < PAGES_A_SITE && next() !== undefined));

  if (first && cut) return untouched(); // half a first look would make the rest of the site look new
  if (asked > 0 && answered === 0) return failure(last, noAnswerNow);
  if (by === "links" && !startRead && !cut) return failure(last, noAnswerNow);
  if (by === "links" && bareShell && ![...met.values()].some((m) => m.score < START_SCORE)) return failure("js");
  const waiting = first ? 0 : unread.size;
  for (const [url, page] of Object.entries(pages)) {
    const { waiting: waited, ...rest } = page;
    const linksWait = !first && [...unread.values()].some((m) => m.from === url);
    pages[url] = { ...rest, ...(linksWait || (waited && page.read !== today) ? { waiting: true } : {}) };
  }
  const kept = Object.entries(pages)
    .sort(([, a], [, b]) => Number(b.waiting ?? false) - Number(a.waiting ?? false) || Number(b.read === today) - Number(a.read === today) || b.score - a.score)
    .slice(0, MOST_PAGES);
  return {
    id: site.id,
    first,
    read,
    news,
    waiting,
    cut,
    memory: {
      looked: today,
      ...(cut ? { cut: true } : {}),
      by,
      ...(map.partial ? { partial: true } : {}),
      failures: 0,
      ...(first || noAnswerNow.length === 0 ? {} : { noAnswer: noAnswerNow }),
      ...remember(met, first ? new Map() : unread, old),
      pages: Object.fromEntries(kept),
    },
  };
}
