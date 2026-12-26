// One walk through a university's public pages. The topics take turns, so none eats the time; hosts and topics have
// limits. A refusal is final: the browser is only for pages that came back without text. What it reads is untrusted.
import { safeUrl, type createFetcher, type FetchResult } from "../fetch";
import { OFFICES, insideCampus, type Campus, type Office } from "./campus-list";
import { ABOUT, ENOUGH, RULES, TOPICS, aboutness, scoreCampusLink, type Topic, type Turn } from "./campus-topics";
import { canonical, isPdf, isTrap, linksOf, pageKey, type FoundLink } from "./frontier";
import { readPage, type LookDeps, type Reading, type Why } from "./look-read";
import { fingerprintOf } from "./memory";
import type { PdfReader } from "./pdf";
import { parseSitemap, type Entry } from "./sitemap";
import { bareHost } from "./sites";
import type { FinderPage } from "./types";

export const LIMITS = {
  pages: 380,
  topic: 34,
  way: 26,
  officeHost: 90,
  host: 26,
  pdfs: 10,
  pdfsATopic: 2,
  browser: 12,
  browserAHost: 6,
  browserStarts: 3,
  browserATopic: 3,
  topicAHost: 12,
  topicAnOffice: 18,
  mapFiles: 16,
  mapFilesAHost: 3,
};
const WALKERS = 6; // the fetcher keeps to four requests at once and one a second per host
const A_HOST_AT_ONCE = 2;
const MAP_ENTRIES = 20_000;
/** A page with less text than this may be a script's empty shell. */
const HARDLY_A_WORD = 200;
/** When the time is up, pages on their way get this long. */
export const LAST_MS = 5000;
const BROWSER_GAP_MS = 1000;
/** A host that turns us away this often in a row is left alone. */
const REFUSALS = 3;
/** One that sent this many empty pages is read with the browser or not at all. */
const EMPTY = 2;
/** The more pages a topic has had, the better its next link must be. */
const FREELY = 8;
const DEARER = 0.25;
/** All the campus's hosts together: at most about two pages a second. */
const PACE_MS = 500;
/** "Too many requests" is meant for the whole campus: a rest, then one page at a time and slowly. */
const TOO_MANY = 429;
const REST_MS = 10_000;
const SLOW_MS = 2500;
/** After this many of them nothing more is asked. */
const ENOUGH_OF_US = 5;
/** That many of a topic's best unopened links then go on the list for a person. */
const LEFT_A_TOPIC = 3;

type Fetcher = ReturnType<typeof createFetcher>;
export interface CampusDeps {
  fetcher: Fetcher;
  browser?: (url: string) => Promise<FetchResult>;
  /** Left out when this computer can't read PDFs. */
  pdfText?: PdfReader;
  today: string;
  /** Time has run out. */
  out: () => boolean;
  /** Little time is left: pages that told us to slow down get their second try now. */
  late?: () => boolean;
  sleep?: (ms: number) => Promise<void>;
}

export type Purpose = Turn | "start" | "again";
export interface Visit {
  url: string;
  finalUrl?: string;
  /** What the link was called. */
  text: string;
  purpose: Purpose;
  /** same: another address of a page we have. slow: it asked us to slow down, so it was left. empty: no text, not even in the browser. */
  outcome: "read" | "same" | "empty" | "slow" | Why;
  browser?: true;
}
export interface Walk {
  pages: FinderPage[];
  visits: Visit[];
  /** Every address of the campus that a page or a sitemap named. */
  seen: string[];
  /** Links that were worth a look but never opened. */
  left: { url: string; text: string; scores: Partial<Record<Turn, number>> }[];
  /** Time ran out before the work did. */
  cut: boolean;
}

interface Candidate extends FoundLink {
  scores: Partial<Record<Turn, number>>;
}

/** The campus's own hosts, and the few files its robots.txt names elsewhere. A redirect can't take the bot further. */
export function campusGate(fetchImpl: typeof fetch = fetch) {
  const files = new Set<string>();
  return {
    /** Lets one sitemap file on another host through, with that host's robots.txt. */
    letFile: (address: string) => void files.add(address).add(`${new URL(address).origin}/robots.txt`),
    fetchFor: (campus: Campus): typeof fetch => async (input, init) => {
      const address = input instanceof Request ? input.url : String(input);
      if (!insideCampus(address, campus) && !files.has(address)) throw new Error("Outside the campus");
      return fetchImpl(input, init);
    },
  };
}

/** The same path on the campus's own host, for an address on a host that isn't the campus's. */
export function onOwnHost(address: string, origin: string, campus: Campus): string | undefined {
  const url = safeUrl(address);
  if (!url) return undefined;
  return canonical(insideCampus(url.href, campus) ? url.href : `${origin}${url.pathname}${url.search}`);
}

const bare = (address: string) => address.replace(/[?#].*$/, "");

const DULL_MAP = /(?:post|news|event|person|people|profile|author|tag|category|media|image|video)s?\b/i;

export async function walkCampus(campus: Campus, deps: CampusDeps, { again = [], letFile = () => undefined }: { again?: string[]; letFile?: (address: string) => void } = {}): Promise<Walk> {
  const { browser, out, late = () => false, today } = deps;
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  let slowed = 0;
  let turn: Promise<unknown> = Promise.resolve();
  const paced = async <T extends { httpStatus?: number }>(ask: () => Promise<T>): Promise<T> => {
    const mine = turn;
    turn = mine.then(() => sleep(slowed > 0 ? SLOW_MS : PACE_MS));
    await mine;
    const reply = await ask();
    if (reply.httpStatus === TOO_MANY && ++slowed === 1) turn = turn.then(() => sleep(REST_MS));
    return reply;
  };
  const f = deps.fetcher;
  const fetcher: Fetcher = { ...f, page: (...a) => paced(() => f.page(...a)), pdf: (...a) => paced(() => f.pdf(...a)), sitemap: (...a) => paced(() => f.sitemap(...a)) };
  const look: LookDeps = { fetcher, isListed: (a) => insideCampus(a, campus), pdfText: deps.pdfText, today, out };

  const walk: Walk = { pages: [], visits: [], seen: [], left: [], cut: false };
  const seen = new Set<string>();
  const taken = new Set<string>();
  const texts = new Set<string>();
  const waiting = new Map<string, Candidate>();
  const turns = new Map<Turn, number>([...TOPICS, "way" as const].map((t) => [t, 0]));
  const pdfs = new Map<Turn, number>();
  const hosts = new Map<string, { opened: number; busy: number; mapped: boolean; browser: number; refusals: number; empty: number; turns: Map<Turn, number> }>();
  let mapFiles = 0;
  let browserLeft = LIMITS.browser;
  let browsers: Promise<unknown>[] = [Promise.resolve(), Promise.resolve()];
  let closed = false;
  const tried = new Set<string>();
  const secondTries: { url: string; text: string; purpose: Purpose }[] = [];

  const hostOf = (address: string) => {
    const name = bareHost(new URL(address));
    let host = hosts.get(name);
    if (!host) hosts.set(name, (host = { opened: 0, busy: 0, mapped: false, browser: 0, refusals: 0, empty: 0, turns: new Map() }));
    return host;
  };

  // An office may be a whole host, or a folder on a host it shares.
  const offices = OFFICES.flatMap((office) => (campus.offices[office] ? [{ office, url: new URL(campus.offices[office]) }] : []));
  const front = `https://www.${campus.domain}/`;
  const isFront = (url: URL) => bareHost(url) === campus.domain;
  const officeOf = (address: string): Office | undefined => {
    const url = new URL(address);
    const folder = (path: string) => path.replace(/[^/]*$/, "");
    const same = offices.filter((o) => bareHost(o.url) === bareHost(url));
    const inside = same.filter((o) => url.pathname.startsWith(folder(o.url.pathname)));
    return (inside.sort((a, b) => b.url.pathname.length - a.url.pathname.length)[0] ?? (isFront(url) ? undefined : same[0]))?.office;
  };
  const officeHosts = new Set([campus.domain, ...offices.map((o) => bareHost(o.url))]);
  const limitOf = (address: string) => (officeHosts.has(bareHost(new URL(address))) ? LIMITS.officeHost : LIMITS.host);

  /** Some sites answer under /index.php/ as well: one page, one key. */
  const keyOf = (address: string) => pageKey(address.replace(/\/index(?:\.|%2e)php(?=\/)/i, ""));

  const add = (link: FoundLink, from: ReadonlySet<Topic>, date?: string) => {
    const address = canonical(link.url);
    if (!address || !insideCampus(address, campus) || isTrap({ url: address, text: link.text })) return;
    const url = new URL(address);
    if (officeHosts.has(bareHost(url))) url.protocol = "https:";
    const key = keyOf(url.href);
    if (!seen.has(key)) {
      seen.add(key);
      walk.seen.push(url.href);
    }
    if (taken.has(key)) return;
    const scores = scoreCampusLink({ ...link, url: url.href }, { office: officeOf(url.href), from, date, today });
    const before = waiting.get(key);
    if (Object.keys(scores).length === 0) return;
    if (!before) waiting.set(key, { ...link, url: url.href, scores });
    else {
      if (link.text.length > before.text.length) before.text = link.text;
      for (const [t, n] of Object.entries(scores) as [Turn, number][]) before.scores[t] = Math.max(before.scores[t] ?? 0, n);
    }
  };

  /** The addresses a host lists in the sitemaps its robots.txt names. */
  async function readMaps(origin: string): Promise<void> {
    const { sitemaps, silent } = await fetcher.robots(origin);
    if (silent) return;
    const line: Entry[] = (sitemaps.length > 0 ? sitemaps : [`${origin}/sitemap.xml`]).filter((url) => safeUrl(url)).map((url) => ({ url }));
    const asked = new Set<string>();
    const isNews = (url: string) => DULL_MAP.test(new URL(url).pathname);
    while (line.length > 0 && asked.size < LIMITS.mapFilesAHost && !out()) {
      line.sort((a, b) => Number(isNews(a.url)) - Number(isNews(b.url)));
      const { url } = line.shift()!;
      if (asked.has(url)) continue;
      const elsewhere = !insideCampus(url, campus);
      if (elsewhere && !sitemaps.includes(url)) continue;
      if (elsewhere) letFile(url);
      if (!officeHosts.has(bareHost(new URL(origin))) && ++mapFiles > LIMITS.mapFiles) return;
      asked.add(url);
      const { outcome, body } = await fetcher.sitemap(url);
      if (outcome !== "ok" || closed) continue;
      const file = parseSitemap(body ?? "");
      for (const f of file.files) {
        const own = onOwnHost(f.url, origin, campus);
        if (own) line.push({ ...f, url: own });
      }
      for (const page of file.pages.slice(0, MAP_ENTRIES)) {
        const own = onOwnHost(page.url, origin, campus);
        if (own) add({ url: own, text: "", from: origin }, new Set(), page.date);
      }
    }
  }

  /** The few browser loads are shared out: some for front pages, one a host, and some for each topic. */
  const browsed = new Map<Purpose, number>();
  const mayBrowse = (host: ReturnType<typeof hostOf>, purpose: Purpose) =>
    browserLeft > 0 && host.browser < (purpose === "start" ? 1 : LIMITS.browserAHost) && (browsed.get(purpose) ?? 0) < (purpose === "start" ? LIMITS.browserStarts : LIMITS.browserATopic);

  /** A page that came without text, once more in the browser. Two at once, robots.txt asked again. */
  async function byBrowser(url: string, purpose: Purpose): Promise<Reading | undefined> {
    const host = hostOf(url);
    if (!browser || !mayBrowse(host, purpose) || out()) return undefined;
    browserLeft--;
    browsed.set(purpose, (browsed.get(purpose) ?? 0) + 1);
    host.browser++;
    const [first, second] = browsers as [Promise<unknown>, Promise<unknown>];
    const work = first.then(async (): Promise<Reading | undefined> => {
      if (out() || !(await fetcher.allowed(url))) return undefined;
      await sleep(BROWSER_GAP_MS);
      const reading = await readPage(url, undefined, { ...look, pdfText: undefined, fetcher: { ...fetcher, page: browser } });
      if (reading.kind === "read" && !(await fetcher.allowed(reading.page.finalUrl ?? url))) return undefined;
      return reading;
    });
    browsers = [second, work.catch(() => undefined)];
    return work;
  }

  async function open(url: string, text: string, purpose: Purpose): Promise<void> {
    const host = hostOf(url);
    const slowBefore = slowed;
    host.opened++;
    host.busy++;
    const note = (visit: Omit<Visit, "url" | "text" | "purpose">) => {
      if (!closed) walk.visits.push({ url, text, purpose, ...visit });
    };
    try {
      let reading = await readPage(url, undefined, look);
      let used = false;
      if (reading.kind === "read" && reading.html !== undefined && reading.shell && !reading.wall && reading.page.lines.join(" ").length < HARDLY_A_WORD) {
        host.empty++;
        // Some servers only hang a parameter on the address: that is still the page we asked for.
        const asked = reading.page.finalUrl && pageKey(bare(reading.page.finalUrl)) !== pageKey(bare(url)) ? reading.page.finalUrl : url;
        const second = await byBrowser(asked, purpose);
        used = second !== undefined;
        if (second?.kind === "read") {
          const to = second.page.finalUrl ?? asked;
          const { title, lines, readOn } = second.page;
          const same = pageKey(bare(to)) === pageKey(bare(url));
          reading = { ...second, page: { url, ...(same ? {} : { finalUrl: to }), readOn, title, lines } };
        }
        else if (second?.kind === "failed" && (second.why === "blocked" || second.why === "robots")) reading = second;
      }
      const by = used ? { browser: true as const } : {};
      if (closed) return;
      const refused = (reading.kind === "failed" && (reading.why === "blocked" || reading.why === "robots")) || (reading.kind === "read" && reading.wall);
      host.refusals = refused ? host.refusals + 1 : 0;
      if (reading.kind === "failed" && reading.why === "blocked" && slowed > slowBefore && !tried.has(url)) {
        tried.add(url);
        secondTries.push({ url, text, purpose });
        return;
      }
      if (reading.kind === "failed") return note({ outcome: reading.why, ...(reading.finalUrl ? { finalUrl: reading.finalUrl } : {}), ...by });
      if (reading.kind !== "read") return note({ outcome: "silent" });
      const { page, html, wall } = reading;
      const finalUrl = page.finalUrl ?? url;
      const at = { ...(page.finalUrl ? { finalUrl } : {}), ...by };
      if (wall) return note({ outcome: "blocked", ...at });
      const finalKey = keyOf(finalUrl);
      const hash = fingerprintOf(page.lines.join("\n"));
      const twin = finalKey !== keyOf(url) && taken.has(finalKey);
      taken.add(finalKey);
      waiting.delete(finalKey);
      const about = new Set(TOPICS.filter((t) => aboutness(t, page, campus.offices) >= ABOUT));
      if (html !== undefined) for (const link of linksOf(html, finalUrl)) add({ ...link, from: finalUrl }, about);
      if (page.lines.length === 0) return note({ outcome: "empty", ...at });
      if (twin || texts.has(hash)) return note({ outcome: "same", ...at });
      texts.add(hash);
      walk.pages.push(page);
      note({ outcome: "read", ...at });
      // Another host with something to say: its own list of pages may name more.
      if (!host.mapped && (about.size > 0 || purpose === "way")) {
        host.mapped = true;
        await readMaps(new URL(finalUrl).origin);
      }
    } catch {
      note({ outcome: "stumbled" });
    } finally {
      host.busy--;
    }
  }

  const starts = new Map<string, { url: string; purpose: Purpose }>();
  for (const [url, purpose] of [[front, "start"], ...offices.map((o) => [o.url.href, "start"]), ...again.map((u) => [u, "again"])] as [string, Purpose][]) {
    if (!starts.has(keyOf(url))) starts.set(keyOf(url), { url, purpose });
  }
  const line = [...starts.values()];
  for (const key of starts.keys()) taken.add(key);
  const maps = [...new Set([front, ...offices.map((o) => o.url.href)].map((u) => new URL(u).origin))];
  for (const origin of maps) hostOf(origin).mapped = true;

  /** The least served topic's best link on a host that is free. Undefined: nothing now. */
  function next(): { candidate: Candidate; turn: Turn } | undefined {
    const order = [...turns].filter(([t, n]) => n < (t === "way" ? LIMITS.way : LIMITS.topic)).sort((a, b) => a[1] - b[1]);
    for (const [turn, had] of order) {
      const enough = ENOUGH + Math.max(0, had - FREELY) * DEARER;
      let best: Candidate | undefined;
      for (const c of waiting.values()) {
        const score = c.scores[turn] ?? 0;
        if (score < enough || score <= (best?.scores[turn] ?? 0)) continue;
        const host = hostOf(c.url);
        if (host.busy >= A_HOST_AT_ONCE || host.opened >= limitOf(c.url) || host.refusals >= REFUSALS) continue;
        if ((host.turns.get(turn) ?? 0) >= (RULES[turn].offices.includes(officeOf(c.url) as Office) ? LIMITS.topicAnOffice : LIMITS.topicAHost)) continue;
        // A host that sends empty pages costs a browser load each: only the best links there.
        if (host.empty >= EMPTY && (score < ENOUGH * 2 || !mayBrowse(host, turn))) continue;
        if (isPdf(c.url) && ((pdfs.get(turn) ?? 0) >= LIMITS.pdfsATopic || [...pdfs.values()].reduce((a, b) => a + b, 0) >= LIMITS.pdfs)) continue;
        best = c;
      }
      if (best) return { candidate: best, turn };
    }
    return undefined;
  }

  let working = 0;
  let wake: (() => void)[] = [];
  const rouse = () => {
    for (const w of wake) w();
    wake = [];
  };
  async function walker(): Promise<void> {
    while (!out() && slowed < ENOUGH_OF_US && walk.visits.length + working < LIMITS.pages) {
      let work: (() => Promise<void>) | undefined;
      if (slowed > 0 && working > 0) {
        await new Promise<void>((resolve) => wake.push(resolve));
        continue;
      }
      const at = line.findIndex((s) => hostOf(s.url).busy < A_HOST_AT_ONCE);
      if (at >= 0) {
        const [start] = line.splice(at, 1);
        work = () => open(start!.url, "", start!.purpose);
      } else if (line.length === 0 && maps.length > 0) {
        const origin = maps.shift()!;
        work = () => readMaps(origin).catch(() => undefined);
      } else if (line.length === 0) {
        const found = late() && secondTries.length > 0 ? undefined : next();
        if (found) {
          const { candidate, turn } = found;
          const key = keyOf(candidate.url);
          waiting.delete(key);
          taken.add(key);
          turns.set(turn, turns.get(turn)! + 1);
          const { turns: here } = hostOf(candidate.url);
          here.set(turn, (here.get(turn) ?? 0) + 1);
          if (isPdf(candidate.url)) pdfs.set(turn, (pdfs.get(turn) ?? 0) + 1);
          work = () => open(candidate.url, candidate.text, turn);
        }
      }
      if (!work && line.length === 0 && working === 0) {
        const second = secondTries.shift();
        if (second) work = () => open(second.url, second.text, second.purpose);
      }
      if (!work) {
        if (working === 0) return;
        await new Promise<void>((resolve) => wake.push(resolve));
        continue;
      }
      working++;
      await work();
      working--;
      rouse();
    }
    rouse();
  }
  const all = Promise.all(Array.from({ length: WALKERS }, walker));
  const done = all.then(() => true);
  // Nothing may hold the end up: a slow host is left behind.
  const real = (ms: number) => new Promise<false>((resolve) => setTimeout(() => resolve(false), ms));
  while (!(await Promise.race([done, real(200)]))) {
    if (!out()) continue;
    await Promise.race([done, real(LAST_MS)]);
    break;
  }
  closed = true;
  walk.cut = out();
  // What the campus didn't let us ask any more is for a person.
  for (const { url, text, purpose } of secondTries) walk.visits.push({ url, text, purpose, outcome: "slow" });
  if (slowed >= ENOUGH_OF_US) {
    const listed = new Set<string>();
    for (const topic of TOPICS) {
      const best = [...waiting.values()].filter((c) => c.scores[topic] !== undefined && !listed.has(c.url)).sort((a, b) => b.scores[topic]! - a.scores[topic]!);
      for (const { url, text } of best.slice(0, LEFT_A_TOPIC)) {
        listed.add(url);
        walk.visits.push({ url, text, purpose: topic, outcome: "slow" });
      }
    }
  }
  walk.left = [...waiting.values()].map(({ url, text, scores }) => ({ url, text, scores }));
  return walk;
}
