// Proposes the sentences of one page that tell a Malaysian student already at a US college something they can use:
// who may apply, what it gives, what it asks and by when. No network, no guessing. A wrong "you may apply" costs far
// more than a missed one, so a yes needs a plain sentence, a page with nothing that takes it back, and no rule on the
// page that we don't know. Everything else goes to a person, with the line that raises the doubt.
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
  /** For a heading we know: which kind of thing stands below it. */
  heading: Part | undefined;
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
  if ((w.HEADINGS.not.test(s) || (opensList && w.saysNo(sentences(s).at(-1) ?? ""))) && (opensList || s.length <= 50) && !/\.$/.test(s)) return "not";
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

/** The rules take time by the square of a line's length: a page without paragraphs is cut at a space every so often. */
const LONGEST_LINE = 4000;
function inPieces(line: string): string[] {
  const pieces: string[] = [];
  let rest = line;
  while (rest.length > LONGEST_LINE) {
    const space = rest.lastIndexOf(" ", LONGEST_LINE);
    const at = space > 0 ? space : LONGEST_LINE;
    pieces.push(rest.slice(0, at));
    rest = rest.slice(at);
  }
  return [...pieces, rest];
}

function read(page: FinderPage): Read {
  const lines = page.lines.flatMap(inPieces).map((l) => l.trim()).filter(Boolean);
  const parts = lines.map(partOf);
  const faqAt = lines.findIndex((l, i) => i > 0 && l.length <= 100 && w.FAQ_HEADING.test(w.fold(l)) && !w.FAQ_HEADING.test(w.fold(lines[i + 1] ?? "")) && i > lines.length / 4);
  const { starts, unclear } = programmes(lines, parts, faqAt);
  for (const i of starts) parts[i] = "other";
  let head: { part: Part; at: number } = { part: "other", at: 0 };
  const all = lines.flatMap((line, i) => {
    const part = parts[i];
    if (part) head = { part, at: i };
    const current: Part = !part && i - head.at <= REACH[head.part] ? head.part : "other";
    const section = faqAt >= 0 && i >= faqAt ? -1 : starts.filter((s) => s <= i).length - 1;
    return sentences(line).map((quote) => ({ quote, text: plain(quote), line: i, part: current, lang: languageOf(quote), opens: part !== undefined || /:-?$/.test(quote), heading: part, section }));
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

/** "2024/2025" and "2024-25" are the round of 2025. */
const lastYear = (s: string) => 2000 + Number(s.slice(-2));

/** The round these sentences speak of is over: the page says so, or every day and year it names has passed. */
function roundIsOver(scope: Sentence[], page: FinderPage, today: string): Sentence | undefined {
  const host = hostOf(page.url);
  const dated = scope
    .filter((s) => !w.DATE_OF_ELSE.test(s.text) && (w.DATE_CUE.test(s.text) || s.part === "date" || (s.text.length <= 160 && (w.EVENT.test(s.text) || /\b\d{1,2}(?::\d\d)?\s*[ap]\.?m\b/i.test(s.text)))))
    .flatMap((s) => daysIn(s.text, host).flatMap((d) => (d.iso ? [{ s, day: d.iso }] : [])))
    .sort((a, b) => b.day.localeCompare(a.day));
  if (dated[0] && dated[0].day >= today) return undefined;
  const closed = scope.find(saysClosed);
  if (closed) return closed;
  const comesRound = scope.some((s) => !w.AMOUNT.test(s.text) && ((w.EVERY_YEAR.test(s.text) && (s.part === "date" || w.MONTH_LINE.test(s.text) || w.DATE_CUE.test(s.text))) || (w.ROLLING.test(s.text) && !w.NOT_ROLLING.test(s.text))));
  if (comesRound) return undefined;
  if (dated[0]) return dated[0].s;
  const year = Number(today.slice(0, 4));
  const years = scope
    .filter((s) => s.text.length <= 160 && !w.DATE_OF_ELSE.test(s.text))
    .flatMap((s) => [...s.text.matchAll(w.ROUND_YEAR)].map((m) => ({ s, year: lastYear(m[1] ?? m[2]!) })))
    .sort((a, b) => b.year - a.year);
  return years[0] && years[0].year < year ? years[0].s : undefined;
}

/** Three universities in Malaysia by name: the offer is for studying at them. */
function listOfLocal(scope: Sentence[]): Sentence | undefined {
  const named = scope.filter((s) => s.text.length <= 120 && w.MALAYSIAN_UNIVERSITY.test(s.text));
  return new Set(named.map((s) => s.text.toLowerCase())).size >= 3 ? named[0] : undefined;
}

const outsideUS = (s: Sentence) => /\boutside\s+(?:of\s+)?the\s+(?:united|u\.?s)/i.test(s.text);
/** Malaysians are turned away by name. */
const shutsMalaysians = (s: Sentence) => any(w.SHUTS_OUT_MALAYSIANS, s.text) || (s.part === "not" && any(w.ITEM_MALAYSIAN, s.text));
/** People studying abroad, or in the US, are turned away. */
const shutsAway = (s: Sentence) => (s.part === "not" ? w.IS_AWAY : w.TURNS_AWAY.test(s.text) ? w.IS_AWAY_CLOSE : NEVER).test(s.text) && !outsideUS(s);
/** The programme is off, for now or for good. */
const isOff = (s: Sentence) => s.text.length <= 300 && any(w.PROGRAMME_OFF, s.text) && !w.ONLY_IF.test(s.text);
const saysClosed = (s: Sentence) => w.ROUND_CLOSED.test(s.text) && !/\?$|\b(?:if|once|when|after|jika|sekiranya|selepas|apabila)\b/i.test(s.text);

/** The first sentence that takes a yes back for someone already studying in the US. */
function takenBack(scope: Sentence[], page: FinderPage, today: string): TakenBack | undefined {
  const find = (test: (s: Sentence) => boolean) => scope.find((s) => !/\?$/.test(s.text) && test(s));
  const shut = find(shutsMalaysians);
  if (shut) return { by: shut, label: "closed" };
  const away = find(shutsAway);
  if (away) return { by: away, label: "closed" };
  const started = find((s) => (s.part === "not" || w.TURNS_AWAY.test(s.text)) && w.ALREADY_STARTED.test(s.text) && !any(w.NOT_STARTED, s.text) && !/\boutside\b/i.test(s.text));
  if (started) return { by: started, label: "unclear" };

  const off = find(isOff);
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

/** Studying abroad is named, in whatever way: enough to show the page to a person, never enough for a yes. */
const hintsAway = (s: Sentence) => s.part !== "not" && !w.TURNS_AWAY.test(s.text) && !w.OF_SPONSORS.test(s.text) && any(w.STUDY_AWAY, s.text);

/** Studying abroad, in words we know to the last one. */
const plainlyAway = (s: Sentence) => any(w.STUDY_AWAY, s.text) && !w.saysNo(s.text) && !w.WAS_THERE.test(s.text) && w.allKnownWords(s.text);

/**
 * The sentence that makes "Malaysian citizen" a yes for our reader: the applicant studies abroad, or in the US, and that is
 * fine. It stands in the list of who may apply, or says "may apply" itself, and it speaks of the applicant from its first
 * word: a founder's life, a contact line and a cookie banner name study abroad too.
 */
function provesAway(s: Sentence): boolean {
  if (s.part === "not" || s.opens || /\?$/.test(s.text) || !plainlyAway(s)) return false;
  return saysMalaysiansMay(s) || (w.STUDIES_THERE.test(s.text) && (s.part === "who" || w.MAY_APPLY.test(s.text)));
}

/** Where the offer lets a student study: a limit like any other. */
const namesPlace = (s: string) => (w.STUDY_ABROAD_OK.test(s) || w.STUDY_LOCAL.test(s)) && !w.OF_SPONSORS.test(s) && w.OFFER_FOR.test(s);

/** A rule of a kind we know, every word of it known: none of these shuts out a Malaysian student in the US. */
function isKnownRule(s: Sentence, host: string): boolean {
  const { text } = s;
  if (any(w.HARMLESS, text)) return true;
  if (!w.allKnownWords(text)) return false;
  if (w.CONDITIONS.sponsor!.test(text)) return true;
  if (w.saysNo(text)) return false;
  if (saysMalaysiansMay(s) || any(w.STUDY_AWAY, text) || (w.MAY_APPLY.test(text) && w.TAKES_ALL.test(text)) || w.AFTERWARDS.test(text)) return true;
  if (w.NAMES_LOCAL.test(text)) return false;
  const dated = daysIn(text, host).length > 0 || w.EVERY_YEAR.test(text);
  return hasCondition(text) || w.HAND_IN.test(text) || (w.DATE_CUE.test(text) && dated) || (w.HANDS_OVER.test(text) && w.BENEFIT.test(text));
}

/** The question or table cell this sentence answers says no, or yes to something that isn't about applying. */
function answersNo(s: Sentence, asked: string): boolean {
  if (w.BARE_NO.test(s.quote)) return true;
  return /\?$/.test(asked) && w.YES_OR_NO.test(asked) && !(w.PLAIN_YES.test(s.text) && w.ASKS_WHO.test(asked) && w.allKnownWords(asked));
}

/**
 * The closed world: rules that shut our reader out never end, so every line of the list of who may apply, and every other
 * sentence that may set a rule, has to be of a kind we know. This is one that isn't, from the list itself if there is one.
 */
function firstUnknown(scope: Sentence[], page: FinderPage, today: string): Sentence | undefined {
  const host = hostOf(page.finalUrl ?? page.url);
  const lately = Number(today.slice(0, 4)) - 1;
  // A sentence with a year in it may say how the round stands; a title with one says nothing.
  const datesTheRound = (text: string) =>
    [...text.matchAll(/\b20\d\d\b/g)].some((m) => Number(m[0]) >= lately) && !w.DATE_OF_ELSE.test(text) && !(text.length <= 60 && w.PROGRAMME_NAME.test(text) && !/[.!]$/.test(text));
  const unknown = scope.filter((s, i) => {
    const { text, part } = s;
    // Only the start of an endless line is read, so nobody knows what the rest of it says.
    if (s.quote.length > READ) return true;
    // "Applicants from Penang excluded" and "Sabahans' eligibility" are headings with a rule in them.
    if (s.heading === "not") return !w.ONLY_A_HEADING.test(text);
    if (s.heading) return (s.heading === "who" || w.MAY_BE_RULE.test(text)) && !w.allKnownWords(text);
    if (/\?$/.test(text)) return false;
    if (answersNo(s, scope[i - 1]?.text ?? "")) return true;
    const mayRule = part === "who" || part === "not" || w.MAY_BE_RULE.test(text) || w.OF_THE_PEOPLE.test(text) || w.DOUBTS.test(text) || w.saysNo(text) || w.NAMED_PLACE.test(text) || datesTheRound(text);
    return mayRule && !isKnownRule(s, host);
  });
  return unknown.find((s) => s.part === "who" || s.part === "not") ?? unknown[0];
}

/** The words of a welcome, and what stands above it, are about applying: not a dinner, a parking permit or a house. */
function isAboutApplying(s: Sentence, all: Sentence[]): boolean {
  const above = all[all.indexOf(s) - 1];
  if (!w.allKnownWords(s.text)) return false;
  if (w.PLAIN_YES.test(s.text)) return above !== undefined && w.ASKS_WHO.test(above.text) && w.allKnownWords(above.text);
  return s.part === "who" || !above || above.heading !== undefined || above.line === s.line || /[.!;]$/.test(above.text) || above.text.length > 90 || w.allKnownWords(above.text);
}

/** The limits a page sets, each word for word. */
function conditionsOf(scope: Sentence[]): Sentence[] {
  const seen = new Set<string>();
  const found = scope.filter((s) => {
    if (s.opens || s.part === "not" || /\?$/.test(s.text) || !(hasCondition(s.text) || namesPlace(s.text))) return false;
    if (s.part !== "who" && !w.RULE.test(s.text) && !namesPlace(s.text)) return false;
    const key = s.text.toLowerCase();
    return !seen.has(key) && Boolean(seen.add(key));
  });
  // The list of who may apply comes before limits named in passing.
  return [...found.filter((s) => s.part === "who"), ...found.filter((s) => s.part !== "who")];
}

const NOT_PLAIN = { but: "The sentence may be about something other than applying.", quoted: false };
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
    const conditions = conditionsOf(scope).map((s) => s.quote);
    const unknown = firstUnknown(scope, page, today);
    const doubt = unknown && (unknown.quote.length <= LONGEST_CONDITION ? { but: unknown.quote, quoted: true } : { but: "A rule on the page is too long to quote.", quoted: false });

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
        } else if (!NAMES_F1.test(quoted.text)) lean(quoted, doubt ?? { but: "The page doesn't name students who are already in the US.", quoted: false }, conditions);
        else if (doubt) lean(quoted, doubt, conditions);
        else if (!isAboutApplying(quoted, all)) lean(quoted, NOT_PLAIN, conditions);
        else who("f1", quoted, 100, conditions);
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
    const proof = own.find((s) => yes.includes(s) && provesAway(s)) ?? own.find(provesAway);
    const hint = proof ?? own.find(hintsAway);
    const beside = hint ? [hint.quote, ...conditions.filter((c) => c !== hint.quote)] : conditions;
    for (const s of yes) {
      if (news || unclear || shutByF1 || ownCampus) who("unclear", s, 80);
      else if (back) {
        who(back.label, back.by, 95);
        // The page rules our reader in with one sentence and may rule them out with another: a person settles that.
        if (hint && back.label === "unclear") lean(s, { but: back.by.quote, quoted: true }, beside);
        else who("unclear", s, 80);
      } else if (hint && unknown && doubt) {
        if (unknown !== s) who("unclear", unknown, 95);
        lean(s, doubt, beside);
      } else if (proof && !isAboutApplying(s, all)) lean(s, NOT_PLAIN, beside);
      else if (proof) who("malaysians", s, 100, beside);
      else lean(s, { but: "The page doesn't say whether studying abroad is fine.", quoted: false }, beside);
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
      lean(s, back ? { but: back.by.quote, quoted: true } : { but: "The rest of the page doesn't settle it.", quoted: false }, conditionsOf(all).map((c) => c.quote));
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

// ---- A fact already on the site ---------------------------------------------------------------------------------

/** The same text whatever the quotes, dashes, spaces and compatibility characters look like. */
export const flat = (s: string) => w.fold(s.normalize("NFKC").replace(/[\u200b-\u200d\ufeff\u00ad]/g, "")).toLowerCase();

interface Place {
  over: Sentence[];
  /** What the sentences around the quote say beside it: "No" and "may apply" around "Malaysian citizens". */
  beside: string;
}
/** Where a quote stands on the page, as a whole sentence if it does so anywhere. */
function placeOf(all: Sentence[], quote: string): Place | undefined {
  const wanted = flat(quote);
  const spans: { s: Sentence; at: number; end: number }[] = [];
  let text = "";
  for (const s of all) {
    const own = flat(s.quote);
    spans.push({ s, at: text.length, end: text.length + own.length });
    text += `${own} `;
  }
  let best: Place | undefined;
  let from = 0;
  for (let at = text.indexOf(wanted); wanted && at >= 0; at = text.indexOf(wanted, at + 1)) {
    const end = at + wanted.length;
    while (spans[from]!.end <= at) from++; // both run forward, so nothing before is looked at twice
    let to = from;
    while (to < spans.length && spans[to]!.at < end) to++;
    const over = spans.slice(from, to);
    const beside = `${text.slice(over[0]!.at, at).replace(BULLET, "")} ${text.slice(end, over.at(-1)!.end)}`.trim();
    if (!best || beside.length < best.beside.length) best = { over: over.map((x) => x.s), beside };
  }
  return best;
}

/** Whether a quote is still on the page at all. */
export const stillOn = (page: FinderPage, quote: string): boolean => placeOf(read(page).all, quote) !== undefined;

/** The limits that shut most students out. A fact that doesn't speak of one leaves out what matters most. */
const HARD_LIMITS = ["age", "born", "bumiputera", "state", "religion", "income"] as const;
/** Most students are eighteen, so this one is no news. */
const OF_AGE = /\bat\s+least\s+(?:18|eighteen)\b/i;
const numbers = (s: string) => s.match(/\d[\d,.]*\d/g) ?? [];
/** The page is about the reader's own papers or account, not about the offer. */
const ABOUT_A_CASE = /\b(?:i|my|you|your|saya|anda|tuan|puan)\b/i;

export interface Told {
  quotes: string[];
  /** Everything the fact says, in one text: what it speaks of already is no news. */
  text: string;
  /** The fact is itself a no. */
  isNo: boolean;
  /** Something to apply for, not a service or a rule. */
  isOffer: boolean;
  /** No other fact on the site cites this page, so a limit on it is this fact's. */
  alone: boolean;
}

/**
 * Why a fact may no longer stand on its page: a quote is gone, or a no stands around it or above it, or the page says a no,
 * a closing or a hard limit that the fact doesn't tell.
 */
export function whatChanged(page: FinderPage, told: Told): { why: string; quote: string }[] {
  const { all } = read(page);
  const changes: { why: string; quote: string }[] = [];
  const mine: Sentence[] = [];
  const letsIn = (q: string) => any([...w.ITEM_MALAYSIAN, ...w.SENTENCE_MALAYSIAN, w.MAY_APPLY, w.STUDIES_THERE, w.TAKES_ALL], plain(q));
  for (const quote of told.quotes) {
    const at = placeOf(all, quote);
    if (!at) changes.push({ why: "no longer on", quote });
    else if (w.saysNo(at.beside) || w.TURNS_AWAY.test(at.beside)) changes.push({ why: "now beside a no, on", quote: at.over.map((s) => s.quote).join(" ") });
    else if (!told.isNo && letsIn(quote) && at.over.some((s) => s.part === "not")) changes.push({ why: "now in a list of who may not apply, on", quote });
    else mine.push(...at.over);
  }
  if (told.isNo || mine.length === 0) return changes;
  const sections = new Set(mine.map((s) => s.section));
  const says = flat(told.text);
  const recorded = (s: Sentence, limit: RegExp) => limit.test(told.text) || numbers(s.text).some((n) => says.includes(n));
  for (const s of all) {
    if (mine.includes(s) || /\?$/.test(s.text) || !(s.section === -1 || sections.has(-1) || sections.has(s.section)) || says.includes(flat(s.quote))) continue;
    const limit = HARD_LIMITS.map((k) => w.CONDITIONS[k]!).find((r) => r.test(s.text));
    if (shutsMalaysians(s) || (told.isOffer && shutsAway(s))) changes.push({ why: "a no we don't have, on", quote: s.quote });
    else if ((isOff(s) || saysClosed(s)) && (told.isOffer || (s.text.length <= 120 && !ABOUT_A_CASE.test(s.text)))) changes.push({ why: "closed or stopped, by", quote: s.quote });
    else if (told.isOffer && told.alone && limit && !OF_AGE.test(s.text) && (s.part === "who" || w.ONLY.test(s.text)) && !recorded(s, limit)) changes.push({ why: "a limit we don't have, on", quote: s.quote });
  }
  return changes;
}
