// The checked state a page shows beside its title (HANDOFF §12): when it was last checked,
// when its text last changed, and, plainly, when a re-check is overdue.
import { addDays, daysBetween, formatDate, isoDay } from "./dates";

export interface FreshnessInput {
  lastVerified: string | Date;
  updated?: string | Date | undefined;
  reviewEveryDays: number;
}

export interface Freshness {
  checkedText: string;
  checkedIso: string;
  updatedText?: string;
  updatedIso?: string;
  /** True once today is past lastVerified + reviewEveryDays. */
  overdue: boolean;
  /** The day the re-check came due, as YYYY-MM-DD. */
  dueIso: string;
  dueText?: string;
}

export function freshness(input: FreshnessInput, today: string | Date = new Date()): Freshness {
  const dueIso = addDays(input.lastVerified, input.reviewEveryDays);
  const overdue = daysBetween(dueIso, today) > 0;
  const out: Freshness = {
    checkedText: `Checked ${formatDate(input.lastVerified)}`,
    checkedIso: isoDay(input.lastVerified),
    overdue,
    dueIso,
  };
  if (input.updated) {
    out.updatedText = `Updated ${formatDate(input.updated)}`;
    out.updatedIso = isoDay(input.updated);
  }
  if (overdue) out.dueText = `Due for a re-check since ${formatDate(dueIso)}. Confirm with the official sources below.`;
  return out;
}
