// The counsellor (HANDOFF §8): sorts the checked facts by what a student taps. It runs in the browser and keeps
// nothing anywhere else. It never asks about a visa, status, religion, income or grades, and never says that
// someone is eligible: where a rule depends on one of those, the fact shows the rule and the student judges.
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
}

/** What the browser needs of a fact to sort it. */
export type Sortable = Pick<Fact, "slug" | "title" | "topic" | "also" | "answer" | "for" | "dates" | "rolling" | "rank">;

export type Mismatch = "stage" | "year" | "field" | "sponsor" | "state";

/** The first answer that rules a fact out. A question that wasn't answered rules nothing out. */
export function mismatch(fact: Pick<Fact, "for">, answers: Answers): Mismatch | undefined {
  const f = fact.for;
  const { stage, year, field, sponsor, state } = answers;
  if (sponsor && f.sponsor && !f.sponsor.includes(sponsor)) return "sponsor";
  if (state && f.state && !f.state.includes(state)) return "state";
  if (stage && f.stage && !f.stage.includes(stage)) return "stage";
  const yearCounts = stage !== "graduate" && stage !== "graduated";
  if (yearCounts && year && f.year && !f.year.includes(year)) return "year";
  if (field && f.field && !f.field.includes(field)) return "field";
  return undefined;
}

export interface StudentList<F extends Sortable = Sortable> {
  /** The sponsor's rule that comes before everything else. */
  first: F[];
  /** Another sponsor pays: we don't know its rules, so the student asks it. */
  askSponsor: boolean;
  /** Summer or work here in the US needs the international office first. */
  askOffice: boolean;
  /** With a date to come, soonest first. */
  coming: F[];
  /** No date: all year, or its next round isn't known. */
  anyTime: F[];
  /** Closed to all of us, or not for this student. The fact's `who` is the reason. */
  notForYou: F[];
  /** Nothing fits: "we don't know", and whom to ask. */
  nothing: boolean;
}

const SPONSOR_FIRST: Partial<Record<NonNullable<Answers["sponsor"]>, string>> = { jpa: "jpa-rules", mara: "mara-change-course" };
const inTheUs = (stage: Answers["stage"]) => stage !== "malaysia";

export function buildList<F extends Sortable>(facts: F[], answers: Answers, today: string): StudentList<F> {
  const { after, stage, sponsor } = answers;
  const wanted = facts.filter((f) => {
    if (after === undefined) return false;
    if (after === "closing") return f.answer !== "no" && comingDates(f, today).length > 0;
    return f.topic === after || f.also.includes(after);
  });
  const studying = stage !== "graduated";
  const rule = sponsor && after !== undefined && after !== "sponsor" && studying ? SPONSOR_FIRST[sponsor] : undefined;
  const first = facts.filter((f) => f.slug === rule);

  const coming: F[] = [];
  const anyTime: F[] = [];
  const notForYou: F[] = [];
  for (const f of wanted) {
    if (f.slug === rule) continue;
    const why = mismatch(f, answers);
    // Another sponsor's rules and another state's office are no news to anyone.
    if (why === "sponsor" || why === "state") continue;
    // Without an answer about the sponsor, its rules only show to those who asked for them.
    if (f.for.sponsor && !sponsor && after !== "sponsor") continue;
    if (why || f.answer === "no") {
      if (after !== "closing") notForYou.push(f);
    } else if (comingDates(f, today).length > 0) coming.push(f);
    else anyTime.push(f);
  }
  const sorted = (list: F[]) => list.sort((a, b) => byWhen(today)(a as unknown as Fact, b as unknown as Fact));
  // What the page settles comes before what still has to be asked; closed to everyone before "not this year".
  const settled = (a: F, b: F) => Number(a.answer === "ask") - Number(b.answer === "ask");
  const closedFirst = (a: F, b: F) => Number(b.answer === "no") - Number(a.answer === "no");
  return {
    first,
    askSponsor: sponsor === "other" && after !== undefined && studying,
    askOffice: after === "summer" && inTheUs(stage) && studying,
    coming: sorted(coming),
    anyTime: sorted(anyTime).sort(settled),
    notForYou: sorted(notForYou).sort(closedFirst),
    nothing: after !== undefined && coming.length + anyTime.length === 0,
  };
}

export type Question = "stage" | "year" | "field" | "sponsor" | "state";

/** The questions that can change this list, in the order they are asked. The others aren't asked at all. */
export function questionsFor(facts: Pick<Fact, "topic" | "also" | "for" | "answer">[], answers: Pick<Answers, "after" | "stage">): Question[] {
  const { after, stage } = answers;
  if (after === undefined) return [];
  const about = after === "closing" ? facts : facts.filter((f) => f.topic === after || f.also.includes(after));
  const asks = (key: "stage" | "year" | "field") => about.some((f) => f.answer !== "no" && f.for[key] !== undefined);
  const pastDegree = stage === "graduate" || stage === "graduated";
  return [
    ...(asks("stage") ? (["stage"] as const) : []),
    ...(asks("year") && !pastDegree ? (["year"] as const) : []),
    ...(asks("field") ? (["field"] as const) : []),
    // Who pays decides whom to ask first, and the state decides which Malaysian office to call, whatever the wish.
    ...(stage === "graduated" && after !== "sponsor" ? [] : (["sponsor"] as const)),
    ...(stage === "malaysia" ? [] : (["state"] as const)),
  ];
}

export type OfficeSlug = "office-washington" | "office-new-york" | "office-los-angeles";

/** The Malaysian office that serves a state. */
export function officeFor(facts: Pick<Fact, "slug" | "for">[], state: string | undefined): OfficeSlug | undefined {
  return state === undefined ? undefined : (facts.find((f) => f.slug.startsWith("office-") && f.for.state?.includes(state))?.slug as OfficeSlug | undefined);
}
