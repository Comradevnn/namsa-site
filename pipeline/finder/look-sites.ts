// New pages on the official sites. The first look at a site only learns what is there; later ones read what is new.
import { canonical, isPdf, isTrap, linksOf, pageKey, scoreLink } from "./frontier";
import { failAgain, GONE_AFTER, readPage, type Failed, type LookDeps, type Why } from "./look-read";
import { fingerprintOf, MOST_FILES_KNOWN, MOST_KNOWN, shortHash, type SiteMemory, type SitePage } from "./memory";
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
/** A sitemap made once a day shows the evening before our last look only after it. */
const SLACK_DAYS = 2;
const DAY_MS = 86_400_000;
/** Raise it when the rules for links change: every site is then learned again, or its old pages would look new. */
const LINK_RULES = 1;
/** A page of a browser's: it sent us hardly a word. */
const HARDLY_A_WORD = 200;

export interface SiteLook {
  id: string;
  /** A first look, or the first in a new way: nothing on it counts as new. */
  first: boolean;
  /** We knew it, but learned it anew: it was rebuilt under other addresses, or its line in our list changed. */
  again?: true;
  /** Pages whose text was read. */
  read: number;
  news: ReadPage[];
  /** New pages this program can't read, and changed ones that gave no answer at two looks. */
  byHand: { url: string; why: Why }[];
  /** New pages kept for the next look. */
  waiting: number;
  /** Time or requests ran out. */
  cut: boolean;
  failed?: Failed;
  memory: SiteMemory;
}

interface Met {
  url: string;
  score: number;
  date?: string;
  /** The page of the site that links to it. */
  from?: string;
  /** We know the page: it is here because it changed. */
  known?: true;
  /** It changed before an earlier look, which didn't get to it: its place in the queue. */
  waited?: number;
  /** It gave no answer last time. */
  last?: true;
}

/**
 * New pages first, then those that get their second and last try. Changed ones after them, the longest waiting first: a site
 * that moves all its days every week would show us the same twenty for ever.
 */
const turnOf = (m: Met) => (m.last ? 1 : !m.known ? 0 : m.waited !== undefined ? 2 : 3);

const order = (a: Met, b: Met) => turnOf(a) - turnOf(b) || (turnOf(a) === 2 ? a.waited! - b.waited! : 0) || b.score - a.score || (b.date ?? "").localeCompare(a.date ?? "");
function best(all: Iterable<Met>): Met | undefined {
  let top: Met | undefined;
  for (const m of all) if (!top || order(m, top) < 0) top = m;
  return top;
}

/** The best addresses as short hashes, and the best score that found no room. */
function remember(met: Map<string, Met>, unread: Map<string, Met>, old: SiteMemory, sawAll: boolean): Pick<SiteMemory, "known" | "floor" | "changed"> {
  const waits = [...unread.values()];
  const left = new Set(waits.filter((m) => !m.known).map((m) => shortHash(m.url)));
  const queue = waits.filter((m) => m.known).sort((a, b) => (a.waited ?? MOST_KNOWN) - (b.waited ?? MOST_KNOWN) || b.score - a.score);
  const changed = queue.map((m) => shortHash(m.url)).slice(0, MOST_KNOWN);
  const ranked = [...met].filter(([key]) => unread.get(key)?.known || !unread.has(key)).map(([, m]) => ({ hash: shortHash(m.url), score: m.score }));
  ranked.sort((a, b) => b.score - a.score || (a.hash < b.hash ? -1 : 1));
  const here = new Set(ranked.map((r) => r.hash));
  const known = [...here, ...old.known.filter((h) => !here.has(h) && !left.has(h))].slice(0, MOST_KNOWN);
  const floor = ranked[MOST_KNOWN]?.score ?? (sawAll ? undefined : old.floor);
  return { known, ...(changed.length > 0 ? { changed } : {}), ...(floor === undefined ? {} : { floor }) };
}

export async function lookAtSite(site: Site, old: SiteMemory, deps: LookDeps): Promise<SiteLook> {
  const { today, out, now = Date.now } = deps;
  const began = now();
  const spent = (part = 1) => now() - began >= SITE_MS * part;
  const none = { id: site.id, first: old.looked === undefined, read: 0, news: [], byHand: [], waiting: 0 };
  const untouched = (): SiteLook => ({ ...none, cut: true, memory: old });
  const byHand: SiteLook["byHand"] = [];
  const failure = (why: Why, noAnswer = old.noAnswer, to?: string): SiteLook => {
    const { memory: failures, failed } = failAgain(old, why);
    // What a person opens by hand is known from now on, or it would be new again next time.
    const known = byHand.length > 0 ? { known: [...new Set([...byHand.map((p) => shortHash(p.url)), ...old.known])].slice(0, MOST_KNOWN) } : {};
    return { ...none, byHand, cut: false, failed: { ...failed, ...(to ? { to } : {}) }, memory: { ...old, ...known, noAnswer: noAnswer?.length ? noAnswer : undefined, ...failures } };
  };

  if (out()) return untouched();
  const map = await readSitemaps(site, deps.fetcher, today, () => out() || spent(0.5), old.files);
  if (out()) return untouched();
  if (map.silent) return map.movedTo ? failure("moved", old.noAnswer, map.movedTo) : failure("silent");

  const secure = new Set(site.start.filter((s) => s.startsWith("https:")).map((s) => bareHost(new URL(s))));
  const knownBefore = new Set(old.known);
  const changedBefore = new Map(old.changed?.map((hash, i) => [hash, i]));
  const since = old.looked && new Date(Date.parse(old.looked) - SLACK_DAYS * DAY_MS).toISOString().slice(0, 10);
  const filesBefore = new Set(old.files);
  const noAnswer = new Set(old.noAnswer);
  /** Everything of interest seen at this look, and what of it is new and not read yet. */
  const met = new Map<string, Met>();
  const unread = new Map<string, Met>();
  const setting = fingerprintOf(JSON.stringify([LINK_RULES, site.start, site.within, site.hosts, site.subject, site.words]));
  let again = old.looked !== undefined && old.setting !== setting;
  let first = old.looked === undefined || again;

  /** `learn`: it stands on a page we read for the first time, so it may be as old as the site. */
  function meet(link: { url: string; text: string; date?: string; from?: string; file?: string }, learn = false): void {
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
    const hash = shortHash(at.href);
    const known = knownBefore.has(hash);
    const isRecent = since !== undefined && link.date !== undefined && link.date >= since;
    // Where we never saw the whole list, an address we don't know may be an old one, unless its own date says otherwise or
    // we had read the file it stands in.
    const mayBeOld = old.partial === true && link.file !== undefined && !filesBefore.has(link.file);
    const isNew = !known && (isRecent || (score > (old.floor ?? 0) && !mayBeOld));
    const waited = changedBefore.get(hash);
    if (!first && (learn || !(isNew || waited !== undefined || (known && isRecent)))) return;
    unread.set(key, { ...entry, ...(isNew || first ? {} : { known: true }), ...(waited === undefined ? {} : { waited }), ...(noAnswer.has(hash) ? { last: true } : {}) });
  }

  /** Nothing met so far counts as new, and the best of it is read to know it next time. */
  function learnAll(): void {
    first = true;
    again = old.looked !== undefined;
    unread.clear();
    for (const [key, m] of met) if (!isRead.has(key)) unread.set(key, m);
  }
  /** More new addresses than one look can read, and most of what we knew is gone: it was rebuilt. */
  function isRebuilt(mostIsGone: () => boolean): boolean {
    return !first && [...unread.values()].filter((m) => !m.known && !m.last).length > PAGES_A_SITE && mostIsGone();
  }
  const listHasLostMost = () => !map.partial && [...met.values()].filter((m) => knownBefore.has(shortHash(m.url))).length < Math.min(knownBefore.size, met.size) / 2;
  const isRead = new Set<string>();

  for (const page of map.pages) meet({ ...page, text: "" });
  const poorMap = old.poorMap === true && !again;
  const by = met.size > 0 && !poorMap ? "sitemap" : "links";
  // A sitemap that is only out of reach this week is no reason to learn the site anew; one closed to us for good is.
  if (by === "links" && old.by === "sitemap" && map.failed && old.failures < GONE_AFTER) return failure(map.failed);
  if ((!first && by !== old.by) || (by === "sitemap" && isRebuilt(listHasLostMost))) learnAll();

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

  /** Why it could not be read, if so, and whether another try makes sense. */
  async function open(url: string, score: number, isNew = false): Promise<{ why: Why | "skipped"; waits: boolean } | undefined> {
    asked++;
    isRead.add(pageKey(url));
    const before = pages[url];
    const reading = await readPage(url, before?.waiting ? undefined : before, deps);
    if (reading.kind === "skipped") {
      last = "silent";
      refusals = REFUSALS;
      return { why: "skipped", waits: true };
    }
    if (reading.kind === "failed" || (reading.kind === "read" && reading.wall)) {
      last = reading.kind === "failed" ? reading.why : "blocked";
      if (isNew && (last === "pdf" || last === "unreadable" || last === "moved")) byHand.push({ url, why: last });
      // A sitemap may name a page some days before it is there.
      const waits = last === "silent" || last === "blocked" || last === "trouble" || last === "robots" || last === "gone";
      const refused = last === "silent" || last === "blocked";
      refusals = refused ? refusals + 1 : 0;
      if (!refused) answered++;
      return { why: last, waits };
    }
    refusals = 0;
    answered++;
    if (reading.kind === "unchanged") {
      if (score === START_SCORE) startRead = true;
      return undefined;
    }
    read++;
    const { page, known, html, shell } = reading;
    if (page.finalUrl && (!isInside(page.finalUrl, site) || isTrap({ url: page.finalUrl, text: "" }))) {
      last = "moved";
      if (isNew) byHand.push({ url, why: last });
      return { why: last, waits: false };
    }
    if (score === START_SCORE) startRead = true;
    if (shell) bareShell = true;
    const isSame = texts.has(known.text);
    texts.add(known.text);
    pages[url] = { ...known, score };
    if (isNew && shell && page.lines.join("").length < HARDLY_A_WORD) byHand.push({ url, why: "js" });
    if (!isSame && page.lines.length > 0) news.push({ ...page, subject: site.subject, words: site.words });
    if (by === "links" && html !== undefined) for (const link of linksOf(html, page.finalUrl ?? url)) meet({ ...link, from: url }, before === undefined);
    return undefined;
  }
  const stopped = () => out() || spent() || refusals >= REFUSALS;

  const next = () => best([...unread.values()].filter((m) => deps.pdfText || !isPdf(m.url)));
  let asksLeft = 0;
  if (by === "links") {
    const starts = site.start.map((s) => canonical(s)!);
    const bestPages = first
      ? []
      : Object.entries(old.pages)
          .filter(([url]) => !starts.includes(url))
          .sort(([, a], [, b]) => Number(b.waiting ?? false) - Number(a.waiting ?? false) || b.score - a.score)
          .map(([url]) => url);
    const asks = [...starts, ...bestPages.slice(0, Math.max(0, ASKED_AGAIN - starts.length))];
    asksLeft = asks.length;
    let stood = 0;
    let gone = 0;
    for (const url of asks) {
      if (stopped()) break;
      asksLeft--;
      const isStart = starts.includes(url);
      const failed = await open(url, isStart ? START_SCORE : old.pages[url]!.score);
      if (!failed && !isStart) stood++;
      if (failed && !isStart && (failed.why === "gone" || !failed.waits)) {
        gone++;
        delete pages[url]; // or last year's pages would keep the live ones from being asked
      }
      unread.delete(pageKey(url));
      met.set(pageKey(url), met.get(pageKey(url)) ?? { url, score: START_SCORE });
    }
    if (isRebuilt(() => gone > stood)) learnAll();
  }
  const failed = new Map<string, Met>();
  while (asked < PAGES_A_SITE && !stopped()) {
    const page = next();
    if (!page) break;
    const key = pageKey(page.url);
    unread.delete(key);
    const isNew = !first && !page.known;
    const { why, waits } = (await open(page.url, page.score, isNew)) ?? { waits: false };
    if (!waits) continue;
    // Two looks without an answer are enough: a person opens it, and we stop asking.
    if (!page.last || why === "skipped") failed.set(key, page);
    else if (!first && why && why !== "gone") byHand.push({ url: page.url, why });
  }
  for (const [key, m] of failed) unread.set(key, { ...m, last: true });
  if (!deps.pdfText)
    for (const [key, m] of unread) {
      if (!isPdf(m.url)) continue;
      unread.delete(key);
      if (!first && !m.known) byHand.push({ url: m.url, why: "pdf" });
    }
  const noAnswerNow = [...unread.values()].filter((m) => m.last).map((m) => shortHash(m.url)).sort();
  const cut = out() && !spent() && (asksLeft > 0 || (asked < PAGES_A_SITE && next() !== undefined));

  if (first && cut) return untouched(); // half a first look would make the rest of the site look new
  // One page that turns us away is not the site: its sitemap did answer.
  if (asked > 0 && answered === 0 && (by === "links" || refusals >= REFUSALS)) return failure(last, noAnswerNow);
  if (by === "links" && !startRead && !cut) return failure(last, noAnswerNow);
  if (by === "links" && bareShell && ![...met.values()].some((m) => m.score < START_SCORE)) return failure("js");
  const waiting = first ? 0 : [...unread.values()].filter((m) => !m.last).length;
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
    ...(again ? { again: true as const } : {}),
    read,
    news,
    byHand,
    waiting,
    cut,
    memory: {
      looked: today,
      ...(cut ? { cut: true } : {}),
      by,
      ...(map.partial ? { partial: true } : {}),
      ...(map.partial && map.files.length > 0 ? { files: [...new Set([...map.files, ...filesBefore])].slice(0, MOST_FILES_KNOWN) } : {}),
      ...(by === "links" && (poorMap || map.pages.length > 0) ? { poorMap: true } : {}),
      setting,
      failures: 0,
      ...(first || noAnswerNow.length === 0 ? {} : { noAnswer: noAnswerNow }),
      ...(old.told ? { told: old.told } : {}),
      ...remember(met, first ? new Map() : unread, old, by === "sitemap" && !map.partial),
      pages: Object.fromEntries(kept),
    },
  };
}
