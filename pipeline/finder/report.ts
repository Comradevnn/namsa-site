// The finder's report for a person: what was read, and what to open by hand. Link texts come from web pages,
// so they stand in code spans and never become links, mentions or markup.
import type { SiteResult } from "./crawl";

const SHOWN = 15;
const STOPPED = { done: "nothing left to open", pages: "page cap", time: "time cap" } as const;

/**
 * Text from a page, in a code span it can't end: the fence is longer than any run of backticks in it, and line breaks and
 * invisible characters are gone. GitHub makes no link, mention or issue number of what stands in one.
 */
export function code(s: string): string {
  const text = s.replace(/[\s\p{Cc}]+/gu, " ").replace(/\p{Cf}/gu, "").trim();
  const fence = "`".repeat(1 + Math.max(0, ...(text.match(/`+/g) ?? []).map((run) => run.length)));
  return `${fence} ${text || "-"} ${fence}`;
}
export const address = (url: string) => `\`${url.replace(/[`\s]/g, encodeURIComponent)}\``;

export function crawlReport(results: SiteResult[], today: string): string {
  const total = (what: (r: SiteResult) => number) => results.reduce((sum, r) => sum + what(r), 0);
  const parts = [
    `# Finder crawl, ${today}`,
    `${results.length} sites, ${total((r) => r.read)} pages read, ${total((r) => r.waiting)} still waiting, ${total((r) => r.byHand.length)} to open by hand.`,
  ];
  for (const r of results) {
    const lines = [`Read ${r.read}, waiting ${r.waiting}, stopped: ${STOPPED[r.stopped]}.`];
    for (const s of r.badStarts) lines.push(`Start page not read (${s.outcome}): ${address(s.url)}${s.finalUrl && s.finalUrl !== s.url ? ` led to ${address(s.finalUrl)}` : ""}`);
    parts.push(`## ${r.id}`, ...lines);
    if (r.byHand.length === 0) continue;
    const more = r.byHand.length - SHOWN;
    const items = r.byHand.slice(0, SHOWN).map((h) => `- ${h.why}: ${address(h.url)}${h.text ? ` (${code(h.text)})` : ""}`);
    parts.push("Open by hand:", [...items, ...(more > 0 ? [`- and ${more} more`] : [])].join("\n"));
  }
  return `${parts.join("\n\n")}\n`;
}
