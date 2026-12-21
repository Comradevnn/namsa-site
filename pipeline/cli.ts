/**
 * npm run check:programs | npm run watch:policy [-- --dry-run] [--fixtures] [--only <slug,slug>]
 *
 * A normal run writes the machine state (data/state/, digests/) in place, and puts the proposed content in
 * data/proposals/<stream>/: the workflow commits the first and opens a pull request with the second.
 * --dry-run writes everything under data/proposals/ and prints the pull request's text instead.
 * --fixtures reads the saved pages in /fixtures and never touches the network.
 * With ASSIST_PROVIDER=ollama, a dry run of the programs also prints a local model's suggestions (assist.ts).
 */
import { appendFileSync, existsSync, rmSync } from "node:fs";
import { join } from "node:path";
import { botUserAgent, site } from "../src/config/site";
import { isoDay } from "../src/lib/dates";
import { runsFileSchema, checksFileSchema } from "../src/lib/schemas";
import { assistEnabled, suggestions } from "./assist";
import { browserPage } from "./browserFetch";
import { isoWeek, weeklyDigest } from "./digest";
import { createFetcher } from "./fetch";
import { PATHS, readRepo, toJson, writeFiles, type FileChanges } from "./files";
import { fixtureReader, readFixtures } from "./fixtures";
import { runPolicy, type PolicyReader } from "./policy";
import { runPrograms } from "./programs";

const args = process.argv.slice(2);
const stream = args[0];
const flag = (name: string) => args.includes(`--${name}`);
const value = (name: string) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : undefined);
if (stream !== "programs" && stream !== "policy") {
  console.error("Usage: tsx pipeline/cli.ts programs|policy [--dry-run] [--fixtures] [--only <slug,slug>]");
  process.exit(2);
}

const dryRun = flag("dry-run") || flag("fixtures");
const at = new Date().toISOString();
const today = isoDay(at);
const repo = readRepo();

let reader: PolicyReader;
if (flag("fixtures")) {
  reader = fixtureReader();
  // Only what the fixtures stand for; everything else would only say "404".
  const urls = new Set(readFixtures().map((f) => f.url));
  repo.programs = repo.programs.filter((p) => urls.has(p.officialUrl));
  repo.sources = repo.sources.filter((s) => s.kind === "federal_register_query" || urls.has(s.url));
} else {
  reader = { ...createFetcher({ userAgent: botUserAgent }), browser: (url) => browserPage(url, { userAgent: botUserAgent }) };
}
const only = value("only")?.split(",");
if (only) {
  repo.programs = repo.programs.filter((p) => only.includes(p.slug));
  repo.sources = repo.sources.filter((s) => only.includes(s.id));
}

const programs = stream === "programs" ? await runPrograms(repo, reader, { today, at }) : undefined;
const result = programs ?? (await runPolicy(repo, reader, { today, at }));
const run = { ...result.run, finishedAt: new Date().toISOString() };

const state: FileChanges = {
  [PATHS.checks]: toJson(checksFileSchema.parse(Object.fromEntries(Object.entries(result.checks).sort(([a], [b]) => a.localeCompare(b))))),
  [PATHS.runs]: toJson(runsFileSchema.parse([...repo.runs, run].slice(-20))),
};
const digest = stream === "programs" ? weeklyDigest(repo, today, result.checks) : undefined;
if (digest) state[`${PATHS.digests}/${isoWeek(today)}.md`] = digest;

const out = join(PATHS.proposals, stream);
rmSync(out, { recursive: true, force: true });
writeFiles(dryRun ? join(out, "state") : ".", state);
const changed = Object.keys(result.files).length;
if (changed > 0) {
  writeFiles(join(out, "files"), result.files);
  writeFiles(out, { "pr-body.md": result.body });
}

const summary = [
  `### ${stream === "programs" ? "Program check" : "Policy watch"}, ${at.slice(0, 16).replace("T", " ")} UTC`,
  "",
  `Fetched ${run.fetched}, changed ${run.changed}, failures ${run.failures}, manual checks ${run.manualChecks}. ${changed} files proposed.`,
  ...(digest ? ["", "```text", digest.trimEnd(), "```"] : []),
  "",
].join("\n");
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${summary}\n${result.body.slice(0, 200_000)}\n`);
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `proposals=${changed > 0}\n`);
console.log(summary);
if (dryRun) console.log(changed > 0 ? result.body : "Nothing to propose.");
if (programs && assistEnabled(site.assist.provider, dryRun, process.env)) {
  const { proposals, eligibility } = programs.report;
  const flagged = proposals.filter((p) => p.after.f1.label === "unclear" || p.flags.length > 0);
  const items = flagged.map((p) => ({ name: p.after.name, label: p.after.f1.label, sentences: eligibility[p.slug] ?? [] }));
  console.log((await suggestions(items, { model: site.assist.model })).join("\n")); // printed only, never written
}
console.log(existsSync(out) ? `Written to ${out.replaceAll("\\", "/")}/` : "");
