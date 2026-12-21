// The daily policy watch (HANDOFF §7.6): new Federal Register documents become draft items or timeline
// rows, and changed tracker pages become sections of the pull request. Nothing here decides a status:
// at most it suggests one, and a volunteer edits the item.
//
// The pull request is rebuilt from `main` on every run, so "already handled" can't live in machine state:
// a document would drop out of the open pull request the day after it was found. It lives in
// `data/reviewed/`, which only a merged pull request changes.
import { addDays, daysBetween, isoDay } from "../src/lib/dates";
import { checkKey, sourceCheckKey } from "../src/lib/display-rule";
import { policySchema, type ChecksFile, type PolicyItem, type ReviewedSource, type WatchedSource } from "../src/lib/schemas";
import { evidenceHash } from "./evidence";
import { fetchDocuments, matchExisting, toDraftPolicy, toTimelineRow, type FrDocument, type FrParams } from "./federalRegister";
import type { FetchOutcome } from "./fetch";
import { PATHS, reviewedPath, safeName, toJson, type FileChanges, type Repo } from "./files";
import { normalise } from "./normalise";
import { needsPerson, type RunResult } from "./programs";
import { readPages, type Reader } from "./read";
import { fit, manualSection, plain, quoteList, type ManualCheck } from "./report";
import { nextState } from "./state";
import { diffEvidence, suggestStatus, trackerEvidence, trackerHash } from "./trackers";

export interface PolicyReader extends Reader {
  json(url: string): Promise<{ outcome: FetchOutcome; httpStatus?: number; data?: unknown }>;
}

/** How long before a source is due again; a little under the interval, because cron runs drift. */
const DUE_AFTER_DAYS: Record<string, number> = { daily: 0, weekly: 6, monthly: 27 };
/** `reviewed`: a volunteer has approved this source once. A change waiting for review is read again every run, because the pull request is rebuilt from what this run finds. */
export function isDue(source: WatchedSource, checks: ChecksFile, today: string, reviewed = true): boolean {
  const state = checks[sourceCheckKey(source)];
  const last = state?.lastFetchedAt;
  const waiting = state?.pendingSince !== undefined || (!reviewed && state?.latestEvidenceHash !== undefined);
  return last === undefined || waiting || daysBetween(last, today) >= (DUE_AFTER_DAYS[source.cadence] ?? 0);
}

interface TrackerChange {
  source: WatchedSource;
  added: string[];
  removed: string[];
  suggestion?: PolicyItem["status"] | undefined;
}

const OVERLAP_DAYS = 14;

export async function runPolicy(repo: Repo, reader: PolicyReader, options: { today: string; at: string }): Promise<RunResult> {
  const { at } = options;
  const today = isoDay(options.today);
  const checks: ChecksFile = { ...repo.checks };
  const files: FileChanges = {};
  const items = new Map(repo.policies.map((p) => [p.slug, p]));
  const drafts: { doc: FrDocument; item: PolicyItem }[] = [];
  const rows: { doc: FrDocument; item: PolicyItem }[] = [];
  const manual: ManualCheck[] = [];
  const problems: string[] = [];
  let routine = 0;
  let failures = 0;

  // 1. The Federal Register.
  const pendingItems = new Set<string>();
  for (const source of repo.sources.filter((s) => s.kind === "federal_register_query")) {
    const key = sourceCheckKey(source);
    const params = source.params as unknown as FrParams & { since: string };
    const reviewed = repo.reviewed[key];
    const since = reviewed ? addDays(reviewed.reviewedAt, -OVERLAP_DAYS) : params.since;
    const found = await fetchDocuments((url) => reader.json(url), params, since, reviewed?.units ?? []);
    routine += found.routine.length;
    if (found.invalid > 0) problems.push(`${found.invalid} Federal Register records couldn't be read.`);
    if (found.incomplete) problems.push("The Federal Register returned more documents than one run reads, so older ones may be missing here. Search there for the rest.");
    if (found.failures.length > 0) problems.push(`${found.failures.length} Federal Register searches failed and will be tried again next run.`);

    for (const doc of found.relevant) {
      const existing = matchExisting(doc, [...items.values()]);
      if (existing) {
        const row = toTimelineRow(doc);
        if (existing.timeline.some((t) => t.sourceUrl === row.sourceUrl && t.date === row.date)) continue;
        const next = policySchema.parse({ ...existing, timeline: [...existing.timeline, row].sort((a, b) => a.date.localeCompare(b.date)) });
        items.set(next.slug, next);
        rows.push({ doc, item: next });
        pendingItems.add(next.slug);
        files[`${PATHS.policy}/${safeName(next.slug)}.json`] = toJson(next);
      } else {
        const draft = policySchema.parse(toDraftPolicy(doc, today));
        items.set(draft.slug, draft);
        drafts.push({ doc, item: draft });
        files[`${PATHS.policy}/${safeName(draft.slug)}.json`] = toJson(draft);
      }
    }

    const ok = found.failures.length === 0;
    if (!ok) failures++;
    const prev = checks[key];
    checks[key] = {
      url: source.url,
      fetcher: "fetch",
      lastFetchedAt: at,
      ...(ok ? { lastOkAt: at } : prev?.lastOkAt !== undefined ? { lastOkAt: prev.lastOkAt } : {}),
      consecutiveFailures: ok ? 0 : (prev?.consecutiveFailures ?? 0) + 1,
      seenFrDocuments: [...new Set([...(prev?.seenFrDocuments ?? []), ...found.seen])].sort().slice(-500),
    };
    // Merging marks every document in this pull request as reviewed, including drafts the reviewer deleted.
    if (drafts.length + rows.length > 0) {
      const units = [...new Set([...(reviewed?.units ?? []), ...found.seen])].sort();
      files[reviewedPath(key)] = toJson({ url: source.url, evidenceHash: evidenceHash(units.map((text) => ({ text }))), reviewedAt: today, units } satisfies ReviewedSource);
    }
  }
  // A published item with a new document waiting shows "A source changed on …" (HANDOFF §6).
  for (const item of repo.policies) {
    const key = checkKey("policy", item.slug);
    if (pendingItems.has(item.slug)) {
      const url = rows.find((r) => r.item.slug === item.slug)!.doc.html_url;
      checks[key] = { url, fetcher: "fetch", lastFetchedAt: at, lastOkAt: at, pendingSince: repo.checks[key]?.pendingSince ?? at, consecutiveFailures: 0 };
    } else if (failures === 0) delete checks[key];
  }

  // 2. Tracker and official pages.
  const due = repo.sources.filter((s) => s.kind === "policy_page" && isDue(s, repo.checks, today, repo.reviewed[sourceCheckKey(s)] !== undefined));
  const pages = await readPages(
    due.map((s) => ({ key: sourceCheckKey(s), url: s.url, prefer: repo.checks[sourceCheckKey(s)]?.fetcher ?? "fetch" })),
    reader,
  );
  const changes: TrackerChange[] = [];
  const firstLooks: WatchedSource[] = [];
  for (const source of due) {
    const key = sourceCheckKey(source);
    const { result, jsShell } = pages.get(key)!;
    const units = result.outcome === "ok" && !jsShell ? trackerEvidence(normalise(result.body ?? "").lines) : undefined;
    const hash = units && trackerHash(units);
    const reviewed = repo.reviewed[key];
    const state = nextState(repo.checks[key], source.url, { result, jsShell, evidenceHash: hash, approvedHash: reviewed?.evidenceHash }, at);
    checks[key] = state;
    if (state.consecutiveFailures > 0) failures++;
    if (needsPerson(state)) manual.push({ name: source.label, url: source.url, state });
    if (!units || !hash || reviewed?.evidenceHash === hash) continue;
    files[reviewedPath(key)] = toJson({ url: source.url, evidenceHash: hash, reviewedAt: today, units } satisfies ReviewedSource);
    if (!reviewed) firstLooks.push(source);
    else {
      const diff = diffEvidence(reviewed.units, units);
      changes.push({ source, ...diff, suggestion: suggestStatus(diff.added) });
    }
  }

  const relates = (s: WatchedSource) => (s.relatesTo.includes("*") ? "every policy item" : s.relatesTo.map((r) => `\`${r}\``).join(", ") || "no item yet");
  const link = (label: string, url: string) => `[${plain(label)}](<${url.replace(/[<>\s]/g, encodeURIComponent)}>)`;
  const body = fit([
    "The bot found the changes below. **Merging marks them as reviewed.** It never changes a policy item's status or summary: read the source, then edit the item's file in this branch (status, summary, timeline, and `verifiedAt` when you have checked it). Keep the wording neutral. See `docs/reviewer-guide.md`.",
    "",
    `New Federal Register documents: ${drafts.length} as drafts, ${rows.length} added to a timeline (${routine} routine notices left out). Changed pages: ${changes.length}. Manual checks: ${manual.length}.`,
    "",
    ...problems.map((p) => `- ${p}`),
    ...(problems.length > 0 ? [""] : []),
    ...(rows.length === 0 ? [] : ["## New documents on existing items", "", ...rows.map(({ doc, item }) => `- [ ] ${link(doc.title, doc.html_url)} (${plain(doc.type)}, ${doc.publication_date}) → \`${item.slug}\`: check its status and summary`), ""]),
    ...(changes.length === 0
      ? []
      : [
          "## Changed pages",
          "",
          ...changes.flatMap((c) => [
            `### ${link(c.source.label, c.source.url)}`,
            "",
            `- [ ] Relates to ${relates(c.source)}`,
            ...(c.suggestion ? [`- Suggested status, only if the source confirms it: \`${c.suggestion}\``] : []),
            "",
            ...quoteList("Added", c.added),
            ...quoteList("Removed", c.removed),
          ]),
        ]),
    ...(drafts.length === 0 ? [] : ["## New drafts", "", "Not on the site until someone rewrites the summary, sets `published` to `true` and adds `verifiedAt`. Delete the file if it doesn't affect students.", "", ...drafts.map(({ doc, item }) => `- [ ] ${link(doc.title, doc.html_url)} (${plain(doc.type)}, ${doc.publication_date}) · \`${PATHS.policy}/${item.slug}.json\``), ""]),
    ...manualSection(manual),
    ...(firstLooks.length === 0 ? [] : ["## First look", "", "Read for the first time, so there is nothing to compare yet. Merging starts the comparison from today's text.", "", ...firstLooks.map((s) => `- ${link(s.label, s.url)}`), ""]),
  ]);

  return { checks, files, body, run: { startedAt: at, stream: "policy", fetched: due.length, changed: drafts.length + rows.length + changes.length, failures, manualChecks: manual.length } };
}
