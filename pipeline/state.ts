// The bot's memory of each page (HANDOFF §6, §7.2): what it saw last, whether that differs from what a
// volunteer approved, and whether a person has to look. The display rule reads exactly this.
import type { CheckState } from "../src/lib/schemas";
import type { FetchResult } from "./fetch";

export interface Observation {
  result: FetchResult;
  /** Hash of the page's evidence, when the page was fetched and has text. */
  evidenceHash?: string;
  /** The page is still a JavaScript shell after every way of fetching it. */
  jsShell?: boolean;
  /** What a volunteer approved: a program's `approvedEvidenceHash`, or a watched source's reviewed hash. */
  approvedHash?: string | undefined;
}

/** Blocked twice in a row before the site says a person must check (HANDOFF §7.2). */
export const BLOCKS_BEFORE_MANUAL = 2;

export function nextState(previous: CheckState | undefined, url: string, seen: Observation, at: string): CheckState {
  const prev = previous?.url === url ? previous : undefined; // a new address starts afresh
  const { result } = seen;
  const base = {
    url,
    ...(result.finalUrl !== undefined && result.finalUrl !== url ? { finalUrl: result.finalUrl } : {}),
    fetcher: result.fetcher,
    lastFetchedAt: at,
    ...(result.httpStatus !== undefined ? { httpStatus: result.httpStatus } : {}),
    ...(prev?.seenFrDocuments ? { seenFrDocuments: prev.seenFrDocuments } : {}),
  };

  if (result.outcome === "ok" && !seen.jsShell && seen.evidenceHash !== undefined) {
    const differs = seen.approvedHash !== undefined && seen.approvedHash !== seen.evidenceHash;
    return {
      ...base,
      lastOkAt: at,
      latestEvidenceHash: seen.evidenceHash,
      // The date the page first differed from the approved version, not the date of the latest check.
      ...(differs ? { pendingSince: prev?.pendingSince ?? at } : {}),
      consecutiveFailures: 0,
    };
  }

  const consecutiveFailures = (prev?.consecutiveFailures ?? 0) + 1;
  const manual = seen.jsShell
    ? ("js" as const)
    : result.outcome === "robots"
      ? ("robots" as const)
      : result.outcome === "blocked" && consecutiveFailures >= BLOCKS_BEFORE_MANUAL
        ? ("blocked" as const)
        : undefined;
  return {
    ...base,
    // What was known before the failure stays known: a pending change doesn't disappear because a fetch failed.
    ...(prev?.lastOkAt !== undefined ? { lastOkAt: prev.lastOkAt } : {}),
    ...(prev?.latestEvidenceHash !== undefined ? { latestEvidenceHash: prev.latestEvidenceHash } : {}),
    ...(prev?.pendingSince !== undefined ? { pendingSince: prev.pendingSince } : {}),
    consecutiveFailures,
    ...(manual ? { needsManualCheck: manual } : {}),
  };
}
