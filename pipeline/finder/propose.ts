// What the finder tells a volunteer (HANDOFF §7.10). Two things: which facts on the site still stand on their pages, and
// which pages may be for us that no fact speaks of yet. It claims nothing about those and makes no file of them: made-up
// pages it hadn't seen kept getting a "may apply" out of it. Text from pages is written in code spans only.
import { formatDate } from "../../src/lib/dates";
import type { Fact } from "../../src/lib/schemas";
import { toJson, type FileChanges } from "../files";
import { sentences } from "../sentences";
import { findFacts, flat, isYes, LONGEST_QUOTE, whatChanged, type Told } from "./facts";
import { hasWord, pageKey } from "./frontier";
import { address, code } from "./report";
import { bareHost, type Site } from "./sites";
import type { FinderPage, FoundFact } from "./types";

const MOST_LOOKS = 40;
/** Limits or reasons shown for one page; the rest are counted, never dropped in silence. */
const MOST_LIMITS = 8;
/** A date for applying, not the days a programme runs. */
const ON_APPLYING = /\b(?:deadlines?|due|clos\w*|appl(?:y|ications?)|submit\w*|priority|rounds?|open(?:s|ing)?|tarikh\s+(?:akhir|tutup)|tutup|ditutup|dibuka|permohonan|sehingga)\b/i;
/** Housing aid and business loans are for Malaysians too, but not for students as students. */
const ON_STUDY =
  /\b(?:scholar\w*|students?|stud(?:y|ies|ying)|undergraduates?|graduates?|degrees?|universit\w*|colleges?|intern\w*|fellow\w*|trainees?|biasiswa|pinjaman\s+(?:pelajaran|pendidikan)|pelajar\w*|pengajian|pendidikan|ijazah|siswazah|latihan\s+industri|ipt)\b/i;
/** Topics about something to apply for. The others are services and rules, whose pages speak of every kind of case. */
const OFFERS = new Set<Fact["topic"]>(["money", "summer", "term_abroad", "work"]);
const OWN_WORD = { but: "Listed for a word on this site's own list: we saw no sentence about who may apply.", quoted: false };
const NO_DOUBT_SEEN = { but: "We saw no doubt on the page, but our rules can be tricked: read all of it.", quoted: false };
export interface ReadPage extends FinderPage {
  subject: Site["subject"];
  words?: Site["words"];
}
/** A page that may be for us, and the sentence that says so. */
export interface Look {
  page: ReadPage;
  fact: Pick<FoundFact, "quote" | "conditions">;
  plain: boolean;
  but: { but: string; quoted: boolean };
  /** Other pages of the site with the same sentence: a menu, or a second offer with the same rule. */
  also?: string[];
}
export interface Proposal {
  files: FileChanges;
  body: string;
  /** Facts whose every quote is still on its page. */
  held: string[];
  /** Facts to look at again, with the reason. */
  again: { slug: string; why: string[] }[];
  /** Pages that may be for us, the plainest first: listed for a person, never claimed. */
  looks: { url: string; quote: string; but: string }[];
}

/** Where the page was read, after any redirect: the address a fact cites. */
const readAt = (page: FinderPage) => page.finalUrl ?? page.url;
const more = (all: unknown[]) => (all.length > MOST_LIMITS ? [`and ${all.length - MOST_LIMITS} more: read the page`] : []);
const factFile = (slug: string) => `src/content/facts/${slug}.json`;
/** The words of an address, however badly it is encoded. */
function addressWords(url: string): string {
  const path = new URL(url).pathname;
  try {
    return decodeURIComponent(path).replace(/[^\p{L}]+/gu, " ");
  } catch {
    return path.replace(/[^a-z]+/gi, " ");
  }
}

/** What a page is compared with, beside the fact's own quotes. */
export function toldBy(f: Fact, facts: Fact[]): Omit<Told, "quotes"> {
  const mine = new Set(f.says.map((s) => pageKey(s.url)));
  return {
    text: [f.title, f.who, ...f.says.flatMap((s) => [s.quote, s.english ?? ""]), ...f.needs, ...f.dates.map((d) => d.quote ?? "")].join("\n"),
    isNo: f.answer === "no",
    isOffer: OFFERS.has(f.topic),
    // Only when the page speaks of this one thing: elsewhere a new date may belong to its neighbour.
    alone: facts.filter((g) => g.status === "published" && g.says.some((s) => mine.has(pageKey(s.url)))).length === 1,
  };
}

/** Coming dates for applying, as the page gives them. Today's may only be the day of our visit. */
export function datesToApply(page: FinderPage, today: string): FoundFact[] {
  return findFacts(page, { today }).filter((x) => x.kind === "date" && x.date && x.date > today && ON_APPLYING.test(x.quote));
}

const NOW_OPEN = /\b(?:applications?|registrations?|nominations?|rounds?|calls?|permohonan|pendaftaran)\b.{0,60}\b(?:(?:is|are|now) (?:now |re-?)?open(?:ed)?|opens?|reopen(?:s|ed)?|dibuka)\b/i;
/** Sentences that say a round is open. Days are left out: some pages write today's. */
export const nowOpen = (page: FinderPage): string[] =>
  page.lines.flatMap(sentences).filter((s) => s.length <= LONGEST_QUOTE && NOW_OPEN.test(s)).map((s) => flat(s).replace(/(?<!\d)\d{1,2}(?!\d)/g, "#"));

/** Coming dates for applying that the fact doesn't have. */
export function newDatesOn(page: FinderPage, f: Fact, today: string): FoundFact[] {
  return datesToApply(page, today).filter((x) => !f.dates.some((d) => d.date === x.date));
}

/** The pages that may be for us and that no fact speaks of, the plainest first. */
export function worthALook(pages: Iterable<ReadPage>, spokenFor: Set<string>, today: string): Look[] {
  const looks: Look[] = [];
  for (const page of pages) {
    if ([page.url, page.finalUrl].some((u) => u && spokenFor.has(pageKey(u)))) continue;
    const found = findFacts(page, { today });
    const yes = found.find((f) => f.kind === "who" && isYes(f.label));
    const said = yes ?? found.find((f) => f.leans);
    const speaks = said && [page.title, addressWords(page.url), said.quote, ...(said.conditions ?? [])];
    const forUs = speaks && (page.subject === "services" || speaks.some((t) => ON_STUDY.test(t))) ? said : undefined;
    const own = forUs ? undefined : [page.title, ...page.lines].find((l) => hasWord(l, page.words));
    const fact = forUs ?? (own === undefined ? undefined : { quote: own.slice(0, LONGEST_QUOTE) });
    if (!fact) continue;
    // A sentence in a site's menu or footer comes back on every page of it: once is enough, with the other addresses.
    const same = looks.find((l) => bareHost(new URL(l.page.url)) === bareHost(new URL(page.url)) && flat(l.fact.quote) === flat(fact.quote));
    if (same) (same.also ??= []).push(readAt(page));
    else looks.push({ page, fact, plain: forUs !== undefined && yes !== undefined, but: forUs ? (forUs.leans ?? NO_DOUBT_SEEN) : OWN_WORD });
  }
  // The plainest first, then the pages whose own words raise a doubt to settle, then those that say too little.
  return looks.sort((a, b) => Number(b.plain) - Number(a.plain) || Number(b.but.quoted) - Number(a.but.quoted) || (b.fact.conditions?.length ?? 0) - (a.fact.conditions?.length ?? 0));
}

export function proposeFacts(pages: ReadPage[], facts: Fact[], options: { today: string }): Proposal {
  const { today } = options;
  const byAddress = new Map<string, ReadPage>();
  for (const p of pages) for (const url of [p.url, p.finalUrl]) if (url) byAddress.set(pageKey(url), p);

  const files: FileChanges = {};
  const held: string[] = [];
  const again: Proposal["again"] = [];
  const spokenFor = new Set<string>();
  for (const f of facts) {
    for (const url of [...f.says, ...f.dates].map((s) => s.url)) spokenFor.add(pageKey(url));
    if (f.status !== "published") continue;
    const read = f.says.map((s) => ({ s, page: byAddress.get(pageKey(s.url)) }));
    const cited = new Set(read.flatMap(({ page }) => (page ? [page] : [])));
    const told = toldBy(f, facts);
    const changes = [...cited].flatMap((p) => whatChanged(p, { ...told, quotes: read.filter((r) => r.page === p).map((r) => r.s.quote) }).map((c) => ({ ...c, url: readAt(p) })));
    // The deadlines of something that isn't for us are no news.
    const newDates = told.alone && !told.isNo ? [...cited].flatMap((p) => newDatesOn(p, f, today)) : [];
    if (changes.length > 0 || newDates.length > 0) {
      again.push({
        slug: f.slug,
        why: [
          ...changes.slice(0, MOST_LIMITS).map((c) => `${c.why} ${address(c.url)}: ${code(c.quote)}`),
          ...more(changes),
          ...newDates.map((d) => `a date we don't have, ${formatDate(d.date!)}, on ${address(d.url)}: ${code(d.quote)}`),
        ],
      });
    } else if (read.every(({ page }) => page)) {
      held.push(f.slug);
      const oldest = read.map(({ page }) => page!.readOn).sort()[0]!;
      if (oldest > f.readOn) files[factFile(f.slug)] = toJson({ ...f, readOn: oldest });
    }
  }

  const looks = worthALook(new Set(byAddress.values()), spokenFor, today);
  const shown = looks.slice(0, MOST_LOOKS);

  const body = [
    "## What the finder read",
    `${pages.length} pages. ${held.length} facts still stand word for word, ${again.length} to look at again, ${looks.length} pages worth a look.`,
    "Merging this pull request only says that the facts whose `readOn` changed still stand. Nothing else in it reaches the site.",
    ...(again.length > 0 ? ["### Look at these again", ...again.map((a) => [`- [ ] \`${a.slug}\``, ...a.why.map((w) => `  - ${w}`)].join("\n"))] : []),
    ...(shown.length > 0
      ? [
          "### Worth a look",
          "These pages may be for us. Nothing is claimed and no file is made: read the whole page, and if it is for us, write the fact yourself.",
          ...shown.map(({ page, fact, but }) =>
            [
              `- [ ] ${code(page.title || bareHost(new URL(page.url)))}, ${address(readAt(page))}`,
              `  > ${code(fact.quote)}`,
              but.quoted ? `  - But: ${code(but.but)}` : `  - But: ${but.but}`,
              ...(fact.conditions?.length ? [`  - Limits we saw: ${[...fact.conditions.slice(0, MOST_LIMITS).map(code), ...more(fact.conditions)].join("; ")}`] : []),
            ].join("\n"),
          ),
          ...(looks.length > shown.length ? [`And ${looks.length - shown.length} more.`] : []),
        ]
      : []),
  ].join("\n\n");
  return { files, body: `${body}\n`, held, again, looks: shown.map((l) => ({ url: l.page.url, quote: l.fact.quote, but: l.but.but })) };
}
