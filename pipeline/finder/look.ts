// The weekly look (npm run look): the pages behind the facts first, then new pages on the official sites. It says what a
// person should look at; it changes no fact and makes no file for the site.
import type { Fact } from "../../src/lib/schemas";
import { pageKey } from "./frontier";
import { datesPassed, lookAtFacts, type FactPageLook, type Passed } from "./look-facts";
import { atMost, type LookDeps } from "./look-read";
import { lookAtSite, type SiteLook } from "./look-sites";
import type { Memory } from "./memory";
import { worthALook, type Look, type ReadPage } from "./propose";
import type { Site } from "./sites";

const SITES_AT_ONCE = 10;

export interface LookResult {
  today: string;
  factPages: FactPageLook[];
  factPagesLeft: number;
  passed: Passed[];
  sites: Omit<SiteLook, "memory" | "news">[];
  /** Pages worth a person's look, the best first. */
  looks: (Look & { site: string })[];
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

export async function look(facts: Fact[], sites: Site[], memory: Memory, deps: LookDeps, options: LookOptions = {}): Promise<LookResult> {
  const now = options.now ?? Date.now;
  const began = now();
  const wanted = options.wanted ?? (() => true);

  const before = memory.factPages();
  const factLook = await lookAtFacts(facts, before.pages, deps, wanted);
  const near = facts.filter((f) => [...f.says, ...f.dates].some((s) => wanted(s.url)));
  const dates = datesPassed(near, before.passed, deps.today);
  const far = Object.entries(before.passed).filter(([slug]) => facts.some((f) => f.slug === slug) && !near.some((f) => f.slug === slug));
  memory.saveFactPages({ pages: factLook.memory, passed: { ...Object.fromEntries(far), ...dates.passed } });

  const done: SiteLook[] = [];
  const queue = sites.map((site) => ({ site, old: memory.site(site.id) }));
  const turn = ({ old }: (typeof queue)[number]) => (old.cut ? "" : (old.looked ?? ""));
  queue.sort((a, b) => turn(a).localeCompare(turn(b)));
  await atMost(SITES_AT_ONCE, queue, async ({ site, old }) => {
    const seen = await lookAtSite(site, old, deps);
    if (seen.memory !== old) memory.saveSite(site.id, seen.memory);
    done.push(seen);
  });
  done.sort((a, b) => a.id.localeCompare(b.id));

  const siteOf = new Map<ReadPage, string>();
  for (const s of done) if (!s.first || options.listFirst) for (const page of s.news) siteOf.set(page, s.id);
  const spokenFor = new Set(facts.flatMap((f) => [...f.says, ...f.dates].map((s) => pageKey(s.url))));
  return {
    today: deps.today,
    factPages: factLook.looks,
    factPagesLeft: factLook.left,
    passed: dates.news,
    sites: done.map(({ id, first, read, waiting, cut, failed }) => ({ id, first, read, waiting, cut, ...(failed ? { failed } : {}) })),
    looks: worthALook(siteOf.keys(), spokenFor, deps.today).map((l) => ({ ...l, site: siteOf.get(l.page)! })),
    broken: memory.broken,
    minutes: (now() - began) / 60_000,
    ...deps.fetcher.stats(),
  };
}
