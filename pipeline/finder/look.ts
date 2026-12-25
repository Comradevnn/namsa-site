// The weekly look (npm run look): the pages behind the facts first, then new pages on the official sites. It says what a
// person should look at; it changes no fact and makes no file for the site.
import type { Fact } from "../../src/lib/schemas";
import { pageKey } from "./frontier";
import { datesPassed, lookAtFacts, type FactPageLook, type Passed } from "./look-facts";
import { atMost, failAgain, type LookDeps } from "./look-read";
import { lookAtSite, type SiteLook } from "./look-sites";
import { MOST_TOLD, tidingHash, type Memory } from "./memory";
import { datesToApply, nowOpen, worthALook, type Look, type ReadPage } from "./propose";
import type { Site } from "./sites";

const SITES_AT_ONCE = 10;

export interface LookResult {
  today: string;
  factPages: FactPageLook[];
  factPagesLeft: number;
  passed: Passed[];
  sites: Omit<SiteLook, "memory" | "news" | "byHand">[];
  /** Pages worth a person's look, the best first. */
  looks: (Look & { site: string })[];
  /** New pages this program can't read. */
  byHand: (SiteLook["byHand"][number] & { site: string })[];
  /** Memory files that could not be read. */
  broken: string[];
  minutes: number;
  requests: number;
  bytes: number;
}

export interface LookOptions {
  /** Fact pages to ask for; all when left out. */
  wanted?: (url: string) => boolean;
  /** Also list what a first look finds. */
  listFirst?: boolean;
  now?: () => number;
}

/** What a page has to tell: its sentence for us, that nothing on it speaks against it, that a round is open, and its dates. */
const tidings = ({ page, fact, but }: Look, today: string): string[] =>
  [fact.quote, ...(but.quoted ? [] : ["no doubt"]), ...nowOpen(page), ...datesToApply(page, today).map((d) => d.date!)].map((words) => tidingHash(page.url, words));

/**
 * Nothing is remembered before the caller says so. A run stopped by force, or one whose report couldn't be written, would
 * otherwise have marked as told what nobody was told.
 */
export async function look(facts: Fact[], sites: Site[], memory: Memory, deps: LookDeps, options: LookOptions = {}): Promise<{ result: LookResult; remember: () => void }> {
  const now = options.now ?? Date.now;
  const began = now();
  const wanted = options.wanted ?? (() => true);

  const before = { ...memory.factPages(), sites: new Map(sites.map((s) => [s.id, memory.site(s.id)])) };
  const factLook = await lookAtFacts(facts, before.pages, deps, wanted);
  const near = facts.filter((f) => [...f.says, ...f.dates].some((s) => wanted(s.url)));
  const dates = datesPassed(near, before.passed, deps.today);
  const far = Object.entries(before.passed).filter(([slug]) => facts.some((f) => f.slug === slug) && !near.some((f) => f.slug === slug));
  // Two dead pages behind facts have silenced their host by now: a site there deserves its own two tries.
  deps.fetcher.startAfresh();

  const done: SiteLook[] = [];
  const queue = sites.map((site) => ({ site, old: before.sites.get(site.id)! }));
  const turn = ({ old }: (typeof queue)[number]) => (old.cut ? "" : (old.looked ?? ""));
  queue.sort((a, b) => turn(a).localeCompare(turn(b)));
  await atMost(SITES_AT_ONCE, queue, async ({ site, old }) => {
    try {
      done.push(await lookAtSite(site, old, deps));
    } catch (error) {
      console.error(site.id, error);
      const { memory: failures, failed } = failAgain(old, "stumbled");
      done.push({ id: site.id, first: false, read: 0, news: [], byHand: [], waiting: 0, cut: false, failed, memory: { ...old, ...failures } });
    }
  });
  done.sort((a, b) => a.id.localeCompare(b.id));

  const siteOf = new Map<ReadPage, SiteLook>();
  for (const s of done) for (const page of s.news) siteOf.set(page, s);
  const spokenFor = new Set(facts.flatMap((f) => [...f.says, ...f.dates].map((s) => pageKey(s.url))));
  // Page by page first: of two pages with the same sentence, the one told before must not hide the other.
  const toTell: ReadPage[] = [];
  for (const [page, site] of siteOf) {
    const [l] = worthALook([page], spokenFor, deps.today);
    if (!l) continue;
    const told = new Set(site.memory.told);
    const now = tidings(l, deps.today);
    // A page with a counter changes every week. It is news when what it tells us is.
    if (now.some((t) => !told.has(t)) && (!site.first || options.listFirst)) toTell.push(page);
    site.memory = { ...site.memory, told: [...new Set([...now, ...told])].slice(0, MOST_TOLD) };
  }
  const looks = worthALook(toTell, spokenFor, deps.today).map((l) => ({ ...l, site: siteOf.get(l.page)!.id }));
  const result: LookResult = {
    today: deps.today,
    factPages: factLook.looks,
    factPagesLeft: factLook.left,
    passed: dates.news,
    sites: done.map(({ id, first, again, read, waiting, cut, failed }) => ({ id, first, ...(again ? { again } : {}), read, waiting, cut, ...(failed ? { failed } : {}) })),
    looks,
    byHand: done.flatMap((s) => s.byHand.map((p) => ({ ...p, site: s.id }))),
    broken: memory.broken,
    minutes: (now() - began) / 60_000,
    ...deps.fetcher.stats(),
  };
  const remember = () => {
    memory.saveFactPages({ pages: factLook.memory, passed: { ...Object.fromEntries(far), ...dates.passed } });
    for (const s of done) if (s.memory !== before.sites.get(s.id)) memory.saveSite(s.id, s.memory);
  };
  return { result, remember };
}
