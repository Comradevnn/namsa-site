// What the campus finder looks for, and how it tells which link leads there. Pure: no network, no files. Words from web
// pages are only ever compared.
import { isPdf, isTrap, type FoundLink } from "./frontier";
import type { Office } from "./campus-list";

export const TOPICS = ["emergency", "aid", "study-money", "cpt", "opt", "travel", "extension", "insurance", "a-level", "group", "halal", "prayer", "winter", "tax", "food"] as const;
export type Topic = (typeof TOPICS)[number];
/** What a page is opened for. `way`: a list of offices, groups or centres that leads to the others. */
export type Turn = Topic | "way";

interface Rule {
  label: string;
  /** Names the topic, in a link, an address or a title. */
  names: RegExp;
  /** The very thing, not only its neighbourhood. */
  exact?: RegExp;
  /** Only hints at it. */
  hints: RegExp;
  /** Where a hint is worth more. */
  offices: Office[];
  /** Names it inside a sentence, where the words of `names` may be too wide. */
  says: RegExp;
  /** Not this topic, whatever else is said. */
  not?: RegExp;
}

const words = (s: string) => new RegExp(`\\b(?:${s})\\b`, "i");
const MONEY = "grants?|funds?|funding|awards?|scholarships?|fellowships?|stipends?";

// Addresses, titles and link texts are tried with every dash and slash turned into a space: "F-1" is "f 1".
export const RULES: Record<Turn, Rule> = {
  emergency: {
    label: "Emergency money",
    names: words(`(?:emergency|crisis|hardship)(?: \\w+){0,3} (?:${MONEY}|loans?|aid|assistance|support|relief|money)|(?:financial|economic) (?:hardship|crisis|emergenc(?:y|ies))|short term loans?|emergency loans?|student assistance fund|(?:visa|relief|assistance) funds?|basic needs(?: \\w+){0,2} (?:${MONEY}|support)`),
    exact: words("emergency (?:\\w+ ){0,2}(?:funds?|funding|loans?|grants?|aid|assistance|support)|hardship|short term loans?"),
    hints: words("emergenc(?:y|ies)|hardship|crisis|loans?|basic needs|unexpected (?:costs?|expenses?)|financial (?:support|concerns?|assistance)"),
    offices: ["international", "aid", "students", "graduate"],
    says: words("emergenc(?:y|ies)|hardship|crisis|short[- ]term loans?|unexpected|unforeseen|repa(?:id|y|yment)|assistance fund"),
    not: words("emergency (?:contacts?|management|preparedness|procedures?|alerts?|medicine|notifications?|numbers?)|crisis (?:line|counseling|hotline)"),
  },
  aid: {
    label: "Tuition help and scholarships",
    names: words(`(?:international|foreign|undocumented)(?: \\w+){0,3} (?:${MONEY}|financial aid|aid)|(?:${MONEY}|financial aid|aid|financing)(?: \\w+){0,3} international|tuition (?:${MONEY}|assistance|remission|waivers?|help)|(?:current|continuing|enrolled) (?:\\w+ )?(?:undergraduate )?students? scholarships?|scholarships? (?:for )?(?:current|continuing)`),
    exact: words(`international (?:\\w+ ){0,2}(?:${MONEY}|aid|financial aid)|(?:${MONEY}|aid)(?: \\w+){0,2} international|tuition (?:grants?|scholarships?|awards?|help)`),
    hints: words(`${MONEY}|financial (?:aid|support|assistance|resources)|paying for|merit|cost of attendance`),
    offices: ["international", "aid"],
    says: words(`${MONEY}|financial aid|tuition|need[- ](?:based|aware|blind)|merit|css profile`),
  },
  "study-money": {
    label: "Travel, research, summer and language money",
    names: words(`(?:travel|conference|research|summer|language|dissertation|thesis|fieldwork|internship|abroad|global|area studies)(?: \\w+){0,2} (?:${MONEY})|(?:${MONEY})(?: \\w+){0,2} (?:travel|conferences?|research|summer|language|internships?|abroad)|southeast asian?(?: studies| program| center)?|south ?east asia|(?:asian?|area) (?:studies|center|centre|institute)|(?:center|centre|institute) (?:for|of) (?:\\w+ )?asian?|fellowships?|undergraduate research(?: \\w+){0,2} (?:program|opportunities)|malaysian? (?:studies|${MONEY})|(?:student) (?:grants?|funding)|global internships?`),
    exact: words("south ?east asian?|malaysian?|travel (?:grants?|awards?|funds?|funding)|conference (?:grants?|awards?|funds?|funding|travel)|summer (?:scholarships?|grants?|awards?|funding)|research (?:grants?|awards?|funding)"),
    hints: words(`${MONEY}|asian?|international (?:studies|institute|programs)|undergraduate research|research opportunities|internships? abroad|summer`),
    offices: ["graduate", "international"],
    says: words(`travel|conferences?|research|fieldwork|language|summer|southeast asian?|malaysian?|${MONEY}|stipends?`),
    not: words("faculty (?:grants?|funding|research)|sponsored (?:programs|research)|postdoc\\w*|(?:grant|fund) (?:administration|accounting|management)"),
  },
  cpt: {
    label: "CPT",
    names: words("cpt|curricular practical training"),
    hints: words("practical training|off campus (?:work|employment)|employment|internships?|immigration (?:updates?|news)|work(?:ing)?"),
    offices: ["international"],
    says: words("cpt|curricular practical training"),
  },
  opt: {
    label: "OPT and STEM OPT",
    names: words("opt(?! (?:out|in|outs)\\b)|optional practical training|stem (?:opt|extensions?)|post completion"),
    hints: words("practical training|off campus (?:work|employment)|employment|after graduation|graduat(?:es|ing)|work(?:ing)?|fees?"),
    offices: ["international"],
    says: words("opt(?![ -](?:out|in)\\b)|optional practical training|stem|ead|i-?765|e-verify"),
    not: words("opt (?:out|in)"),
  },
  travel: {
    label: "Travel signature and visa",
    names: words("travel (?:signatures?|endorsements?|documents?|abroad|information|outside)|(?:travel|travell?ing)(?! (?:grants?|awards?|funds?|funding|registry|reimbursements?|expenses?|services|fellowships?))|re ?ent(?:ry|er|ering)|visa renewals?|renew(?:ing)? (?:your |a |an )?(?:f 1 )?visa"),
    exact: words("travel (?:signatures?|endorsements?)|travel(?:l?ing)?|re ?ent(?:ry|er|ering)"),
    hints: words("visas?|i 20|signatures?"),
    offices: ["international"],
    says: words("travel(?:l?ing)?|signatures?|re-?ent(?:ry|er)|visas?"),
    not: words("travel (?:grants?|awards?|funds?|funding|registry|reimbursements?|expenses?|services|agency)|study abroad"),
  },
  extension: {
    label: "Extending the I-20 or the programme",
    names: words("(?:i 20|ds 2019|program(?:me)?|stay|status)(?: \\w+){0,3} extensions?|extensions? (?:of|for|to) (?:\\w+ ){0,3}(?:i 20|stay|program(?:me)?|status|ds 2019)|extend(?:ing)? (?:\\w+ ){0,3}(?:i 20|program(?:me)?|stay|status|ds 2019)|extensions?"),
    exact: words("(?:i 20|program(?:me)?|stay) extensions?|extensions? of (?:\\w+ )?(?:i 20|stay|program)|extend(?:ing)? (?:\\w+ ){0,3}(?:i 20|program|stay|studies|study)"),
    hints: words("i 20|maintain(?:ing)? (?:your |f 1 )?status|current students|f 1 students?|immigration forms|forms"),
    offices: ["international"],
    says: words("extensions?|extend(?:ed|ing)?|program end date|expir(?:e|es|ation)"),
    not: words("stem|opt|cooperative extension|extension office|deadline extensions?|extension (?:service|school|education)"),
  },
  insurance: {
    label: "Health insurance",
    names: words("health insurance|insurance(?: \\w+){0,2} (?:waivers?|requirements?|plans?|compliance|deadlines?|costs?)|student health (?:benefits|insurance|plans?)|(?:ship|waive|waivers?|opt out)(?: \\w+){0,3} insurance|insurance|health plan"),
    exact: words("(?:international|student)(?: \\w+){0,2} insurance|insurance(?: \\w+){0,2} waivers?|waiv(?:e|er|ing)"),
    hints: words("waiv(?:e|ers?|ing)|coverage|premiums?|deadlines|health (?:fees?|costs?)"),
    offices: ["health", "international"],
    says: words("insurance|waiv(?:e|er|ers|ing|ed)|coverage|deductible|premium|health (?:plan|fee)"),
    not: words("(?:car|auto|renters?|property|life|travel|dental|vision|employee|liability) insurance|benefits enrollment"),
  },
  "a-level": {
    label: "A-Level, STPM and credit from Malaysia",
    names: words("a levels?|as (?:and a )?levels?|a and as|advanced levels?|gce|stpm|uec|credit (?:(?:by|for|through) )?exam\\w*|exam(?:ination)? credits?|(?:placement|standing)(?: \\w+){0,2} credits?|credits?(?: \\w+){0,2} (?:placement|exam\\w*)|advanced (?:placement|standing)|international (?:exam\\w*|credentials|baccalaureate)|prior learning|pre ?college credits?|college credits?|(?:incoming|test) credits?|american degree|cambridge"),
    exact: words("a levels?|as (?:and a )?levels?|a and as|advanced levels?|gce|stpm|credit (?:by|for|through) exam\\w*|exam(?:ination)? credits?|test credits?|pre ?college credits?|advanced (?:placement|standing)(?: \\w+){0,2} (?:credits?|standing)|(?:placement|credit)(?: and)? (?:placement|credit)"),
    hints: words("credits?|placement|exam\\w*|transfer(?: \\w+)? credits?|catalog|bulletin|(?:first year|freshman|international|undergraduate) (?:\\w+ )?(?:applicants?|admissions?|students?|requirements)|admission requirements|transcripts?"),
    offices: ["admissions", "registrar"],
    says: words("a[- ]levels?|as[- ]levels?|\\(AS\\)|advanced(?: subsidiary)? levels?|gce|stpm|uec|cambridge|american degree|credits? (?:by|for) exam\\w*"),
    not: words("final exam\\w*|exam (?:schedule|week)|credit (?:cards?|hours? (?:definition|policy)|union)"),
  },
  group: {
    label: "Malaysian or Southeast Asian students' group",
    names: words("malaysian?s?(?! (?:studies|scholarship))|southeast asian? (?:students?|american)|(?:student|campus) (?:organi[sz]ations?|orgs?|clubs?|groups?|involvement)|(?:registered|find|join|list of|all) (?:\\w+ )?(?:organi[sz]ations?|clubs?)|(?:cultural|international|asian) (?:student )?(?:organi[sz]ations?|clubs?|groups?|associations?)"),
    exact: words("malaysian?s?|southeast asian? students?"),
    hints: words("clubs?|organi[sz]ations?|get involved|student (?:life|activities|engagement)|involvement|cultural|constitutions?"),
    offices: ["students"],
    says: words("malaysian?s?|southeast asian student\\w*"),
  },
  halal: {
    label: "Halal food",
    names: words("halal|kosher|(?:special|religious|dietary|alternative)(?: \\w+){0,2} (?:diets?|dining|needs|restrictions|preferences|accommodations?|options)|special diets?|dietary|allerg(?:y|ies|ens?)"),
    exact: words("halal"),
    hints: words("dining|menus?|nutrition(?:al)?|food|eat(?:eries|ing)?|meal plans?|restaurants?"),
    offices: ["dining", "housing"],
    says: words("halal"),
    not: words("allergy (?:clinic|shots?|immunotherapy)"),
  },
  prayer: {
    label: "Prayer and quiet rooms",
    names: words("prayers?|meditation|(?:reflection|quiet|sacred|contemplati(?:on|ve)|wellness|interfaith|multi ?faith)(?: \\w+){0,2} (?:rooms?|spaces?|cent(?:er|re)s?)|inter ?faith|multi ?faith|spiritual(?:ity)?|chapla(?:in|ins|incy)|muslims?|religious(?: \\w+){0,2} (?:life|spaces?|services?|resources?|affairs|organi[sz]ations?|observances?|accommodations?)|faith|jummah|worship"),
    exact: words("prayers?|(?:reflection|quiet|meditation|interfaith|sacred)(?: \\w+){0,2} (?:rooms?|spaces?)"),
    hints: words("religio(?:n|us)|chapel|belonging|student (?:union|center|unions)|multicultural|spaces"),
    offices: ["students"],
    says: words("prayers?|meditat(?:e|ion|ive)|reflection (?:room|space)s?|quiet (?:room|space)s?|ablution|interfaith|jummah|mosque|chapel|worship"),
  },
  winter: {
    label: "Halls in the winter break",
    names: words("winter (?:break|housing|closing|closure|stay|recess|holiday|session housing)|break(?:s)? (?:housing|closing|stay|periods?|accommodations?)|(?:housing|halls?)(?: \\w+){0,3} breaks?|(?:semester|academic|university|holiday|vacation|residence hall|hall|between semester) (?:breaks?|closing|closures?)|breaks|hall clos(?:ing|ures?)|intersession"),
    exact: words("winter (?:break|housing|stay|closing)|break housing|(?:academic|semester) breaks?"),
    hints: words("moving|move (?:in|out)|residence halls?|break|housing (?:dates|calendar|contract|agreement|policies)|important dates|check ?out|living on campus|current residents"),
    offices: ["housing"],
    says: words("winter|breaks?|semester break|residence halls?|halls? (?:will )?(?:close|open)|closed"),
    not: words("spring break trips?|alternative breaks?|breaking"),
  },
  tax: {
    label: "Tax help for nonresidents",
    names: words("tax(?:es)?|vita|sprintax|glacier|(?:form )?8843|1040 ?nr"),
    exact: words("(?:non ?resident|international|student)(?: \\w+){0,2} tax(?:es)?|tax (?:help|filing|assistance|information)|vita|sprintax|8843"),
    hints: words("filing|income"),
    offices: ["international"],
    says: words("tax(?:es)?|vita|sprintax|glacier|8843|1040-?nr"),
    not: words("tax (?:policy|law|credits?|exempt\\w*|deductible)|1098 ?t|curriculum vitae"),
  },
  food: {
    label: "Food pantry",
    names: words("(?:food|campus|student|free) (?:pantr(?:y|ies)|insecurity|security|bank|cupboard|assistance|resources)|pantr(?:y|ies)|basic needs|free food|meal (?:swipes?|donations?|share|assistance)|food access"),
    exact: words("pantr(?:y|ies)"),
    hints: words("wellness|student (?:support|assistance|resources|care)|food"),
    offices: ["students", "health"],
    says: words("pantr(?:y|ies)|food (?:insecurity|bank|assistance|support|resources)|groceries|basic needs"),
  },
  way: {
    label: "Lists that lead on",
    names: words("a (?:to )?z(?: index| list| directory)?|(?:site|website) (?:index|map)|sitemap|departments?(?: \\w+){0,2} (?:list|index|directory|offices|centers)|(?:offices|centers|institutes|units|programs|departments)(?: \\w+){0,3} (?:offices|centers|centres|institutes|departments|units)|(?:current|international|graduate) students?|(?:catalog|bulletin)|(?:campus|residential|residence) life|student (?:affairs|services|life|resources|support|success)|graduate school|for students|(?:parents?|famil(?:y|ies))"),
    exact: words("catalog|bulletin|a z|(?:student|campus|residential|residence) life|parents?|student unions?|summer (?:term|session)|multicultural|south ?east asian?|asian?"),
    hints: words("resources|offices|services|directory|centers|global|campus life|news"),
    offices: ["international", "students"],
    says: /(?!)/,
    not: words("staff|faculty|people|prospective|alumni|freshm[ae]n|first year|future|incoming|transfer|exchange|nondegree|non required|archives?|single|commuter"),
  },
};

export const spaced = (s: string) => s.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
function addressWords(url: URL): string {
  let path = url.pathname + url.search;
  try {
    path = decodeURIComponent(path);
  } catch {
    // a broken escape: the address as it stands
  }
  return spaced(path.replace(/(\p{Ll})(\p{Lu})/gu, "$1 $2").replace(/\.\w{3,5}$/, ""));
}
const hostWords = (url: URL) => spaced(url.hostname.replace(/^www\./, "").split(".").slice(0, -2).join(" "));

/** Hosts and first folders that eat the time: they speak to others, or for one school only. */
const SLOW = /\b(?:librar(?:y|ies)|lib|law|med(?:icine|ical|school)?|nursing|dental|pharmacy|vet(?:erinary|med)?|hospital|health ?care|business|mba|executive|online|extension|athletics?|recreation|sports?|alumni|giving|foundation|give|advancement|hr|human resources|procurement|businessservices|business services|careers?|jobs|press|magazine|museums?|arts?|k 12|summer camps?|conferences?|policy|policies|police|facilities|it|research(?: administration)?)\b/;
const VERY_SLOW = /\b(?:law|med(?:icine|ical|school)?|nursing|dental|pharmacy|vet(?:erinary|med)?|hospital|business|mba|executive|online|athletics?|alumni|giving|foundation|extension)\b/;
const NEWS = /\b(?:news|newsroom|stories|story|articles?|blogs?|posts?|press releases?|announcements?|today|spotlights?)\b/;
const EVENTS = /\b(?:events?|webinars?|calendar|workshops? series)\b/;
const OTHER_READERS = /\b(?:faculty|staff|employees?|employers?|hosting|departments? administrators?|scholars?|j 1|h 1b|visitors?|donors?|donate|privacy|policy library|jobs?|minutes|agendas?|annual reports?|syllabus|courses?|archives?|podcasts?|videos?|profiles?|people|directory|bios?)\b/;
const YEARS = /\b(20\d\d)\b/g;

export interface LinkPlace {
  /** The office whose host or folder the link leads to. */
  office?: Office;
  /** Topics the page it stands on is about. */
  from: ReadonlySet<Topic>;
  /** Day the site gives for the page, YYYY-MM-DD. */
  date?: string;
  today: string;
}

/** A link must reach this to be opened for a topic. */
export const ENOUGH = 4;

const OUR_REGION = /\b(?:south ?east asian?|malaysian?s?)\b/;
const FOR_FOREIGN = /\binternational\b/;
/** Matters of the international office: elsewhere the words mean something else, or repeat it. */
const HOME_ONLY: ReadonlySet<Turn> = new Set<Turn>(["cpt", "opt", "travel", "extension", "tax"]);
/** A list of posts, not a page. */
const LISTS = /\/(?:tags?|category|categories|author|topics?)\/|\/page\/\d/i;
const DATED = /\/20\d\d\/\d\d?\//;
const PRAISE = /\b(?:receives?|wins?|won|awarded|named|honou?red|selected|announces|celebrat\w+|recipients?|winners?)\b/;

const isOld = (words: string, date: string | undefined, today: string): boolean => {
  const years = [...words.matchAll(YEARS)].map((m) => Number(m[1])).filter((y) => y <= Number(today.slice(0, 4)) + 1);
  const newest = Math.max(...years);
  return years.length > 0 ? newest < Number(today.slice(0, 4)) - 1 : date !== undefined && date < `${Number(today.slice(0, 4)) - 1}${today.slice(4)}`;
};

/** How likely the link leads to a page about each topic. Only the topics with something to say for them are given. */
export function scoreCampusLink(link: FoundLink, place: LinkPlace): Partial<Record<Turn, number>> {
  if (isTrap(link)) return {};
  const url = new URL(link.url);
  const text = spaced(link.text);
  const address = addressWords(url);
  const host = hostWords(url);
  const all = `${host} ${address}`;
  let cost = 0;
  const first = `${host} ${address.split(" ").slice(0, 2).join(" ")}`;
  if (!place.office) cost += VERY_SLOW.test(first) ? 4 : SLOW.test(first) ? 2.5 : 0;
  if (OTHER_READERS.test(address) || OTHER_READERS.test(text)) cost += 3;
  const news = NEWS.test(all) || DATED.test(url.pathname);
  if (news) cost += 2;
  if (EVENTS.test(address)) cost += 5;
  if (LISTS.test(url.pathname)) cost += 3;
  if (PRAISE.test(address) || PRAISE.test(text)) cost += 5;
  if (isOld(address, news ? place.date : undefined, place.today)) cost += 5;
  if (url.search) cost += 1.5;
  cost += Math.max(0, url.pathname.split("/").filter(Boolean).length - 4) * 0.5;

  const scores: Partial<Record<Turn, number>> = {};
  for (const turn of [...TOPICS, "way"] as Turn[]) {
    const { names, exact, hints, offices, not } = RULES[turn];
    const inText = names.test(text);
    const inAddress = names.test(address);
    const inHost = names.test(host);
    let score = (inText ? 6 : hints.test(text) ? 2 : 0) + (inAddress ? 4 : hints.test(address) ? 1.5 : 0) + (inHost ? 2 : 0);
    // The front door of an office we weren't given may lead on, whatever it is called.
    if (turn === "way" && url.pathname === "/" && !url.search && !place.office) score = Math.max(score, 4) + (exact!.test(`${text} ${host}`) ? 4 : 1.5);
    if (score === 0) continue;
    if ((turn === "study-money" || turn === "group") && OUR_REGION.test(`${text} ${address}`)) score += 3;
    if (turn === "aid" && place.office === "aid" && FOR_FOREIGN.test(`${text} ${address}`)) score += 5;
    if (turn === "aid" && place.office === "international") score += 4;
    if (exact) score += (exact.test(text) ? 2 : 0) + (exact.test(address) ? 2 : 0);
    if (HOME_ONLY.has(turn) && place.office !== "international") score -= 2;
    if (news && !inText && !inAddress) continue;
    if (not && (not.test(text) || not.test(address))) score -= 6;
    if (place.office && offices.includes(place.office)) score += 2;
    if (turn !== "way" && place.from.has(turn)) score += link.url.startsWith(link.from.replace(/\/?$/, "/")) ? 3 : 1.5;
    if (isPdf(link.url)) score -= 1;
    score -= cost;
    if (score >= ENOUGH) scores[turn] = score;
  }
  return scores;
}

/** Pages for other people than our reader, or from another time. */
const NOT_FOR_US = /\b(?:j 1|h 1b|h 4|o 1|tn|scholars?|postdoc\w*|administrators?|employers?|departments? (?:administrators?|use)|faculty|staff|employees?|covid(?: 19)?|omicron|veterans?|military)\b/;

/** How much a page is about a topic: what its title and address say, how often its text names it, and whose page it is. */
export function aboutness(topic: Topic, page: { url: string; finalUrl?: string; title: string; lines: string[]; readOn: string }, offices: Partial<Record<Office, string>> = {}): number {
  const { names, exact, says, not, offices: own } = RULES[topic];
  const url = new URL(page.finalUrl ?? page.url);
  const address = addressWords(url);
  const title = spaced([page.title.split(/\s+[-|\u2013\u2014\u00b7:]\s+/)[0]!, ...page.lines.slice(0, 2).filter((l) => l.length < 90)].join(" | "));
  const place = (names.test(title) && !(not?.test(title) ?? false) ? 5 : 0) + (names.test(address) && !(not?.test(address) ?? false) ? 3 : 0) + (names.test(hostWords(url)) ? 1 : 0);
  let lines = 0;
  for (const line of page.lines) if (says.test(line)) lines++;
  const share = page.lines.length > 0 ? lines / page.lines.length : 0;
  let whose = 0;
  if (exact) whose += (exact.test(title) ? 1.5 : 0) + (exact.test(address) ? 1 : 0);
  const at = (office: Office) => offices[office] !== undefined && new URL(offices[office]).host === url.host;
  if (own.some(at)) whose += 1;
  else if (HOME_ONLY.has(topic) && offices.international) whose -= 1.5;
  if (NOT_FOR_US.test(`${address} ${title}`) && !/\bf 1\b/.test(title)) whose -= 3;
  if (isOld(`${address} ${title}`, undefined, page.readOn)) whose -= 3;
  if (topic === "aid" && /\binternational\b/.test(`${address} ${title}`)) whose += 1.5;
  return place + whose + Math.min(3, lines / 3) + Math.min(2, share * 6);
}
/** From here on a page counts as being about the topic. */
export const ABOUT = 5;
