// The research facts (HANDOFF §6): which may show, what each one's next date is, and how old the reading is.
// Free of the DOM and of Astro, so the pages, the counsellor in the browser and the tests share the same rules.
import { daysBetween, formatDate, isoDay } from "./dates";
import type { Campus } from "./campuses";
import type { Fact, Program } from "./schemas";

/** After this many days a fact says "check the page first". */
export const STALE_AFTER_DAYS = 120;

export type FactWhen =
  | { kind: "date"; date: string; label: string; url: string }
  | { kind: "rolling"; text: string }
  /** No date is coming: `text` says what we know about the next round. */
  | { kind: "none"; text: string };

/** Only published facts ever reach a page or a script. */
export const selectFacts = (facts: Fact[]): Fact[] => facts.filter((f) => f.status === "published");

/** What we found at one campus. */
export const campusFacts = (facts: Fact[], campus: Campus): Fact[] => facts.filter((f) => f.campus === campus);

/** After this many days a campus's page says that a re-check is due. */
export const REVIEW_CAMPUS_DAYS = 60;

/** The day since which everything here has been read: the oldest reading counts. */
export const oldestReading = (facts: Pick<Fact, "readOn">[]): string => facts.map((f) => f.readOn).sort()[0]!;

/** Dates still to come, soonest first. A date counts until its own day is over. */
export function comingDates(fact: Pick<Fact, "dates">, today: string | Date): Fact["dates"] {
  const day = isoDay(today);
  return fact.dates.filter((d) => d.date >= day).sort((a, b) => a.date.localeCompare(b.date));
}

export function factWhen(fact: Pick<Fact, "dates" | "rolling" | "nextRound" | "answer">, today: string | Date): FactWhen {
  const next = comingDates(fact, today)[0];
  if (next) return { kind: "date", date: next.date, label: next.label, url: next.url };
  if (fact.rolling) return { kind: "rolling", text: fact.dates.length > 0 ? "Still takes people while there are places" : "Any time of the year" };
  if (fact.nextRound) return { kind: "none", text: fact.nextRound };
  // A date that is over never shows as coming, and we don't guess the next one.
  return { kind: "none", text: fact.dates.length > 0 ? "Next round: not announced." : "" };
}

/**
 * The bot watches some of these pages as programs. Once a volunteer has approved such a program, its dates are
 * newer than the research, so they take the fact's place.
 */
export function withApprovedDates(fact: Fact, programs: Program[]): Fact {
  const program = fact.program === undefined ? undefined : programs.find((p) => p.slug === fact.program && p.status === "published");
  if (!program) return fact;
  const dates = program.deadlines.flatMap((d) => (d.date === null ? [] : [{ label: d.label, date: d.date, ...(d.quote && { quote: d.quote }), url: program.officialUrl }]));
  const rolling = program.deadlines.some((d) => d.rolling);
  if (dates.length === 0 && !rolling) return fact;
  const newer: Fact = { ...fact, dates, rolling };
  delete newer.nextRound; // it spoke of the old dates
  return newer;
}

/** What to do first, unless it was for a date that has gone by since we read the page ("ask for letters this week"). */
export function firstStep(fact: Pick<Fact, "first" | "dates" | "readOn">, today: string | Date): string | undefined {
  const missed = fact.dates.some((d) => d.date >= fact.readOn) && comingDates(fact, today).length === 0;
  return missed ? undefined : fact.first;
}

export interface FactRead {
  text: string;
  /** Read too long ago to rely on. */
  stale: boolean;
}

/** "Read on 24 Dec 2026", and "Checked" only once a volunteer has approved the fact. */
export function factRead(fact: Pick<Fact, "readOn" | "verifiedAt">, today: string | Date): FactRead {
  const day = fact.verifiedAt !== undefined && fact.verifiedAt >= fact.readOn ? fact.verifiedAt : fact.readOn;
  const stale = daysBetween(day, today) > STALE_AFTER_DAYS;
  const text = `${day === fact.verifiedAt ? "Checked by a NAMSA volunteer on" : "Read on"} ${formatDate(day)}`;
  return { text: stale ? `${text}: check the page first` : text, stale };
}

/** Facts with a coming date first, soonest on top; then the others by rank and name. */
export function byWhen(today: string | Date) {
  return (a: Fact, b: Fact): number => {
    const [x, y] = [comingDates(a, today)[0]?.date, comingDates(b, today)[0]?.date];
    if (x && y) return x.localeCompare(y) || a.title.localeCompare(b.title);
    if (x || y) return x ? -1 : 1;
    return a.rank - b.rank || a.title.localeCompare(b.title);
  };
}
