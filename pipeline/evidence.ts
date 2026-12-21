// The noise filter (HANDOFF §7.3): keeps only the sentences about eligibility, deadlines, money and
// application status, and hashes them. An edit anywhere else on the page never reaches a reviewer.
import { createHash } from "node:crypto";
import { toUnits, type Unit } from "./sentences";

export type Topic = "eligibility" | "deadline" | "money" | "status";

const MONTH = "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
export const DATE_LIKE = new RegExp(`\\b${MONTH}\\.?\\s+\\d{1,2}\\b|\\b\\d{1,2}\\s+${MONTH}\\b|\\b\\d{1,2}/\\d{1,2}/\\d{2,4}\\b|\\b\\d{4}-\\d{2}-\\d{2}\\b`, "i");

const TOPICS: Record<Topic, RegExp[]> = {
  eligibility: [/citizen|citizenship|permanent resident|green card|\binternational\b|\bnon-?\s?U\.?\s?S\b|\bF-?1\b|\bvisas?\b|\bDACA\b|foreign national|eligib|nationalit/i],
  deadline: [/\bdeadlines?\b|\bdue\b|apply by|submit(?:ted)? by|\bpriority\b|applications? (?:open|close|are due|accepted)|\brolling\b/i, DATE_LIKE],
  money: [/\$\s?\d|\bUSD\b|US\$|\bstipends?\b|\btuition\b|\bfees?\b|\bcosts?\b|\bawards?\b|\bscholarships?\b/i],
  status: [/applications? (?:are|is) (?:now |currently )?(?:open|closed)|not (?:currently )?accepting|no longer accepting|now accepting|will open|has passed/i],
};

// Lines that change by themselves and say nothing about the program.
const STAMP = /^(?:(?:page |site )?(?:last )?(?:updated|modified|reviewed|published|posted)\b.{0,60}|©.*|copyright\b.*)$/i;
/** "Updated deadline: January 10" is a deadline, not a page stamp. */
const NOT_A_STAMP = /\bdeadlines?\b|\bdue\b|\bappl(?:y|ications?|icants?)\b|\beligib|\bcitizen/i;
const COUNTDOWN =
  /\b\d+\s+(?:days?|hours?|minutes?|seconds?)\s+(?:left|remaining|ago|to go)\b/i;
const BARE_DATE = new RegExp(`^(?:\\w+day,?\\s+)?(?:${MONTH}\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?,?(?:\\s+\\d{4})?|\\d{1,2}\\s+${MONTH}(?:\\s+\\d{4})?|\\d{1,2}/\\d{1,2}/\\d{2,4})\\.?$`, "i");

export interface EvidenceUnit extends Unit {
  topics: Topic[];
}

/** A bare date under a heading such as "Application deadline" belongs to that heading. */
export function isDateUnderDeadlineHeading(unit: Unit): boolean {
  return BARE_DATE.test(unit.text) && unit.previousLine !== undefined && unit.previousLine.length <= 80 && TOPICS.deadline[0]!.test(unit.previousLine);
}

export function topicsOf(unit: Unit): Topic[] {
  if (COUNTDOWN.test(unit.text) || (STAMP.test(unit.text) && !NOT_A_STAMP.test(unit.text))) return [];
  if (BARE_DATE.test(unit.text)) return isDateUnderDeadlineHeading(unit) ? ["deadline"] : [];
  return (Object.keys(TOPICS) as Topic[]).filter((t) => TOPICS[t].some((re) => re.test(unit.text)));
}

export function collectEvidence(lines: string[]): EvidenceUnit[] {
  const seen = new Set<string>();
  const out: EvidenceUnit[] = [];
  for (const unit of toUnits(lines)) {
    const topics = topicsOf(unit);
    if (topics.length === 0 || seen.has(unit.text)) continue;
    seen.add(unit.text);
    out.push({ ...unit, topics });
  }
  return out;
}

/** sha256 of the sorted, de-duplicated evidence, so the order of a page's sections doesn't matter. */
export function evidenceHash(units: Pick<EvidenceUnit, "text">[]): string {
  const texts = [...new Set(units.map((u) => u.text))].sort();
  return createHash("sha256").update(texts.join("\n"), "utf8").digest("hex");
}
