// The F-1 label (HANDOFF §6, §7.4): which of the page's own sentences say who may apply. No guessing:
// a label needs a sentence that states it, mixed signals become "check with program", and anything
// else is "unclear". The quote is that sentence, unchanged. A volunteer approves every label.
import type { F1_LABELS } from "../src/lib/schemas";

export type F1Label = (typeof F1_LABELS)[number];
export type F1Flag =
  | "weak_signal"
  | "conflicting_statements"
  | "funding_limited"
  | "visa_sponsorship"
  | "conditional";

type Verdict = "restricted" | "open" | "check";
export interface F1Match {
  verdict: Verdict;
  strong: boolean;
  quote: string;
  flags: F1Flag[];
  /** The sentence limits or turns away international students in words the rules can't settle: no firm "open" stands beside it. */
  doubt?: boolean;
}
export interface F1Result {
  label: F1Label;
  quote?: string;
  /** True when the label rests on an explicit statement rather than a hint. */
  strong: boolean;
  flags: F1Flag[];
  /** Everything that matched, for the reviewer. */
  matches: F1Match[];
}

const US = String.raw`(?:u\.?\s?s\.?(?:\s?a\.?)?|united states|american)`;
const STATUS_WORDS = String.raw`(?:citizens?|nationals?|(?:lawful\s+)?permanent residents?)`;
/** "U.S. citizens" or "citizens or permanent residents of the United States". */
const US_CITIZEN = String.raw`(?:\b${US}[\s-]+(?:citizens?(?:hip)?|nationals?)\b|\b(?:citizens?|nationals?)\b(?:\s*(?:,|or|and|/)+\s*(?:an?\s+)?${STATUS_WORDS})*\s+of\s+the\s+${US})`;
const PEOPLE = String.raw`(?:students?|citizens?|nationals?|applicants?|undergraduates?|scholars?|participants?|candidates?|visitors?)`;
const FOREIGN = String.raw`\b(?:international|non[\s-]?${US}|foreign)`;
/** International students, however the page names them. */
const INTL = String.raw`(?:${FOREIGN}(?:[\s-]+(?:college|university|undergraduate|degree|transfer|exchange|citizen))?\s+${PEOPLE}|\bnon-?citizens?\b|\b(?:students?|applicants?|those|individuals)\s+(?:on|with|in|holding)\s+(?:an?\s+|valid\s+)*(?:f-?1|student)\b(?:\s+(?:visas?|status))?|\bf-?1\s+(?:visa\s+)?(?:students?|holders?|visas?|status)\b)`;
const NOT = String.raw`(?:\bnot\b|n't\b|\bcannot\b|\bnever\b|\bno longer\b)`;

const re = (source: string) => new RegExp(source, "i");
const has = (r: RegExp, s: string) => r.test(s);

const FUNDING = /\b(?:scholarships?|financial aid|student aid|federal aid|fafsa|pell|loans?|grants?|tuition|funding|funded|funds|stipends?|fellowships?|waivers?|reimburse\w*|support(?:ed)?\s+(?:by|with|from|through))\b/i;
/** Non-discrimination notices list citizenship beside race and religion; they say nothing about who may apply. */
const NOTICE = /\b(?:discriminat\w*|equal opportunity|affirmative action|race|religion|creed|disabilit\w+|veterans?|sexual orientation|harassment)\b/i;
/** What a sentence is about when it isn't about joining the program itself. */
const OTHER_BENEFIT = String.raw`\b(?:cpt|opt|curricular|optional practical|employment|jobs?|work authorization|on-campus work|visas?|i-20|ds-2019|housing|insurance|medicaid|in-state|resident tuition|social security|tax(?:es)?)\b`;

const NOT_REQUIRED = [
  re(String.raw`\b(?:need not|needn't|(?:do|does|are|is)(?:\s+not|n't)\s+(?:need|have|required)\s+to)\b.{0,20}\bbe\b.{0,25}${US_CITIZEN}`),
  re(String.raw`\b(?:${US}\s+)?citizenship\s+(?:is|are)\s+not\s+(?:a\s+)?(?:required|requirement|necessary)`),
  re(String.raw`\b(?:does|do)(?:\s+not|n't)\s+(?:require|stipulate)\b.{0,30}\bcitizenship`),
  re(String.raw`\bno\s+(?:${US}\s+)?citizenship\s+requirements?\b`),
  re(String.raw`\bnot\s+(?:limited|restricted)\s+to\s+(?:only\s+)?${US_CITIZEN}`),
];
const REGARDLESS = re(String.raw`\b(?:regardless|irrespective)\s+of\b.{0,40}\b(?:citizenship|nationality|immigration status|visa status)\b`);
const ANY_NATIONALITY = re(String.raw`\b${PEOPLE}\s+(?:of|from)\s+(?:any|all)\s+(?:nationalit(?:y|ies)|countr(?:y|ies))\b|\ball nationalities\b.{0,30}\b(?:welcome|eligible|apply)\b`);
const INTL_MAY = re(
  String.raw`${INTL}.{0,70}?\b(?:are|is|may|can)\b.{0,20}?\b(?:eligible|welcomed?|encouraged to (?:apply|participate|enroll)|apply|participate|enroll|considered|accepted)\b`,
);
const OPEN_TO_INTL = re(String.raw`\bopen\s+to\b[^;:]{0,60}?${INTL}`);
const WELCOMES_INTL = re(String.raw`\b(?:accepts?|welcomes?|admits?|invites?|encourages?)\b.{0,40}?${INTL}`);
const OPEN_TO_ALL = re(String.raw`\bopen\s+to\s+all\s+(?:\w+\s+)?(?:students|undergraduates|applicants)\b`);
const AROUND_WORLD = /\bfrom (?:around|across|all over) the (?:world|globe)\b/i;
const STUDENTS = /\b(?:students?|applicants?|undergraduates?|scientists?)\b/i;

const CITIZEN_ONLY = [
  re(String.raw`\b(?:must|needs? to|required to|ha(?:ve|s) to)\b.{0,40}?\bbe\b.{0,30}?${US_CITIZEN}`),
  re(String.raw`\bonly\b.{0,40}?${US_CITIZEN}`),
  re(String.raw`${US_CITIZEN}(?:.{0,70}?\b(?:residents?|nationals?|holders?|card))?\s*(?:\)|,)?\s+only\b`),
  re(String.raw`\b(?:limited|restricted|open only|available only|exclusively)\s+(?:to|for)\b.{0,40}?${US_CITIZEN}`),
  re(String.raw`\b${US}\s+citizenship\b.{0,60}?\b(?:is|are)\s+(?:required|mandatory)\b`),
  re(String.raw`\brequires?\b.{0,20}?\b${US}\s+citizenship\b`),
  re(String.raw`\bcitizenship\b(?:\s+(?:status|requirements?))?\s*:?\s+${US_CITIZEN}`),
];
/** A list item that is nothing but the status itself, such as "A citizen or national of the United States;". */
const CITIZEN_ITEM = re(String.raw`^(?:be\s+)?(?:an?\s+)?${US_CITIZEN}(?:\s*(?:,|or|and|/)+\s*(?:an?\s+)?(?:${US}\s+)?${STATUS_WORDS})*(?:\s+of\s+the\s+${US})?\s*[.;,]?(?:\s*(?:and|or))?$`);
const LIST_OF_RULES = /\b(?:must|requir\w+|eligib\w+|applicants? (?:are|need|should)|qualif\w+|criteria)\b/i;
const CITIZEN_PAIR = re(String.raw`${US_CITIZEN}.{0,40}?(?:\bor\b|\band\b|,|/).{0,30}?\b(?:permanent residents?|${US}\s+nationals?|nationals?|green card|resident aliens?)\b`);
const PAIR_CUE = /\b(?:only|must be|limited to|restricted to|open to|available to|(?:need|needs|has|have|required) to be)\b|\bwho are\b.{0,120}\b(?:(?:are|is) eligible|(?:may|can) apply)\b/i;

// A firm label needs a sentence with nothing in it that could turn its meaning around.
/** Words that turn international students away, or may do. */
const TURNS_AWAY = /\b(?:no|neither|nor|none|few|exclud\w+|except|ineligible|elsewhere|other than)\b|\b(?:only|if|must|unless|hold\w*|with|have|has|who are)\b.{0,50}\b(?:green cards?|permanent residen\w+)\b/i;
const LIMITS = re(String.raw`${NOT}|\b(?:only|unless|without|if they|provided that|as long as)\b`);
/** The sentence is about applying or taking part, not about the campus or a form. */
const ABOUT_JOINING = /\b(?:appl(?:y|ies|ications?|icants?)|eligib\w+|enroll\w*|participa\w+|admi(?:t|ts|ssions?)|consider\w*|accept\w*|program(?:me)?s?|internships?|fellowships?|open to)\b/i;
const HEADCOUNT = /\bfrom\s+(?:over\s+|more than\s+|nearly\s+|about\s+)?(?:\d+|dozens of|many|several)\s+(?:different\s+)?countries\b/i;
const OBLIGATION = /\b(?:must|required to|need to|have to|should)\b/i;
/** Sentences that name US citizens without limiting the program to them. */
const CITIZENS_ASIDE = [
  re(String.raw`${US_CITIZEN}.{0,60}?\b(?:are|is)\s+(?:not\s+(?:\w+\s+)?(?:eligible|able|permitted|allowed)|ineligible)\b`),
  re(String.raw`\b(?:whether|if)\s+(?:or\s+not\s+)?(?:you|they|he|she|applicants?|students?|the\s+(?:applicant|student))\s+(?:are|is)\s+(?:not\s+)?(?:currently\s+)?(?:an?\s+)?${US_CITIZEN}`),
  re(String.raw`\bnot\s+(?:only|just|solely|exclusively)\b.{0,40}?${US_CITIZEN}`),
];
/** "U.S. citizens or eligible to work in the US" includes some people on a visa. */
const OR_ALLOWED = /\bor\s+(?:(?:are|be|is|otherwise|currently|already|legally)\s+){0,2}(?:eligible|authori[sz]ed|permitted|allowed|able)\s+to\b/i;
/** An FAQ's question, or how things used to be. */
const NOT_A_RULE = /\?["')]*\s*$|\b(?:used to|previously|formerly|in the past|in past years|in previous years)\b/i;
const NEGATED_LIST = re(String.raw`${NOT}|\b(?:ineligible|exclud\w+|except)\b`);
const INTL_EXCLUDED = [
  re(String.raw`${INTL}.{0,30}?\b(?:(?:are|is)\s+(?:currently\s+|unfortunately\s+|generally\s+)?(?:not\s+(?:currently\s+)?(?:eligible|able|permitted|allowed|accepted|considered)|ineligible)|aren't\s+eligible|(?:cannot|can\s?not|can't|may\s+not)\s+(?:be\s+(?:considered|accepted|hosted|supported|appointed)|apply|participate|enroll))\b`),
  re(String.raw`\bnot\s+(?:currently\s+)?(?:open|available|offered)\s+to\b.{0,20}?${INTL}`),
  re(String.raw`\b(?:unable\s+to|cannot|can\s?not|can't|(?:do|does)(?:\s+not|n't))\s+(?:accept|consider|admit|host|appoint)\b.{0,40}?${INTL}`),
];
const CHECK = [
  re(String.raw`\b(?:some|certain|select(?:ed)?)\s+(?:positions|sites|programs|projects|placements|labs?|internships)\b.{0,60}?\b(?:open|available|accept|consider|welcome|require|limited|restricted)\b.{0,40}?(?:${INTL}|${US_CITIZEN})`),
];
const DEPENDS = /\b(?:depend(?:s|ing)?\s+(?:up)?on|var(?:y|ies)\s+(?:by|among|across|with)|differs?\s+by|case[- ]by[- ]case)\b/i;
const DEPENDS_ON = /\b(?:funding|sites?|positions?|programs?|projects?|hosts?|lab(?:oratory|oratories|s)?|case)\b/i;
const ELIGIBILITY_WORDS = re(String.raw`eligib|citizen|${INTL}|\bvisas?\b`);
const NO_SPONSOR = /\b(?:not|n't|cannot|unable to)\s+(?:able to\s+)?(?:sponsor|provide|support|issue)\b.{0,30}\b(?:visas?|j-?1|i-20)\b/i;
const CONDITION = /\b(?:unless|only if|provided that|as long as|with (?:valid|approved)|if they|except)\b/i;

/** Straight quotes and plain hyphens for matching only; the quote keeps the page's own characters. */
const fold = (s: string) => s.replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2010-\u2015]/g, "-").replace(/\s+/g, " ");

/** International students named without being turned away, in a sentence that also names US citizens. */
function namesIntlAsWelcome(s: string): boolean {
  const m = re(INTL).exec(s) ?? /\b(?:f-?1|valid (?:student )?visa|international)\b/i.exec(s);
  if (!m) return false;
  const before = s.slice(Math.max(0, m.index - 30), m.index);
  const after = s.slice(m.index + m[0].length, m.index + m[0].length + 45);
  return !re(`${NOT}|\\b(?:excluding|except|without|nor)\\b`).test(before) && !re(`${NOT}|\\bineligible\\b|\\bexcluded\\b|\\bunable\\b`).test(after);
}

/** What one sentence says, or nothing. `scholarship` pages are about the money itself, so money words don't soften them. */
export function classifyUnit(text: string, kind = "program", intro = ""): F1Match | null {
  const s = fold(text);
  const flags: F1Flag[] = has(CONDITION, s) ? ["conditional"] : [];
  const match = (verdict: Verdict, strong: boolean, ...extra: F1Flag[]): F1Match => ({ verdict, strong, quote: text, flags: [...flags, ...extra] });
  const aboutMoney = kind !== "scholarship" && has(FUNDING, s);

  if (has(NOTICE, s) || has(NOT_A_RULE, s)) return null;
  if (NOT_REQUIRED.some((r) => has(r, s))) return match("open", true);
  if (CHECK.some((r) => has(r, s))) return match("check", true);
  if (has(DEPENDS, s) && has(DEPENDS_ON, s) && has(ELIGIBILITY_WORDS, s)) return match("check", true);

  const excluded = INTL_EXCLUDED.map((r) => r.exec(s)).find((m) => m !== null);
  if (excluded) {
    if (aboutMoney) return match("check", false, "funding_limited");
    if (/\bunless\b|\bonly if\b/i.test(s)) return match("check", true);
    // "International students may not apply for on-campus jobs" is about the job, not the program.
    const rest = s.slice(excluded.index + excluded[0].length, excluded.index + excluded[0].length + 60);
    return has(re(String.raw`^.{0,12}\bfor\b.{0,40}${OTHER_BENEFIT}`), rest) ? null : match("restricted", true);
  }

  if (CITIZENS_ASIDE.some((r) => has(r, s))) return null;
  if (has(CITIZEN_ITEM, s) && has(NEGATED_LIST, intro)) return null;
  if (has(CITIZEN_ITEM, s)) return has(LIST_OF_RULES, intro) ? match("restricted", true) : match("restricted", false, "weak_signal");
  const only = CITIZEN_ONLY.some((r) => has(r, s));
  const pair = has(CITIZEN_PAIR, s);
  if (only || pair) {
    const mixed = namesIntlAsWelcome(s);
    if (only && mixed) return match("check", true, "conflicting_statements");
    if (has(OR_ALLOWED, s)) return match("check", true);
    if (only) return aboutMoney ? match("check", false, "funding_limited") : match("restricted", true);
    if (!mixed) {
      if (aboutMoney) return match("check", false, "funding_limited");
      return match("restricted", has(PAIR_CUE, s), ...(has(PAIR_CUE, s) ? [] : (["weak_signal"] as const)));
    }
  }

  if (has(NO_SPONSOR, s)) return match("check", false, "visa_sponsorship");

  if (has(REGARDLESS, s) || has(ANY_NATIONALITY, s)) {
    const says = !has(re(NOT), s) && !has(TURNS_AWAY, s) && !has(LIMITS, s) && !has(OBLIGATION, s) && has(ABOUT_JOINING, s);
    return says ? match("open", true) : null;
  }
  for (const r of [INTL_MAY, OPEN_TO_INTL, WELCOMES_INTL]) {
    const m = r.exec(s);
    if (!m) continue;
    const tail = s.slice(m.index + m[0].length, m.index + m[0].length + 60);
    if (has(re(NOT), s.slice(Math.max(0, m.index - 20), m.index + m[0].length))) continue;
    if (has(re(String.raw`^.{0,12}\b(?:for|to (?:receive|obtain|seek|request)|in)\b.{0,40}${OTHER_BENEFIT}`), tail)) continue;
    // Eligible for the money isn't the same as eligible for the program.
    if (aboutMoney && has(FUNDING, m[0] + tail)) return match("open", false, "funding_limited");
    if (has(TURNS_AWAY, s)) return { ...match("check", false, "conditional"), doubt: true };
    if (has(LIMITS, s)) return match("check", false, "conditional");
    return has(ABOUT_JOINING, s) && !has(HEADCOUNT, s) ? match("open", true) : match("open", false, "weak_signal");
  }
  const named = re(INTL).exec(s);
  if (named && has(TURNS_AWAY, s) && has(ABOUT_JOINING, s)) return { ...match("check", false, "conditional"), doubt: true };
  if (has(re(NOT), s) || has(TURNS_AWAY, s)) return null;
  if (has(OPEN_TO_ALL, s) || (has(AROUND_WORLD, s) && has(STUDENTS, s))) return match("open", false, "weak_signal");
  return null;
}

const uniq = <T>(items: T[]): T[] => [...new Set(items)];

/** The page's label from all of its eligibility sentences. */
export function classifyF1(units: { text: string; intro?: string }[], kind = "program"): F1Result {
  // In a list of who may apply, "U.S. citizens" limits nothing when the next item is international students.
  const welcoming = new Set(units.filter((u) => u.intro && has(re(INTL), fold(u.text)) && namesIntlAsWelcome(fold(u.text))).map((u) => u.intro));
  const matches = units.flatMap((u) => (u.intro && welcoming.has(u.intro) && has(CITIZEN_ITEM, fold(u.text)) ? [] : (classifyUnit(u.text, kind, u.intro) ?? [])));
  const pick = (verdict: Verdict, strong: boolean) =>
    matches.filter((m) => m.verdict === verdict && m.strong === strong).sort((a, b) => a.flags.length - b.flags.length)[0];
  const restricted = pick("restricted", true);
  const open = pick("open", true);
  const check = pick("check", true);
  const intlFunding = matches.find((m) => m.verdict === "open" && m.flags.includes("funding_limited"));
  const result = (label: F1Label, m: F1Match, strong: boolean, ...extra: F1Flag[]): F1Result => ({
    label,
    quote: m.quote,
    strong,
    flags: uniq([...m.flags, ...extra]),
    matches,
  });

  // A page that shuts international students out in one sentence and funds them in another contradicts itself.
  // The limit is the sentence to show: it is what a student could otherwise miss.
  if (restricted && (open || check || intlFunding)) return result("check_with_program", restricted, true, "conflicting_statements");
  const doubt = matches.find((m) => m.doubt);
  if (open && doubt) return result("check_with_program", doubt, false, "conflicting_statements");
  if (open && check) return result("check_with_program", check, true, "conflicting_statements");
  if (restricted) return result("restricted", restricted, true);
  if (open) return result("open", open, true);
  if (check) return result("check_with_program", check, true);

  // Only hints from here on. A hint is shown to the reviewer, never used as a firm "restricted".
  const weakCheck = pick("check", false);
  const weakOpen = matches.find((m) => m.verdict === "open" && !m.strong && !m.flags.includes("funding_limited"));
  const weakRestricted = pick("restricted", false);
  if (weakOpen && !weakRestricted && !weakCheck) return result("open", weakOpen, false);
  if (weakCheck && !weakRestricted) return result("check_with_program", weakCheck, false);
  return { label: "unclear", strong: false, flags: uniq(matches.flatMap((m) => m.flags)), matches };
}
