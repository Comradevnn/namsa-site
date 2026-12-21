// Deadlines from a page's own sentences (HANDOFF §7.4). chrono-node reads the dates in strict mode; a date
// counts only when words beside it say it is a deadline, and only when its year is written or can be
// worked out from the page's own upcoming cycle ("Summer 2027").
import * as chrono from "chrono-node";
import { addDays, daysBetween, isoDay } from "../src/lib/dates";
import type { Program } from "../src/lib/schemas";
import { isDateUnderDeadlineHeading, type EvidenceUnit } from "./evidence";

export type DateFlag = "year_inferred" | "year_missing";
export type Deadline = Program["deadlines"][number];
export interface DeadlineResult {
  deadlines: Deadline[];
  flags: DateFlag[];
}

const DEADLINE = /\b(?:deadlines?|due|appl(?:y|ications?)\s+(?:by|before|until|close[sd]?)|submit(?:ted)?\s+(?:by|before)|must be (?:received|submitted|completed)|clos(?:e|es|ing)|accepted (?:until|through)|no later than|priority)\b/i;
const NOT_DEADLINE = /\b(?:opens?|opening|begins?|starts?|starting|available|notif\w+|decisions?|announce\w*|orientation|arriv\w+|move-in|runs?|classes|session dates?|program dates?|will be held|webinar|updated|posted)\b/i;
const ROLLING = /\b(?:appl\w+|admi\w+|review\w*|deadlines?|enroll\w*)\b.*\brolling\b|\brolling\b.*\b(?:appl\w+|admissions?|deadlines?|basis)\b/i;
const NOT_ROLLING = /\bnot\b.{0,15}\brolling\b|\b(?:offers?|decisions?|notif\w+|results?)\b.{0,60}\brolling\b/i;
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
const APPLYING = /\bappl(?:y|ying|ications?|icants?)\b/i;

/** The deadline's name in the page's own words, or nothing when the date isn't about applying. */
function labelFrom(sentence: string, before: string, after: string, heading: string | undefined): string | undefined {
  const near = DEADLINE.test(before) ? before : DEADLINE.test(after) ? after : (heading ?? "");
  const kind = /\b(priority|final|early|regular|transfer|scholarship|reference|recommendation)\b[^.]{0,30}\bdeadline\b/i.exec(near)?.[1];
  if (kind) return `${kind[0]!.toUpperCase()}${kind.slice(1).toLowerCase()} deadline`;
  const text = near
    .replace(/^[\s,;:()–—-]*(?:and|or|the|our)?\s*/i, "")
    .replace(/[\s,;:()–—-]*(?:\b(?:is|are|by|on|of|at|before|until|through|no later than)\b[\s,;:()–—-]*)*$/i, "")
    .trim();
  if (/\bdeadline\b/i.test(text) && text.length <= 50) return `${text[0]!.toUpperCase()}${text.slice(1)}`;
  if (APPLYING.test(near)) return "Application deadline";
  if (OTHER_DUE.test(near)) return undefined;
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
    const heading = underHeading ? unit.previousLine : undefined;
    // The cycle named beside the date counts first; the page's cycles count only when they all give the same year.
    const own = upcomingCycles(`${heading ?? ""} ${unit.text}`, today);
    const cycles = own.length > 0 ? own : pageCycles;
    const rolling = ROLLING.test(unit.text) && !NOT_ROLLING.test(unit.text);
    let dated = false;

    const results = chrono.strict
      .parse(unit.text, new Date(`${today}T00:00:00Z`))
      .filter((r) => r.start.isCertain("month") && r.start.isCertain("day"));
    results.forEach((r, i) => {
      const previous = results[i - 1];
      const next = results[i + 1];
      const before = unit.text.slice(previous ? previous.index + previous.text.length : 0, r.index);
      const after = unit.text.slice(r.index + r.text.length, next ? next.index : undefined);
      const isDeadline = underHeading || DEADLINE.test(before) || (!NOT_DEADLINE.test(before) && next === undefined && DEADLINE.test(after));
      if (!isDeadline || (NOT_DEADLINE.test(before) && !/\bdeadline|due\b/i.test(before) && !/\bclos/i.test(before))) return;

      // "Open October 1 to November 30": the deadline is where the range ends.
      const point = r.end?.isCertain("month") && r.end.isCertain("day") ? r.end : r.start;
      const month = point.get("month")!;
      const day = point.get("day")!;
      let date: string | undefined;
      if (point.isCertain("year")) date = toIso(point.get("year")!, month, day);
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
      const label = labelFrom(unit.text, before, after, heading);
      if (label === undefined) return;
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
