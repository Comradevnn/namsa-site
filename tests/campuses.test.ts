// The campuses: one line each in src/lib/campuses.ts, and everything that is made from it.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CAMPUS_IDS, CAMPUSES, campusAlso, campusRoute, campusState, campusTitle, findCampuses, fitsStage, isTwoYear, movedTo } from "../src/lib/campuses";
import { campusFacts, factRead, oldestReading, STALE_AFTER_DAYS } from "../src/lib/facts";
import { addDays } from "../src/lib/dates";
import { freshness } from "../src/lib/freshness";
import { renderBody } from "../src/lib/markdown-sections";
import type { Fact } from "../src/lib/schemas";

const facts = readdirSync("src/content/facts").map((f) => JSON.parse(readFileSync(`src/content/facts/${f}`, "utf8")) as Fact).filter((f) => f.status === "published");
const NOTES = "src/content/pages/campus";
const notes = readdirSync(NOTES);

describe("every campus", () => {
  it("stands in the list by name", () => {
    const names = CAMPUS_IDS.map((id) => CAMPUSES[id].name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, "en")));
    expect(new Set(names).size).toBe(names.length);
    for (const id of CAMPUS_IDS) expect(campusState(id), id).toMatch(/^[A-Z]/);
  });
  it("has four to ten facts of its own, called after it, so that each card's old address finds it", () => {
    for (const id of CAMPUS_IDS) {
      const own = campusFacts(facts, id);
      expect(own.length, id).toBeGreaterThan(3);
      expect(own.length, id).toBeLessThanOrEqual(10); // only what is different there
      for (const { slug } of own) expect(movedTo(`#f-${slug}`), slug).toBe(`${id}/#f-${slug}`);
    }
  });
  it("may have sentences of our own, for its page only, and they name no facts", async () => {
    for (const file of notes) {
      const id = CAMPUS_IDS.find((c) => `${c}.md` === file);
      expect(id, `${file} belongs to no campus`).toBeDefined();
      const { parts, headings } = await renderBody(readFileSync(`${NOTES}/${file}`, "utf8"), file, []);
      expect(parts.length, file).toBe(1);
      expect(headings, file).toEqual([]);
    }
    expect(existsSync("src/content/pages/topics/campus.md")).toBe(true);
  });
});

describe("a community college", () => {
  it("is offered to its own students only, and a university to everybody else's", () => {
    const at = (stage?: Parameters<typeof fitsStage>[1]) => CAMPUS_IDS.filter((id) => fitsStage(id, stage));
    expect(at("community_college")).toEqual(CAMPUS_IDS.filter(isTwoYear));
    expect(at("community_college")).toContain("green-river");
    for (const stage of ["university", "graduate"] as const) expect(at(stage)).toEqual(CAMPUS_IDS.filter((id) => !isTwoYear(id)));
    // Without an answer, and after a degree (an associate degree is one), any campus can be theirs.
    for (const stage of [undefined, "graduated"] as const) expect(at(stage)).toEqual(CAMPUS_IDS);
    expect(at("malaysia")).toEqual([]);
  });
});

describe("an old address of the one page", () => {
  it("leads to the campus, or to the card on its page", () => {
    expect(movedTo("#penn-state")).toBe("penn-state/");
    expect(movedTo("#f-penn-state-cpt")).toBe("penn-state/#f-penn-state-cpt");
    expect(movedTo("ucla")).toBe("ucla/");
  });
  it("stays where it is when it means none", () => {
    for (const hash of ["", "#", "#main", "#yours-isn-t-here", "#hogwarts", "#f-", "#f-penn", "#penn-state/../../x", "#//example.org", "#%E0%A4%A"]) expect(movedTo(hash), hash).toBeUndefined();
  });
});

describe("the field on the way in", () => {
  it("finds a campus by its name, its town, its state and what students call it", () => {
    expect(findCampuses("ohio")).toEqual(["ohio-state"]);
    expect(findCampuses("  Ohio St ")).toEqual(["ohio-state"]);
    expect(findCampuses("ames")).toEqual(["iowa-state"]);
    expect(findCampuses("community college")).toEqual(CAMPUS_IDS.filter(isTwoYear));
    expect(findCampuses("UCSD")).toEqual(["uc-san-diego"]);
    expect(findCampuses("university of california, berkeley")).toEqual(["uc-berkeley"]);
    expect(findCampuses("california")).toEqual(expect.arrayContaining(["uc-berkeley", "uc-san-diego", "ucla"]));
    for (const id of CAMPUS_IDS) for (const name of [CAMPUSES[id].name, campusTitle(id), campusState(id), ...campusAlso(id)]) expect(findCampuses(name), name).toContain(id);
  });
  it("shows all while nothing is asked, and none when nothing fits", () => {
    for (const typed of ["", "   ", "university of", "?!"]) expect(findCampuses(typed), typed).toBeUndefined();
    expect(findCampuses("hogwarts")).toEqual([]);
    expect(findCampuses("ohio hogwarts")).toEqual([]);
  });
});

describe("a campus nobody has read again", () => {
  it("says so: the page after 60 days, each card after 120", () => {
    const readOn = "2026-12-26";
    const page = (today: string) => freshness({ lastVerified: oldestReading([{ readOn: "2027-01-05" }, { readOn }]), reviewEveryDays: 60 }, today);
    expect(page(addDays(readOn, 60)).overdue).toBe(false);
    expect(page(addDays(readOn, 61)).dueText).toMatch(/^Due for a re-check since/);
    expect(factRead({ readOn }, addDays(readOn, STALE_AFTER_DAYS)).stale).toBe(false);
    expect(factRead({ readOn }, addDays(readOn, STALE_AFTER_DAYS + 1)).text).toBe("Read on 26 Dec 2026: check the page first");
  });
  it("has one address, and its page stands under the way in", () => {
    for (const id of CAMPUS_IDS) expect(campusRoute(id)).toBe(`/resources/campus/${id}/`);
  });
});
