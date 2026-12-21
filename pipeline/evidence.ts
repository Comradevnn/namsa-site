// The noise filter (HANDOFF §7.3): keeps only the sentences about eligibility, deadlines, money and
// application status, and hashes them. An edit anywhere else on the page never reaches a reviewer.
import { createHash } from "node:crypto";
import { toUnits, type Unit } from "./sentences";

export type Topic = "eligibility" | "deadline" | "money" | "status";

const MONTH = "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
export const DATE_LIKE = new RegExp(`\\b${MONTH}\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?\\b|\\b\\d{1,2}(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH}\\b|\\b(?:early|mid|late)[- ]${MONTH}\\b|\\b\\d{1,2}\\.\\d{1,2}\\.\\d{4}\\b|\\b\\d{1,2}/\\d{1,2}/\\d{2,4}\\b|\\b\\d{4}-\\d{2}-\\d{2}\\b`, "i");

const TOPICS: Record<Topic, RegExp[]> = {
  eligibility: [/citizen|citizenship|permanent residen|green card|\binternational\b|\bnon-?\s?U\.?\s?S\b|\bF-?1\b|\bvisas?\b|\bDACA\b|foreign national|eligib|nationalit|\b(?:any|all) countr(?:y|ies)\b|\bauthori[sz](?:ed|ation) to work\b|\bdomestic (?:and|or|students?|applicants?|undergraduates?)\b|\bamericans?\b|\bnationals\b|\boverseas\b|\b(?:outside|from|residents?) (?:of )?the (?:u\.?\s?s|united states)|\bu\.?s\.? (?:passports?|persons?|nationals?)\b|\b[jm]-?1\b|\bsponsorship\b|\bsecurity clearance\b|\bpell\b|\bfederal (?:financial |student )?aid\b|\bGPA\b|\b(?:applicants?|students?|participants?|interns?|you) must\b|\b(?:may|can|cannot) (?:not )?apply\b/i],
  deadline: [/\bdeadlines?\b|\bdue\b|apply by|submit(?:ted)? by|\bpriority\b|applications? (?:open|close|are due|accepted)|\brolling\b|\bclos(?:es|ing)\b|\bpostmarked\b/i, DATE_LIKE],
  money: [/\$\s?\d|\bUSD\b|US\$|\bstipends?\b|\btuition\b|\bfees?\b|\bcosts?\b|\bawards?\b|\bscholarships?\b/i],
  status: [/\bapplications?\b.{0,60}\b(?:open|opens|closed?|ended|being accepted)\b|\b(?:program(?:me)?|positions?|spots?|places)\b.{0,60}\b(?:full|filled|ended|terminated|no longer|not (?:being |currently )?(?:offered|running|recruiting|available))\b|\bnot (?:be )?(?:host|offer|run|recruit)(?:ed|ing|ning)\b|not (?:currently )?accepting|no longer accepting|now accepting|will open|has passed|\b(?:cancell?ed|suspended|paused|discontinued|postponed|hiatus|on hold)\b|will not (?:be (?:offered|held)|run|take place)/i],
};

// Lines that change by themselves and say nothing about the program: "Last updated January 5, 2027 by Web Team", "Today is ...".
const WEEKDAY = "(?:(?:mon|tues|wednes|thurs|fri|satur|sun)day,?\\s+)?";
const FULL_DATE = `(?:${MONTH}\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?,?(?:\\s+\\d{4})?|\\d{1,2}(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH}\\.?(?:,?\\s+\\d{4})?|\\d{1,2}/\\d{1,2}/\\d{2,4}|\\d{4}-\\d{2}-\\d{2})`;
const CLOCK = "(?:,?\\s*(?:-\\s*|at\\s+|by\\s+)?(?:\\d{1,2}(?::\\d{2}){0,2}\\s*(?:[ap]\\.?\\s?m\\.?)?|noon|midnight)(?:\\s*\\(?(?:[ECMP][SD]?T|UTC|GMT|(?:eastern|central|mountain|pacific)(?:\\s+(?:standard\\s+|daylight\\s+)?time)?)\\)?)?)?";
const STAMP = new RegExp(`^(?:\\W*(?:(?:this |the )?(?:page|site|web ?page|website|content|information)\\s+)?(?:was |is )?(?:last )?(?:updated|modified|reviewed|revised|published|posted|retrieved|accessed|printed|generated|current as of|today(?:'s date)?)\\s*(?:is|on|at|:)?\\s*${WEEKDAY}(?:${FULL_DATE}|${MONTH}\\s+\\d{4})${CLOCK}(?:\\s*(?:by|\\|)\\s.{0,40})?\\s*\\.?|(?:last )?(?:updated|modified|reviewed) by .{0,40}|©.*|copyright\\b.*)$`, "i");
const COUNTDOWN =
  /(?:\b(?:in|only|just)\s+)?(?:\b\d+\s*(?:weeks?|days?|hours?|hrs?|minutes?|mins?|seconds?|secs?|[dhms])\b[\s,]*(?:and\s+)?)+(?:left\b|remaining\b(?!\s+(?:on|in|of)\b)|ago\b|to go\b|until\b)|\bin\s+\d+\s+(?:weeks?|days?|hours?|minutes?)\b/gi;
const BARE_DATE = new RegExp(`^${WEEKDAY}${FULL_DATE}(${CLOCK})\\.?$`, "i");
/** "Yes", "$5,000", "3.0": a value that means nothing without the line above it. */
const BARE_VALUE = /^(?:(?:up to\s+)?\$\s?[\d,.]+(?:\s*(?:-|to)\s*\$?[\d,.]+)?(?:\s*(?:per|\/|an?)\s*\w+)?|[\d.]+)$/i;

export interface EvidenceUnit extends Unit {
  topics: Topic[];
  /** For a bare date: the deadline heading a few lines above it, as in "Application deadlines", "Fall", "March 1". */
  under?: string;
}

/** "Closing date" or "Last day to apply" is a deadline's heading; "Applications open" is not. */
const DEADLINE_HEADING = /\bdeadlines?\b|\bdue\b|\bpriority\b|\bappl(?:y|ications?) by\b|\bsubmit(?:ted)? by\b|\bapplications? (?:are )?(?:accepted|clos)|\bclos(?:es?|ing)\b|\b(?:last|final) (?:day|date) (?:to|for)\b/i;

/** A short line without a date of its own: "Applications are due February 1." is a sentence, not a heading. */
const isDeadlineHeading = (line: string) => line.length <= 80 && DEADLINE_HEADING.test(line) && !DATE_LIKE.test(line);
/** How many lines below its heading a date can be. */
const HEADING_REACH = 8;

/** A bare date under a heading such as "Application deadline" belongs to that heading. */
export function isDateUnderDeadlineHeading(unit: Unit): boolean {
  return BARE_DATE.test(unit.text) && unit.previousLine !== undefined && isDeadlineHeading(unit.previousLine);
}

/** The text without "42 days left", which changes every day and says nothing new. */
const withoutCountdown = (text: string) => text.replace(COUNTDOWN, "").replace(/\s+/g, " ").trim();

/** What a unit says, for comparing: a bare date counts with its heading, or two sessions could swap dates unseen. */
export function evidenceKey(unit: Unit & { under?: string }): string {
  const text = withoutCountdown(unit.text);
  if (unit.answers !== undefined) return `${unit.answers}: ${text}`;
  if (!BARE_DATE.test(unit.text) && !BARE_VALUE.test(unit.text)) return text;
  return [...new Set([unit.under, unit.previousLine, text])].filter((part) => part !== undefined).join(": ");
}

export function topicsOf(unit: Unit & { under?: string }): Topic[] {
  if (STAMP.test(unit.text)) return [];
  // A date on its own is news or a clock, unless a deadline heading stands above it.
  if (BARE_DATE.test(unit.text)) return unit.under !== undefined || isDateUnderDeadlineHeading(unit) ? ["deadline"] : [];
  const text = withoutCountdown(unit.answers !== undefined ? unit.answers : unit.text);
  return (Object.keys(TOPICS) as Topic[]).filter((t) => TOPICS[t].some((re) => re.test(text)));
}

export function collectEvidence(lines: string[]): EvidenceUnit[] {
  const seen = new Set<string>();
  const out: EvidenceUnit[] = [];
  let heading: { text: string; left: number } | undefined;
  for (const plain of toUnits(lines)) {
    if (isDeadlineHeading(plain.text) && !/[.!?]$/.test(plain.text)) heading = { text: plain.text, left: HEADING_REACH };
    else if (heading && (heading.left-- <= 0 || plain.text.length > 120)) heading = undefined;
    const unit = heading && BARE_DATE.test(plain.text) ? { ...plain, under: heading.text } : plain;
    const topics = topicsOf(unit);
    const key = evidenceKey(unit);
    if (topics.length === 0 || seen.has(key)) continue;
    seen.add(key);
    out.push({ ...unit, topics });
  }
  return out;
}

/** sha256 of the sorted, de-duplicated evidence, so the order of a page's sections doesn't matter. */
export function evidenceHash(units: Unit[]): string {
  const texts = [...new Set(units.map(evidenceKey))].sort();
  return createHash("sha256").update(texts.join("\n"), "utf8").digest("hex");
}
