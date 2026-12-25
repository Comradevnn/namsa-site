import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { factEvents, feedFacts } from "../src/lib/list-calendar";
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import ICAL from "ical.js";
import EligibilityMark from "../src/components/EligibilityMark.astro";
import { buildCalendar, deadlineUids, escapeText, foldLine } from "../src/lib/ics";
import { F1_TEXT } from "../src/lib/f1-text";
import { selectPublished, type PublishedProgram } from "../src/lib/program-directory";
import { loadFixtureChecks, loadFixturePrograms } from "../src/lib/program-fixtures";
import { F1_LABELS, factSchema, type Program } from "../src/lib/schemas";

const programs = loadFixturePrograms();
const published = selectPublished(programs, loadFixtureChecks());
const summer = published.find((p) => p.program.slug === "example-summer-session")!;
const withProgram = (over: Partial<Program>): PublishedProgram => ({ ...summer, program: { ...summer.program, ...over } });
const deadline = (label: string, date: string | null, rolling = false) => ({ label, date, rolling, rawText: "", quote: "" });

const parse = (ics: string) => new ICAL.Component(ICAL.parse(ics));
const eventsOf = (ics: string) => parse(ics).getAllSubcomponents("vevent");
const value = (e: ICAL.Component, name: string) => String(e.getFirstPropertyValue(name));

describe("buildCalendar", () => {
  it("names the feed, asks for a 12 hour refresh and uses CRLF only", () => {
    const ics = buildCalendar("Summer Programs", [summer]);
    const cal = parse(ics);
    expect(cal.getFirstPropertyValue("version")).toBe("2.0");
    expect(cal.getFirstPropertyValue("calscale")).toBe("GREGORIAN");
    expect(cal.getFirstPropertyValue("method")).toBe("PUBLISH");
    expect(cal.getFirstPropertyValue("prodid")).toBeTruthy();
    expect(cal.getFirstPropertyValue("x-wr-calname")).toBe("NAMSA deadlines: Summer Programs");
    expect(ics).toContain("\r\nREFRESH-INTERVAL;VALUE=DURATION:PT12H\r\n");
    expect(ics).toContain("\r\nX-PUBLISHED-TTL:PT12H\r\n");
    expect(ics.replaceAll("\r\n", "")).not.toMatch(/[\r\n]/);
  });

  it("makes one all-day, transparent event per dated deadline, past ones too", () => {
    const ics = buildCalendar("x", [
      withProgram({
        deadlines: [deadline("Old round", "2020-12-31"), deadline("Rolling", null, true), deadline("No date", null)],
      }),
    ]);
    const [event, ...rest] = eventsOf(ics);
    expect(rest).toHaveLength(0);
    expect(ics).toContain("DTSTART;VALUE=DATE:20201231\r\n");
    expect(ics).toContain("DTEND;VALUE=DATE:20210101\r\n");
    expect(value(event!, "transp")).toBe("TRANSPARENT");
    expect(value(event!, "summary")).toBe("Example Summer Session: Old round");
  });

  it("describes the program with its source and checked line", () => {
    const [event] = eventsOf(buildCalendar("x", [summer]));
    expect(value(event!, "description").split("\n")).toEqual([
      "Example University",
      "F-1 students: Open to F-1 students",
      `Source: ${summer.program.f1.sourceUrl}`,
      `Official page: ${summer.program.officialUrl}`,
      summer.check.text,
      "Confirm the date on the official page before you rely on it.",
    ]);
    expect(value(event!, "url")).toBe(summer.program.officialUrl);
    const [noSource] = eventsOf(buildCalendar("x", [withProgram({ f1: { label: "unclear" } })]));
    expect(value(noSource!, "description")).toContain(`Source: ${summer.program.officialUrl}`);
  });

  it("uses the badge wording of EligibilityMark", async () => {
    const container = await AstroContainer.create();
    for (const label of F1_LABELS) {
      expect(await container.renderToString(EligibilityMark, { props: { label } })).toContain(F1_TEXT[label]);
    }
  });

  it("gives stable UIDs, numbering repeated labels in file order", () => {
    const list = [deadline("Fall (priority)", null), deadline("Fall priority", "2027-03-01"), deadline("Fall priority 2", "2027-04-01")];
    const uids = deadlineUids("p", list);
    expect(uids).toEqual([
      "p-fall-priority@namsa-resource-hub",
      "p-fall-priority-2@namsa-resource-hub",
      "p-fall-priority-2-2@namsa-resource-hub",
    ]);
    const before = eventsOf(buildCalendar("x", [withProgram({ slug: "p", deadlines: list })])).map((e) => value(e, "uid"));
    expect(before).toEqual(uids.slice(1));
    // A moved date, a later build or a new check keeps the UID.
    const moved = list.map((d) => (d.date ? { ...d, date: "2027-05-05" } : d));
    const after = eventsOf(buildCalendar("y", [withProgram({ slug: "p", deadlines: moved, verifiedAt: "2027-01-01" })]));
    expect(after.map((e) => value(e, "uid")).sort()).toEqual([...before].sort());
  });

  it("takes SEQUENCE from verifiedAt and DTSTAMP from the build, so any later copy reads as newer", () => {
    const at = (verifiedAt: string, now = "2026-12-21T07:30:00.123Z") => buildCalendar("x", [withProgram({ verifiedAt })], new Date(now));
    expect(at("2026-12-01")).toBe(at("2026-12-01"));
    expect(at("2026-12-01")).toContain("\r\nSEQUENCE:334\r\n");
    expect(at("2026-12-01")).toContain("\r\nDTSTAMP:20261221T073000Z\r\n");
    expect(at("2026-12-02")).toContain("\r\nSEQUENCE:335\r\n");
    expect(at("2025-06-01")).toContain("\r\nSEQUENCE:0\r\n");
  });

  it("escapes text, and crawled text cannot add an event or a line", () => {
    const evil = "A\\B; C, D\r\nBEGIN:VEVENT\rUID:x\nEND:VEVENT\u0000\u0007\u2028BEGIN:VEVENT";
    const ics = buildCalendar(evil, [
      withProgram({ name: evil, org: evil, officialUrl: "https://example.org/a\r\nBEGIN:VEVENT", deadlines: [deadline(evil, "2027-01-02")] }),
    ]);
    const all = eventsOf(ics);
    expect(all).toHaveLength(1);
    expect(ics.split("\r\n").filter((l) => l === "BEGIN:VEVENT")).toHaveLength(1);
    // eslint-disable-next-line no-control-regex
    expect(ics.replaceAll("\r\n", "")).not.toMatch(/[\u0000-\u001F\u007F\u2028]/);
    expect(value(all[0]!, "summary")).toContain("A\\B; C, D\nBEGIN:VEVENT\nUID:x");
    expect(value(all[0]!, "url")).toBe("https://example.org/aBEGIN:VEVENT");
    expect(escapeText("a\\b;c,d\ne")).toBe("a\\\\b\\;c\\,d\\ne");
  });

  it("folds at 75 octets without splitting a character", () => {
    const name = "Éducation 奨学金 🎓 ".repeat(20).trim();
    const ics = buildCalendar("x", [withProgram({ name })]);
    const encoder = new TextEncoder();
    for (const line of ics.split("\r\n")) {
      expect(encoder.encode(line).length).toBeLessThanOrEqual(75);
      // A split surrogate pair or UTF-8 sequence would not survive this round trip.
      expect(new TextDecoder().decode(encoder.encode(line))).toBe(line);
    }
    expect(value(eventsOf(ics)[0]!, "summary")).toBe(`${name}: Early registration`);
    expect(foldLine("a".repeat(75))).toBe("a".repeat(75));
    expect(foldLine("a".repeat(76))).toBe(`${"a".repeat(75)}\r\n a`);
  });

  it("is a valid calendar with no events", () => {
    const ics = buildCalendar("Exchange Programs", []);
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(eventsOf(ics)).toHaveLength(0);
    // RFC 5545 §3.6: at least one component, and it must parse.
    expect(new ICAL.Component(ICAL.parse(ics)).getAllSubcomponents().map((c) => c.name)).toEqual(["vtimezone"]);
  });

  it("never holds a draft or archived program", () => {
    const hidden = (["draft", "archived"] as const).map((status) => ({ ...summer.program, slug: status, name: `Hidden ${status}`, status }));
    const ics = buildCalendar("All", selectPublished([...hidden, summer.program], {}));
    expect(ics).not.toContain("Hidden");
    expect(eventsOf(ics)).toHaveLength(summer.program.deadlines.length);
  });
});

describe("the facts in the feeds", () => {
  const facts = readdirSync("src/content/facts").map((f) => factSchema.parse(JSON.parse(readFileSync(`src/content/facts/${f}`, "utf8"))));
  const now = new Date("2026-12-24T12:00:00Z");
  const feed = (approved: string[] = [], topic?: "summer") => buildCalendar("All", [], now, factEvents(feedFacts(facts, new Set(approved), topic), "2026-12-24", now));
  it("carry the dates the pages show, each with the day it was read", () => {
    const ics = feed();
    expect(ics).toContain("DTSTART;VALUE=DATE:20270115");
    expect(ics.replace(/\r\n /g, "")).toContain("Read on 24 Dec 2026");
    expect(ics.split("BEGIN:VEVENT").length - 1).toBe(factEvents(feedFacts(facts, new Set()), "2026-12-24", now).length);
  });
  it("leave out what isn't for us, past dates, other topics, and what an approved program already says", () => {
    expect(feedFacts(facts, new Set()).some((f) => f.answer === "no")).toBe(false);
    expect(feed()).not.toContain("DTSTART;VALUE=DATE:20260815");
    expect(feed([], "summer")).not.toContain("khazanah-trainee");
    expect(feed(["cshl-urp"])).not.toContain("UID:cshl-urp-");
    expect(feed()).toContain("UID:cshl-urp-");
  });
});
