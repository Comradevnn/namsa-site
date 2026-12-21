// Tracker and official page watch (HANDOFF §7.6): the sentences with legal or status words or dates,
// what changed between two checks, and a status suggestion only when the wording leaves no doubt.
import type { PolicyItem } from "../src/lib/schemas";
import { DATE_LIKE, evidenceHash } from "./evidence";
import { toUnits } from "./sentences";

const KEYWORDS =
  /\b(?:vacat(?:e|es|ed|ing|ur)\b|injunct|stay(?:s|ed|ing)?\b|enjoin|appeal|judge?ment|ruling|effective|final rule|proposed rule|comment|suspen[ds]|rescind|rescission|withdr[ae]w|collect|fees?\b|proclamation)/i;
// Stamps, counters and comment widgets that change by themselves.
const STAMP = /^(?:(?:page|site) )?(?:last )?(?:updated|modified|reviewed|published|posted|accessed)\b.{0,60}$/i;
const FURNITURE =
  /^(?:©.*|copyright\b.*|\d*\s*comments?(?:\s*\(\d+\))?|(?:leave|post|add) a (?:comment|reply).{0,20})$|\b\d+\s+(?:days?|hours?|minutes?|seconds?)\s+(?:left|remaining|ago|to go)\b/i;

export function trackerEvidence(lines: string[]): string[] {
  const out = new Set<string>();
  for (const { text } of toUnits(lines)) {
    if (FURNITURE.test(text) || (STAMP.test(text) && !KEYWORDS.test(text))) continue;
    if (KEYWORDS.test(text) || DATE_LIKE.test(text)) out.add(text);
  }
  return [...out];
}

export const trackerHash = (texts: string[]): string => evidenceHash(texts.map((text) => ({ text })));

export function diffEvidence(before: string[], after: string[]): { added: string[]; removed: string[] } {
  const old = new Set(before);
  const current = new Set(after);
  return { added: [...current].filter((t) => !old.has(t)), removed: [...old].filter((t) => !current.has(t)) };
}

const FAMILIES: [PolicyItem["status"], RegExp][] = [
  ["vacated", /\bvacat(?:e|es|ed|ing|ur)\b/i],
  [
    "paused_by_court",
    /\benjoin|\binjunction|\bstayed\b|\b(?:granted|issued|entered|ordered) (?:a |the )?stay\b|\bstay(?:s|ed)? (?:of )?(?:the )?(?:rule|effective date|implementation|enforcement)\b|\bstay pending\b/i,
  ],
  ["withdrawn", /\bwithdr(?:aw|aws|awn|awal|awing|ew)\b|\brescind|\brescission\b/i],
];
// Negations, and wording about something asked for or only possible.
const NEGATED =
  /\b(?:not|no|never|neither|nor|without|denied|denies|deny|denying|declin\w+|refus\w+|reject\w*|lift(?:s|ed|ing)?|revers\w+|dissolv\w+|motion|seek\w*|sought|ask\w*|request\w*|whether|if|could|would|might)\b|n['’]t\b/i;
const MAY = /\bmay\b/; // lower case only: "May 5" is a date

export function suggestStatus(added: string[]): PolicyItem["status"] | undefined {
  const found = FAMILIES.map(([status, re]) => ({ status, units: added.filter((t) => re.test(t)) })).filter((f) => f.units.length > 0);
  const only = found.length === 1 ? found[0]! : undefined;
  if (!only || only.units.some((t) => NEGATED.test(t) || MAY.test(t))) return undefined;
  return only.status;
}
