import { describe, expect, it } from "vitest";
import { addDays, daysBetween, formatDate, isoDay, lastUsDay, localDay, relativeDays } from "../src/lib/dates";

describe("today", () => {
  it("is still the deadline day on its last evening anywhere in the US", () => {
    expect(lastUsDay(new Date("2027-02-02T00:10:00Z"))).toBe("2027-02-01"); // 7:10 pm in New York on 1 Feb
    expect(lastUsDay(new Date("2027-02-02T09:59:00Z"))).toBe("2027-02-01"); // 11:59 pm in Honolulu
    expect(lastUsDay(new Date("2027-02-02T10:00:00Z"))).toBe("2027-02-02");
  });
  it("is the visitor's own calendar day in the browser", () => {
    expect(localDay(new Date(2027, 0, 5, 23, 59))).toBe("2027-01-05");
  });
});

describe("formatDate", () => {
  it("formats a YYYY-MM-DD string without a leading zero", () => {
    expect(formatDate("2027-02-01")).toBe("1 Feb 2027");
  });
  it("formats a Date at UTC midnight (YAML dates)", () => {
    expect(formatDate(new Date("2026-10-09T00:00:00Z"))).toBe("9 Oct 2026");
  });
  it("uses the UTC day of a timestamp", () => {
    expect(formatDate("2026-12-31T23:30:00Z")).toBe("31 Dec 2026");
  });
  it("throws on a non-date", () => {
    expect(() => formatDate("soon")).toThrow();
  });
});

describe("day arithmetic", () => {
  it("counts whole days across a year end", () => {
    expect(daysBetween("2026-12-21", "2027-01-02")).toBe(12);
    expect(daysBetween("2027-01-02", "2026-12-21")).toBe(-12);
  });
  it("adds days and returns YYYY-MM-DD", () => {
    expect(addDays("2026-10-09", 90)).toBe("2027-01-07");
    expect(isoDay(new Date("2026-10-09T00:00:00Z"))).toBe("2026-10-09");
  });
});

describe("relativeDays", () => {
  it("names today, tomorrow and yesterday", () => {
    expect(relativeDays("2026-12-21", "2026-12-21")).toBe("today");
    expect(relativeDays("2026-12-22", "2026-12-21")).toBe("tomorrow");
    expect(relativeDays("2026-12-20", "2026-12-21")).toBe("yesterday");
  });
  it("counts days ahead and behind", () => {
    expect(relativeDays("2027-01-02", "2026-12-21")).toBe("in 12 days");
    expect(relativeDays("2026-12-01", "2026-12-21")).toBe("20 days ago");
  });
});
