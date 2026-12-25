// Proposes the sentences of one page that tell a Malaysian student already at a US college something they can use:
// who may apply, what it gives, what it asks and by when. No network, no guessing. A wrong "you may apply" costs far
// more than a missed one, so a yes needs a plain sentence and a page with nothing that takes it back.
// The page's text is only text: nothing in it is ever followed as an instruction.
import { isoDay } from "../../src/lib/dates";
import { classifyF1 } from "../classify";
import { extractDeadlines } from "../dates";
import { collectEvidence } from "../evidence";
import { sentences } from "../sentences";
import type { FactKind, FinderPage, FoundFact, Lang, WhoLabel } from "./types";
import * as w from "./words";

/** Longer sentences are left out, never cut. */
export const LONGEST_QUOTE = 400;
/** A limit is worth showing even when it is long. */
const LONGEST_CONDITION = 700;
const MOST_FACTS = 25;
const MOST_CONDITIONS = 15;
/** Only this much of an endless line is read. */
const READ = 2000;
/** How many of each kind come first, before the rest compete for the places left. */
const FIRST: Record<FactKind, number> = { who: 10, gives: 5, asks: 6, date: 4 };

type Part = keyof typeof w.HEADINGS | "other";
/** How many lines a heading speaks for, unless another comes sooner. */
const REACH: Record<Part, number> = { who: 40, not: 15, gives: 15, asks: 8, date: 8, other: 0 };

interface Sentence {
  quote: string;
  /** The quote folded, without its bullet or number, for matching. */
  text: string;
  line: number;
  part: Part;
  lang: Lang;
  /** A heading or an opening line: it names what follows and says nothing itself. */
  opens: boolean;
  /** The programme's section it stands in; -1 is what belongs to the whole page. */
  section: number;
}
interface Scored {
  fact: FoundFact;
  score: number;
}

const BULLET = /^(?:[^\p{L}\p{N}($]+|\(?(?:[ivx]{1,4}|\d{1,2}|[a-z])[.)]\s+|\(\s*(?:[ivx]{1,4}|\d{1,2}|[a-z])\s*\)\s*|\d{1,2}(?:\.\d{1,2})+\s+)+/iu;
const plain = (s: string) => w.fold(s.slice(0, READ)).replace(BULLET, "");

export function languageOf(text: string): Lang {
  const malay = text.match(w.MALAY_WORDS)?.length ?? 0;
  const words = text.split(/\s+/).length;
  return malay >= 2 || (malay === 1 && words <= 5) ? "ms" : "en";
}

function partOf(line: string): Part | undefined {
  const s = w.fold(line.slice(0, 300));
  const opensList = /[:*-]$/.test(s);
  if (s.length > (opensList ? 220 : 90)) return undefined;
  if (w.HEADINGS.not.test(s) && (opensList || s.length <= 50) && !/\.$/.test(s)) return "not";
  if (/\.$/.test(s)) return undefined;
  for (const part of ["who", "date", "gives", "asks"] as const) if (w.HEADINGS[part].test(s)) return part;
  if (opensList && /\b(?:eligib\w+|you must|applicants? (?:must|should)|requirements?|syarat|kelayakan|layak)\b/i.test(s)) return "who";
  return w.OTHER_HEADING.test(s) || w.FAQ_HEADING.test(s) ? "other" : undefined;
}

const hasCondition = (s: string) => Object.values(w.CONDITIONS).some((r) => r.test(s));

/** A page with several programmes: where each one starts. `unclear` when there are several and their names can't be told. */
function programmes(lines: string[], parts: (Part | undefined)[], faqAt: number): { starts: number[]; unclear: boolean } {
  const end = faqAt >= 0 ? faqAt : lines.length;
  const folded = lines.map((l) => w.fold(l.slice(0, 300)));
  const isName = (i: number) => {
    const s = folded[i]!;
    return s.length <= 90 && /^\W*(?:\d+\W+)?\p{Lu}/u.test(s) && s.split(" ").length >= 2 && w.PROGRAMME_NAME.test(s) && !w.NOT_A_NAME.test(s) && parts[i] === undefined;
  };
  const saysWho = (i: number) => {
    if (parts[i] === "who") return folded.slice(i + 1, i + 5).some((s) => hasCondition(s) || w.NAMES_MALAYSIANS.test(s) || w.RULE.test(s) || /\bmalaysian\b/i.test(s));
    return folded[i]!.length >= 30 && [...w.SENTENCE_MALAYSIAN, w.TURNS_AWAY].some((r) => r.test(folded[i]!));
  };
  const names = folded.flatMap((_, i) => (i < end && isName(i) ? [i] : []));
  const same = (a: string, b: string) => a.toLowerCase().includes(b.toLowerCase()) || b.toLowerCase().includes(a.toLowerCase());
  // A name counts only when its own part of the page says who may apply; otherwise a rule there may be about any of them.
  const starts: number[] = [];
  names.forEach((at, n) => {
    const until = names[n + 1] ?? end;
    let says = false;
    for (let i = at + 1; i < until && !says; i++) says = saysWho(i);
    const last = starts.at(-1);
    if (says && (last === undefined || !same(folded[last]!, folded[at]!))) starts.push(at);
  });
  if (starts.length >= 2) return { starts, unclear: false };
  // Three programmes told one after the other, and no way to say whose rules are whose.
  const told = new Set(names.filter((at, n) => folded.slice(at + 1, names[n + 1] ?? end).some((s) => s.length >= 40)).map((at) => folded[at]!.toLowerCase()));
  if (told.size >= 3) return { starts: [], unclear: true };
  // The same heading twice with different lists under it is two programmes we can't name.
  const lists = new Map<string, Set<string>>();
  for (let i = 0; i < end; i++) {
    if (parts[i] !== "who" || !saysWho(i)) continue;
    const key = folded[i]!.toLowerCase();
    lists.set(key, (lists.get(key) ?? new Set()).add(folded.slice(i + 1, i + 6).join("|").toLowerCase()));
  }
  return { starts: [], unclear: [...lists.values()].some((l) => l.size >= 2) };
}

interface Read {
  lines: string[];
  all: Sentence[];
  sections: number;
  unclear: boolean;
}

function read(page: FinderPage): Read {
  const lines = page.lines.map((l) => l.trim()).filter(Boolean);
  const parts = lines.map(partOf);
  const faqAt = lines.findIndex((l, i) => i > 0 && l.length <= 100 && w.FAQ_HEADING.test(w.fold(l)) && !w.FAQ_HEADING.test(w.fold(lines[i + 1] ?? "")) && i > lines.length / 4);
  const { starts, unclear } = programmes(lines, parts, faqAt);
  let head: { part: Part; at: number } = { part: "other", at: 0 };
  const all = lines.flatMap((line, i) => {
    const part = parts[i];
    if (part) head = { part, at: i };
    const current: Part = !part && i - head.at <= REACH[head.part] ? head.part : "other";
    const section = faqAt >= 0 && i >= faqAt ? -1 : starts.filter((s) => s <= i).length - 1;
    return sentences(line).map((quote) => ({ quote, text: plain(quote), line: i, part: current, lang: languageOf(quote), opens: part !== undefined || /:-?$/.test(quote), section }));
  });
  return { lines, all, sections: starts.length, unclear };
}

// ---- Dates ----------------------------------------------------------------------------------------------------

interface Day {
  iso: string | null;
  at: number;
  end: number;
}

function iso(year: number, month: number, day: number): string | null {
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.getUTCMonth() === month - 1 && d.getUTCDate() === day ? d.toISOString().slice(0, 10) : null;
}

/** Every day named in a sentence, in order. A numbers-only date counts when its order is sure: Malaysian pages write the day first. */
export function daysIn(text: string, host: string): Day[] {
  const days: Day[] = [];
  const add = (m: RegExpMatchArray, day: number, month: number, year: string | undefined) => {
    const at = m.index!;
    if (day < 1 || day > 31 || days.some((d) => at < d.end && at + m[0].length > d.at)) return;
    days.push({ iso: year ? iso(Number(year), month, day) : null, at, end: at + m[0].length });
  };
  for (const m of text.matchAll(w.DAY_MONTH)) add(m, Number(m[1]), w.MONTHS[m[2]!.toLowerCase()]!, m[3]);
  for (const m of text.matchAll(w.MONTH_DAY)) add(m, Number(m[2]), w.MONTHS[m[1]!.toLowerCase()]!, m[3]);
  for (const m of text.matchAll(w.NUMBERS)) {
    const [a, b] = [Number(m[1]), Number(m[2])];
    if (a > 12 || /\.my$/.test(host) || m[0].includes(".")) add(m, a, b, m[3]);
    else if (b > 12 || /\.(?:edu|gov)$/.test(host)) add(m, b, a, m[3]);
  }
  return days.sort((x, y) => x.at - y.at);
}

const CLOSES = /\b(?:clos\w*|due|until|till|by|before|than|deadline(?:\s+(?:is|of|on))?|hingga|sehingga|sebelum(?:\s+atau\s+pada)?|tutup|ditutup(?:\s+pada)?|akhir|through)\W*(?:(?:on|pada|is|at|the)\W+)?(?:(?:mon|tues|wednes|thurs|fri|satur|sun)day\W+)?$/i;

/** The day to act by: the one after "closes" or "until", the end of a range, or the only one. */
function closingDay(text: string, days: Day[]): string | null {
  const named = days.find((d) => CLOSES.test(text.slice(Math.max(0, d.at - 45), d.at)));
  if (named) return named.iso;
  const [first, second] = days;
  if (first && second && second.at - first.end <= 12 && /^\W*(?:to|and|hingga|sehingga)?\W*$/i.test(text.slice(first.end, second.at))) return second.iso;
  return first?.iso ?? null;
}

const hostOf = (url: string) => {
  try {
    return new URL(url).hostname;
  } catch {
    return "";
  }
};

// ---- Who ------------------------------------------------------------------------------------------------------

/** A plain yes for Malaysians: about the applicant, in the present, with no "not", "if" or "except" in it. */
function saysMalaysiansMay(s: Sentence): boolean {
  if (s.quote.length > LONGEST_QUOTE || s.part === "not" || w.SPOILS_YES.test(s.text)) return false;
  if (w.NOT_THE_STUDENT.test(s.text) && !w.THE_STUDENT.test(s.text)) return false;
  return w.SENTENCE_MALAYSIAN.some((r) => r.test(s.text)) || (s.part === "who" && w.ITEM_MALAYSIAN.some((r) => r.test(s.text)));
}

const NEVER = /(?!)/;

interface TakenBack {
  by: Sentence;
  label: "closed" | "unclear";
}

const any = (rules: RegExp[], text: string) => rules.some((r) => r.test(text));
const allows = (s: Sentence, r: RegExp) => s.part !== "not" && !w.TURNS_AWAY.test(s.text) && r.test(s.text);

/** The round these sentences speak of is over: the page says so, or every day and year it names has passed. */
function roundIsOver(scope: Sentence[], page: FinderPage, today: string): Sentence | undefined {
  const host = hostOf(page.url);
  const dated = scope
    .filter((s) => !w.DATE_OF_ELSE.test(s.text) && (w.DATE_CUE.test(s.text) || s.part === "date" || (s.text.length <= 160 && (w.EVENT.test(s.text) || /\b\d{1,2}(?::\d\d)?\s*[ap]\.?m\b/i.test(s.text)))))
    .flatMap((s) => daysIn(s.text, host).flatMap((d) => (d.iso ? [{ s, day: d.iso }] : [])))
    .sort((a, b) => b.day.localeCompare(a.day));
  if (dated[0] && dated[0].day >= today) return undefined;
  const closed = scope.find((s) => w.ROUND_CLOSED.test(s.text) && !/\?$|\b(?:if|once|when|after|jika|sekiranya|selepas|apabila)\b/i.test(s.text));
  if (closed) return closed;
  const comesRound = scope.some((s) => !w.AMOUNT.test(s.text) && ((w.EVERY_YEAR.test(s.text) && (s.part === "date" || w.MONTH_LINE.test(s.text) || w.DATE_CUE.test(s.text))) || (w.ROLLING.test(s.text) && !w.NOT_ROLLING.test(s.text))));
  if (comesRound) return undefined;
  if (dated[0]) return dated[0].s;
  const year = Number(today.slice(0, 4));
  const years = scope
    .filter((s) => s.text.length <= 160 && !w.DATE_OF_ELSE.test(s.text))
    .flatMap((s) => [...s.text.matchAll(w.ROUND_YEAR)].map((m) => ({ s, year: Number(m[1] ?? m[2]) })))
    .sort((a, b) => b.year - a.year);
  return years[0] && years[0].year < year ? years[0].s : undefined;
}

/** Three universities in Malaysia by name: the offer is for studying at them. */
function listOfLocal(scope: Sentence[]): Sentence | undefined {
  const named = scope.filter((s) => s.text.length <= 120 && w.MALAYSIAN_UNIVERSITY.test(s.text));
  return new Set(named.map((s) => s.text.toLowerCase())).size >= 3 ? named[0] : undefined;
}

/** The first sentence that takes a yes back for someone already studying in the US. */
function takenBack(scope: Sentence[], page: FinderPage, today: string): TakenBack | undefined {
  const find = (test: (s: Sentence) => boolean) => scope.find((s) => !/\?$/.test(s.text) && test(s));
  const shut = find((s) => w.SHUTS_OUT_MALAYSIANS.some((r) => r.test(s.text)) || (s.part === "not" && w.ITEM_MALAYSIAN.some((r) => r.test(s.text))));
  if (shut) return { by: shut, label: "closed" };
  const away = find((s) => (s.part === "not" ? w.IS_AWAY : w.TURNS_AWAY.test(s.text) ? w.IS_AWAY_CLOSE : NEVER).test(s.text) && !/\boutside\s+(?:of\s+)?the\s+(?:united|u\.?s)/i.test(s.text));
  if (away) return { by: away, label: "closed" };
  const started = find((s) => (s.part === "not" || w.TURNS_AWAY.test(s.text)) && w.ALREADY_STARTED.test(s.text) && !any(w.NOT_STARTED, s.text) && !/\boutside\b/i.test(s.text));
  if (started) return { by: started, label: "unclear" };

  const off = find((s) => s.text.length <= 300 && any(w.PROGRAMME_OFF, s.text) && !w.ONLY_IF.test(s.text));
  if (off) return { by: off, label: "unclear" };

  // "Public universities" and "community colleges" are the ones in Malaysia when the offer is a Malaysian one.
  const malaysianOffer = /\.my$/.test(hostOf(page.url)) || scope.some(saysMalaysiansMay);
  const atLocalKind = (s: Sentence) => (w.LOCAL_KIND.test(s.text) || (malaysianOffer && w.LOCAL_KIND_THERE.test(s.text)) || w.MALAYSIAN_UNIVERSITY.test(s.text)) && w.AT_THAT_PLACE.test(s.text) && !w.WAS_THERE.test(s.text);
  const local = (s: Sentence) => (w.STUDY_LOCAL.test(s.text) && w.ABOUT_STUDYING.test(s.text)) || (malaysianOffer && w.STUDY_LOCAL_THERE.test(s.text) && w.ABOUT_STUDYING.test(s.text)) || atLocalKind(s) || w.OWN_CAMPUS.test(s.text);
  const notStarted = (s: Sentence) => any(w.NOT_STARTED, s.text) || ((w.ABOUT_TO_START.test(s.text) || w.PEOPLE_ABOUT_TO_START.test(s.text)) && !w.OR_STARTED.test(s.text));
  const startedOk = scope.some((s) => allows(s, w.ALREADY_STUDYING_OK) && !notStarted(s));
  const worksThere = (s: Sentence) => any(w.WORKS_THERE, s.text) && !w.NOT_A_JOB_NOW.test(s.text) && (s.part === "who" || w.RULE.test(s.text) || w.OFFER_FOR.test(s.text));

  const abroadOk = scope.some((s) => allows(s, w.STUDY_ABROAD_OK) && !w.OF_SPONSORS.test(s.text));
  const by =
    // In the list of who may apply, "studying at a local university" is a rule even when the page names study abroad elsewhere.
    find((s) => local(s) && !w.STUDY_ABROAD_OK.test(s.text) && s.part !== "not" && (!abroadOk || s.part === "who" || w.ONLY.test(s.text))) ??
    (abroadOk ? undefined : listOfLocal(scope)) ??
    find((s) => s.part !== "not" && !w.TURNS_AWAY.test(s.text) && notStarted(s) && (!startedOk || w.ONLY.test(s.text))) ??
    find((s) => s.part !== "not" && !w.TURNS_AWAY.test(s.text) && (w.NEW_ONLY.test(s.text) || any(w.SCHOOL_LEAVERS, s.text)) && !w.ALREADY_STUDYING_OK.test(s.text) && (!startedOk || w.ONLY.test(s.text))) ??
    find(worksThere) ??
    find((s) => w.NOT_AWAY.test(s.text) && (s.part === "who" || w.RULE.test(s.text))) ??
    find((s) => s.part !== "not" && !w.TURNS_AWAY.test(s.text) && w.NAMED_PLACE.test(s.text) && !w.PLACE_OK.test(s.text) && (s.part === "who" || w.ONLY.test(s.text) || any(w.SENTENCE_MALAYSIAN, s.text))) ??
    find((s) => w.LIVES_IN_MALAYSIA.test(s.text) && (s.part === "who" || w.RULE.test(s.text))) ??
    find((s) => w.ELSEWHERE_ONLY.test(s.text) && !w.TURNS_AWAY.test(s.text) && s.part !== "not" && (s.part === "who" || w.RULE.test(s.text))) ??
    roundIsOver(scope, page, today);
  return by && { by, label: "unclear" };
}

/**
 * The sentence that makes "Malaysian citizen" a yes for our reader: it says outright that studying abroad, or in the US,
 * is fine. Listing what may rule our reader out never ends, so the page has to rule them in.
 */
function provesAway(s: Sentence): boolean {
  if (s.part === "not" || s.opens || s.quote.length > LONGEST_CONDITION) return false;
  if (w.SPOILS_PROOF.test(s.text) || w.TURNS_AWAY.test(s.text) || w.OF_SPONSORS.test(s.text) || w.WAS_THERE.test(s.text)) return false;
  // A short line outside the list of who may apply is a menu or a title, perhaps of another programme.
  if (s.part !== "who" && s.text.length < 40 && !/[.;!]$/.test(s.text)) return false;
  return any(w.STUDY_AWAY, s.text) && /\b(?:stud|degree|universit|colleg|institut|educat|course|undergrad|scholar|pengajian|belajar|pelajar|menuntut|ipt|ijazah|kursus)/i.test(s.text);
}

/** Where the offer lets a student study: a limit like any other. */
const namesPlace = (s: string) => (w.STUDY_ABROAD_OK.test(s) || w.STUDY_LOCAL.test(s)) && !w.OF_SPONSORS.test(s) && w.OFFER_FOR.test(s);

/**
 * With study abroad allowed, any other sentence that sets a limit or says no about studying, and is not a kind we know,
 * leaves the matter open. So does any doubt about the US itself. Doubt wins.
 */
function leavesDoubt(scope: Sentence[]): Sentence | undefined {
  const at = scope.findIndex((s, i) => {
    const { text } = s;
    if (/\?$/.test(text)) return false;
    const asked = scope[i - 1]?.text ?? "";
    if (/^(?:no|not|tidak|tak|belum)\b/i.test(text) && /\?$/.test(asked) && (w.ABOUT_PLACE_OF_STUDY.test(asked) || w.NAMES_US.test(asked))) return true;
    if (w.NAMES_US.test(text) && (w.DOUBTS.test(text) || s.part === "not") && !/\boutside\s+(?:of\s+)?the\s+(?:united|u\.?s)/i.test(text)) return true;
    return w.ABOUT_PLACE_OF_STUDY.test(text) && (s.part === "not" || !w.isKnownLimit(text));
  });
  return at < 0 ? undefined : scope[at];
}

/** The limits a page sets, each word for word. */
function conditionsOf(scope: Sentence[]): Sentence[] {
  const seen = new Set<string>();
  const found = scope.filter((s) => {
    if (s.opens || s.quote.length > LONGEST_CONDITION || s.part === "not" || /\?$/.test(s.text) || !(hasCondition(s.text) || namesPlace(s.text))) return false;
    if (s.part !== "who" && !w.RULE.test(s.text) && !namesPlace(s.text)) return false;
    const key = s.text.toLowerCase();
    return !seen.has(key) && Boolean(seen.add(key));
  });
  // The list of who may apply comes before limits named in passing.
  return [...found.filter((s) => s.part === "who"), ...found.filter((s) => s.part !== "who")];
}

const NAMES_F1 = /\bF-?1\b|\b(?:enrolled|studying|matriculated|attending|students?)\b.{0,60}\b(?:u\.?\s?s\.?|united states|american)\b.{0,30}(?:\b(?:colleges?|universit(?:y|ies)|institutions?|schools?)\b)|\b(?:colleges?|universit(?:y|ies)|institutions?|schools?)\s+in\s+the\s+(?:u\.?\s?s\b|united\s+states)/i;

// ---- The page -------------------------------------------------------------------------------------------------

export function findFacts(page: FinderPage, options: { today: string }): FoundFact[] {
  const today = isoDay(options.today);
  const { lines, all, sections, unclear } = read(page);
  const host = hostOf(page.finalUrl ?? page.url);
  const scored: Scored[] = [];
  const put = (kind: FactKind, s: Sentence, score: number, extra: Partial<FoundFact> = {}) => {
    if (s.quote.length > LONGEST_QUOTE || s.text.length < 3) return;
    const before = lines[s.line - 1];
    const after = lines[s.line + 1];
    scored.push({
      score,
      fact: {
        kind,
        ...extra,
        quote: s.quote,
        ...(before !== undefined && { before }),
        ...(after !== undefined && { after }),
        url: page.url,
        readOn: page.readOn,
        lang: s.lang,
      },
    });
  };
  const who = (label: WhoLabel, s: Sentence, score: number, conditions?: string[]) => put("who", s, score, { label, ...(conditions?.length && { conditions }) });

  /** Below the score at which a doubt overrules a yes, so a welcome never takes a real yes away. */
  const lean = (s: Sentence, leans: NonNullable<FoundFact["leans"]>, conditions: string[]) => put("who", s, 79, { label: "unclear", leans, ...(conditions.length > 0 && { conditions }) });

  const newsPage = w.NEWS_URL.test(page.url) || w.NEWS_URL.test(page.finalUrl ?? "");
  const news = newsPage || lines.some((l) => w.NEWS_LINE.test(w.fold(l.slice(0, 300))));
  const malaysianSite = /\.my$/.test(host);
  const several = sections >= 2;
  const evidence = collectEvidence(lines);
  const cycleText = lines.join("\n");
  const kindOfPage = /\b(?:scholarships?|fellowships?|bursar(?:y|ies)|grants?|awards?)\b/i.test(page.title) ? "scholarship" : "program";

  // Each programme on its own, together with what belongs to the whole page.
  for (const section of several ? Array.from({ length: sections }, (_, i) => i) : [-1]) {
    const scope = several ? all.filter((s) => s.section === section || s.section === -1) : all;
    const own = several ? all.filter((s) => s.section === section) : all;
    const back = takenBack(scope, page, today);
    // A Malaysian college's offer is for studying there, whether or not the page says it again.
    const ownCampus = w.MALAYSIAN_CAMPUS.test(host) && !scope.some((s) => allows(s, w.STUDY_ABROAD_OK) && w.OFFER_FOR.test(s.text) && w.RULE.test(s.text));
    const conditions = conditionsOf(scope).slice(0, MOST_CONDITIONS).map((s) => s.quote);

    // International students: only the F-1 rules may say yes, and on a Malaysian site the words mean other people.
    const isMalay = scope.filter((s) => s.lang === "ms").length > scope.length / 2;
    const f1 = isMalay ? undefined : classifyF1(collectScope(lines, scope), kindOfPage);
    const quoted = f1?.quote === undefined ? undefined : own.find((s) => s.quote === f1.quote);
    const shutByF1 = f1?.label === "restricted" && f1.strong;
    if (f1 && quoted) {
      if (shutByF1) who("closed", quoted, 100);
      else if (f1.label === "open" && f1.strong && !malaysianSite && !news && !unclear) {
        if (back) {
          who(back.label, back.by, 95);
          who("unclear", quoted, 80);
        } else who(NAMES_F1.test(quoted.text) ? "f1" : "international", quoted, 100, conditions);
      } else who("unclear", quoted, 80);
    }
    for (const m of f1?.matches ?? []) {
      const s = own.find((x) => x.quote === m.quote);
      if (!s) continue;
      const welcomes = m.verdict === "open" && !m.flags.includes("funding_limited") && back?.label !== "closed" && !shutByF1 && !malaysianSite && !newsPage;
      const against = back?.by.quote ?? (f1!.quote === m.quote ? undefined : f1!.quote);
      if (welcomes) lean(s, against === undefined ? { but: "The sentence is a hint, not a rule.", quoted: false } : { but: against, quoted: true }, conditions);
      else who("unclear", s, 70);
    }

    const yes = own.filter(saysMalaysiansMay);
    const proof = own.find((s) => yes.includes(s) && provesAway(s)) ?? own.find((s) => s.part === "who" && provesAway(s)) ?? own.find(provesAway);
    const doubt = yes.length > 0 && proof && !back ? leavesDoubt(scope) : undefined;
    for (const s of yes) {
      if (news || unclear || shutByF1 || ownCampus) who("unclear", s, 80);
      else if (back) {
        who(back.label, back.by, 95);
        // The page rules our reader in with one sentence and may rule them out with another: a person settles that.
        if (proof && back.label === "unclear") lean(s, { but: back.by.quote, quoted: true }, conditions);
        else who("unclear", s, 80);
      } else if (doubt) {
        who("unclear", doubt, 95);
        lean(s, { but: doubt.quote, quoted: true }, conditions);
      } else if (proof) who("malaysians", s, 100, [proof.quote, ...conditions.filter((c) => c !== proof.quote)]);
      else lean(s, { but: "The page doesn't say whether studying abroad is fine.", quoted: false }, conditions);
    }
    // A plain no is worth showing even where nobody said yes.
    if (yes.length === 0 && back?.label === "closed") who("closed", back.by, 90);
  }
  // No yes and nothing near one: the first sentence that names people like our reader, for a person to look at.
  const shut = scored.some((x) => x.fact.label === "closed" && x.score === 100);
  if (!shut && !newsPage && !w.MALAYSIAN_CAMPUS.test(host) && !scored.some((x) => isYes(x.fact.label) || x.fact.leans)) {
    const back = takenBack(all, page, today);
    const s = all.find((x) => x.part !== "not" && !x.opens && x.quote.length <= LONGEST_QUOTE && !/\?$/.test(x.text) && !w.TURNS_AWAY.test(x.text) && x !== back?.by && any(w.WELCOMES, x.text));
    // Someone turned away by name is turned away; "students at overseas branch campuses" are other people.
    if (s && (back?.label !== "closed" || NAMES_F1.test(s.text)))
      lean(s, back ? { but: back.by.quote, quoted: true } : { but: "The rest of the page doesn't settle it.", quoted: false }, conditionsOf(all).slice(0, MOST_CONDITIONS).map((c) => c.quote));
  }
  // With several programmes, a yes outside all of them could be about any one.
  if (several) for (const s of all.filter((x) => x.section === -1 && saysMalaysiansMay(x))) who("unclear", s, 80);

  const deadlines = new Map(extractDeadlines(evidence, { today, pageText: cycleText }).deadlines.map((d) => [d.quote, d]));
  for (const s of conditionsOf(all)) {
    // A line that only names a level of study says less than one that sets a limit.
    const plainLimit = Object.entries(w.CONDITIONS).some(([name, r]) => name !== "level" && r.test(s.text));
    who("unclear", s, (s.part === "who" ? 60 : 38) - (plainLimit ? 0 : 15));
  }
  for (const s of all) {
    if (/\?$/.test(s.text) || s.opens) continue;
    const { text, part } = s;
    if (part === "not" && text.length >= 15) who(w.IS_AWAY.test(text) && !/\boutside\s+(?:of\s+)?the\s+(?:united|u\.?s)/i.test(text) ? "closed" : "unclear", s, 55);
    else if (text.length >= 20 && !malaysianSite && w.NAMES_MALAYSIA.test(text) && (text.length >= 50 || /\b(?:spm|stpm|uec)\b/i.test(text))) who("unclear", s, w.RULE_OF_WHO.test(text) || part === "who" ? 62 : 44);
    else if (text.length >= 30 && w.NAMES_PEOPLE.test(text) && w.RULE_OF_WHO.test(text)) who("unclear", s, w.IS_AWAY.test(text) ? 45 : 30);

    const days = daysIn(text, host);
    const deadline = deadlines.get(s.quote);
    if (!w.DATE_OF_ELSE.test(text) || deadline) {
      const rolling = w.ROLLING.test(text) && !w.NOT_ROLLING.test(text);
      const month = days.length > 0 || (w.MONTH_LINE.test(text) && /\b20\d\d\b/.test(text));
      if (deadline || rolling || (month && (w.DATE_CUE.test(text) || part === "date")) || (part === "date" && text.length <= 100 && (w.EVERY_YEAR.test(text) || w.MONTH_LINE.test(text)))) {
        const date = deadline?.date ?? closingDay(text, days);
        put("date", s, date && date >= today ? 78 : deadline || rolling ? 72 : date ? 62 : 66, { date, ...(rolling && { rolling: true }) });
      } else if (w.COUNTED.test(text)) put("date", s, 48, { date: null });
    }

    const amount = w.AMOUNT.test(text);
    const benefit = w.BENEFIT.test(text);
    const hands = w.HANDS_OVER.test(text);
    if (part === "gives" && (amount || benefit)) put("gives", s, amount ? 68 : 58);
    else if (amount && (w.PAID_OUT.test(text) || (benefit && hands)) && !/\b(?:application|processing)\s+fee\b/i.test(text)) put("gives", s, 66);
    else if (benefit && hands && text.length >= 25) put("gives", s, /\b(?:cover\w*|full|allowances?|stipend|elaun|meliputi|merangkumi|ditanggung|free)\b/i.test(text) ? 52 : 28);
    else if (w.HELP_LASTS.test(text)) put("gives", s, 50);
    else if (/\b(?:tax\s+exempt\w*|pengecualian\s+cukai)\b/i.test(text)) put("gives", s, 45);

    if (w.BOND.test(text) && text.length >= 15) put("asks", s, 67);
    else if (w.DUTY.test(text) && text.length >= 20) put("asks", s, 49);
    else if (amount && w.COST.test(text)) put("asks", s, 47);
    else if (part === "asks" && /\b\d+\s+(?:years?|tahun|months?|bulan)\b/i.test(text)) put("asks", s, 60);
    else if (part === "asks" && (text.length >= 20 || w.PAPER_ITEM.test(text))) put("asks", s, w.PAPER_ITEM.test(text) ? 42 : 40);
    else if (w.TAKES.test(text)) put("asks", s, 36);
    else if (w.PAPERS.test(text)) put("asks", s, 34);
  }
  return choose(scored);
}

/** The evidence about who may apply in these sentences' lines, as the weekly checker reads it. */
function collectScope(lines: string[], scope: Sentence[]) {
  const kept = [...new Set(scope.map((s) => s.line))].sort((a, b) => a - b).map((i) => lines[i]!);
  return collectEvidence(kept).filter((u) => u.topics.includes("eligibility"));
}

/** The clearest first, each sentence once, and a share for every kind so that long lists don't crowd out the date. */
function choose(scored: Scored[]): FoundFact[] {
  const best = new Map<string, Scored>();
  for (const x of scored) {
    const key = w.fold(x.fact.quote).toLowerCase();
    const old = best.get(key);
    // When one sentence is both a yes and taken back, the doubt wins.
    const doubt = old?.fact.kind === "who" && x.fact.kind === "who" && isYes(old.fact.label) && !isYes(x.fact.label) && x.score >= 80;
    const winner = !old || x.score > old.score || doubt ? x : old;
    // The same sentence can come up twice; what keeps it from being a yes stays with it.
    const leans = old?.fact.leans ?? x.fact.leans;
    const conditions = winner.fact.conditions ?? (leans && (old?.fact.conditions ?? x.fact.conditions));
    best.set(key, leans && winner.fact.label === "unclear" ? { ...winner, fact: { ...winner.fact, leans, ...(conditions && { conditions }) } } : winner);
  }
  const ranked = [...best.values()].sort((a, b) => b.score - a.score);
  const count: Record<FactKind, number> = { who: 0, gives: 0, asks: 0, date: 0 };
  const chosen = new Set(ranked.filter((x) => count[x.fact.kind]++ < FIRST[x.fact.kind]));
  for (const x of ranked) if (chosen.size < MOST_FACTS) chosen.add(x);
  return ranked.filter((x) => chosen.has(x)).map((x) => x.fact);
}

/** Is this label a yes? */
export const isYes = (label: WhoLabel | undefined) => label === "malaysians" || label === "international" || label === "f1";
