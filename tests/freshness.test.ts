import { describe, expect, it } from "vitest";
import { freshness } from "../src/lib/freshness";

describe("freshness", () => {
  it("formats the checked date and is not overdue inside the review window", () => {
    const f = freshness({ lastVerified: "2026-10-09", reviewEveryDays: 90 }, "2026-12-21");
    expect(f.checkedText).toBe("Checked 9 Oct 2026");
    expect(f.checkedIso).toBe("2026-10-09");
    expect(f.overdue).toBe(false);
    expect(f.dueText).toBeUndefined();
    expect(f.updatedText).toBeUndefined();
  });

  it("shows Updated when present", () => {
    const f = freshness({ lastVerified: "2026-10-09", updated: "2026-12-21", reviewEveryDays: 90 }, "2026-12-21");
    expect(f.updatedText).toBe("Updated 21 Dec 2026");
    expect(f.updatedIso).toBe("2026-12-21");
  });

  it("is not overdue on the due day itself, and overdue the day after", () => {
    const input = { lastVerified: "2026-01-01", reviewEveryDays: 30 };
    expect(freshness(input, "2026-01-31").overdue).toBe(false);
    const f = freshness(input, "2026-02-01");
    expect(f.overdue).toBe(true);
    expect(f.dueText).toBe("Due for a re-check since 31 Jan 2026. Confirm with the official sources below.");
  });

  it("accepts YAML Date objects", () => {
    const f = freshness({ lastVerified: new Date("2026-12-21T00:00:00Z"), reviewEveryDays: 90 }, new Date("2027-04-01T10:00:00Z"));
    expect(f.checkedText).toBe("Checked 21 Dec 2026");
    expect(f.overdue).toBe(true);
    expect(f.dueIso).toBe("2027-03-21");
  });
});
