// The display rule (HANDOFF §6): what a program or policy item may say about when it was last checked.
// "Checked <date>" shows only while the page evidence the bot sees matches the evidence a volunteer
// approved. Otherwise the visitor is told plainly that an update is pending or that the page couldn't
// be checked, and is sent to the official page. Anything not published is never rendered.
import { formatDate, isoDay } from "./dates";
import type { CheckState, ChecksFile, PolicyItem, Program, WatchedSource } from "./schemas";

/** Failed fetches in a row before the site stops claiming a check (HANDOFF §6). */
export const FAILURES_BEFORE_WARNING = 3;

export type CheckKind = "checked" | "pending" | "unreachable" | "not_checked_yet";

export interface CheckView {
  kind: CheckKind;
  /** The whole sentence, as shown. */
  text: string;
  /** The parts around the date, so a page can wrap the date in `<time>`. */
  before: string;
  dateText?: string;
  dateIso?: string;
  after: string;
  /** True when the facts shown may be out of date and the visitor should use the official page. */
  useOfficialPage: boolean;
}

function view(kind: CheckKind, before: string, date: string | undefined, after: string, useOfficialPage: boolean): CheckView {
  if (date === undefined) return { kind, text: before + after, before, after, useOfficialPage };
  const dateText = formatDate(date);
  return { kind, text: before + dateText + after, before, dateText, dateIso: isoDay(date), after, useOfficialPage };
}

/** The machine-state key for a program, policy item or guide (HANDOFF §6). */
export function checkKey(kind: "program" | "policy" | "guide", id: string): string {
  return `${kind}:${id}`;
}

/** The machine-state key for a watched source: guide sources under `guide:`, the rest under `policy:`. */
export function sourceCheckKey(source: Pick<WatchedSource, "id" | "kind">): string {
  return checkKey(source.kind === "guide_source" ? "guide" : "policy", source.id);
}

type ProgramFields = Pick<Program, "status" | "approvedEvidenceHash" | "verifiedAt" | "officialUrl">;

/**
 * The checked state for a program, or `null` when the program must not be rendered.
 * Order matters: a changed page is the strongest warning, then a page that can't be fetched,
 * and only then "Checked". With no matching automatic check yet, it says only what a volunteer did.
 */
export function programCheck(program: ProgramFields, lastState: CheckState | undefined): CheckView | null {
  if (program.status !== "published") return null;
  // What the bot saw at another address says nothing about this one.
  const state = lastState?.url === program.officialUrl ? lastState : undefined;

  if (state) {
    const seen = state.latestEvidenceHash;
    if (seen !== undefined && seen !== program.approvedEvidenceHash) {
      return view("pending", "This page changed on ", state.pendingSince ?? state.lastFetchedAt, ". Update pending review; check the official page.", true);
    }
    if (state.consecutiveFailures >= FAILURES_BEFORE_WARNING || state.needsManualCheck) {
      const since = state.lastOkAt ?? program.verifiedAt;
      return since === undefined
        ? view("unreachable", "Couldn't check automatically. Use the official page.", undefined, "", true)
        : view("unreachable", "Couldn't check automatically since ", since, ". Use the official page.", true);
    }
    if (seen !== undefined && state.lastOkAt !== undefined) {
      return view("checked", "Checked ", state.lastOkAt, "", false);
    }
  }

  return program.verifiedAt === undefined
    ? view("not_checked_yet", "Not checked automatically yet. Use the official page.", undefined, "", true)
    : view("not_checked_yet", "Reviewed ", program.verifiedAt, ". Not checked automatically yet.", false);
}

export interface PolicyCheckView {
  reviewed: CheckView;
  /** Set when a watched source related to the item changed and the change awaits review. */
  pending?: CheckView;
}

/**
 * The checked state for a policy item, or `null` when it must not be rendered.
 * Shows "Reviewed <verifiedAt>", plus "A source changed on <date>. Update pending review." when any
 * related watched source (one naming the item, or "*") has `pendingSince`; the earliest date wins.
 */
export function policyCheck(
  item: Pick<PolicyItem, "slug" | "published" | "verifiedAt">,
  sources: Pick<WatchedSource, "id" | "kind" | "relatesTo">[],
  checks: ChecksFile,
): PolicyCheckView | null {
  if (!item.published || item.verifiedAt === undefined) return null;
  const keys = [
    checkKey("policy", item.slug),
    ...sources.filter((s) => s.relatesTo.includes(item.slug) || s.relatesTo.includes("*")).map(sourceCheckKey),
  ];
  let earliest: string | undefined;
  for (const key of keys) {
    const since = checks[key]?.pendingSince;
    if (since !== undefined && (earliest === undefined || Date.parse(since) < Date.parse(earliest))) earliest = since;
  }
  const reviewed = view("checked", "Reviewed ", item.verifiedAt, "", false);
  if (earliest === undefined) return { reviewed };
  return { reviewed, pending: view("pending", "A source changed on ", earliest, ". Update pending review.", true) };
}
