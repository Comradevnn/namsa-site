// The facts' dates as calendar events: for the hub's feeds, and for the file of a student's own list. That one is made in the browser from the dates the list shows, so nothing about
// the student goes anywhere. The words come from official pages, so they are escaped as in the feeds (lib/ics.ts).
import type { ListFact } from "./counsellor-page";
import { daysBetween } from "./dates";
import { comingDates, factRead } from "./facts";
import type { Fact } from "./schemas";
import { allDayEvent, calendarFile, deadlineUids, SEQUENCE_EPOCH, utcStamp } from "./ics";

export type CalendarFact = Pick<ListFact, "slug" | "title" | "org" | "dates" | "readOn" | "verifiedAt">;

/** Every date still to come, each as an all-day event. */
export function factEvents(facts: CalendarFact[], today: string, now: Date = new Date()): { date: string; lines: string[] }[] {
  const stamp = utcStamp(now);
  return facts.flatMap((fact) => {
    // All the dates get their UID, so one that passes doesn't rename the others.
    const uids = deadlineUids(fact.slug, fact.dates);
    const read = fact.verifiedAt !== undefined && fact.verifiedAt > fact.readOn ? fact.verifiedAt : fact.readOn;
    return comingDates(fact, today).map((d) => ({
      date: d.date,
      lines: allDayEvent({
        uid: uids[fact.dates.indexOf(d)]!,
        stamp,
        sequence: daysBetween(SEQUENCE_EPOCH, read),
        date: d.date,
        summary: `${fact.title}: ${d.label}`,
        description: [fact.org, `Official page: ${d.url}`, factRead(fact, today).text, "Confirm the date on the official page before you rely on it."],
        url: d.url,
      }),
    }));
  });
}

/** The file for one student's list, soonest first. */
export function buildListCalendar(facts: CalendarFact[], today: string, now: Date = new Date()): string {
  return calendarFile([], factEvents(facts, today, now).sort((a, b) => a.date.localeCompare(b.date)).flatMap((e) => e.lines));
}

/**
 * The facts whose dates a feed carries: what someone like us can use, or has to ask about first. A fact whose program a
 * volunteer has approved is left out, because the feed already has that program's own events, and so is one that only
 * belongs to a worry or to one campus.
 */
export function feedFacts(facts: Fact[], approved: ReadonlySet<string>, topic?: Fact["topic"]): Fact[] {
  return facts.filter((f) => f.answer !== "no" && f.topic !== "worry" && !f.campus && !(f.program && approved.has(f.program)) && (topic === undefined || f.topic === topic));
}
