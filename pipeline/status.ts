// Whether applications are open, from the page's own words (HANDOFF §7.4). Two different answers on one
// page give "unknown" and a flag; a date that has passed is never turned into "open" by inference.
import { isoDay } from "../src/lib/dates";
import type { Program } from "../src/lib/schemas";
import { upcomingCycles } from "./dates";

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
      String.raw`${APPLICATION}\b.{0,40}?\b(?:(?:are|is|has|have)\s+(?:now\s+|currently\s+|been\s+)?closed\b(?!\s+(?:on|during|to)\b)|ha(?:s|ve)\s+ended|(?:are|is)\s+(?:no longer|not)\s+(?:currently\s+)?(?:open|being accepted))\b|^applications?\s+closed[.!]?$|\b(?:no longer|not(?:\s+(?:currently|yet))?)\s+accepting(?:\s+(?:any|new|more|additional|student))*(?:\s+(?:applications?|applicants?|submissions?)\b|\s+(?:for|at|in|this)\b|\s*[.!]|$)|\b(?:application\s+deadline|deadline\s+(?:to apply|for\s+(?:\w+\s+){0,3}applications?))\b.{0,40}\bhas passed\b|^the\s+deadline\s+has passed\b|\bprogram(?:me)?\b.{0,30}?\b(?:(?:is|has been|was)\s+(?:cancell?ed|suspended|paused|discontinued|on\s+(?:\w+\s+)?hiatus)|will not (?:be (?:offered|held)|run|take place)|is (?:no longer|not (?:being )?)\s*offered)\b`,
      "i",
    ),
  ],
  ["opens_soon", new RegExp(String.raw`${APPLICATION}\b.{0,50}?\b(?:will (?:re-?)?open|opens? soon|opening soon|will be (?:available|posted|accepted))\b`, "i")],
  ["open", new RegExp(String.raw`${APPLICATION}\b.{0,40}?\b(?:are|is)\s+(?:now\s+|currently\s+)?(?:open|being accepted)\b(?!\s+to\b)|\bnow accepting applications\b`, "i")],
];

/** "When applications are open, you will see a link" says nothing about today. */
const HYPOTHETICAL = new RegExp(String.raw`\b(?:when|once|if|whether|until|after|before|while|as soon as)\b.{0,20}?${APPLICATION}`, "i");

/** Another application than the program's own, or something that is over: "housing", "suspended in 2020 and running again". */
const NOT_THE_PROGRAM = /\b(?:housing|scholarship|financial aid|fee waiver|mentor|paper|walk-ins?)\b.{0,25}\b(?:applications?|deadline)\b|\bapplications?\s+for\s+(?:housing|financial aid|(?:the\s+)?scholarships?)\b|\b(?:again|resumed|weekends?)\b/i;

/** "The 2020 program was cancelled", "now open for Summer 2026" in December 2026: about a time that has gone. */
function isOver(text: string, today: string): boolean {
  const years = (text.match(/\b20\d\d\b/g) ?? []).map(Number);
  if (years.length === 0) return false;
  const now = Number(isoDay(today).slice(0, 4));
  const namesSeason = /\b(?:spring|summer|fall|autumn|winter)\s+20\d\d\b/i.test(text);
  return years.every((y) => y < now) || (namesSeason && years.every((y) => y <= now) && upcomingCycles(text, today).length === 0);
}

export function extractStatus(units: { text: string }[], today?: string): StatusResult {
  const hits = new Map<Program["applicationStatus"], string>();
  for (const { text } of units) {
    if (HYPOTHETICAL.test(text) || NOT_THE_PROGRAM.test(text) || (today !== undefined && isOver(text, today))) continue;
    const hit = PATTERNS.find(([, pattern]) => pattern.test(text));
    if (hit && !hits.has(hit[0])) hits.set(hit[0], text);
  }
  if (hits.size > 1) return { status: "unknown", flags: ["conflicting_status"] };
  const [only] = hits;
  return only ? { status: only[0], quote: only[1], flags: [] } : { status: "unknown", flags: [] };
}
