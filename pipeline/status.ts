// Whether applications are open, from the page's own words (HANDOFF §7.4). Two different answers on one
// page give "unknown" and a flag; a date that has passed is never turned into "open" by inference.
import type { Program } from "../src/lib/schemas";

export interface StatusResult {
  status: Program["applicationStatus"];
  quote?: string;
  flags: "conflicting_status"[];
}

const APPLICATION = String.raw`\bapplications?(?:\s+(?:period|window|cycle|portal|process))?`;
const PATTERNS: [Exclude<Program["applicationStatus"], "unknown">, RegExp][] = [
  [
    "closed",
    new RegExp(
      String.raw`${APPLICATION}\b.{0,40}?\b(?:(?:are|is|has|have)\s+(?:now\s+|currently\s+|been\s+)?closed|has\s+ended)\b|\bno longer accepting\b|\bnot (?:currently |yet )?accepting\b|\bdeadline\b.{0,40}\bhas passed\b|\bprogram(?:me)?\b.{0,30}?\b(?:(?:is|has been|was)\s+(?:cancell?ed|suspended|paused|discontinued|on\s+(?:\w+\s+)?hiatus)|will not (?:be (?:offered|held)|run|take place))\b`,
      "i",
    ),
  ],
  ["opens_soon", new RegExp(String.raw`${APPLICATION}\b.{0,50}?\b(?:will (?:re-?)?open|opens? soon|opening soon|will be (?:available|posted|accepted))\b`, "i")],
  ["open", new RegExp(String.raw`${APPLICATION}\b.{0,40}?\b(?:are|is)\s+(?:now\s+|currently\s+)?(?:open|being accepted)\b(?!\s+to\b)|\bnow accepting applications\b`, "i")],
];

/** "When applications are open, you will see a link" says nothing about today. */
const HYPOTHETICAL = new RegExp(String.raw`\b(?:when|once|if|whether|until|after|before|while|as soon as)\b.{0,20}?${APPLICATION}`, "i");

export function extractStatus(units: { text: string }[]): StatusResult {
  const hits = new Map<Program["applicationStatus"], string>();
  for (const { text } of units) {
    if (HYPOTHETICAL.test(text)) continue;
    const hit = PATTERNS.find(([, pattern]) => pattern.test(text));
    if (hit && !hits.has(hit[0])) hits.set(hit[0], text);
  }
  if (hits.size > 1) return { status: "unknown", flags: ["conflicting_status"] };
  const [only] = hits;
  return only ? { status: only[0], quote: only[1], flags: [] } : { status: "unknown", flags: [] };
}
