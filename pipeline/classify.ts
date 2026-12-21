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
const US_CITIZEN = String.raw`(?:(?<!\bnon[\s-]?)\b${US}[\s-]+(?:citizens?(?:hip)?|nationals?)\b|\b(?:citizens?|nationals?)\b(?:(?:\s*(?:,|\bor\b|\band\b|/))+\s*(?:an?\s+)?${STATUS_WORDS})*\s+of\s+the\s+${US})`;
const PEOPLE = String.raw`(?:students?|citizens?|nationals?|applicants?|undergraduates?|scholars?|participants?|candidates?|visitors?)`;
const FOREIGN = String.raw`\b(?:international|non[\s-]?${US}|foreign)`;
/** International students, however the page names them. */
const INTL = String.raw`(?:${FOREIGN}(?:\s+(?:and|or|as well as)\s+domestic)?(?:[\s-]+(?:college|university|undergraduate|degree|transfer|exchange|citizen))?\s+${PEOPLE}|\bnon-?citizens?\b|\b(?:students?|applicants?|those|individuals)\s+(?:on|with|in|holding)\s+(?:an?\s+|valid\s+)*(?:f-?1|student)\b(?:\s+(?:visas?|status))?|\bf-?1(?:\s*(?:,|/|&|\band\b|\bor\b)\s*[jm]-?1)?\s+(?:visa\s+)?(?:students?|holders?|visas?|status)\b)`;
const NOT = String.raw`(?:\bnot\b|n't\b|\bcannot\b|\bnever\b|\bno longer\b)`;

const re = (source: string) => new RegExp(source, "i");
const has = (r: RegExp, s: string) => r.test(s);

/** "...welcome to join the mailing list", "...considered out-of-state". */
const BESIDE_THE_PROGRAM = /^\s*(?:(?:to\s+)?(?:join|attend|visit|contact|email|call|use|request|read|see|ask)\b(?!\s+(?:this|the|our)\s+(?:[\w-]+\s+){0,3}(?:program|internship|fellowship|reu|cohort))|(?:as\s+)?(?:out-of-state|non-?residents?|separately|differently)\b)/i;
const FUNDING = /\b(?:scholarships?|financial aid|student aid|federal aid|fafsa|pell|loans?|grants?|tuition|funding|funded|funds|stipends?|fellowships?|waivers?|work[- ]study|in-state|resident rates?|reimburse\w*|support(?:ed)?\s+(?:by|with|from|through))\b/i;
/** Non-discrimination notices list citizenship beside race and religion; they say nothing about who may apply. */
const NOTICE = /\b(?:discriminat\w*|equal opportunity|affirmative action|race|religion|creed|disabilit\w+|veterans?|sexual orientation|harassment)\b/i;
/** What a sentence is about when it isn't about joining the program itself. */
const OTHER_BENEFIT = String.raw`\b(?:cpt|opt|curricular|optional practical|employment|jobs?|work authorization|on-campus work|visas?|i-20|ds-2019|housing|insurance|medicaid|in-state|resident tuition|social security|tax(?:es)?|passports?|clubs?|campus|dorm\w*|activities|events?|orientation|workshops?|seminars?|sports?)\b`;

const NOT_REQUIRED = [
  re(String.raw`\b(?:need not|needn't|(?:do|does|are|is)(?:\s+not|n't)\s+(?:need|have|required)\s+to)\b.{0,20}\bbe\b.{0,25}${US_CITIZEN}`),
  re(String.raw`\b(?:${US}\s+)?citizenship\s+(?:is|are)\s+not\s+(?:a\s+)?(?:required|requirement|necessary)`),
  re(String.raw`\b(?:does|do)(?:\s+not|n't)\s+(?:require|stipulate)\b.{0,30}\bcitizenship`),
  re(String.raw`\bno\s+(?:${US}\s+)?citizenship\s+(?:requirements?|restrictions?)\b`),
  re(String.raw`\bno\s+(?:requirement|need)\b.{0,40}?${US_CITIZEN}`),
  re(String.raw`\bcitizenship\s+(?:is|are)\s+not\s+(?:\w+\s+)?(?:required|necessary)`),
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
  re(String.raw`${US_CITIZEN}(?:.{0,70}?\b(?:residents?|nationals?|holders?|card))?\s*(?:\)|,)?\s+only\b(?!\s+(?:need|have|has|pay|require|must)\b)`),
  re(String.raw`\b(?:limited|restricted|open only|available only|exclusively)\s+(?:to|for)\b.{0,40}?${US_CITIZEN}`),
  re(String.raw`\b${US}\s+citizenship\b.{0,60}?\b(?:required|mandatory)\b`),
  re(String.raw`\b(?:must|needs? to|required to|ha(?:ve|s) to)\s+(?:\w+\s+)?(?:hold|have|possess|prove|provide proof of)\b.{0,20}?\b${US}\s+citizenship\b`),
  re(String.raw`\brequires?\b.{0,20}?\b${US}\s+citizenship\b`),
  re(String.raw`\brequires?\s+(?:that\s+)?.{0,50}?\b(?:be|are)\s+(?:an?\s+)?${US_CITIZEN}`),
  re(String.raw`\bcitizenship\b(?:\s+(?:status|requirements?))?\s*:?\s+${US_CITIZEN}`),
  re(String.raw`^(?:this|the|our)\s+(?:[\w-]+\s+){0,4}(?:program(?:me)?|internship|fellowship|scholarship|reu)\s+(?:is|serves)\s+(?:(?:intended|designed)\s+)?(?:for\s+)?${US_CITIZEN}(?:\s+and\s+(?:lawful\s+)?permanent residents?)?\s*[.]?$`),
];
/** "Domestic students only": a limit, but not one that says who counts as domestic. */
const DOMESTIC = String.raw`\b(?:domestic|american|${US})\s+(?:(?:undergraduate|college|university|high school)\s+)?${PEOPLE}`;
const DOMESTIC_ONLY = [re(String.raw`(?<!not\s)\b(?:only|limited to|restricted to|exclusively)\b.{0,30}?${DOMESTIC}`), re(String.raw`${DOMESTIC}\s+only\b`)];
/** A list item that is nothing but the status itself, such as "A citizen or national of the United States;". */
const CITIZEN_ITEM = re(String.raw`^(?:be\s+)?(?:an?\s+)?${US_CITIZEN}(?:(?:\s*(?:,|\bor\b|\band\b|/))+\s*(?:an?\s+)?(?:${US}\s+)?${STATUS_WORDS})*(?:\s+of\s+the\s+${US})?\s*[.;,]?(?:\s*(?:and|or))?$`);
/** The next item of such a list, when it is a US status too. */
const BARE_RESIDENT = re(String.raw`^(?:be\s+)?(?:an?\s+)?(?:${US}\s+)?(?:(?:legal|lawful)\s+)?(?:${STATUS_WORDS}|nationals?|green card holders?|refugees?|asylees?)\b`);
const LIST_OF_RULES = /\b(?:must|requir\w+|eligib\w+|applicants? (?:are|need|should)|qualif\w+|criteria)\b/i;
const CITIZEN_PAIR = re(String.raw`${US_CITIZEN}.{0,40}?(?:\bor\b|\band\b|,|/).{0,30}?\b(?:permanent residents?|${US}\s+nationals?|nationals?|green card|resident aliens?)\b`);
const PAIR_CUE = /\b(?:only|must be|limited to|restricted to|open to|available to|(?:need|needs|has|have|required) to be)\b|\bwho are\b.{0,120}\b(?:(?:are|is) eligible|(?:may|can) apply)\b/i;

// A firm label needs a sentence with nothing in it that could turn its meaning around.
/** Words that turn international students away, or may do. */
const TURNS_AWAY = /\b(?:no|neither|nor|none|few|exclud\w+|except|ineligible|elsewhere|other than|rarely|seldom|hardly|scarcely|barred|bars|prohibit\w*|forbid\w*|preclud\w*|prevent\w*|disallow\w*|denied|reject\w*|instead|discourag\w*|restricted from|(?:limited|small) number|reserved|waitlist\w*)\b|\b(?:only|if|must|unless|hold\w*|with|have|has|who are|once|obtain\w*|after|until|become)\b.{0,50}\b(?:green cards?|permanent residen\w+)\b/i;
const LIMITS = re(String.raw`${NOT}|\b(?:only|unless|without|if they|provided that|as long as)\b`);
/** The sentence is about applying or taking part, not about the campus or a form. */
const ABOUT_JOINING = /\b(?:appl(?:y|ies|ications?|icants?)|eligib\w+|enroll\w*|participa\w+|admi(?:t|ts|ssions?)|consider\w*|accept\w*|select\w*|chosen|program(?:me)?s?|internships?|fellowships?|open to)\b/i;
const OBLIGATION = /\b(?:must|required to|need to|have to|should)\b/i;
/** Sentences that name US citizens without limiting the program to them. */
const CITIZENS_ASIDE = [
  re(String.raw`${US_CITIZEN}.{0,60}?\b(?:are|is)\s+(?:not\s+(?:\w+\s+)?(?:eligible|able|permitted|allowed)|ineligible)\b`),
  re(String.raw`\b(?:whether|if)\s+(?:or\s+not\s+)?(?:you|they|he|she|applicants?|students?|the\s+(?:applicant|student))\s+(?:are|is)\s+(?:not\s+)?(?:currently\s+)?(?:an?\s+)?${US_CITIZEN}`),
  re(String.raw`\bnot\s+(?:only|just|solely|exclusively)\b.{0,40}?${US_CITIZEN}`),
];
/** "U.S. citizens or eligible to work in the US" includes some people on a visa. */
const OR_ALLOWED = /\bor\s+(?:(?:are|be|is|otherwise|currently|already|legally)\s+){0,2}(?:eligible|authori[sz]ed|permitted|allowed|able)\s+to\b|\bor\s+(?:be\s+)?(?:currently\s+)?(?:enrolled|studying|attending|registered)\b|\bor\b.{0,40}?\b(?:visas?|(?:work|employment) (?:authori[sz]ation|permit)|j-?1)\b/i;
/** An FAQ's question, or how things used to be. */
const NOT_A_RULE = /\?["')]*\s*$|\b(?:used to|previously|formerly|in the past|in past years|in previous years)\b/i;
/** How things were, or will be: neither says who may apply now. */
const OTHER_TIME = /\b(?:was|were|had been)\b|\b(?:beginning|starting|effective|from|as of|after)\s+(?:in\s+|with\s+)?(?:\w+\s+){0,2}20\d\d\b|\bin (?:the |a )?future\b|\b(?:hope|plan(?:s|ning)?) to\b/i;
/** A limit with one of these in it may not be a limit, or not on joining: "to vote", "unless", "no". */
const UNSURE_LIMIT = re(String.raw`${NOT}|\b(?:no|nor|neither|unless|except|if|in order to (?!apply|participate|qualify\b|enroll|be (?:eligible|considered))|myth|misconception|others|track|reserved|(?:some|several|one|two|three|four|five|six|ten|\d+)\s+(?:positions?|slots?|spots?|places|sites?|placements?|projects?|labs?))\b|(?<!\b(?:needs?|required|have|has)\s)\bto be\s+(?!eligible|considered|admitted|accepted|selected|enrolled)|\bto apply for an?\s+(?:passport|visa|loan|job)\b|^only\b(?!.*\b(?:appl\w+|eligib\w+|participat\w+|enroll\w*|admitted|accepted|considered|selected|program\w*|internships?|fellowships?|scholarships?|awards?)\b)|\b(?:to|for)\s+(?:receive|qualify for|obtain|get|work|vote|access|use|claim|hold|request|complete|file|fill|live|drive|serve)\b`);
/** "Need not apply", "do not currently enroll": a refusal in words the patterns above don't know. */
const REFUSES = re(String.raw`(?:${NOT}|\bunable\b).{0,25}?\b(?:accept\w*|consider\w*|eligible|admit\w*|appl(?:y|ying)|participat\w+|enroll\w*|host\w*)\b`);
/** An F-1 student may work only with CPT or OPT, so this one is always a question for the program. */
const WORK_AUTHORIZED = re(String.raw`\b(?:authori[sz]ed|authori[sz]ation|eligible|permitted)\s+to\s+work\s+in\s+the\s+${US}`);
/** "Students who have not completed one year", "at foreign universities": some international students, not all. */
const SOME_OF_THEM = /\b(?:who|whose|that|with|without|below|under|outside|inside|from|at|enrolled|studying|attending|not|high school|graduate|first-year)\b/i;
const NEGATED_LIST = re(String.raw`${NOT}|\b(?:ineligible|exclud\w+|except)\b`);
const INTL_EXCLUDED = [
  re(String.raw`${INTL}.{0,30}?\b(?:(?:are|is)\s+(?:currently\s+|unfortunately\s+|generally\s+)?(?:not\s+(?:currently\s+)?(?:eligible|able|permitted|allowed|accepted|considered)|ineligible)|aren't\s+eligible|(?:(?:will|are|is)\s+(?:not|no longer)|won't|aren't|isn't)\s+(?:currently\s+)?(?:be(?:ing)?\s+)?(?:accepted|considered|admitted|eligible|hosted)|(?:cannot|can\s?not|can't|may\s+not)\s+(?:be\s+(?:considered|accepted|hosted|supported|appointed)|apply|participate|enroll))\b`),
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

const RESIDENCY = /\bgreen cards?\b|\bpermanent residen\w+|\bresident aliens?\b/i;

// A firm "restricted" needs the same care: the people named are the applicants, and the list of who may apply ends with US statuses.
const STATUS_ITEM = String.raw`(?:(?:be|is|are|have|hold|either)\s+)*(?:an?\s+|the\s+)?(?:${US_CITIZEN}|(?:${US}[\s-]+)?(?:(?:legal|lawful)\s+)?permanent\s+residen(?:ts?|cy)(?:\s+(?:aliens?|status|cards?(?:\s+holders?)?))?|(?:${US}[\s-]+)?(?:citizens?(?:hip)?|nationals?)|green[\s-]card(?:\s+holders?)?|(?:legal\s+|permanent\s+)?resident\s+aliens?|(?:political\s+)?(?:refugees?|asylees?|asylum|daca)(?:\s+(?:status|recipients?|holders?))?|(?:its|${US})\s+(?:possessions?|territor(?:y|ies)))(?:\s+of\s+the\s+${US})?(?:\s*\([^()]*\))?`;
const STATUS_LIST = re(String.raw`${US_CITIZEN}(?:\s+of\s+the\s+${US})?(?:\s*\([^()]*\))?(?:(?:\s*(?:,|/|&|\bor\b|\band\b))+\s*${STATUS_ITEM})*`);
/** "...or full-time students", "...and everyone else", "...of other countries": the list goes on to people the rules don't know. */
const LIST_GOES_ON = /^\s*(?:(?:,\s*)?(?:or|and\/or)\b(?!\s+(?:older|above|higher|more|equivalent)\b)|\/|,\s*others?\b|of\s+(?!the\s+u)|(?:,\s*(?:and\s+)?|and\s+|as well as\s+)(?:all|any|other|others|everyone|anyone|those|people|persons|students?|international|foreign|nationals)\b)/i;
/** "The faculty mentor must be", "At least one team member must be": not a rule for every applicant. */
const NOT_APPLICANTS = /\b(?:mentors?|advis[eo]rs?|faculty|investigators?|pis?|hosts?|sponsors?|parents?|guardians?|references?|referees?|recommenders?|nominators?|supervisors?|staff|leaders?|members?|co-?signers?|teachers?|spouses?|at least|most|half|majority|some|many|percent|\d+%)\b/i;
/** "...to enter Cuba", "...only: attach a passport", "whether they are": about a form or something else, not about applying. */
const NOT_ON_JOINING = /\bother than\b|\bwhether\b|\bindicate\b|\bstate if\b|\bsocial security\b|\bw-?9\b|\bfafsa\b|\bonly\)?\s*:\s*\S|^\(.*\)\s+\w/i;
function limitIsPlain(s: string): boolean {
  const list = STATUS_LIST.exec(s);
  if (!list) return true;
  const before = s.slice(0, list.index);
  const after = s.slice(list.index + list[0].length);
  const elsewhere = /^\s*to\s+(?!apply|participate|qualify|enroll|join|be (?:eligible|considered|admitted|accepted|selected))/i;
  return !LIST_GOES_ON.test(after) && !elsewhere.test(after) && !NOT_APPLICANTS.test(before) && !NOT_ON_JOINING.test(s);
}

// A firm "open" is a whole sentence of one of these plain shapes and nothing more: present tense, about this program, no
// second clause. Listing what may turn a sentence around never ends; listing the ways to say yes does.
const LINK = String.raw`\s*(?:,\s*(?:and|or)?|and|or|&|/)\s+`;
const OTHERS = String.raw`(?:(?:(?:all|domestic|undergraduate|current|qualified|${US})\s+)*(?:students?|applicants?|undergraduates?|citizens?|nationals?|(?:lawful\s+)?permanent residents?|daca recipients?)|undocumented students?|domestic|${US})`;
/** "...on F-1 visas", "...studying at a U.S. college": exactly the students this site is for. */
const HERE = String.raw`(?:\s+(?:on|with|in|holding)\s+(?:an?\s+|valid\s+)*f-?1\s*(?:visas?|status)?)?(?:\s+(?:who are\s+)?(?:currently\s+)?(?:studying|enrolled)(?:\s+full[- ]time)?\s+(?:at|in)\s+(?:an?\s+|accredited\s+)*${US}\s+(?:colleges?|universit(?:y|ies)|institutions?|schools?)(?:\s+(?:or|and)\s+(?:colleges?|universit(?:y|ies)))?)?`;
const INTL_WHO = String.raw`(?:(?:both|all|qualified|eligible|current)\s+)*(?:${OTHERS}${LINK}(?:both\s+)?){0,4}${INTL}(?:${LINK}${OTHERS}){0,3}${HERE}`;
const ANYONE = String.raw`(?:(?:all|any|qualified|eligible|interested|undergraduate|college)\s+)*(?:students?|applicants?|undergraduates?|individuals|candidates|scholars)`;
const THIS_PROGRAM = String.raw`(?:this|the|our)\s+(?:(?:summer|research|undergraduate|internship|exchange|fellowship|scholarship|transfer|visiting|student|reu|paid|funded|annual|20\d\d)\s+){0,4}(?:program(?:me)?|internship|fellowship|scholarship|award|reu|session|course|competition|opportunity)`;
const TO_JOIN = String.raw`to\s+(?:apply|participate|enroll|join|take part|be considered)`;
const TO_THIS = String.raw`(?:\s+(?:to|for|in)\s+${THIS_PROGRAM})?`;
const MAY_JOIN = String.raw`(?:(?:are|is)\s+(?:also\s+|fully\s+|equally\s+|always\s+)?(?:(?:eligible|accepted|considered)(?:\s+${TO_JOIN})?|(?:welcomed?|encouraged|invited|able|allowed|permitted)\s+${TO_JOIN})|(?:may|can)\s+(?:also\s+)?(?:apply|participate|enroll|join|be considered))${TO_THIS}`;
const NATION = String.raw`(?:their\s+)?(?:citizenship|nationality|(?:immigration|visa) status|country of (?:origin|citizenship))`;
const WHATEVER_NATION = String.raw`,?\s+(?:regardless|irrespective)\s+of\s+${NATION}(?:\s+status)?(?:\s*(?:,|or|and)+\s*(?:${NATION}|residency|national origin))*`;
const NOT_CITIZENS = String.raw`(?:an?\s+)?${US_CITIZEN}(?:(?:\s*(?:,|\bor\b|\band\b))+\s*(?:an?\s+)?(?:${US}\s+)?${STATUS_WORDS})*`;
const ANY_COUNTRY = String.raw`${ANYONE}\s+(?:of|from)\s+(?:any|all)\s+(?:nationalit(?:y|ies)|countr(?:y|ies))`;
/** What may follow "international students are not eligible" for it to be about this program, whole and now. */
const FROM_THIS = re(String.raw`^(?:\s+${TO_JOIN})?(?:\s+(?:to|for|in|at|by)\s+(?:${THIS_PROGRAM}|(?:this|these|our|any(?:\s+of\s+(?:our|these))?)\s+(?:[\w-]+\s+){0,2}(?:program(?:me)?s?|internships?|opportunit(?:y|ies)|positions?|sites?|laborator(?:y|ies)|reus?)))?\s*,?\s*(?:(?:at this time|currently|this year|(?:for|in)\s+20\d\d|(?:because|due to|under|as|per)\b[^;]*))?\s*[.!;,)]*\s*$`);
const PLAIN_OPEN = [
  String.raw`${INTL_WHO}\s+${MAY_JOIN}`,
  String.raw`(?:${THIS_PROGRAM}\s+is\s+(?:also\s+)?)?open\s+to\s+${INTL_WHO}`,
  String.raw`(?:we|${THIS_PROGRAM})\s+(?:also\s+)?(?:accepts?|welcomes?|encourages?|considers?)\s+(?:applications?\s+from\s+)?${INTL_WHO}(?:\s+${TO_JOIN})?${TO_THIS}`,
  String.raw`${ANYONE}\s+${MAY_JOIN}${WHATEVER_NATION}`,
  String.raw`(?:${THIS_PROGRAM}\s+is\s+)?open\s+to\s+${ANYONE}${WHATEVER_NATION}`,
  String.raw`${ANY_COUNTRY}\s+${MAY_JOIN}`,
  String.raw`(?:${THIS_PROGRAM}\s+is\s+)?open\s+to\s+${ANY_COUNTRY}`,
  String.raw`(?:we|${THIS_PROGRAM})\s+(?:accepts?|welcomes?)\s+(?:applications?\s+from\s+)?${ANY_COUNTRY}`,
  String.raw`(?:${US}\s+)?citizenship\s+is\s+not\s+(?:a\s+)?(?:required|requirement|necessary)(?:\s+${TO_JOIN})?${TO_THIS}`,
  String.raw`there\s+(?:is|are)\s+no\s+(?:${US}\s+)?citizenship\s+(?:requirements?|restrictions?)(?:\s+${TO_JOIN})?${TO_THIS}`,
  String.raw`(?:you|applicants|students|participants|interns)\s+(?:do(?:\s+not|n't)\s+(?:need|have)\s+to|need\s+not|needn't)\s+be\s+${NOT_CITIZENS}(?:\s+${TO_JOIN})?${TO_THIS}`,
  String.raw`${THIS_PROGRAM}\s+does(?:\s+not|n't)\s+require\s+(?:${US}\s+)?citizenship`,
].map((shape) => re(String.raw`^(?:yes\s*[,.!:-]\s*)?${shape}\s*[.!]?$`));
/** Scholars and visitors on their own are academics, not students. */
const ACADEMICS = /\b(?:scholars?|visitors?)\b(?!.*\b(?:students?|applicants?|undergraduates?)\b)(?<!\b(?:students?|applicants?|undergraduates?)\b.*)/i;
/** Eligible for the money isn't the same as eligible for the program. */
const AWARD = /\b(?:scholarships?|awards?)\b/i;
const isPlainOpen = (s: string, kind: string) => PLAIN_OPEN.some((r) => r.test(s.trim())) && !ACADEMICS.test(s) && (kind === "scholarship" || !AWARD.test(s));

/** Straight quotes and plain hyphens for matching only; the quote keeps the page's own characters. */
const fold = (s: string) => s.replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2010-\u2015]/g, "-").replace(/\s+/g, " ");

/** The words between "international students" and "are not eligible", without a visa named in passing. */
const betweenIntlAndVerb = (matched: string) =>
  (re(String.raw`${INTL}(.*?)\b(?:are|is|will|cannot|can|may|aren't|isn't|won't|can't)\b`).exec(matched)?.[1] ?? "").replace(/\([^)]*\)|\b(?:on|with|in)\s+(?:an?\s+|valid\s+)*[fjm]-?1\b[^,]*/gi, " ");

/** International students named without being turned away, in a sentence that also names US citizens. */
function namesIntlAsWelcome(s: string): boolean {
  const m = re(INTL).exec(s) ?? /\b(?:f-?1|j-?1|valid (?:student )?visa|international)\b/i.exec(s);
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
  const doubt = (): F1Match => ({ ...match("check", false, "conditional"), flags: ["conditional"], doubt: true });
  const hint = () => match("open", false, "weak_signal");

  if (has(NOTICE, s) || has(NOT_A_RULE, s)) return null;
  if (isPlainOpen(s, kind)) return match("open", true);
  if (NOT_REQUIRED.some((r) => has(r, s))) return has(TURNS_AWAY, s) || has(RESIDENCY, s) ? doubt() : hint();
  if (CHECK.some((r) => has(r, s))) return match("check", true);
  if (has(DEPENDS, s) && has(DEPENDS_ON, s) && has(ELIGIBILITY_WORDS, s)) return match("check", true);

  const excluded = INTL_EXCLUDED.map((r) => r.exec(s)).find((m) => m !== null);
  if (excluded) {
    if (aboutMoney) return match("check", false, "funding_limited");
    if (/\bunless\b|\bonly if\b/i.test(s)) return match("check", true);
    // "International students may not apply for on-campus jobs" is about the job, not the program.
    const rest = s.slice(excluded.index + excluded[0].length, excluded.index + excluded[0].length + 60);
    if (has(re(String.raw`^.{0,12}\bfor\b.{0,40}${OTHER_BENEFIT}`), rest)) return null;
    return FROM_THIS.test(s.slice(excluded.index + excluded[0].length)) && !SOME_OF_THEM.test(betweenIntlAndVerb(excluded[0])) ? match("restricted", true) : doubt();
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
    if (only) return aboutMoney ? match("check", false, "funding_limited") : has(UNSURE_LIMIT, s) || !limitIsPlain(s) ? doubt() : match("restricted", true);
    if (!mixed) {
      if (aboutMoney) return match("check", false, "funding_limited");
      if (has(PAIR_CUE, s) && (has(UNSURE_LIMIT, s) || !limitIsPlain(s))) return doubt();
      return match("restricted", has(PAIR_CUE, s), ...(has(PAIR_CUE, s) ? [] : (["weak_signal"] as const)));
    }
  }

  if (DOMESTIC_ONLY.some((r) => has(r, s)) && !namesIntlAsWelcome(s)) return doubt();

  if (has(WORK_AUTHORIZED, s) && !has(re(INTL), s)) return match("check", false, ...(flags.length ? [] : (["conditional"] as const)));
  if (has(NO_SPONSOR, s)) return match("check", false, "visa_sponsorship");

  if (has(REGARDLESS, s) || has(ANY_NATIONALITY, s)) {
    const says = !has(re(NOT), s) && !has(TURNS_AWAY, s) && !has(LIMITS, s) && !has(OBLIGATION, s) && !has(OTHER_TIME, s) && has(ABOUT_JOINING, s);
    return says ? hint() : null;
  }
  for (const r of [INTL_MAY, OPEN_TO_INTL, WELCOMES_INTL]) {
    const m = r.exec(s);
    if (!m) continue;
    const tail = s.slice(m.index + m[0].length, m.index + m[0].length + 60);
    if (has(re(NOT), s.slice(Math.max(0, m.index - 20), m.index + m[0].length))) continue;
    if (BESIDE_THE_PROGRAM.test(tail)) continue;
    if (has(re(String.raw`^.{0,12}\b(?:for|to (?:receive|obtain|seek|request)|in)\b.{0,40}${OTHER_BENEFIT}`), tail)) continue;
    // Eligible for the money isn't the same as eligible for the program.
    if (aboutMoney && has(FUNDING, m[0] + tail)) return match("open", false, "funding_limited");
    if (has(TURNS_AWAY, s)) return doubt();
    if (has(OTHER_TIME, s)) return null;
    if (has(LIMITS, s)) return match("check", false, "conditional");
    return hint();
  }
  const named = re(INTL).exec(s);
  if (named && ((has(TURNS_AWAY, s) && has(ABOUT_JOINING, s)) || has(REFUSES, s))) return doubt();
  if (has(re(NOT), s) || has(TURNS_AWAY, s) || has(OTHER_TIME, s)) return null;
  if (has(OPEN_TO_ALL, s) || (has(AROUND_WORLD, s) && has(STUDENTS, s))) return match("open", false, "weak_signal");
  return null;
}

const uniq = <T>(items: T[]): T[] => [...new Set(items)];

/** Words about who a person is: the sentence may decide who can apply. */
const NAMES_STATUS = re(String.raw`citizen|\bnationals?\b|nationalit|\bpermanent residen|\bgreen card|\bresident aliens?\b|\bresidency\b|\bpassports?\b|${INTL}|\binternational\b|\bforeign\b|\boverseas\b|\bvisas?\b|\b[fj]-?1\b|\bimmigration status\b|\bdomestic\b|\bamericans?\b|\b${US}\s+persons?\b|\boutside\s+(?:of\s+)?the\s+${US}|\bsponsorship\b|\bsecurity clearance\b|\bfederal (?:financial |student )?aid\b|\bpell\b|\b(?:from|residents? of) the ${US}|\bwork authori[sz]ation\b|\bauthori[sz]ed to work\b`);
/** Words that may set a limit. */
const MAY_LIMIT = re(String.raw`${NOT}|\b(?:no|nor|neither|must|only|solely|exclusively|required?|requires?|requirements?|needs?|needed|ha(?:s|ve) to|closed|limit\w*|restrict\w*|reserved|ineligible|exclud\w+|except|unless|until|without|prohibit\w*|barred|turned away|priority|preference|instead)\b|^\s*(?:eligib\w+|(?:${US}\s+)?citizenship|open to|who (?:can|may) apply)\b[^:]{0,30}:`);
/** Paperwork asked of students who may apply: test scores, transcripts, insurance, a form. */
const PAPERWORK = /\b(?:submit|provide|send|upload|include|complete|contact|pay|purchase|take|bring|show|have|demonstrate|meet)\b.{0,60}\b(?:toefl|ielts|duolingo|english|transcripts?|test scores?|(?:health )?insurance|credentials?|translat\w+|international (?:student )?(?:office|services|center)|dso|adviser|advisor|fees?)\b/i;
/** A line with no verb that names a status: "U.S. citizen or permanent resident". */
const BARE_STATUS = re(String.raw`^(?:an?\s+)?${US_CITIZEN}(?:(?:\s*(?:,|\bor\b|\band\b|/))+\s*(?:an?\s+)?(?:${US}\s+)?${STATUS_WORDS})*\s*[.;,]?$`);
/** A heading that opens a list of other things, or of what a program is not. */
const LIST_OF_OTHERS = re(String.raw`${NOT}|\b(?:ineligible|exclud\w+|except|other|related|similar)\b`);
const ONE_OF = /\b(?:one|any|either)\s+of\b|\beither\b/i;

/** "Foreign students are eligible only if they are enrolled at a U.S. college": this site's readers are, so it takes nothing back. */
const IF_ENROLLED_HERE = re(String.raw`${INTL}\s+${MAY_JOIN}\s+(?:only\s+)?(?:if|when|as long as|provided)\s+(?:that\s+)?they\s+(?:are|attend)\s+(?:currently\s+)?(?:(?:enrolled|studying)(?:\s+full[- ]time)?\s+(?:at|in)\s+)?an?\s+(?:accredited\s+)?${US}\s+(?:college|university|institution|school)(?!.*\b(?:green cards?|permanent residen\w+|citizens?(?:hip)?|not)\b)`);

/** A sentence about citizenship, visas or international students that the rules could not settle, and that may set a limit. */
function unsettled(text: string, match: F1Match | null): boolean {
  if (has(IF_ENROLLED_HERE, fold(text))) return false;
  if (match) return match.verdict === "restricted" || match.doubt === true || (match.verdict === "check" && !match.flags.includes("funding_limited") && !match.flags.includes("visa_sponsorship"));
  const s = fold(text);
  if (has(NOTICE, s) || has(NOT_A_RULE, s) || CITIZENS_ASIDE.some((r) => has(r, s)) || !has(NAMES_STATUS, s)) return false;
  if (has(BARE_STATUS, s) || (has(RESIDENCY, s) && !has(re(INTL), s))) return true;
  return has(MAY_LIMIT, s) && !(has(PAPERWORK, s) && !has(re(`${NOT}|\\bonly\\b`), s));
}

export interface F1Unit {
  text: string;
  intro?: string;
  /** For a short "Yes" or "No": the question or label it answers. */
  answers?: string;
}

/** The page's label from all of its eligibility sentences. */
export function classifyF1(units: F1Unit[], kind = "program"): F1Result {
  // In a list of who may apply, "U.S. citizens" limits nothing when the next item is international students.
  const welcoming = new Set(units.filter((u) => u.intro && has(re(INTL), fold(u.text)) && namesIntlAsWelcome(fold(u.text))).map((u) => u.intro));
  // "Open to international students" with "No" beside it says the opposite of its own words.
  const denied = new Set(units.filter((u) => u.answers && /^no\b/i.test(u.text)).map((u) => u.answers!));
  const seen = units.map((u, i) => {
    if ((u.intro && welcoming.has(u.intro) && has(CITIZEN_ITEM, fold(u.text))) || denied.has(u.text)) return { u, match: null, skip: true };
    const match = classifyUnit(u.text, kind, u.intro);
    if (match?.verdict === "open" && u.intro && has(LIST_OF_OTHERS, fold(u.intro))) return { u, match: null, skip: true };
    if (match?.verdict === "restricted" && match.strong && u.intro && has(CITIZEN_ITEM, fold(u.text))) {
      const another = units.slice(i + 1).some((v) => v.intro === u.intro && has(BARE_RESIDENT, fold(v.text)));
      const goesOn = /\bor\s*$/i.test(fold(u.text)) && !another;
      if (has(ONE_OF, u.intro) || goesOn || (kind !== "scholarship" && has(FUNDING, u.intro))) return { u, match: { ...match, verdict: "check" as const, strong: false, flags: ["conditional" as const], doubt: true }, skip: false };
    }
    return { u, match, skip: false };
  });
  const matches = seen.flatMap((x) => x.match ?? []);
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
  const weakOpen = matches.find((m) => m.verdict === "open" && !m.strong && !m.flags.includes("funding_limited"));
  // An "open" stands only when nothing else on the page about citizenship or visas may take it back.
  const limit = seen.find((x) => !x.skip && x.match !== check && unsettled(x.u.text, x.match));
  if ((open || weakOpen) && denied.size > 0) return { label: "unclear", strong: false, flags: ["conflicting_statements"], matches };
  if (open && limit) return result("check_with_program", limit.match ?? { verdict: "check", strong: false, quote: limit.u.text, flags: [] }, false, "conflicting_statements");
  if (open && check) return result("check_with_program", check, true, "conflicting_statements");
  if (restricted) return result("restricted", restricted, true);
  if (open) return result("open", open, true);
  if (check) return result("check_with_program", check, true);

  // Only hints from here on. A hint is shown to the reviewer, never used as a firm "restricted".
  const weakCheck = pick("check", false);
  const weakRestricted = pick("restricted", false);
  if (weakOpen && limit && !weakRestricted && !weakCheck) return result("check_with_program", { verdict: "check", strong: false, quote: limit.u.text, flags: [] }, false, "conflicting_statements", "conditional");
  if (weakOpen && !weakRestricted && !weakCheck) return result("open", weakOpen, false);
  if (weakCheck && !weakRestricted) return result("check_with_program", weakCheck, false);
  return { label: "unclear", strong: false, flags: uniq(matches.flatMap((m) => m.flags)), matches };
}
