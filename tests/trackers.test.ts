import { describe, expect, it } from "vitest";
import { diffEvidence, suggestStatus, trackerEvidence, trackerHash } from "../pipeline/trackers";

describe("tracker evidence", () => {
  it("keeps legal, status and dated sentences, not page stamps", () => {
    expect(
      trackerEvidence([
        "The court vacated the rule. Our team loves coffee.",
        "A hearing is set for January 12, 2027.",
        "Last updated: December 20, 2026",
        "© 2026 Example fees",
        "Leave a comment",
        "Published proposed rule opens for comment.",
        "Enjoy your vacation.",
      ]),
    ).toEqual(["The court vacated the rule.", "A hearing is set for January 12, 2027.", "Published proposed rule opens for comment."]);
  });
  it("diffs and hashes without caring about order", () => {
    expect(diffEvidence(["a", "b"], ["b", "c", "c"])).toEqual({ added: ["c"], removed: ["a"] });
    expect(trackerHash(["a", "b"])).toBe(trackerHash(["b", "a"]));
    expect(trackerHash(["a"])).not.toBe(trackerHash(["b"]));
  });
});

describe("status suggestion", () => {
  it.each([
    ["The court vacated the rule on May 5, 2027.", "vacated"],
    ["A judge enjoined the rule.", "paused_by_court"],
    ["The court granted a preliminary injunction.", "paused_by_court"],
    ["The court stayed the effective date.", "paused_by_court"],
    ["DHS withdrew the proposal.", "withdrawn"],
    ["The agency rescinded the guidance.", "withdrawn"],
  ])("%s -> %s", (text, expected) => {
    expect(suggestStatus([text])).toBe(expected);
  });
  it.each([
    "The court denied the motion to vacate.",
    "The judge declined to enjoin the rule.",
    "The rule was not vacated.",
    "The injunction was lifted.",
    "The court didn't stay the rule.",
    "Plaintiffs asked the court to vacate the rule.",
    "The court may enjoin the rule.",
    "Students may stay in the country for the length of stay shown.",
    "The fee is $100.",
  ])("suggests nothing for: %s", (text) => {
    expect(suggestStatus([text])).toBeUndefined();
  });
  it("suggests nothing when two families appear or one unit is negated", () => {
    expect(suggestStatus(["The rule was vacated.", "The rule was enjoined."])).toBeUndefined();
    expect(suggestStatus(["The rule was vacated.", "The appeals court did not vacate it."])).toBeUndefined();
    expect(suggestStatus([])).toBeUndefined();
  });
});
