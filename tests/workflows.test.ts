import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// The rules every workflow has to keep (HANDOFF §13). Read as text on purpose: a rule that needs a YAML
// parser to be seen is a rule a reviewer would miss.
const dir = ".github/workflows";
const workflows = readdirSync(dir).map((name) => ({ name, text: readFileSync(join(dir, name), "utf8") }));

/** Each job's name and its lines. Jobs are the two-space keys under `jobs:`. */
function jobs(text: string): { name: string; body: string }[] {
  const block = text.slice(text.indexOf("\njobs:\n") + 7);
  return block
    .split(/^(?= {2}[\w-]+:$)/m)
    .map((part) => ({ name: /^ {2}([\w-]+):$/m.exec(part)?.[1] ?? "", body: part }))
    .filter((j) => j.name !== "");
}
const writes = (body: string) => [...body.matchAll(/^ {6}([\w-]+): write$/gm)].map((m) => m[1]).sort();

describe.each(workflows)("$name", ({ name, text }) => {
  it("pins every third-party action to a full commit", () => {
    const uses = [...text.matchAll(/uses: (\S+)/g)].map((m) => m[1]!).filter((u) => !u.startsWith("./"));
    for (const u of uses) expect(u).toMatch(/^[\w.-]+\/[\w./-]+@[0-9a-f]{40}$/);
  });

  it("starts from no more than read access, and every job says what it needs", () => {
    expect(text).toMatch(/^permissions:(?: \{\}|\n {2}contents: read)$/m);
    expect(jobs(text).length).toBeGreaterThan(0);
    for (const job of jobs(text)) expect(job.body, job.name).toMatch(/^ {4}permissions:\n(?: {6}[\w-]+: (?:read|write)\n)+/m);
  });

  it("uses no secret and never runs a pull request's code with write access", () => {
    expect(text).not.toMatch(/secrets\.|secrets: inherit|pull_request_target|workflow_run|write-all/);
    if (/^ {2}pull_request:/m.test(text)) expect(text).not.toMatch(/: write$/m);
  });

  it("passes values to scripts through the environment, not by pasting them in", () => {
    const scripts = text.split(/^(?=\s+(?:- )?run: )/m).slice(1).map((s) => {
      const indent = /^\s*/.exec(s)![0].length;
      const lines = s.split("\n");
      const end = lines.findIndex((l, i) => i > 0 && l.trim() !== "" && l.search(/\S/) <= indent);
      return lines.slice(0, end === -1 ? undefined : end).join("\n");
    });
    for (const s of scripts) expect(s).not.toContain("${{");
  });

  it("gives write access only to jobs that run none of our npm packages", () => {
    for (const job of jobs(text)) if (writes(job.body).length > 0) expect(job.body, `${name}: ${job.name}`).not.toMatch(/\bnpm |\bnpx |setup-node/);
  });
});

it("gives each job only the write access it uses", () => {
  const granted = Object.fromEntries(workflows.flatMap(({ name, text }) => jobs(text).map((j) => [`${name}/${j.name}`, writes(j.body)])).filter(([, w]) => w!.length > 0));
  const bot = ["contents", "issues", "pull-requests"];
  expect(granted).toEqual({
    "bot-run.yml/publish": bot,
    "check-programs.yml/programs": bot,
    "find-facts.yml/finder": bot,
    "watch-policy.yml/policy": bot,
    "watch-policy.yml/keepalive": ["actions"],
    "links.yml/report": ["issues"],
    "weekly-look.yml/tell": ["issues"],
    "weekly-look.yml/remember": ["contents"],
  });
});

it("runs on the timetable in HANDOFF §7.1, and by hand", () => {
  const crons = Object.fromEntries(workflows.map(({ name, text }) => [name, [...text.matchAll(/^ {4}- cron: "([^"]+)"/gm)].map((m) => m[1])]).filter(([, c]) => c!.length > 0));
  expect(crons).toEqual({ "check-programs.yml": ["0 15 * * 1"], "links.yml": ["0 9 * * 4"], "watch-policy.yml": ["0 14 * * *"], "weekly-look.yml": ["20 16 * * 3"] });
  for (const name of Object.keys(crons)) expect(workflows.find((w) => w.name === name)!.text, name).toMatch(/^ {2}workflow_dispatch:$/m);
});

it("starts the finder by hand only, and sends on nothing but its proposal", () => {
  const text = (name: string) => workflows.find((w) => w.name === name)!.text;
  expect(text("find-facts.yml")).toMatch(/^on:\n {2}workflow_dispatch:\n\n/m);
  // Its folder also holds the pages it read, and a `state` folder of its own that must never mix with the bot's.
  expect(text("bot-run.yml")).not.toContain('cp -R "data/proposals/$STREAM/."');
  // It read untrusted pages and has no state of its own on main, so nothing of its run is pushed there.
  expect(text("bot-run.yml")).toMatch(/- name: Commit the state and digest to main\n {8}if: inputs\.stream != 'finder'\n/);
  expect(readFileSync(".github/scripts/prepare-proposal.sh", "utf8")).toContain("finder) dirs=(src/content/facts) ;;");
});

it("tells people about the weekly look before it remembers it", () => {
  const text = workflows.find((w) => w.name === "weekly-look.yml")!.text;
  const [look, tell, remember] = ["look", "tell", "remember"].map((name) => jobs(text).find((j) => j.name === name)!.body);
  expect(jobs(text)).toHaveLength(3);
  // The other way round, a week's news would be marked as told though the issue never came.
  expect(tell).toMatch(/^ {4}needs: look$/m);
  expect(remember).toMatch(/^ {4}needs: tell$/m);
  expect(look + tell! + remember!).not.toMatch(/continue-on-error|always\(\)/);
  // A quiet week makes no issue, and is remembered all the same.
  expect(tell).toMatch(/- name: Write the issue\n {8}if: needs\.look\.outputs\.changed == 'true'\n/);
  // The report holds words from web pages: in the log they could give the runner commands.
  expect(look).not.toMatch(/cat [^\n|>]*report\.md\s*$/m);
});

it("keeps every scheduled workflow switched on", () => {
  const scheduled = workflows.filter((w) => /^ {2}schedule:$/m.test(w.text)).map((w) => w.name);
  const keepalive = workflows.find((w) => w.name === "watch-policy.yml")!.text;
  expect(scheduled.length).toBeGreaterThan(0);
  for (const name of scheduled) expect(keepalive).toMatch(new RegExp(`for w in [^;]*\\b${name.replace(".", "\\.")}`));
});
