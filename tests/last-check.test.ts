import { describe, expect, it } from "vitest";
import { lastCheckLabel } from "../src/lib/last-check";

describe("lastCheckLabel", () => {
  it("says not run yet when there are no runs", () => {
    expect(lastCheckLabel([])).toBe("Last automatic check: not run yet");
  });
  it("formats the newest run's date", () => {
    expect(
      lastCheckLabel([
        { startedAt: "2027-01-05T03:00:00Z" },
        { startedAt: "2027-02-01T03:00:00Z", finishedAt: "2027-02-01T03:04:00Z" },
      ]),
    ).toBe("Last automatic check: 1 Feb 2027");
  });
  it("ignores unparseable dates", () => {
    expect(lastCheckLabel([{ startedAt: "nope" }])).toBe("Last automatic check: not run yet");
  });
});
