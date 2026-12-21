// The programs directory's logic (HANDOFF §8), kept free of the DOM so the page, the filter island
// and the tests all use the same rules: which programs may render, each program's next deadline,
// the month groups, the filters and the two sorts. Days are whole UTC days (see dates.ts).
import { checkKey, programCheck, type CheckView } from "./display-rule";
import { daysBetween, isoDay } from "./dates";
import type { ChecksFile, Program } from "./schemas";

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export interface PublishedProgram {
  program: Program;
  check: CheckView;
}

/**
 * The programs that may render: published ones that pass the display rule. Drafts and archived
 * programs are dropped here, so they never reach a row, a data attribute, a template or a script.
 */
export function selectPublished(programs: Program[], checks: ChecksFile): PublishedProgram[] {
  const out: PublishedProgram[] = [];
  for (const program of programs) {
    const check = programCheck(program, checks[checkKey("program", program.slug)]);
    if (check) out.push({ program, check });
  }
  return out;
}

export type NextDeadline =
  | { kind: "date"; date: string; label: string }
  | { kind: "rolling" }
  /** `passed` is the latest dated deadline that is over, when there is one. */
  | { kind: "none"; passed?: string };

/**
 * The earliest dated deadline on or after `today`. With none, "rolling" when a deadline is rolling,
 * otherwise "none" with the date that passed last. A deadline counts until its own day is over.
 */
export function nextDeadline(deadlines: Program["deadlines"], today: string | Date): NextDeadline {
  const todayIso = isoDay(today);
  let best: { date: string; label: string } | undefined;
  for (const d of deadlines) {
    if (d.date === null || d.date < todayIso) continue;
    if (best === undefined || d.date < best.date) best = { date: d.date, label: d.label };
  }
  if (best) return { kind: "date", ...best };
  if (deadlines.some((d) => d.rolling)) return { kind: "rolling" };
  const passed = deadlines.flatMap((d) => d.date ?? []).sort().at(-1);
  return passed === undefined ? { kind: "none" } : { kind: "none", passed };
}

/** What the filters and sorts need to know about one program. */
export interface DirectoryItem {
  slug: string;
  name: string;
  /** Lowercase name, organisation and summary, for the search box. */
  search: string;
  pillar: string;
  f1: string;
  ccFriendly: boolean;
  paid: boolean;
  applicationStatus: string;
  kind: NextDeadline["kind"];
  /** "YYYY-MM-DD" when `kind` is "date", otherwise "". */
  nextDate: string;
}

export function toItem(program: Program, today: string | Date): DirectoryItem {
  const next = nextDeadline(program.deadlines, today);
  return {
    slug: program.slug,
    name: program.name,
    search: `${program.name} ${program.org} ${program.summary}`.toLowerCase(),
    pillar: program.pillar,
    f1: program.f1.label,
    ccFriendly: program.ccFriendly === true,
    paid: program.paid === true,
    applicationStatus: program.applicationStatus,
    kind: next.kind,
    nextDate: next.kind === "date" ? next.date : "",
  };
}

/** The `data-*` attributes a row carries for the island (and nothing else about the program). */
export function itemToData(item: DirectoryItem): Record<string, string> {
  return {
    "data-slug": item.slug,
    "data-name": item.name,
    "data-search": item.search,
    "data-pillar": item.pillar,
    "data-f1": item.f1,
    "data-cc": item.ccFriendly ? "1" : "0",
    "data-paid": item.paid ? "1" : "0",
    "data-status": item.applicationStatus,
    "data-kind": item.kind,
    "data-next": item.nextDate,
  };
}

/** The inverse of `itemToData`, for a row's `dataset`. */
export function itemFromData(data: Record<string, string | undefined>): DirectoryItem {
  const kind = data.kind === "date" || data.kind === "rolling" ? data.kind : "none";
  return {
    slug: data.slug ?? "",
    name: data.name ?? "",
    search: data.search ?? "",
    pillar: data.pillar ?? "",
    f1: data.f1 ?? "",
    ccFriendly: data.cc === "1",
    paid: data.paid === "1",
    applicationStatus: data.status ?? "",
    kind,
    nextDate: data.next ?? "",
  };
}

export type SortKey = "deadline" | "name";
export type DeadlineWindow = 0 | 30 | 60 | 90;

export interface DirectoryFilters {
  q: string;
  f1Only: boolean;
  pillars: string[];
  f1Labels: string[];
  ccFriendly: boolean;
  paid: boolean;
  /** 0 means any date. */
  window: DeadlineWindow;
  /** "" means any status. */
  status: string;
  sort: SortKey;
}

export const DEFAULT_FILTERS: DirectoryFilters = {
  q: "",
  f1Only: false,
  pillars: [],
  f1Labels: [],
  ccFriendly: false,
  paid: false,
  window: 0,
  status: "",
  sort: "deadline",
};

export function matchesFilters(item: DirectoryItem, f: DirectoryFilters, today: string | Date): boolean {
  const terms = f.q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.every((t) => item.search.includes(t))) return false;
  if (f.f1Only && item.f1 !== "open") return false;
  if (f.pillars.length > 0 && !f.pillars.includes(item.pillar)) return false;
  if (f.f1Labels.length > 0 && !f.f1Labels.includes(item.f1)) return false;
  if (f.ccFriendly && !item.ccFriendly) return false;
  if (f.paid && !item.paid) return false;
  if (f.status !== "" && item.applicationStatus !== f.status) return false;
  if (f.window > 0) {
    if (item.kind !== "date") return false;
    const days = daysBetween(today, item.nextDate);
    if (days < 0 || days > f.window) return false;
  }
  return true;
}

export function filterItems(items: DirectoryItem[], f: DirectoryFilters, today: string | Date): DirectoryItem[] {
  return items.filter((i) => matchesFilters(i, f, today));
}

const byName = (a: DirectoryItem, b: DirectoryItem) => a.name.localeCompare(b.name, "en", { sensitivity: "base" });
const KIND_RANK: Record<NextDeadline["kind"], number> = { date: 0, rolling: 1, none: 2 };

/** Next deadline first, then rolling, then none; ties by name. */
export function compareByDeadline(a: DirectoryItem, b: DirectoryItem): number {
  if (a.kind !== b.kind) return KIND_RANK[a.kind] - KIND_RANK[b.kind];
  if (a.kind === "date" && a.nextDate !== b.nextDate) return a.nextDate < b.nextDate ? -1 : 1;
  return byName(a, b);
}

export function sortItems(items: DirectoryItem[], sort: SortKey): DirectoryItem[] {
  return [...items].sort(sort === "name" ? byName : compareByDeadline);
}

export interface DirectoryGroup {
  /** "2027-01", "rolling" or "none". */
  key: string;
  /** "January 2027", "Rolling deadlines" or "No upcoming date listed". */
  title: string;
  items: DirectoryItem[];
}

export function monthTitle(isoMonth: string): string {
  const [year, month] = isoMonth.split("-");
  return `${MONTH_NAMES[Number(month) - 1]} ${year}`;
}

/** Groups by the month of the next deadline, then "Rolling deadlines", then "No upcoming date listed". */
export function groupByDeadline(items: DirectoryItem[]): DirectoryGroup[] {
  const groups: DirectoryGroup[] = [];
  for (const item of sortItems(items, "deadline")) {
    const key = item.kind === "date" ? item.nextDate.slice(0, 7) : item.kind;
    let group = groups.find((g) => g.key === key);
    if (!group) {
      const title =
        item.kind === "date" ? monthTitle(key) : item.kind === "rolling" ? "Rolling deadlines" : "No upcoming date listed";
      group = { key, title, items: [] };
      groups.push(group);
    }
    group.items.push(item);
  }
  return groups;
}

/** "12 programs", "1 program", "0 programs". */
export function countLabel(n: number): string {
  return `${n} ${n === 1 ? "program" : "programs"}`;
}

/** The application status as the facts list says it. */
export function applicationStatusText(status: Program["applicationStatus"]): string {
  switch (status) {
    case "open":
      return "Open now";
    case "closed":
      return "Closed";
    case "opens_soon":
      return "Opens soon";
    default:
      return "Not stated: check the official page";
  }
}

/** The CPT hint shows only for a paid, off-campus program that is open to F-1 students (HANDOFF §8). */
export function showCptHint(p: Pick<Program, "paid" | "offCampus" | "f1">): boolean {
  return p.paid === true && p.offCampus === true && p.f1.label === "open";
}

export interface UpcomingDeadline extends PublishedProgram {
  date: string;
  label: string;
}

/**
 * Every dated deadline from `today` to `days` days ahead, soonest first (ties by program name). A
 * program with two deadlines in the window gives two entries.
 */
export function upcomingDeadlines(published: PublishedProgram[], today: string | Date, days: number): UpcomingDeadline[] {
  return published
    .flatMap(({ program, check }) =>
      program.deadlines.flatMap(({ date, label }) => {
        if (date === null) return [];
        const ahead = daysBetween(today, date);
        return ahead >= 0 && ahead <= days ? [{ program, check, date, label }] : [];
      }),
    )
    .sort((a, b) => a.date.localeCompare(b.date) || a.program.name.localeCompare(b.program.name, "en"));
}

/**
 * Splits a list into what an F-1 student may be able to apply to and what is only for US citizens or
 * permanent residents, so a short list can lead with the first and still name the second (HANDOFF §2.7).
 */
export function splitByAccess<T extends { program: Pick<Program, "f1"> }>(items: T[]): { possible: T[]; restricted: T[] } {
  return {
    possible: items.filter((i) => i.program.f1.label !== "restricted"),
    restricted: items.filter((i) => i.program.f1.label === "restricted"),
  };
}

/** The published programs of one pathway, by next deadline. */
export function pathwayPrograms(published: PublishedProgram[], pillar: string, today: string | Date): PublishedProgram[] {
  const bySlug = new Map(published.map((p) => [p.program.slug, p]));
  return sortItems(
    published.filter((p) => p.program.pillar === pillar).map((p) => toItem(p.program, today)),
    "deadline",
  ).map((item) => bySlug.get(item.slug)!);
}
