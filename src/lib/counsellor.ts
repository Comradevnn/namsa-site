// The counsellor (HANDOFF §8): sorts the checked facts by what a student taps. It runs in the browser and keeps
// nothing anywhere else. It never asks about a visa, status, religion, income or grades, and never says that
// someone is eligible: where a rule depends on one of those, the fact shows the rule and the student judges.
import type { Campus } from "./campuses";
import { byWhen, comingDates } from "./facts";
import type { Fact, FACT_FIELDS, FACT_SPONSORS, FACT_STAGES, FACT_TOPICS, FACT_YEARS } from "./schemas";

export interface Answers {
  /** "closing": not sure yet, so show what closes soon. */
  after?: (typeof FACT_TOPICS)[number] | "closing";
  stage?: (typeof FACT_STAGES)[number];
  year?: (typeof FACT_YEARS)[number];
  field?: (typeof FACT_FIELDS)[number];
  sponsor?: (typeof FACT_SPONSORS)[number];
  state?: string;
  /** One of the campuses we have read. It settles the state. */
  campus?: Campus;
}

/** What the browser needs of a fact to sort it. */
export type Sortable = Pick<Fact, "slug" | "title" | "topic" | "campus" | "also" | "answer" | "for" | "dates" | "rolling" | "rank">;

export type Mismatch = "stage" | "year" | "field" | "sponsor" | "state";

/** The first answer that rules a fact out. A question that wasn't answered rules nothing out. */
export function mismatch(fact: Pick<Fact, "for">, answers: Answers): Mismatch | undefined {
  const f = fact.for;
  const { stage, year, field, sponsor, state } = answers;
  if (sponsor && f.sponsor && !f.sponsor.includes(sponsor)) return "sponsor";
  if (state && f.state && !f.state.includes(state)) return "state";
  if (stage && f.stage && !f.stage.includes(stage)) return "stage";
  const yearCounts = stage !== "graduate" && stage !== "graduated";
  // The last year at a two-year college is the second.
  const sameYear = year === "final" && stage === "community_college" ? "second" : year;
  if (yearCounts && year && f.year && !f.year.includes(year) && !f.year.includes(sameYear!)) return "year";
  if (field && f.field && !f.field.includes(field)) return "field";
  return undefined;
}

export interface StudentList<F extends Sortable = Sortable> {
  /** The sponsor's rule that comes before everything else. */
  first: F[];
  /** We don't know the sponsor's rule on this, so the student asks it: MARA on jobs and money, any other sponsor on everything. */
  askSponsor: "mara" | "other" | undefined;
  /** Summer or work here in the US needs the international office first. */
  askOffice: boolean;
  /** Work in the US, as lines that lead to the guide: for somebody who studies there, or has just graduated there. */
  workHere: "student" | "graduated" | undefined;
  /** With a date to come, soonest first. */
  coming: F[];
  /** What is different at the student's own campus, for this wish. */
  atCampus: F[];
  /** No date: all year, or its next round isn't known. */
  anyTime: F[];
  /** Closed to all of us, or not for this student. The fact's `who` is the reason. */
  notForYou: F[];
  /** Nothing fits: "we don't know", and whom to ask. */
  nothing: boolean;
}

/** What the sponsor wants first: the slug of its rule, or whom to ask when we don't know its rule on this. */
function sponsorFirst({ after, stage, sponsor }: Answers): { rule?: string; ask?: "mara" | "other" } {
  // A lost passport or a tax form needs no sponsor's yes, and those who ask for the rules get them as their list.
  if (after === undefined || after === "papers" || sponsor === undefined || sponsor === "self") return {};
  if (sponsor === "other") return { ask: "other" };
  if (after === "sponsor") return {};
  if (stage === "graduated") return { rule: sponsor === "jpa" ? "jpa-finish" : "mara-loan-reduction" };
  if (sponsor === "jpa") return { rule: "jpa-rules" };
  return after === "transfer" || after === "term_abroad" ? { rule: "mara-change-course" } : { ask: "mara" };
}
const inTheUs = (stage: Answers["stage"]) => stage !== "malaysia";

export function buildList<F extends Sortable>(facts: F[], answers: Answers, today: string): StudentList<F> {
  const { after, stage, sponsor } = answers;
  const wanted = facts.filter((f) => {
    if (after === undefined || f.topic === "worry" || (f.campus && f.campus !== answers.campus)) return false;
    if (after === "closing") return f.answer !== "no" && comingDates(f, today).length > 0;
    return f.topic === after || f.also.includes(after);
  });
  const { rule, ask } = sponsorFirst(answers);
  const first = facts.filter((f) => f.slug === rule);

  const coming: F[] = [];
  const atCampus: F[] = [];
  const anyTime: F[] = [];
  const notForYou: F[] = [];
  for (const f of wanted) {
    if (f.slug === rule) continue;
    const why = mismatch(f, answers);
    // An award for people nobody sponsors is no sponsor's rule: a sponsored student reads why it isn't for them.
    const sponsorsRule = f.for.sponsor !== undefined && !f.for.sponsor.includes("self");
    // Another sponsor's rules and another state's office are no news to anyone.
    if ((why === "sponsor" && sponsorsRule) || why === "state") continue;
    // Without an answer about the sponsor, its rules only show to those who asked for them.
    if (sponsorsRule && !sponsor && after !== "sponsor") continue;
    if (why || f.answer === "no") {
      if (after !== "closing") notForYou.push(f);
    } else if (f.campus) atCampus.push(f);
    else if (comingDates(f, today).length > 0) coming.push(f);
    else anyTime.push(f);
  }
  const workHere = after === "work" && inTheUs(stage) ? (stage === "graduated" ? "graduated" : "student") : undefined;
  const sorted = (list: F[]) => list.sort((a, b) => byWhen(today)(a as unknown as Fact, b as unknown as Fact));
  // What the page settles comes before what still has to be asked; closed to everyone before "not this year".
  const settled = (a: F, b: F) => Number(a.answer === "ask") - Number(b.answer === "ask");
  const closedFirst = (a: F, b: F) => Number(b.answer === "no") - Number(a.answer === "no");
  return {
    first,
    askSponsor: ask,
    askOffice: after === "summer" && inTheUs(stage) && stage !== "graduated",
    workHere,
    coming: sorted(coming),
    atCampus: sorted(atCampus).sort(settled),
    anyTime: sorted(anyTime).sort(settled),
    notForYou: sorted(notForYou).sort(closedFirst),
    nothing: after !== undefined && workHere === undefined && coming.length + atCampus.length + anyTime.length === 0,
  };
}

export type Question = "stage" | "year" | "field" | "sponsor" | "campus" | "state";

/** The questions that can change this list, in the order they are asked. The others aren't asked at all. */
export function questionsFor(facts: Pick<Fact, "topic" | "campus" | "also" | "for" | "answer">[], answers: Pick<Answers, "after" | "stage">): Question[] {
  const { after, stage } = answers;
  if (after === undefined) return [];
  const about = facts.filter((f) => f.topic !== "worry" && !f.campus && (after === "closing" || f.topic === after || f.also.includes(after)));
  // Once we know where they are, a fact for someone elsewhere asks nothing more.
  const asks = (key: "stage" | "year" | "field") => about.some((f) => f.answer !== "no" && f.for[key] !== undefined && (key === "stage" || mismatch(f, { stage }) === undefined));
  const pastDegree = stage === "graduate" || stage === "graduated";
  return [
    ...(asks("stage") ? (["stage"] as const) : []),
    ...(asks("year") && !pastDegree ? (["year"] as const) : []),
    ...(asks("field") ? (["field"] as const) : []),
    // Who pays decides whom to ask first, after the degree too: a bond starts then. For papers it changes nothing.
    ...(after === "papers" ? [] : (["sponsor"] as const)),
    // Before the state, and without it: somebody who skips the state must still learn that we have read their campus.
    ...(stage === "malaysia" || stage === "community_college" ? [] : (["campus"] as const)),
    // The state decides which Malaysian office to call, whatever the wish.
    ...(stage === "malaysia" ? [] : (["state"] as const)),
  ];
}

export type OfficeSlug = "office-washington" | "office-new-york" | "office-los-angeles";

/** The Malaysian office that serves a state. */
export function officeFor(facts: Pick<Fact, "slug" | "for">[], state: string | undefined): OfficeSlug | undefined {
  return state === undefined ? undefined : (facts.find((f) => f.slug.startsWith("office-") && f.for.state?.includes(state))?.slug as OfficeSlug | undefined);
}
