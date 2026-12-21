// The pull request's text (HANDOFF §7.5), written so a volunteer can decide from it alone. Page text is
// untrusted: it is escaped here so it can't become a link, an image, a mention or a heading on GitHub.
import type { CheckState } from "../src/lib/schemas";
import type { Proposal } from "./propose";

/** GitHub refuses a body over 65,536 characters. */
export const MAX_BODY = 60_000;

/** Text from a page as plain Markdown text: shown word for word, never interpreted. */
export function plain(text: string): string {
  return text
    .replace(/\s+/g, " ")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/([\\`*_{}[\]()#+!|~-])/g, "\\$1")
    .replace(/@/g, "@<!-- -->")
    .replace(/\\#(?=\d)/g, "\\#<!-- -->")
    .replace(/\b(https?|www)([:.])/gi, "$1<!-- -->$2")
    .trim();
}
const link = (label: string, url: string) => `[${plain(label)}](<${url.replace(/[<>\s]/g, encodeURIComponent)}>)`;

export interface ManualCheck {
  name: string;
  url: string;
  state: CheckState;
}
export interface GuideChange {
  label: string;
  url: string;
  guides: string[];
  added: string[];
  removed: string[];
}

export function reasonFor(state: CheckState): string {
  if (state.needsManualCheck === "blocked") return "the site refuses automated visits";
  if (state.needsManualCheck === "robots") return "the site's robots.txt doesn't allow (or couldn't confirm) automated visits";
  if (state.needsManualCheck === "js") return "the page needs JavaScript and couldn't be read";
  return `couldn't be fetched ${state.consecutiveFailures} ${state.consecutiveFailures === 1 ? "time" : "times"} in a row${state.httpStatus ? ` (HTTP ${state.httpStatus})` : ""}`;
}

export function manualSection(checks: ManualCheck[]): string[] {
  if (checks.length === 0) return [];
  return ["## Manual checks needed", "", "Open these pages yourself; the bot can't read them.", "", ...checks.map((c) => `- [ ] ${link(c.name, c.url)}: ${reasonFor(c.state)}`), ""];
}

export function quoteList(title: string, units: string[], max = 12): string[] {
  if (units.length === 0) return [];
  return [`**${title}**`, "", ...units.slice(0, max).map((u) => `> ${plain(u)}\n`), ...(units.length > max ? [`…and ${units.length - max} more.`, ""] : [])];
}

export function guideSection(changes: GuideChange[]): string[] {
  if (changes.length === 0) return [];
  return [
    "## Guide sources changed",
    "",
    "These official pages changed. Check whether the guides that cite them still say the right thing.",
    "",
    ...changes.flatMap((g) => [`### ${link(g.label, g.url)}`, "", `Cited by: ${g.guides.map(plain).join(", ") || "no guide listed"}`, "", ...quoteList("Added", g.added), ...quoteList("Removed", g.removed)]),
  ];
}

export function programSection(p: Proposal): string[] {
  return [
    `### ${plain(p.after.name)}`,
    "",
    `- [ ] Checked against the ${link("official page", p.after.f1.sourceUrl ?? p.after.officialUrl)} · \`src/content/programs/${p.slug}.json\``,
    ...(p.publishes ? ["- **New on the site:** merging this publishes it."] : p.after.status === "draft" ? ["- Stays a draft. To publish it, set `status` to `published` in the file."] : []),
    ...(p.flags.length > 0 ? [`- Look closely: ${p.flags.map((f) => `\`${f}\``).join(", ")}`] : []),
    "",
    ...(p.changes.length > 0
      ? ["| | Before | After |", "|---|---|---|", ...p.changes.map((c) => `| ${c.field} | ${plain(c.before)} | ${plain(c.after)} |`), ""]
      : ["No fact changed; only other wording on the page did.", ""]),
    ...p.quotes.flatMap((q) => [`${plain(q.fact)}:`, `> ${plain(q.quote)}`, ""]),
  ];
}

export interface ProgramReport {
  checked: number;
  unchanged: number;
  proposals: Proposal[];
  manual: ManualCheck[];
  guides: GuideChange[];
  /** Proposals that failed validation and were left out. */
  rejected: { slug: string; reason: string }[];
  /** Each proposal's sentences about who may apply, by slug, for the optional local helper (assist.ts). */
  eligibility: Record<string, string[]>;
  /** Programs with a change waiting for review whose page couldn't be read this time. */
  missed: string[];
}

export function programsBody(r: ProgramReport): string {
  const publishing = r.proposals.filter((p) => p.publishes);
  const changed = r.proposals.filter((p) => p.before.status === "published");
  const drafts = r.proposals.filter((p) => !p.publishes && p.before.status !== "published");
  const group = (title: string, note: string, list: Proposal[]) => (list.length === 0 ? [] : [`## ${title} (${list.length})`, "", note, "", ...list.flatMap(programSection)]);
  const lines = [
    "The bot read the official pages and proposes the changes below. **Merging this pull request approves them for the site.** To change something, edit the file in this branch first; to leave one out, revert its file. See `docs/reviewer-guide.md`.",
    "",
    `Checked ${r.checked} pages: ${r.unchanged} unchanged, ${publishing.length} ready to publish, ${changed.length} published programs changed, ${drafts.length} drafts filled in, ${r.manual.length} need a manual check.`,
    "",
    ...group("Published programs that changed", "Students see these now.", changed),
    ...group("Ready to publish", "The page states the rule outright, or it agrees with NAMSA's research.", publishing),
    ...manualSection(r.manual),
    ...guideSection(r.guides),
    ...group("Drafts filled in", "Not published by merging: the page doesn't say enough for a clear label.", drafts),
    ...(r.missed.length === 0 ? [] : ["## Changed earlier, not read this time", "", "These have a change waiting, but their page couldn't be read in this run, so it isn't in this pull request. It comes back once the page can be read.", "", ...r.missed.map((n) => `- ${plain(n)}`), ""]),
    ...(r.rejected.length === 0 ? [] : ["## Left out", "", ...r.rejected.map((x) => `- \`${x.slug}\`: ${plain(x.reason)}`), ""]),
  ];
  return fit(lines);
}

/** Cuts whole lines, never the middle of one, and says so. */
export function fit(lines: string[]): string {
  let size = 0;
  for (const [i, line] of lines.entries()) {
    size += line.length + 1;
    if (size > MAX_BODY) return [...lines.slice(0, i), "", "**This list was cut to fit GitHub's limit.** The rest is in the workflow run's summary and in the changed files."].join("\n");
  }
  return `${lines.join("\n").trimEnd()}\n`;
}
