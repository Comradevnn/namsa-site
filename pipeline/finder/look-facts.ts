// The pages behind the facts on the site: does each still say what we quote, and does it name a new date for applying?
import type { Fact } from "../../src/lib/schemas";
import { stillOn, whatChanged } from "./facts";
import { isTrap, pageKey } from "./frontier";
import { atMost, failAgain, readPage, type Failed, type LookDeps, type Why } from "./look-read";
import { fingerprintOf, wordsHash, type FactPage, type FactPages, type Finding } from "./memory";
import { newDatesOn, toldBy } from "./propose";
import type { FinderPage } from "./types";

/** Raise it when the rules in facts.ts or here change what they find: every page is then read again. */
export const LOOK_RULES = 1;
const HOSTS_AT_ONCE = 10;
/** For one host: a slow one with many facts would otherwise leave no time for the sites. The rest goes first next time. */
const HOST_MS = 240_000;
export const NEW_DATE = "a date we don't have";

/** `seen` is the page's own sentence, for this week's report only: it is never remembered. */
export type Seen = Finding & { seen?: string };
export interface FactPageLook {
  url: string;
  /** The facts it stands behind. */
  slugs: string[];
  findings: Seen[];
  failed?: Failed;
}

interface Cite {
  fact: Fact;
  quotes: string[];
  /** Quotes of dates still to come: that an old date leaves the page is no news. */
  dateQuotes: string[];
  told: ReturnType<typeof toldBy>;
}
interface Behind {
  key: string;
  url: string;
  cites: Cite[];
}

export function pagesBehind(facts: Fact[], today: string): Behind[] {
  const pages = new Map<string, Behind>();
  for (const fact of facts) {
    if (fact.status !== "published") continue;
    const told = toldBy(fact, facts);
    for (const { url } of [...fact.says, ...fact.dates]) {
      const key = pageKey(url);
      const page = pages.get(key) ?? { key, url, cites: [] };
      pages.set(key, page);
      if (page.cites.some((c) => c.fact === fact)) continue;
      const here = (s: { url: string }) => pageKey(s.url) === key;
      page.cites.push({
        fact,
        quotes: fact.says.filter(here).map((s) => s.quote),
        dateQuotes: fact.dates.filter((d) => here(d) && d.date >= today).flatMap((d) => d.quote ?? []),
        told,
      });
    }
  }
  for (const page of pages.values()) if (page.cites.length > 1) page.cites = page.cites.map((c) => ({ ...c, told: { ...c.told, alone: false } }));
  return [...pages.values()];
}

const askedOf = (page: Behind) => fingerprintOf(JSON.stringify(page.cites.map(({ fact, ...rest }) => [fact.slug, fact.dates, rest])));

function findingsOn(page: FinderPage, { fact, quotes, dateQuotes, told }: Cite, today: string): Seen[] {
  const base = { slug: fact.slug, since: today };
  const changes = whatChanged(page, { ...told, quotes }).map((c): Seen => ({ ...base, why: c.why, ...(quotes.includes(c.quote) ? { quote: c.quote } : { seen: c.quote, words: wordsHash(c.quote) }) }));
  const gone = dateQuotes.filter((q) => !quotes.includes(q) && !stillOn(page, q)).map((quote): Seen => ({ ...base, why: "no longer on", quote }));
  const dates = told.alone && !told.isNo ? newDatesOn(page, fact, today).map((d): Seen => ({ ...base, why: NEW_DATE, date: d.date!, seen: d.quote, words: wordsHash(d.quote) })) : [];
  return [...changes, ...gone, ...dates];
}

const sameFinding = (a: Finding, b: Finding) => a.slug === b.slug && a.why === b.why && a.quote === b.quote && a.words === b.words && a.date === b.date;
const remembered = ({ slug, why, quote, words, date, since }: Seen): Finding => ({ slug, why, ...(quote ? { quote } : {}), ...(words ? { words } : {}), ...(date ? { date } : {}), since });

export interface FactsLook {
  memory: FactPages["pages"];
  looks: FactPageLook[];
  /** Pages nobody got to this time. */
  left: number;
}

/** `wanted` narrows a trial to some addresses; what is remembered of the others stays. */
export async function lookAtFacts(facts: Fact[], before: FactPages["pages"], deps: LookDeps, wanted: (url: string) => boolean = () => true): Promise<FactsLook> {
  const { today, now = Date.now } = deps;
  const all = pagesBehind(facts, today);
  const memory = Object.fromEntries(all.flatMap(({ key }) => (before[key] ? [[key, before[key]]] : [])));
  const looks: FactPageLook[] = [];
  let left = 0;

  async function lookAt(page: Behind): Promise<void> {
    const old: FactPage = memory[page.key] ?? { failures: 0, findings: [] };
    const asked = askedOf(page);
    const sameQuestion = old.asked === asked && old.rules === LOOK_RULES;
    const kept = sameQuestion ? old.findings.filter((f) => f.date === undefined || f.date >= today) : [];
    const result = { url: page.url, slugs: page.cites.map((c) => c.fact.slug) };
    const settle = (findings: Seen[], known: Partial<FactPage>) => {
      const dated = findings.map((f) => ({ ...f, since: old.findings.find((o) => sameFinding(o, f))?.since ?? f.since }));
      const once = dated.map(remembered).filter((f, i, list) => list.findIndex((g) => sameFinding(g, f)) === i);
      memory[page.key] = { ...known, confirmed: today, failures: 0, asked, rules: LOOK_RULES, findings: once };
      looks.push({ ...result, findings: dated });
    };

    const reading = await readPage(page.url, sameQuestion ? old : undefined, deps);
    if (reading.kind === "skipped") {
      left++;
      return;
    }
    if (reading.kind === "unchanged") {
      const { finalUrl, etag, lastModified, text, read } = old;
      return settle(kept, { finalUrl, etag, lastModified, text, read });
    }
    if (reading.kind === "read") {
      const { known } = reading;
      if (sameQuestion && old.text === reading.known.text) return settle(kept, known);
      const findings = page.cites.flatMap((c) => findingsOn(reading.page, c, today));
      if (!findings.some((f) => f.why === "no longer on")) return settle(findings, known);
      // Our quotes may only be behind a door: then the page itself hasn't been seen.
      const { finalUrl } = reading.page;
      const isDoor = reading.wall || (finalUrl !== undefined && isTrap({ url: finalUrl, text: "" }) && !isTrap({ url: page.url, text: "" }));
      if (isDoor) return fail(page, old, result, kept, "blocked");
      if (reading.shell) return fail(page, old, result, kept, "js");
      return settle(findings, known);
    }
    if (reading.why === "gone") {
      return settle(page.cites.map((c) => ({ slug: c.fact.slug, why: "page not found:", since: today })), {});
    }
    fail(page, old, result, kept, reading.why, reading.why === "moved" ? reading.finalUrl : undefined);
  }

  function fail(page: Behind, old: FactPage, result: Pick<FactPageLook, "url" | "slugs">, findings: Seen[], why: Why, to?: string): void {
    const { memory: failures, failed } = failAgain(old, why);
    memory[page.key] = { ...old, ...failures, tried: today };
    looks.push({ ...result, findings, failed: { ...failed, ...(to ? { to } : {}) } });
  }

  const failures = (p: Behind) => memory[p.key]?.failures ?? 0;
  const asked = (p: Behind) => memory[p.key]?.tried ?? memory[p.key]?.confirmed ?? "";
  const byHost = new Map<string, Behind[]>();
  // Longest not asked first, so that what one run leaves the next one starts with. Of one day, pages that don't answer go
  // last: they would silence their host before the others had a turn.
  for (const page of all.filter((p) => wanted(p.url)).sort((a, b) => asked(a).localeCompare(asked(b)) || failures(a) - failures(b))) {
    const { host } = new URL(page.url);
    byHost.set(host, [...(byHost.get(host) ?? []), page]);
  }
  await atMost(HOSTS_AT_ONCE, [...byHost.values()], async (pages) => {
    const began = now();
    for (const page of pages) {
      if (deps.out() || now() - began >= HOST_MS) {
        left++;
        continue;
      }
      try {
        await lookAt(page);
      } catch (error) {
        console.error(page.url, error);
        const old = memory[page.key] ?? { failures: 0, findings: [] };
        fail(page, old, { url: page.url, slugs: page.cites.map((c) => c.fact.slug) }, [], "stumbled");
      }
    }
  });
  looks.sort((a, b) => a.url.localeCompare(b.url));
  return { memory, looks, left };
}

export interface Passed {
  slug: string;
  title: string;
  label: string;
  date: string;
  url: string;
}

/** Facts whose last date is over, each told once. What takes people all year, or isn't for us, has no last date. */
export function datesPassed(facts: Fact[], told: FactPages["passed"], today: string): { news: Passed[]; passed: FactPages["passed"] } {
  const over = facts.flatMap((f): Passed[] => {
    const last = [...f.dates].sort((a, b) => a.date.localeCompare(b.date)).at(-1);
    if (f.status !== "published" || f.rolling || f.answer === "no" || !last || last.date >= today) return [];
    return [{ slug: f.slug, title: f.title, label: last.label, date: last.date, url: last.url }];
  });
  return { news: over.filter((p) => told[p.slug] !== p.date), passed: Object.fromEntries(over.map((p) => [p.slug, p.date])) };
}
