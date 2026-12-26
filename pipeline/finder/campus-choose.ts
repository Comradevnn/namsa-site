// Which sentences of the pages go on the sheet. Each is a whole sentence or list item, word for word as `toUnits` gives
// it. Rules only: nothing here understands a page, and nothing here says who may apply.
import { toUnits, type Unit } from "../sentences";
import { ABOUT, RULES, TOPICS, aboutness, type Topic } from "./campus-topics";
import type { Office } from "./campus-list";
import type { FinderPage } from "./types";

export const SHEET_MAX = 400;
/** Lines a topic may have. Work rules are long; a pantry is an address. */
const TOPIC_MAX: Record<Topic, number> = { emergency: 36, aid: 38, "study-money": 46, cpt: 46, opt: 48, travel: 28, extension: 16, insurance: 36, "a-level": 34, group: 8, halal: 14, prayer: 18, winter: 30, tax: 26, food: 8 };
/** One page may have this share of them: more when it is about little else. */
const PAGE_SHARE = 0.45;
const MAIN_SHARE = 0.75;
const MAIN = 9;
const PAGES_A_TOPIC = 12;
const LONGEST = 700;
const SHORTEST = 12;
/** From here on a sentence is worth a line. */
const WORTH = 1.5;
/** How many sentences stand for a page about a topic that has none of worth, and how long each must be. */
const STAND_IN = 3;
const A_SENTENCE = 40;
/** On a page about something else a sentence must say more. */
const WORTH_ELSEWHERE = 6.5;
/** The best pages of a topic give most, but every further line of a page weighs less, so that others get a word in. */
const OF_PAGE = 0.6;
const OF_SENTENCE = 0.8;
const EACH_LINE = 0.3;
/** Topics that are one thing with a name: what stands far from that name is about something else. */
const NAMED: ReadonlySet<Topic> = new Set<Topic>(["halal", "prayer", "group"]);
const NEAR = 12;
/** Rows of a table on exam credit, below the line that names the exam. */
const TABLE = 25;
/** A line on this many pages of a host, and on this share of them, is a menu or a footer. */
const MENU_PAGES = 4;
const MENU_SHARE = 0.2;
const MENU_LONGEST = 80;

export interface Chosen {
  text: string;
  /** The heading or opening line a bare item needs. Not a quote of its own. */
  context?: string;
}
export interface ChosenPage {
  url: string;
  title: string;
  readOn: string;
  /** Kept from an earlier run: this time the page wasn't reached, or turned us away. */
  notRead?: true;
  sentences: Chosen[];
}
export type SheetPage = FinderPage & { notRead?: true };
export type ChosenTopics = Record<Topic, ChosenPage[]>;

const RULE = /\b(?:must|only|cannot|can ?not|can't|may not|not (?:be )?(?:able|allowed|permitted|required|accepted|awarded|eligible|available|guaranteed|intended)|no (?:later|more|longer|fewer|less) than|at least|up to|within|unless|except(?:ions?)?|requir(?:e|es|ed|ement|ements)|eligib(?:le|ility)|qualify|limited|maximum|minimum|prior to|before|after|until|as early as|as soon as|priority|denied|not be reviewed|approv(?:al|ed)|valid|deducted|responsible for|oblig(?:ed|ated)|mandatory|terminat(?:ed|ion)|los(?:e|es|t)|forfeit(?:ed)?|contingent|exclusively|only one|self-employment|per (?:academic |calendar )?(?:year|semester|degree|term|student)|once|still|have (?:been|completed)|will not|do(?:es)? not|don't|should|need(?:s)? to|open to|available to|automatically|otherwise|full-time|in person)\b/gi;
const MONEY = /(?:US)?\$ ?\d|\b\d[\d,.]* (?:USD|dollars)\b|\bUSD ?\d/;
const FEE = /\b(?:fees?|costs?|charged?|free of charge|at no (?:additional )?cost|taxable|taxed|repay(?:ment|ing)?|repaid|refund(?:able|s)?|pays?|paid|waived?)\b/i;
const SPAN = /\b(?:\d+(?:\s?[-\u2013]\s?\d+)?|one|two|three|four|five|six|seven|ten|twelve)(?:\s?\(\d+\))?[\s-](?:business |working |calendar |full |consecutive |academic |credit )?(?:days?|weeks?|months?|years?|hours?|credits?|semesters?|quarters?|terms?|units|miles)\b|\b\d+%/i;
const DAY = /\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.? \d{1,2}\b|\b\d{1,2}(?:st|nd|rd|th)? (?:january|february|march|april|may|june|july|august|september|october|november|december)\b|\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b/i;
const HOURS = /\b\d{1,2}(?::\d\d)? ?(?:[ap]\.?m\.?|noon)|\bopen (?:24|daily|to all|every)/i;
const WHO = /\b(?:international (?:[\w/-]+ ){0,2}(?:students?|undergraduates?|graduates?|applicants?)|non-?(?:u\.?s\.?|resident|citizen|immigrant)\w*|foreign|f-?1|j-?1|citizen(?:s|ship)?|undocumented|undergraduates?|graduate students?|all (?:registered |enrolled |currently enrolled )?students|any student)\b/i;
const FOREIGN = /\b(?:international (?:[\w/-]+ ){0,2}(?:students?|undergraduates?|graduates?|applicants?)|non-?(?:u\.?s\.?|resident|citizen)\w*|foreign[- ]born|f-?1|malaysian?s?|regardless of citizenship)\b/i;
const COURT = /\b(?:injunction|court|litigation|lawsuit|federal judge|resum(?:e|ed|ing))\b/i;
const ROOM = /\b(?:rooms?|floor|building|hall|union|library|located|station|dining|center|house|menu|options?)\b/i;
const GRADES = /\b[A-E]\*|\bgrades? (?:of )?["']?[A-E]\b|\b\d+(?:\.\d+)? (?:c\.?u\.?|credits?|units?|hours?|cr)\b/i;
const FILLER = /\b(?:click here|learn more|read more|sign up|subscribe|follow us|contact us|skip to|log ?in|cookies?|copyright|all rights reserved|javascript|back to top|page updated|last updated|share this|view (?:all|more)|equal opportunity)\b/i;
const PROCESS = /\b(?:process(?:ing|ed)?|turnaround|business days?|reviewed)\b/i;
const OTHER_VISA = /\b(?:j-?1|j-?2|h-?1b|h-?4|o-?1|tn)\b/i;
const HOME_AID = /\b(?:fafsa|pell|federal (?:direct|student|aid|grants?|loans?|financial)|subsidized|state (?:grants?|residents?)|veterans?|parent plus)\b/i;
const OPENS = /\b(?:eligib|require|criteria|must|qualif|condition|deadline|who (?:can|may|is)|cover|you (?:will )?need|important|note)/i;
const NO_COST = /\b(?:codes?|free|discount(?:ed)?|covers?|no cost)\b/i;
const THE_NAME: Partial<Record<Topic, RegExp>> = {
  "a-level": /\bA[- ]levels?\b|\bAS[- ]levels?\b|advanced(?: subsidiary)? levels?|\b(?:gce|stpm|uec)\b|american degree/i,
  group: /malaysia/i,
  halal: /halal/i,
  prayer: /prayer|reflection|meditation|ablution/i,
  winter: /winter/i,
};
const QUESTION = /\?$/;
const YEAR = /\b(20\d\d)\b/g;

/** What a sentence says that a student would lose money, a date or a place by not knowing. */
function weight(text: string, topic: Topic, today: string): number {
  let n = 0;
  const rules = new Set([...text.matchAll(RULE)].map((m) => m[0].toLowerCase())).size;
  n += rules > 0 ? 2 + Math.min(1.5, (rules - 1) * 0.5) : 0;
  if (MONEY.test(text)) n += 2.5;
  if (FEE.test(text)) n += 1;
  if (SPAN.test(text)) n += 1.5;
  if (DAY.test(text)) n += 1.5;
  if (PROCESS.test(text)) n += 1;
  if (THE_NAME[topic]?.test(text)) n += 1.5;
  if (topic === "tax" && NO_COST.test(text)) n += 1.5;

  if (OTHER_VISA.test(text) && !/f-?1/i.test(text)) n -= 1.5;
  if (HOME_AID.test(text) && (topic === "aid" || topic === "emergency") && !FOREIGN.test(text)) n -= 2;
  if (WHO.test(text)) n += 1;
  if (FOREIGN.test(text)) n += 2;
  if (COURT.test(text) && (topic === "cpt" || topic === "opt")) n += 2.5;
  if ((topic === "prayer" || topic === "halal" || topic === "food") && (HOURS.test(text) || ROOM.test(text))) n += 1.5;
  if (topic === "a-level" && GRADES.test(text)) n += 1.5;
  const years = [...text.matchAll(YEAR)].map((m) => Number(m[1]));
  const now = Number(today.slice(0, 4));
  if (years.length > 0) n += Math.max(...years) >= now ? 1 : Math.max(...years) < now - 1 ? -2.5 : -1;
  if (FILLER.test(text)) n -= 2.5;
  if (QUESTION.test(text)) n -= 2.5;
  if (text.length < 35) n -= 1;
  if (text.length > 450) n -= 1;
  return n;
}

const isHeading = (line: string) => line.length <= 90 && !/[.!?;,]$/.test(line);
/** A list item or a table row says little without the line above it. */
function contextOf(unit: Unit): string | undefined {
  if (/[.!?]$/.test(unit.text) && unit.text.length > 60) return undefined;
  const line = unit.answers ?? unit.intro ?? (unit.previousLine && isHeading(unit.previousLine) ? unit.previousLine : undefined);
  return line && line !== unit.text && line.length <= 300 ? line : undefined;
}

/** The pages without the lines every page of their host carries. A long line with a rule, a date or money in it stays. */
export function withoutMenus(pages: SheetPage[]): SheetPage[] {
  const hostOf = (p: SheetPage) => new URL(p.finalUrl ?? p.url).host;
  const hosts = new Map<string, { pages: number; lines: Map<string, number> }>();
  for (const page of pages) {
    const host = hosts.get(hostOf(page)) ?? { pages: 0, lines: new Map<string, number>() };
    hosts.set(hostOf(page), host);
    host.pages++;
    for (const line of new Set(page.lines)) host.lines.set(line, (host.lines.get(line) ?? 0) + 1);
  }
  const says = (line: string) => line.search(RULE) >= 0 || DAY.test(line) || MONEY.test(line);
  return pages.map((page) => {
    const host = hosts.get(hostOf(page))!;
    const isMenu = (line: string) => {
      const n = host.lines.get(line)!;
      return n >= MENU_PAGES && n >= host.pages * MENU_SHARE && !(line.length > MENU_LONGEST && says(line));
    };
    return { ...page, lines: page.lines.filter((l) => !isMenu(l)) };
  });
}

interface Pick {
  topic: Topic;
  page: SheetPage;
  at: number;
  unit: Unit;
  score: number;
}

/**
 * The sheet's sentences: for each topic the pages most about it, then what weighs most on them. `before` holds the
 * sentences of the last sheet, which stay ahead of equals, so that a second run doesn't shuffle them.
 */
export function chooseSentences(all: SheetPage[], today: string, before: ReadonlySet<string> = new Set(), offices: Partial<Record<Office, string>> = {}): ChosenTopics {
  const pages = withoutMenus(all);
  const units = new Map(pages.map((p) => [p, toUnits(p.lines)]));
  const picks: Pick[] = [];
  for (const topic of TOPICS) {
    const { says } = RULES[topic];
    const ranked = pages.map((page) => ({ page, about: aboutness(topic, page, offices) })).sort((a, b) => b.about - a.about || a.page.url.localeCompare(b.page.url));
    const own: Pick[] = [];
    let abouts = 0;
    for (const { page, about } of ranked) {
      const isAbout = about >= ABOUT && abouts < PAGES_A_TOPIC;
      if (isAbout) abouts++;
      let near = -99; // the last line that named the topic
      const found: Pick[] = [];
      units.get(page)!.forEach((unit, at) => {
        const names = says.test(unit.text);
        if (topic === "a-level" ? THE_NAME[topic]!.test(unit.text) : names) near = at;
        if (unit.text.length < SHORTEST || unit.text.length > LONGEST || (!names && !isAbout)) return;
        if (NAMED.has(topic) && at - near > NEAR) return;
        const opened = isAbout && unit.intro !== undefined && unit.intro !== unit.text && OPENS.test(unit.intro);
        const said = weight(unit.text, topic, today) + (opened ? 1.5 : 0);
        if (said <= 0 && !(names && ["halal", "prayer", "group", "a-level", "food"].includes(topic))) return;
        const score = said + (names ? (isAbout ? 1 : 2.5) : 0) + (topic === "a-level" && at - near <= TABLE ? 3 : 0) + (at - near <= NEAR ? 0.8 : 0) + (before.has(unit.text) ? 1 : 0);
        if (score >= (isAbout ? WORTH : WORTH_ELSEWHERE)) found.push({ topic, page, at, unit, score });
      });
      // A page about the topic is never left out: with nothing that weighs, its first real sentences stand for it.
      if (isAbout && found.length === 0) {
        const real = units.get(page)!.flatMap((unit, at) => (unit.text.length >= A_SENTENCE && unit.text.length <= LONGEST && !FILLER.test(unit.text) && !QUESTION.test(unit.text) ? [{ topic, page, at, unit, score: 0 }] : []));
        found.push(...real.slice(0, STAND_IN));
      }
      own.push(...found.sort((a, b) => b.score - a.score).map((p, i) => ({ ...p, score: p.score * OF_SENTENCE + about * OF_PAGE - i * EACH_LINE })).slice(0, isAbout ? Math.ceil(TOPIC_MAX[topic] * (about >= MAIN ? MAIN_SHARE : PAGE_SHARE)) : THE_NAME[topic] ? 6 : 2));
    }
    own.sort((a, b) => b.score - a.score);
    picks.push(...own);
  }

  // Topics take turns until the sheet is full. A sentence stands once.
  const lines = new Map(TOPICS.map((t) => [t, picks.filter((p) => p.topic === t)]));
  const used = new Set<string>();
  const taken: Pick[] = [];
  const count = new Map<Topic, number>();
  for (let any = true; any && taken.length < SHEET_MAX; ) {
    any = false;
    for (const topic of TOPICS) {
      if ((count.get(topic) ?? 0) >= TOPIC_MAX[topic] || taken.length >= SHEET_MAX) continue;
      const line = lines.get(topic)!;
      let pick = line.shift();
      while (pick && used.has(pick.unit.text)) pick = line.shift();
      if (!pick) continue;
      any = true;
      used.add(pick.unit.text);
      taken.push(pick);
      count.set(topic, (count.get(topic) ?? 0) + 1);
    }
  }

  return Object.fromEntries(
    TOPICS.map((topic) => {
      const mine = taken.filter((p) => p.topic === topic);
      const best = new Map<SheetPage, number>();
      for (const p of mine) best.set(p.page, Math.max(best.get(p.page) ?? 0, p.score + aboutness(topic, p.page, offices)));
      const inOrder = [...best].sort((a, b) => b[1] - a[1] || a[0].url.localeCompare(b[0].url)).map(([page]) => page);
      return [
        topic,
        inOrder.map((page): ChosenPage => ({
          url: page.finalUrl ?? page.url,
          title: page.title || page.url,
          readOn: page.readOn,
          ...(page.notRead ? { notRead: true as const } : {}),
          sentences: mine
            .filter((p) => p.page === page)
            .sort((a, b) => a.at - b.at)
            .map(({ unit }) => {
              const context = contextOf(unit);
              return { text: unit.text, ...(context ? { context } : {}) };
            }),
        })),
      ];
    }),
  ) as ChosenTopics;
}
