// The weekly program check (HANDOFF §7.1, §7.5): reads every program page and guide source, updates the
// machine state, and turns changed pages into proposals. Pure apart from the reader it is given.
import { sourceCheckKey, checkKey } from "../src/lib/display-rule";
import type { ChecksFile, CheckState, ReviewedSource, RunSummary } from "../src/lib/schemas";
import { collectEvidence, evidenceHash, evidenceKey } from "./evidence";
import { extract } from "./extract";
import { PATHS, reviewedPath, safeName, toJson, type FileChanges, type Repo } from "./files";
import { normalise } from "./normalise";
import { propose, type Proposal } from "./propose";
import { readPages, type Reader } from "./read";
import { programsBody, type GuideChange, type ManualCheck, type ProgramReport } from "./report";
import { nextState } from "./state";
import { diffEvidence } from "./trackers";

export interface RunResult {
  checks: ChecksFile;
  /** Content changes for the pull request; empty means nothing to review. */
  files: FileChanges;
  body: string;
  run: RunSummary;
}

/** True when the site must stop saying "Checked" for this page, or a person has to look at it. */
export const needsPerson = (s: CheckState) => Boolean(s.needsManualCheck) || s.consecutiveFailures >= 3;

const bareUrl = (u: string) => u.replace(/^https?:\/\/(?:www\.)?/, "").replace(/[/#?]+$/, "");

export async function runPrograms(repo: Repo, reader: Reader, options: { today: string; at: string }): Promise<RunResult & { report: ProgramReport }> {
  const { today, at } = options;
  const programs = repo.programs.filter((p) => p.status !== "archived");
  const guides = repo.sources.filter((s) => s.kind === "guide_source");
  const pages = await readPages(
    [
      ...programs.map((p) => ({ key: checkKey("program", p.slug), url: p.officialUrl })),
      ...guides.map((s) => ({ key: sourceCheckKey(s), url: s.url })),
    ].map((q) => ({ ...q, prefer: repo.checks[q.key]?.url === q.url ? repo.checks[q.key]!.fetcher : "fetch" })),
    reader,
  );

  const checks: ChecksFile = { ...repo.checks };
  const files: FileChanges = {};
  const proposals: Proposal[] = [];
  const manual: ManualCheck[] = [];
  const rejected: ProgramReport["rejected"] = [];
  const guideChanges: GuideChange[] = [];
  const missed: string[] = [];
  const eligibility: ProgramReport["eligibility"] = {};
  let unchanged = 0;
  let failures = 0;

  const record = (key: string, name: string, url: string, state: CheckState) => {
    checks[key] = state;
    if (state.consecutiveFailures > 0) failures++;
    if (needsPerson(state)) manual.push({ name, url, state });
  };

  for (const program of programs) {
    const key = checkKey("program", program.slug);
    const { result, jsShell } = pages.get(key)!;
    const readable = result.outcome === "ok" && !jsShell;
    const x = readable ? extract(result.body ?? "", { today, kind: program.kind }) : undefined;
    record(key, program.name, program.officialUrl, nextState(repo.checks[key], program.officialUrl, { result, jsShell, evidenceHash: x?.evidenceHash, approvedHash: program.approvedEvidenceHash }, at));
    if (!x) {
      if (repo.checks[key]?.pendingSince !== undefined) missed.push(program.name);
      continue;
    }
    if (x.evidenceHash === program.approvedEvidenceHash) {
      unchanged++;
      continue;
    }
    try {
      const proposal = propose(program, x, { url: result.finalUrl ?? program.officialUrl, text: normalise(result.body ?? "").text, today });
      if (!proposal) continue;
      proposals.push(proposal);
      eligibility[program.slug] = x.evidence.filter((u) => u.topics.includes("eligibility")).map((u) => u.text);
      const slug = safeName(program.slug);
      files[`${PATHS.programs}/${slug}.json`] = toJson(proposal.after);
      if (proposal.update) files[`${PATHS.updates}/${today}-${slug}.json`] = toJson(proposal.update);
    } catch (e) {
      rejected.push({ slug: program.slug, reason: e instanceof Error ? e.message.slice(0, 300) : "failed validation" });
    }
  }

  for (const source of guides) {
    const key = sourceCheckKey(source);
    const { result, jsShell } = pages.get(key)!;
    const units = result.outcome === "ok" && !jsShell ? collectEvidence(normalise(result.body ?? "").lines).map(evidenceKey) : undefined;
    const hash = units && evidenceHash(units.map((text) => ({ text })));
    const reviewed = repo.reviewed[key];
    record(key, source.label, source.url, nextState(repo.checks[key], source.url, { result, jsShell, evidenceHash: hash, approvedHash: reviewed?.evidenceHash }, at));
    if (!units || !hash) continue;
    if (reviewed?.evidenceHash === hash) {
      unchanged++;
      continue;
    }
    files[reviewedPath(key)] = toJson({ url: source.url, evidenceHash: hash, reviewedAt: today, units } satisfies ReviewedSource);
    if (reviewed) {
      const citing = repo.guides.filter((g) => g.markdown.includes(bareUrl(source.url))).map((g) => g.slug);
      guideChanges.push({ label: source.label, url: source.url, guides: citing, ...diffEvidence(reviewed.units, units) });
    }
  }

  const report: ProgramReport = { checked: pages.size, unchanged, proposals, manual, guides: guideChanges, rejected, missed, eligibility };
  return {
    checks,
    files,
    body: programsBody(report),
    report,
    run: { startedAt: at, stream: "programs", fetched: pages.size, changed: proposals.length + guideChanges.length, failures, manualChecks: manual.length },
  };
}
