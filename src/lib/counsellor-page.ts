// What the counsellor's page needs besides its rules (lib/counsellor.ts): the words of the questions, and the answers
// as they stand in the address after "#". Free of the DOM and of zod, so the browser loads little and the tests share it.
import { CAMPUS_IDS, CAMPUSES, fitsStage } from "./campuses";
import { questionsFor, type Answers, type Question, type Sortable, type StudentList } from "./counsellor";
import type { Fact } from "./schemas";
import { STATE_NAMES } from "./us-states";

/** What the page hands to the browser for each fact; the words themselves stand in the page's template, a campus's in CAMPUS_CARDS. */
export type ListFact = Sortable & Pick<Fact, "org" | "nextRound" | "readOn" | "verifiedAt">;

/** The facts for a worry, and a campus's food and prayer rooms, answer no wish, so they stay on their own pages. */
export const onList = (f: Pick<Fact, "topic">): boolean => f.topic !== "worry" && f.topic !== "campus";

/** The campuses' cards, for the list's script only. */
export const CAMPUS_CARDS = "/resources/counsellor/campus-cards/";

export function toListFact(f: Fact): ListFact {
  return {
    slug: f.slug,
    title: f.title,
    org: f.org,
    topic: f.topic,
    campus: f.campus,
    also: f.also,
    answer: f.answer,
    for: f.for,
    dates: f.dates.map(({ label, date, url }) => ({ label, date, url })),
    rolling: f.rolling,
    rank: f.rank,
    nextRound: f.nextRound,
    readOn: f.readOn,
    verifiedAt: f.verifiedAt,
  };
}

/** The eight answers to "What are you after?", in the order they are offered. */
export const AFTER = {
  summer: "Summer research",
  money: "Money",
  term_abroad: "A term abroad",
  work: "Work",
  sponsor: "My sponsor's rules",
  papers: "Passport and other papers",
  transfer: "Moving to a US university",
  closing: "Not sure: what closes soon?",
} satisfies Record<NonNullable<Answers["after"]>, string>;

/** The site's own pages behind each wish: a short list never has to be the end of the way. */
export const MORE = {
  summer: ["/resources/pathways/summer/"],
  money: ["/resources/sponsors/"],
  term_abroad: ["/resources/pathways/term-abroad/"],
  work: ["/resources/work-at-home/", "/resources/immigration/working-on-f1/", "/resources/immigration/after-graduation/"],
  sponsor: ["/resources/sponsors/"],
  papers: ["/resources/malaysian-offices/", "/resources/immigration/travel-and-visas/"],
  transfer: ["/resources/pathways/transfer/", "/resources/immigration/transferring-schools/"],
} satisfies Partial<Record<NonNullable<Answers["after"]>, string[]>>;

const STAGE = {
  malaysia: "Still in Malaysia",
  community_college: "US community college",
  university: "US university",
  graduate: "Master's or PhD",
  graduated: "Just graduated",
} satisfies Record<NonNullable<Answers["stage"]>, string>;

const YEAR = { first: "First", second: "Second", third: "Third", final: "Final" } satisfies Record<NonNullable<Answers["year"]>, string>;

const FIELD = {
  life: "Life sciences",
  engineering: "Engineering and computing",
  science: "Other science",
  business: "Business and economics",
  other: "Something else",
} satisfies Record<NonNullable<Answers["field"]>, string>;

const SPONSOR = { jpa: "JPA", mara: "MARA", other: "Another sponsor", self: "My family or me" } satisfies Record<NonNullable<Answers["sponsor"]>, string>;

export interface QuestionText {
  key: "after" | Question;
  ask: string;
  /** Value → what the student reads. */
  options: Readonly<Record<string, string>>;
}

export const QUESTIONS: readonly QuestionText[] = [
  { key: "after", ask: "What are you after?", options: AFTER },
  { key: "stage", ask: "Where are you now?", options: STAGE },
  { key: "year", ask: "Which year?", options: YEAR },
  { key: "field", ask: "Which field?", options: FIELD },
  { key: "sponsor", ask: "Who pays?", options: SPONSOR },
  { key: "campus", ask: "Which campus?", options: Object.fromEntries(CAMPUS_IDS.map((id) => [id, CAMPUSES[id].name])) },
  { key: "state", ask: "Which US state do you live in?", options: STATE_NAMES },
];

/** The answers in an address's "#..." part. Anything we don't offer is left out, whatever it holds. */
export function readAnswers(hash: string): Answers {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  const known = QUESTIONS.flatMap(({ key, options }) => {
    const value = params.get(key);
    return value !== null && Object.hasOwn(options, value) ? [[key, value] as const] : [];
  });
  return Object.fromEntries(known) as Answers;
}

/** The "#..." part for these answers, or "" when there are none. */
export function writeAnswers(answers: Answers): string {
  const given = QUESTIONS.flatMap(({ key }) => (answers[key] === undefined ? [] : [[key, answers[key]]]));
  return given.length === 0 ? "" : `#${new URLSearchParams(given)}`;
}

/**
 * Only the answers to questions that are being asked, so a hidden question never changes the list. A campus has to fit
 * where the student is now, and settles the state; where those two disagree, the one that was `changed` last wins, and in
 * an address the state does.
 */
export function askedOnly(facts: Parameters<typeof questionsFor>[0], given: Answers, changed?: string): Answers {
  const { after } = given;
  const stage = questionsFor(facts, { after }).includes("stage") ? given.stage : undefined;
  const asked: readonly string[] = ["after", ...questionsFor(facts, { after, stage })];
  const answers = { ...given };
  if (answers.campus && !fitsStage(answers.campus, stage)) answers.campus = undefined;
  if (answers.campus && asked.includes("campus")) {
    const { state } = CAMPUSES[answers.campus];
    if (changed === "campus" || (answers.state === undefined && changed !== "state")) answers.state = state;
    else if (answers.state !== state) answers.campus = undefined;
  }
  return Object.fromEntries(QUESTIONS.flatMap(({ key }) => (answers[key] !== undefined && asked.includes(key) ? [[key, answers[key]]] : []))) as Answers;
}

/** The answers as the student chose them, for the printed page. */
export const answersInWords = (answers: Answers): string => QUESTIONS.flatMap(({ key, options }) => options[answers[key] ?? ""] ?? []).join(" · ");

/** How many lines the list holds, for the eye and for a screen reader. */
export function countText({ first, coming, atCampus, anyTime, notForYou }: Pick<StudentList, "first" | "coming" | "atCampus" | "anyTime" | "notForYou">): string {
  const lines = first.length + coming.length + atCampus.length + anyTime.length;
  const start = lines === 0 ? "Nothing on your list yet" : `${lines} ${lines === 1 ? "line" : "lines"} on your list`;
  return notForYou.length === 0 ? start : `${start}, ${notForYou.length} not for you`;
}
