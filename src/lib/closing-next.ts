// "Closing next" on the hub home: the soonest coming dates among the facts and the approved programs.
import { comingDates } from "./facts";
import { nextDeadline, type PublishedProgram } from "./program-directory";
import type { Fact } from "./schemas";
import { programRoute } from "./updates";

export interface ClosingItem {
  title: string;
  date: string;
  gives?: string;
  /** Root-relative route of the item on its page. */
  route: string;
}

/** The place of a fact on its page. */
export const factRoute = (pageRoute: string, slug: string): string => `${pageRoute}#f-${encodeURIComponent(slug)}`;

/**
 * One line for each fact or program, by its next date. Left out: what isn't for us or only for people still in
 * Malaysia (the page is for students in the US), tax forms and office papers, facts for a worry or for one campus, facts that stand on
 * no page, and programs that a fact already speaks for.
 */
export function closingNext(facts: Fact[], programs: PublishedProgram[], factPages: ReadonlyMap<string, string>, today: string, max = 6): ClosingItem[] {
  const spokenFor = new Set(facts.map((f) => f.program));
  const fromFacts = facts.flatMap((f): ClosingItem[] => {
    const page = factPages.get(f.slug);
    const next = comingDates(f, today)[0];
    const onlyAtHome = f.for.stage?.every((s) => s === "malaysia") ?? false;
    if (!page || !next || f.answer === "no" || f.topic === "papers" || f.topic === "worry" || f.campus || onlyAtHome) return [];
    return [{ title: f.title, date: next.date, route: factRoute(page, f.slug), ...(f.gives && { gives: f.gives }) }];
  });
  const fromPrograms = programs.flatMap(({ program }): ClosingItem[] => {
    const next = nextDeadline(program.deadlines, today);
    if (next.kind !== "date" || program.f1.label === "restricted" || spokenFor.has(program.slug)) return [];
    return [{ title: program.name, date: next.date, route: programRoute(program.slug), gives: program.stipend?.text ?? program.org }];
  });
  return [...fromFacts, ...fromPrograms].sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title, "en")).slice(0, max);
}
