// Deadlines from a page's own sentences (HANDOFF §7.4). chrono-node reads the dates in strict mode; a date
// counts only when words beside it say it is a deadline, and only when its year is written or can be
// worked out from the page's own upcoming cycle ("Summer 2027").
import * as chrono from "chrono-node";
import { addDays, daysBetween, isoDay } from "../src/lib/dates";
import type { Program } from "../src/lib/schemas";
import { DATE_LIKE, isDateUnderDeadlineHeading, type EvidenceUnit } from "./evidence";

export type DateFlag = "year_inferred" | "year_missing";
export type Deadline = Program["deadlines"][number];
export interface DeadlineResult {
  deadlines: Deadline[];
  flags: DateFlag[];
}

const DEADLINE = /\b(?:deadlines?|due|appl(?:y|ications?)\s+(?:by|before|until|close[sd]?)|submit(?:ted)?\s+(?:by|before)|must be (?:received|submitted|completed)|(?:last|final) (?:day|date) (?:to|for)|clos(?:e|es|ing)|accepted (?:until|through)|no later than|priority)\b/i;
const NOT_DEADLINE = /\b(?:opens?|opening|begins?|starts?|starting|available|notif\w+|decisions?|announce\w*|orientation|arriv\w+|move-in|runs?|classes|session dates?|program dates?|will be held|webinar|updated|posted)\b/i;
const ROLLING = /\b(?:appl\w+|admi\w+|review\w*|deadlines?|enroll\w*)\b.*\brolling\b|\brolling\b.*\b(?:appl\w+|admissions?|deadlines?|basis)\b/i;
const NOT_ROLLING = /\b(?:not|no|n't)\b.{0,15}\brolling\b|\b(?:offers?|decisions?|notif\w+|results?)\b.{0,60}\brolling\b/i;
/** Last year's deadline is not this year's: "was due February 1" gives no date unless the year is written. */
const PAST = /\b(?:was|were|has passed|have passed|last year(?:'s)?|previous(?:ly)?)\b/i;
/** "Application period: November 1 to February 1": the deadline is where the range ends. */
const APPLYING_FROM = /\bapplications?\b.{0,40}\b(?:period|window|accepted|open)\b|\bappl(?:y|ications?)\b.{0,15}\b(?:between|from)\b/i;
/** "Do not submit applications before January 10" is the day applications open. */
const NOT_BEFORE = /(?:\bnot|n't)\b.{0,60}\b(?:before|until)\s*$|\bno (?:earlier|sooner) than\s*$/i;
const CYCLE = /\b(spring|summer|fall|autumn|winter)\s+(?:quarter\s+|semester\s+|session\s+|term\s+)?(20\d{2})\b|\b(20\d{2})\s+(spring|summer|fall|autumn|winter)\b/gi;
const SEASON_START: Record<string, number> = { winter: 1, spring: 1, summer: 6, fall: 9, autumn: 9 };

/** The cycles a text names that haven't started yet, soonest first, each as the first day of its first month. */
export function upcomingCycles(text: string, today: string): string[] {
  const starts = [...text.matchAll(CYCLE)].map((m) => {
    const season = (m[1] ?? m[4])!.toLowerCase();
    return `${m[2] ?? m[3]}-${String(SEASON_START[season]).padStart(2, "0")}-01`;
  });
  return [...new Set(starts.filter((s) => s >= isoDay(today)))].sort();
}

/** The date with this month and day in the twelve months that end one month after the cycle starts. */
function yearFromCycle(month: number, day: number, cycleStart: string): string | undefined {
  const last = addDays(cycleStart, 30);
  for (const year of [Number(last.slice(0, 4)), Number(last.slice(0, 4)) - 1]) {
    const iso = toIso(year, month, day);
    if (iso !== undefined && iso <= last) return iso;
  }
  return undefined;
}

function toIso(year: number, month: number, day: number): string | undefined {
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.getUTCMonth() === month - 1 && d.getUTCDate() === day ? d.toISOString().slice(0, 10) : undefined;
}

/** Due dates that aren't about applying: a housing deposit, tuition, a referee's letter. */
const OTHER_DUE = /\b(?:deposits?|tuition|payments?|fees?|balance|housing|letters?|recommendations?|references?|transcripts?|refunds?|withdraw\w*|immuni[sz]\w*|insurance|reports?)\b/i;
/** Dates for people who are already in, or for something beside the program. */
const NOT_THIS = /\b(?:graduation|commencement|surveys?|info(?:rmation)? sessions?|webinars?|orientation|i-20|ds-2019|visas?|posters?|abstracts?|fafsa|presentations?|papers?|drop|accommodations?|timesheets?|waivers?|mentors?|repl(?:y|ies)|confirm\w*)\b|\baccept(?:ing|ance)?\b.{0,25}\b(?:offers?|awards?|places?)\b|\b(?:selected|accepted|admitted|successful)\s+(?:students?|applicants?|participants?|candidates?|interns?)\b|\b(?:be|been|are)\s+(?:at least\s+)?(?:\d\d|enrolled|graduated)\b.{0,20}$|\bgraduated\s+(?:no later than|by|before)\s*$/i;
/** "February 15 for U.S. citizens and January 15 for international students": each date with its audience. */
const AUDIENCE = /^[\s,(]*for\s+((?:all\s+)?(?:u\.?\s?s\.?\s+)?[^,;.()]{0,30}?\b(?:citizens?|residents?|international|domestic|non-?U\.?S\.?|foreign|transfer|first-year)\b(?:\s+(?:students?|applicants?|citizens?|nationals?))?)/i;
/** The same audience before the date: "International students must apply by January 15". */
const AUDIENCE_BEFORE = /\b((?:u\.?\s?s\.?\s+citizens?(?:\s+and\s+(?:lawful\s+)?permanent residents?)?|(?:international|domestic|transfer|first-year|non-?u\.?s\.?)\s+(?:students?|applicants?|citizens?)))\b/i;
const RELATIVE = /\b(?:weeks?|days?|months?|ago|before|after)\b/i;
/** What joins two dates of one deadline: "February 1 and October 1", "January 15 (fall); May 1". */
const JOINS = /(?:^\s*|[,;/&)\u2013-]\s*|\b(?:and|or)\s+)(?:for\s+(?:international|domestic|transfer|first-year|u\.?\s?s\.?)\s+\w+,?\s+(?:(?:it|the deadline)\s+)?(?:is\s+)?)?(?:(?:by|on)\s+)?$/i;
/** "The deadline of January 15 has been extended to January 29": the second date takes the place of the first. */
const MOVED_TO = /\b(?:extended|moved|changed|postponed|pushed(?: back)?)\b[^.;]{0,25}\b(?:to|until|through)\s+$/i;
/** "...before the June 1 start date", "not January 15", "for the June 1 session". */
const NOT_THIS_DATE = /\b(?:weeks?|days?|months?)\s+(?:before|prior to|after|from)\s+(?:the\s+)?$|\b(?:not|instead of|rather than|formerly|previously|originally)\s+$|\bfor\s+(?:the|our)\s+(?:[\w-]+\s+){0,3}\(?$/i;
/** Longer than any sentence: only its start is read, because the date reader slows down on endless lines. */
const LONGEST = 2000;
const APPLYING = /\bappl(?:y|ying|ications?|icants?)\b/i;
/** Words that make a date one for the student to act on: an office can close and a ceremony can be a closing one. */
const ABOUT_APPLYING = /\bappl(?:y|ying|ications?|icants?)\b|\bdeadlines?\b|\bsubmi(?:t|ssions?|tted)\b|\bnominat\w+|\bregist(?:er by|ration (?:deadline|closes|ends|is due))\b|\bmaterials?\b/i;

/** Everything up to the clause a date stands in. The full stop in "U.S. citizens" ends no clause. */
const CLAUSE = /^.*(?:;|(?<!\b[A-Z])\.)\s+/;

/** The deadline's name in the page's own words, or nothing when the date isn't about applying. */
function labelFrom(sentence: string, before: string, after: string, heading: string | undefined): string | undefined {
  const near = (DEADLINE.test(before) ? before : DEADLINE.test(after) ? after : (heading ?? "")).replace(CLAUSE, "");
  if (NOT_THIS.test(near) || NOT_THIS.test(before.replace(CLAUSE, "")) || (OTHER_DUE.test(near) && !APPLYING.test(near))) return undefined;
  if (heading === undefined && !ABOUT_APPLYING.test(sentence)) return undefined;
  const kind = /\b(priority|final|early|regular|transfer|scholarship)\b[^.]{0,30}\bdeadline\b/i.exec(near)?.[1];
  if (kind) return `${kind[0]!.toUpperCase()}${kind.slice(1).toLowerCase()} deadline`;
  const text = near
    .replace(/\s*\([^()]*\)?/g, "")
    .replace(/^\W*(?:and\s+)?for\s+[^,]+,\s*/i, "")
    .replace(/\s*\b(?:has been|is|was)\s+extended\b.*$/i, "")
    .replace(/^[\s,;:()–—-]*(?:(?:and|or|the|our)\b)?\s*/i, "")
    .replace(/[\s,;:()–—-]*(?:\b(?:is|are|by|on|of|at|before|until|through|no later than)\b[\s,;:()–—-]*)*[.!]?$/i, "")
    .trim();
  if (/\bdeadline\b/i.test(text) && text.length <= 50) return `${text[0]!.toUpperCase()}${text.slice(1)}`;
  if (APPLYING.test(near)) return "Application deadline";
  return APPLYING.test(sentence) ? "Application deadline" : "Deadline";
}

export function extractDeadlines(units: EvidenceUnit[], options: { today: string; pageText: string }): DeadlineResult {
  const today = isoDay(options.today);
  const pageCycles = upcomingCycles(options.pageText, today);
  const flags = new Set<DateFlag>();
  const found: Deadline[] = [];

  for (const unit of units) {
    if (!unit.topics.includes("deadline") && !unit.topics.includes("status")) continue;
    const underHeading = isDateUnderDeadlineHeading(unit);
    const quote = unit.text;
    const read = unit.text.slice(0, LONGEST);
    const heading = underHeading ? unit.previousLine : undefined;
    // The cycle named beside the date counts first; the page's cycles count only when they all give the same year.
    const context = `${heading ?? ""} ${unit.text}`;
    const own = upcomingCycles(context, today);
    const lastCycle = own.length === 0 && [...context.matchAll(CYCLE)].length > 0;
    const yearsNamed = (context.match(/\b20\d\d\b/g) ?? []).map(Number);
    const cycles = own.length > 0 ? own : pageCycles;
    const rolling = ROLLING.test(unit.text) && !NOT_ROLLING.test(unit.text);
    let dated = false;
    let listing = false; // the date before this one, in the same sentence, was a deadline

    const results = chrono.strict
      .parse(read, new Date(`${today}T00:00:00Z`))
      // "Two weeks before" is not a date: the month has to be written.
      .filter((r) => r.start.isCertain("month") && r.start.isCertain("day") && DATE_LIKE.test(r.text) && !RELATIVE.test(r.text));
    results.forEach((r, i) => {
      const previous = results[i - 1];
      const next = results[i + 1];
      const before = unit.text.slice(previous ? previous.index + previous.text.length : 0, r.index);
      const after = unit.text.slice(r.index + r.text.length, next ? next.index : undefined);
      const moved = listing && MOVED_TO.test(before);
      const another = listing && !moved && before.length < 60 && JOINS.test(before) && !NOT_DEADLINE.test(before + after);
      listing = false;
      const range = Boolean(r.end?.isCertain("month") && r.end.isCertain("day")) && APPLYING_FROM.test(before);
      const untilThis = /^\s*and\s*$/i.test(before) && previous !== undefined && /\bbetween\s*$/i.test(unit.text.slice(0, previous.index)) && APPLYING_FROM.test(unit.text.slice(0, previous.index));
      const isDeadline = another || moved || range || untilThis || underHeading || DEADLINE.test(before) || (!NOT_DEADLINE.test(before) && next === undefined && DEADLINE.test(after));
      if (NOT_BEFORE.test(before) || NOT_THIS_DATE.test(before)) return;
      if (/\b(?:notif\w+|decisions?|announce\w*|results?)\b(?!.*\b(?:deadline|due)\b)/i.test(before)) return;
      if (!isDeadline || (!range && NOT_DEADLINE.test(before) && !/\bdeadline|due\b/i.test(before) && !/\bclos/i.test(before))) return;

      // "Open October 1 to November 30": the deadline is where the range ends.
      const point = r.end?.isCertain("month") && r.end.isCertain("day") ? r.end : r.start;
      const month = point.get("month")!;
      const day = point.get("day")!;
      let date: string | undefined;
      if (point.isCertain("year")) date = toIso(point.get("year")!, month, day);
      else if (lastCycle || (PAST.test(context) && !/\bextended\b/i.test(context))) return;
      else if (yearsNamed.length > 0 && yearsNamed.every((y) => (toIso(y, month, day) ?? "") < today)) return;
      else {
        const years = new Set(cycles.map((c) => yearFromCycle(month, day, c)));
        date = years.size === 1 ? [...years][0] : undefined;
        flags.add(date === undefined ? "year_missing" : "year_inferred");
      }
      if (date !== undefined) {
        const ahead = daysBetween(today, date);
        if (ahead < -400 || ahead > 730) return;
      }
      dated = true;
      const from = moved ? found.pop() : undefined;
      const name = from ? from.label.replace(/^(?:the\s+)?(?:original|initial|first|previous)\s+deadline$/i, "Application deadline") : another && !DEADLINE.test(before) ? (found.at(-1)?.label.replace(/ for .*$/i, "") ?? "Deadline") : labelFrom(unit.text, before, after, heading);
      if (name === undefined) return;
      listing = true;
      const audience = AUDIENCE.exec(after)?.[1] ?? AUDIENCE_BEFORE.exec(before.replace(CLAUSE, ""))?.[1];
      const label = audience && !name.toLowerCase().includes(audience.trim().toLowerCase().replace(/s$/, "")) ? `${name} for ${audience.trim().replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase())}` : name;
      const rawText = r.text.replace(/\s+at\s+\d.*$/i, "");
      found.push({ label, date: date ?? null, rolling, rawText, quote });
    });
    if (rolling && !dated) found.push({ label: "Rolling deadline", date: null, rolling: true, rawText: /\S*\s?\brolling\b\s?\S*/i.exec(unit.text)![0], quote });
  }

  const seen = new Set<string>();
  const deadlines = found
    .filter((d) => {
      const key = d.date ?? (d.rolling ? "rolling" : d.rawText);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => (a.date ?? "9999").localeCompare(b.date ?? "9999"));
  return { deadlines, flags: [...flags] };
}
