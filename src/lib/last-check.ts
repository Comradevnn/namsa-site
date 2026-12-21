import type { RunSummary } from "./schemas";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "Last automatic check: 1 Feb 2027" from the newest run, or the not-run-yet text. */
export function lastCheckLabel(runs: Pick<RunSummary, "startedAt" | "finishedAt">[]): string {
  let newest = Number.NEGATIVE_INFINITY;
  for (const r of runs) {
    const t = Date.parse(r.finishedAt ?? r.startedAt);
    if (!Number.isNaN(t) && t > newest) newest = t;
  }
  if (newest === Number.NEGATIVE_INFINITY) return "Last automatic check: not run yet";
  const d = new Date(newest);
  return `Last automatic check: ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}
