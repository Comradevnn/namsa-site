// The finder's report for a person: what was read, and what to open by hand. Link texts come from web pages,
// so they are escaped and never become links or markup.
import type { SiteResult } from "./crawl";

const SHOWN = 15;
const STOPPED = { done: "nothing left to open", pages: "page cap", time: "time cap" } as const;

export const escaped = (s: string) => s.replace(/[\\`*_{}[\]()<>#+\-!|~&:@]/g, "\\$&");
export const address = (url: string) => `\`${url.replaceAll("`", "%60")}\``;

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
    const items = r.byHand.slice(0, SHOWN).map((h) => `- ${h.why}: ${address(h.url)}${h.text ? ` (${escaped(h.text)})` : ""}`);
    parts.push("Open by hand:", [...items, ...(more > 0 ? [`- and ${more} more`] : [])].join("\n"));
  }
  return `${parts.join("\n\n")}\n`;
}
