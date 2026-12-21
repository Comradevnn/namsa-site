// Dates on the hub look like "1 Feb 2027", with a relative hint such as "in 12 days" (HANDOFF §8).
// Every calculation is in whole UTC days, so a build gives the same answer wherever it runs.

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAY_MS = 86_400_000;

/** A Date at UTC midnight from "YYYY-MM-DD", an ISO timestamp or a Date. */
function toUtcDay(value: string | Date): Date {
  const d = value instanceof Date ? value : new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00Z` : value);
  if (Number.isNaN(d.getTime())) throw new Error(`Not a date: ${String(value)}`);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

/** "1 Feb 2027". */
export function formatDate(value: string | Date): string {
  const d = toUtcDay(value);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** "YYYY-MM-DD", for machine-readable `<time datetime>` attributes. */
export function isoDay(value: string | Date): string {
  return toUtcDay(value).toISOString().slice(0, 10);
}

/**
 * The day it is in Hawaii, the last US time zone to reach midnight. A build uses it as "today", so a
 * deadline stays listed until its day is over everywhere in the US.
 */
export function lastUsDay(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Pacific/Honolulu", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** The day on the visitor's own calendar. */
export function localDay(now: Date = new Date()): string {
  return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, "0"), String(now.getDate()).padStart(2, "0")].join("-");
}

/** Whole days from `from` to `to` (negative when `to` is earlier). */
export function daysBetween(from: string | Date, to: string | Date): number {
  return Math.round((toUtcDay(to).getTime() - toUtcDay(from).getTime()) / DAY_MS);
}

/** The date `days` after `value`, as "YYYY-MM-DD". */
export function addDays(value: string | Date, days: number): string {
  return isoDay(new Date(toUtcDay(value).getTime() + days * DAY_MS));
}

/** "today", "tomorrow", "in 12 days", "yesterday" or "12 days ago", counted from `today`. */
export function relativeDays(date: string | Date, today: string | Date): string {
  const n = daysBetween(today, date);
  if (n === 0) return "today";
  if (n === 1) return "tomorrow";
  if (n === -1) return "yesterday";
  return n > 0 ? `in ${n} days` : `${-n} days ago`;
}
