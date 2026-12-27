import { readdirSync, readFileSync } from "node:fs";
import ICAL from "ical.js";
import { describe, expect, it } from "vitest";
import { CAMPUS_IDS } from "../src/lib/campuses";
import { answersInWords, askedOnly, countText, QUESTIONS, readAnswers, toListFact, writeAnswers } from "../src/lib/counsellor-page";
import { buildListCalendar, type CalendarFact } from "../src/lib/list-calendar";
import { FACT_FIELDS, FACT_SPONSORS, FACT_STAGES, FACT_TOPICS, FACT_YEARS, factSchema, US_STATES } from "../src/lib/schemas";
import { STATE_NAMES } from "../src/lib/us-states";

const dir = "src/content/facts/";
const facts = readdirSync(dir).map((f) => toListFact(factSchema.parse(JSON.parse(readFileSync(dir + f, "utf8")))));

describe("the questions", () => {
  it("offer every answer the facts know, and no other", () => {
    const offered = Object.fromEntries(QUESTIONS.map((q) => [q.key, Object.keys(q.options).sort()]));
    expect(offered).toEqual({
      after: [...FACT_TOPICS, "closing"].sort(),
      stage: [...FACT_STAGES].sort(),
      year: [...FACT_YEARS].sort(),
      field: [...FACT_FIELDS].sort(),
      sponsor: [...FACT_SPONSORS].sort(),
      state: [...US_STATES].sort(),
      campus: [...CAMPUS_IDS].sort(),
    });
  });
  it("list the states by name", () => {
    const names = Object.values(STATE_NAMES);
    expect(names).toEqual([...names].sort());
  });
  it("never ask for a name, visa, status, religion, income or grades", () => {
    const words = QUESTIONS.flatMap((q) => [q.ask, ...Object.values(q.options)]).join(" ");
    expect(words).not.toMatch(/visa|status|religio|muslim|income|earn|grade|gpa|your name/i);
  });
});

describe("the answers in the address", () => {
  it("come back as they were given", () => {
    const answers = { after: "summer", stage: "university", year: "second", field: "life", sponsor: "jpa", state: "CA" } as const;
    expect(writeAnswers(answers)).toBe("#after=summer&stage=university&year=second&field=life&sponsor=jpa&state=CA");
    expect(readAnswers(writeAnswers(answers))).toEqual(answers);
    expect(writeAnswers({})).toBe("");
  });
  it("are left out when we don't offer them", () => {
    for (const hash of ["", "#", "#main", "#after=", "#after=visa", "#after=constructor", "#state=__proto__", "#__proto__=x", "#after=%E0%A4%A", "#after=<img src=x onerror=alert(1)>", "#name=Aina&status=F-1"])
      expect(readAnswers(hash), hash).toEqual({});
    expect(readAnswers("#after=work&year=ninth&state=IA&x=1")).toEqual({ after: "work", state: "IA" });
  });
  it("only count while their question is asked", () => {
    expect(askedOnly(facts, { year: "second", state: "CA" })).toEqual({});
    expect(askedOnly(facts, { after: "summer", stage: "graduate", year: "second" })).toEqual({ after: "summer", stage: "graduate" });
    expect(askedOnly(facts, { after: "money", stage: "malaysia", state: "CA" })).toEqual({ after: "money", stage: "malaysia" });
  });
  it("let a campus settle the state, and the last answer win where the two disagree", () => {
    const at = (more: object, changed?: string) => {
      const { campus, state } = askedOnly(facts, { after: "money", stage: "university", campus: "ucla", ...more }, changed);
      return [campus, state];
    };
    expect(at({})).toEqual(["ucla", "CA"]);
    expect(at({ state: "CA" })).toEqual(["ucla", "CA"]);
    expect(at({ state: "OH" }, "campus")).toEqual(["ucla", "CA"]);
    expect(at({ state: "OH" }, "state")).toEqual([undefined, "OH"]);
    expect(at({ state: "TX" })).toEqual([undefined, "TX"]);
    expect(at({}, "state")).toEqual([undefined, undefined]); // "Skip" at the state, with a campus still chosen
    for (const stage of ["malaysia", "community_college"]) expect(at({ state: "CA", stage })[0]).toBeUndefined();
    // A university in an old address leaves no state behind for somebody at a community college, and the other way round.
    expect(at({ stage: "community_college" })).toEqual([undefined, undefined]);
    expect(at({ stage: "community_college", campus: "green-river" })).toEqual(["green-river", "WA"]);
    expect(at({ stage: "university", campus: "green-river" })).toEqual([undefined, undefined]);
  });
  it("read as words on paper", () => {
    expect(answersInWords({ after: "summer", stage: "university", state: "CA" })).toBe("Summer research · US university · California");
    expect(answersInWords({})).toBe("");
  });
});

it("the count says how many lines there are", () => {
  const f = facts[0]!;
  expect(countText({ first: [f], coming: [], atCampus: [], anyTime: [], notForYou: [] })).toBe("1 line on your list");
  expect(countText({ first: [f], coming: [f], atCampus: [f], anyTime: [f], notForYou: [f, f] })).toBe("4 lines on your list, 2 not for you");
  expect(countText({ first: [], coming: [], atCampus: [], anyTime: [], notForYou: [] })).toBe("Nothing on your list yet");
});

describe("the calendar file", () => {
  const fact = (more: Partial<CalendarFact> = {}): CalendarFact => ({
    slug: "stanford",
    title: "Stanford; summer, session",
    org: "Stanford",
    dates: [
      { label: "Last day", date: "2027-05-21", url: "https://example.org/late" },
      { label: "Regular round", date: "2027-01-20", url: "https://example.org/dates" },
      { label: "Early round", date: "2026-11-01", url: "https://example.org/dates" },
    ],
    readOn: "2026-12-24",
    ...more,
  });
  const make = (list: CalendarFact[]) => buildListCalendar(list, "2026-12-24", new Date("2026-12-24T09:00:00Z"));
  const eventsOf = (ics: string) => new ICAL.Component(ICAL.parse(ics)).getAllSubcomponents("vevent");
  const value = (e: ICAL.Component, name: string) => String(e.getFirstPropertyValue(name));

  it("has every coming date as an all-day event, soonest first, and no past one", () => {
    const ics = make([fact()]);
    const events = eventsOf(ics);
    expect(events.map((e) => value(e, "summary"))).toEqual(["Stanford; summer, session: Regular round", "Stanford; summer, session: Last day"]);
    expect(ics).toContain("DTSTART;VALUE=DATE:20270120\r\nDTEND;VALUE=DATE:20270121\r\n");
    expect(ics).toContain("DTSTAMP:20261224T090000Z\r\n");
    expect(value(events[0]!, "uid")).toBe("stanford-regular-round@namsa-resource-hub");
    expect(value(events[0]!, "url")).toBe("https://example.org/dates");
    expect(value(events[0]!, "description").split("\n")).toEqual([
      "Stanford",
      "Official page: https://example.org/dates",
      "Read on 24 Dec 2026",
      "Confirm the date on the official page before you rely on it.",
    ]);
  });
  it("keeps a page's text from adding lines of its own, and folds long ones", () => {
    const ics = make([fact({ title: `Bad\r\nBEGIN:VALARM ${"é".repeat(80)}` })]);
    expect(eventsOf(ics)).toHaveLength(2);
    expect(ics).not.toMatch(/^BEGIN:VALARM/m);
    for (const line of ics.split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
  });
  it("is still a calendar with nothing in it", () => {
    expect(eventsOf(make([]))).toEqual([]);
  });
});
