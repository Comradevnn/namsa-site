import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildList, mismatch, officeFor, questionsFor, type Answers } from "../src/lib/counsellor";
import { FACT_FIELDS, FACT_SPONSORS, FACT_STAGES, FACT_TOPICS, FACT_YEARS, factSchema, US_STATES, type Fact } from "../src/lib/schemas";

const dir = "src/content/facts/";
const facts: Fact[] = readdirSync(dir).map((f) => factSchema.parse(JSON.parse(readFileSync(dir + f, "utf8"))));
const today = "2026-12-24";
const slugs = (list: Fact[]) => list.map((f) => f.slug);
const ask = (answers: Answers, day = today) => buildList(facts, answers, day);

describe("three invented students", () => {
  it("Aina: second year, biology, California, JPA pays, wants summer research", () => {
    const list = ask({ after: "summer", stage: "university", year: "second", field: "life", sponsor: "jpa", state: "CA" });
    expect(slugs(list.first)).toEqual(["jpa-rules"]);
    expect(list.askOffice).toBe(true);
    expect(slugs(list.coming)).toEqual(["cshl-urp", "purdue-surf", "stanford-summer-session", "mcw-spur", "rockefeller-surf", "mayo-surf", "caltech-surf"]);
    expect(slugs(list.anyTime)).toContain("mysip");
    expect(slugs(list.notForYou)[0]).toBe("closed-summer-programs");
    expect(slugs(list.notForYou)).toEqual(expect.arrayContaining(["ey-summer-internship", "cmu-riss"]));
    expect(officeFor(facts, "CA")).toBe("office-los-angeles");
  });

  it("Wei Jie: final year, computer science, Iowa, family pays, wants work", () => {
    const list = ask({ after: "work", stage: "university", year: "final", field: "engineering", sponsor: "self", state: "IA" });
    expect(list.first).toEqual([]);
    expect(slugs(list.coming)).toEqual(["khazanah-trainee"]);
    expect(slugs(list.anyTime)).toEqual(expect.arrayContaining(["ey-summer-internship", "teach-for-malaysia", "shell-graduate-programme", "mqa-degree-check", "engineers-bem"]));
    expect(JSON.stringify(list)).not.toMatch(/jpa-work-abroad|mara-/);
    expect(officeFor(facts, "IA")).toBe("office-new-york");
  });

  it("Priya: first year of an American degree programme in Malaysia, wants money", () => {
    const list = ask({ after: "money", stage: "malaysia", year: "first" });
    expect(slugs(list.coming)).toContain("iowa-state-adtp");
    // Her page of JPA's speaks of school leavers and of the US "subject to current policy": hers to ask, not ours to refuse.
    expect(slugs(list.anyTime)).toEqual(expect.arrayContaining(["khazanah-first-degree", "jpa-national-programme"]));
    expect(slugs(list.notForYou)).toEqual(expect.arrayContaining(["mara-overseas", "fulbright-malaysia", "kings-scholarship", "khazanah-phd"]));
    expect(list.askOffice).toBe(false);
  });
});

describe("what a list never does", () => {
  const some = <T,>(values: readonly T[]): (T | undefined)[] => [undefined, ...values];
  it("puts a closed fact among the open ones, loses one, or shows it twice, for any answers", () => {
    for (const after of [...FACT_TOPICS, "closing" as const])
      for (const stage of some(FACT_STAGES))
        for (const year of some(FACT_YEARS))
          for (const field of some(FACT_FIELDS))
            for (const sponsor of some(FACT_SPONSORS)) {
              const list = ask({ after, stage, year, field, sponsor });
              const open = [...list.first, ...list.coming, ...list.anyTime];
              if (open.some((f) => f.answer === "no")) throw new Error(`closed fact shown as open: ${JSON.stringify({ after, stage, year, field, sponsor })}`);
              const all = slugs([...open, ...list.notForYou]);
              if (new Set(all).size !== all.length) throw new Error(`shown twice: ${JSON.stringify({ after, stage, year, field, sponsor })}`);
              for (const f of [...list.coming, ...list.anyTime]) if (mismatch(f, { stage, year, field, sponsor })) throw new Error(`${f.slug} doesn't fit`);
            }
  });

  it("shows a date that is over as coming", () => {
    const list = ask({ after: "work", stage: "university", year: "final" }, "2027-01-01");
    expect(slugs(list.coming)).not.toContain("khazanah-trainee");
    expect(slugs(list.anyTime)).toContain("khazanah-trainee");
  });

  it("starts before the student has said what they are after", () => {
    expect(ask({ stage: "university" })).toMatchObject({ first: [], coming: [], anyTime: [], notForYou: [], nothing: false });
  });
});

describe("the edges", () => {
  it("the last year at a community college is the second, so a summer after it still counts", () => {
    const summer = (year: Answers["year"]) => slugs(ask({ after: "summer", stage: "community_college", year }).coming);
    expect(summer("final")).toEqual(expect.arrayContaining(summer("second")));
    expect(mismatch({ for: { year: ["second"] } }, { stage: "university", year: "final" })).toBe("year");
  });
  it("a year says nothing about a Master's student or a graduate", () => {
    expect(mismatch({ for: { year: ["final"] } }, { stage: "graduate", year: "first" })).toBeUndefined();
    expect(mismatch({ for: { year: ["final"] } }, { stage: "university", year: "first" })).toBe("year");
  });
  it("another sponsor's rules stay out, and an unknown sponsor is sent to ask", () => {
    const list = ask({ after: "sponsor", sponsor: "mara" });
    expect(slugs([...list.coming, ...list.anyTime, ...list.notForYou]).filter((s) => s.startsWith("jpa"))).toEqual([]);
    const other = ask({ after: "sponsor", sponsor: "other" });
    expect(other).toMatchObject({ askSponsor: "other", nothing: true });
  });
  it("without a sponsor answer, sponsors' rules only show to those who ask for them", () => {
    expect(JSON.stringify(slugs(ask({ after: "work", stage: "university", year: "final" }).anyTime))).not.toContain("jpa");
    expect(slugs(ask({ after: "sponsor" }).anyTime)).toEqual(expect.arrayContaining(["jpa-rules", "mara-loan-reduction"]));
  });
  it("shows only the office of the student's own state", () => {
    const papers = slugs(ask({ after: "papers", state: "TX" }).anyTime);
    expect(papers.filter((s) => /^(office|passport)-/.test(s))).toEqual(["office-washington", "passport-washington"]);
  });
  it("every state has exactly one office", () => {
    for (const state of US_STATES) expect(facts.filter((f) => f.slug.startsWith("office-") && f.for.state?.includes(state)), state).toHaveLength(1);
  });
  it("'show me what's closing' gives dates only, soonest first", () => {
    const list = ask({ after: "closing", stage: "university" });
    expect(list.anyTime).toEqual([]);
    expect(list.notForYou).toEqual([]);
    expect(list.coming.length).toBeGreaterThan(5);
    expect(slugs(list.coming).slice(0, 2).sort()).toEqual(["khazanah-trainee", "penang-zakat-grant"]);
  });
});

describe("the questions", () => {
  it("are only the ones that change the list", () => {
    expect(questionsFor(facts, {})).toEqual([]);
    expect(questionsFor(facts, { after: "summer" })).toEqual(["stage", "year", "field", "sponsor", "state"]);
    expect(questionsFor(facts, { after: "papers", stage: "university" })).toEqual(["stage", "state"]);
    expect(questionsFor(facts, { after: "work", stage: "graduated" })).toContain("sponsor");
    expect(questionsFor(facts, { after: "money", stage: "graduate" })).not.toContain("year");
    expect(questionsFor(facts, { after: "transfer", stage: "malaysia" })).not.toContain("state");
  });
  it("never go beyond six with the first one, and never ask about a person's status or money", () => {
    for (const after of [...FACT_TOPICS, "closing" as const]) expect(questionsFor(facts, { after }).length).toBeLessThanOrEqual(5);
  });
});
