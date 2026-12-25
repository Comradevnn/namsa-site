// What the finder proposes to a volunteer (HANDOFF §7.10). Two things: which facts on the site still stand on their
// pages, and which pages say "you may apply" that no fact speaks of yet. New ones are drafts, which never show; a
// volunteer writes them out and merges, or deletes them. Text from pages is escaped wherever it is written.
import { createHash } from "node:crypto";
import { formatDate } from "../../src/lib/dates";
import { factSchema, type Fact, type FACT_TOPICS } from "../../src/lib/schemas";
import { toJson, type FileChanges } from "../files";
import { findFacts, isYes } from "./facts";
import { pageKey } from "./frontier";
import { address, escaped } from "./report";
import { bareHost, type Site } from "./sites";
import type { FinderPage, FoundFact } from "./types";
import { fold } from "./words";

const MOST_DRAFTS = 20;
const MOST_LOOKS = 40;
/** A date for applying, not the days a programme runs. */
const ON_APPLYING = /\b(?:deadlines?|due|clos\w*|appl(?:y|ications?)|submit\w*|priority|rounds?|open(?:s|ing)?|tarikh\s+(?:akhir|tutup)|tutup|ditutup|dibuka|permohonan|sehingga)\b/i;
/** Housing aid and business loans are for Malaysians too, but not for students as students. */
const ON_STUDY =
  /\b(?:scholar\w*|students?|stud(?:y|ies|ying)|undergraduates?|graduates?|degrees?|universit\w*|colleges?|intern\w*|fellow\w*|trainees?|biasiswa|pinjaman\s+(?:pelajaran|pendidikan)|pelajar\w*|pengajian|pendidikan|ijazah|siswazah|latihan\s+industri|ipt)\b/i;
const TO_WRITE = "To be written by a volunteer";
const TOPIC: Record<Site["subject"], (typeof FACT_TOPICS)[number]> = {
  sponsor: "money",
  services: "papers",
  tax: "papers",
  transfer: "transfer",
  work: "work",
  summer: "summer",
  term_abroad: "term_abroad",
};

export interface ReadPage extends FinderPage {
  subject: Site["subject"];
}
export interface Proposal {
  files: FileChanges;
  body: string;
  /** Facts whose every quote is still on its page. */
  held: string[];
  /** Facts to look at again, with the reason. */
  again: { slug: string; why: string[] }[];
  drafts: string[];
  /** Pages that welcome people like us in one sentence and leave a doubt in another: listed for a person, never drafted. */
  looks: { url: string; quote: string; but: string }[];
}

/** The same text whatever the quotes, dashes, spaces and compatibility characters look like. */
const flat = (s: string) => fold(s.normalize("NFKC").replace(/[\u200b-\u200d\ufeff\u00ad]/g, "")).toLowerCase();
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
const cut = (s: string, most: number) => (s.length <= most ? s : `${s.slice(0, most - 1).trimEnd()}…`);

/** A name of our own for a new page: its host and a hash of its address, never the page's words. */
function draftSlug(url: string): string {
  const host = bareHost(new URL(url)).replace(/[^a-z0-9]+/g, "-");
  return `found-${host}-${createHash("sha256").update(pageKey(url)).digest("hex").slice(0, 8)}`;
}

function draftOf(page: ReadPage, yes: FoundFact, found: FoundFact[], today: string): Fact {
  const gives = found.find((f) => f.kind === "gives");
  const says = [yes, ...(gives ? [gives] : [])].map((f) => ({
    quote: f.quote,
    lang: f.lang,
    ...(f.lang === "ms" && { english: TO_WRITE }),
    url: page.url.replace(/^http:/, "https:"),
    source: bareHost(new URL(page.url)),
  }));
  const dates = found.flatMap((f) => (f.kind === "date" && f.date && f.date >= today ? [{ label: TO_WRITE, date: f.date, quote: f.quote, url: page.url }] : []));
  return factSchema.parse({
    slug: draftSlug(page.url),
    title: cut(page.title || bareHost(new URL(page.url)), 90),
    org: bareHost(new URL(page.url)),
    topic: TOPIC[page.subject],
    answer: "ask",
    who: TO_WRITE,
    says,
    needs: (yes.conditions ?? []).slice(0, 8),
    dates: dates.slice(0, 4),
    readOn: page.readOn,
    status: "draft",
  });
}

export function proposeFacts(pages: ReadPage[], facts: Fact[], options: { today: string }): Proposal {
  const { today } = options;
  const byAddress = new Map<string, ReadPage>();
  for (const p of pages) for (const url of [p.url, p.finalUrl]) if (url) byAddress.set(pageKey(url), p);
  const texts = new Map<ReadPage, string>();
  const textOf = (p: ReadPage) => texts.get(p) ?? texts.set(p, flat(p.lines.join(" "))).get(p)!;

  const files: FileChanges = {};
  const held: string[] = [];
  const again: Proposal["again"] = [];
  const spokenFor = new Set<string>();
  for (const f of facts) {
    for (const url of [...f.says, ...f.dates].map((s) => s.url)) spokenFor.add(pageKey(url));
    if (f.status !== "published") continue;
    const read = f.says.map((s) => ({ s, page: byAddress.get(pageKey(s.url)) }));
    const gone = read.filter(({ s, page }) => page && !textOf(page).includes(flat(s.quote)));
    const known = new Set(f.dates.map((d) => d.date));
    const cited = new Set(read.flatMap(({ page }) => (page ? [page] : [])));
    // Only when the page speaks of this one thing: elsewhere a new date may belong to its neighbour.
    const alone = facts.filter((g) => g.status === "published" && g.says.some((s) => read.some((r) => pageKey(r.s.url) === pageKey(s.url)))).length === 1;
    const newDates = alone ? [...cited].flatMap((p) => findFacts(p, { today })).filter((x) => x.kind === "date" && x.date && x.date >= today && !known.has(x.date) && ON_APPLYING.test(x.quote)) : [];
    if (gone.length > 0 || newDates.length > 0) {
      again.push({
        slug: f.slug,
        why: [
          ...gone.map(({ s }) => `no longer on ${address(s.url)}: "${escaped(s.quote)}"`),
          ...newDates.map((d) => `a date we don't have, ${formatDate(d.date!)}, on ${address(d.url)}: "${escaped(d.quote)}"`),
        ],
      });
    } else if (read.every(({ page }) => page)) {
      held.push(f.slug);
      const oldest = read.map(({ page }) => page!.readOn).sort()[0]!;
      if (oldest > f.readOn) files[factFile(f.slug)] = toJson({ ...f, readOn: oldest });
    }
  }

  const drafts: { page: ReadPage; fact: Fact; yes: FoundFact }[] = [];
  const looks: { page: ReadPage; fact: FoundFact; but: { but: string; quoted: boolean } }[] = [];
  for (const page of new Set(byAddress.values())) {
    if ([page.url, page.finalUrl].some((u) => u && spokenFor.has(pageKey(u)))) continue;
    const found = findFacts(page, { today });
    const yes = found.find((f) => f.kind === "who" && isYes(f.label));
    const leaning = yes ?? found.find((f) => f.leans);
    if (!leaning) continue;
    const speaks = [page.title, addressWords(page.url), leaning.quote, ...(leaning.conditions ?? [])];
    if (page.subject !== "services" && !speaks.some((t) => ON_STUDY.test(t))) continue;
    if (!yes) {
      // A sentence in a site's menu or footer comes back on every page of it: once is enough.
      const same = looks.some((l) => bareHost(new URL(l.page.url)) === bareHost(new URL(page.url)) && flat(l.fact.quote) === flat(leaning.quote));
      if (!same) looks.push({ page, fact: leaning, but: leaning.leans! });
      continue;
    }
    if (drafts.length >= MOST_DRAFTS) continue;
    const fact = draftOf(page, yes, found, today);
    drafts.push({ page, fact, yes });
    files[factFile(fact.slug)] = toJson(fact);
  }

  // First the pages whose own words raise the doubt: there is something to settle. Then those that say too little.
  looks.sort((a, b) => Number(b.but.quoted) - Number(a.but.quoted) || (b.fact.conditions?.length ?? 0) - (a.fact.conditions?.length ?? 0));
  const shown = looks.slice(0, MOST_LOOKS);

  const body = [
    "## What the finder read",
    `${pages.length} pages. ${held.length} facts still stand word for word, ${again.length} to look at again, ${drafts.length} new pages that may be for us.`,
    "Merging this pull request is your approval. A new page is a **draft**: it never shows until someone writes it out and sets `status` to `published`. Delete the file if it isn't for us.",
    ...(again.length > 0 ? ["### Look at these again", ...again.map((a) => [`- [ ] \`${a.slug}\``, ...a.why.map((w) => `  - ${w}`)].join("\n"))] : []),
    ...(drafts.length > 0
      ? [
          "### New pages",
          ...drafts.map(({ page, fact, yes }) =>
            [
              `- [ ] ${escaped(fact.title)}, ${address(page.url)}, as \`${fact.slug}\``,
              `  > ${escaped(yes.quote)}`,
              ...(yes.conditions?.length ? [`  - Limits on the page: ${yes.conditions.slice(0, 8).map((c) => `"${escaped(c)}"`).join("; ")}`] : ["  - No limits found on the page: look for age, grade, year and place of study yourself."]),
            ].join("\n"),
          ),
        ]
      : []),
    ...(shown.length > 0
      ? [
          "### Worth a look",
          "These pages welcome people like us in one sentence and leave a doubt. Nothing is claimed and no file is made. If one is for us, write the fact yourself.",
          ...shown.map(({ page, fact, but }) =>
            [`- [ ] ${escaped(page.title || bareHost(new URL(page.url)))}, ${address(page.url)}`, `  > ${escaped(fact.quote)}`, but.quoted ? `  - But: "${escaped(but.but)}"` : `  - But: ${but.but}`].join("\n"),
          ),
          ...(looks.length > shown.length ? [`And ${looks.length - shown.length} more.`] : []),
        ]
      : []),
  ].join("\n\n");
  return { files, body: `${body}\n`, held, again, drafts: drafts.map((d) => d.fact.slug), looks: shown.map((l) => ({ url: l.page.url, quote: l.fact.quote, but: l.but.but })) };
}
