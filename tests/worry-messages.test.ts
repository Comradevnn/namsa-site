import { describe, expect, it } from "vitest";
import { pageSchema } from "../src/lib/schemas";
import { blanksOf, shownBlank, splitBlanks } from "../src/lib/worry-messages";

const message = { to: "Your international office", subject: "Classes, [your name]", text: "Hello,\n\nI'm [your name], [student number]. Can we talk?\n\n[your name]" };
const parse = (worry: object) =>
  pageSchema.safeParse({
    slug: "w", title: "W", description: "D", lastVerified: "2026-12-25", reviewEveryDays: 60, sources: [],
    worry: { part: "school", say: ["x"], ...worry },
  });
const accepts = (over: object) => parse({ messages: [{ ...message, ...over }] }).success;

describe("the blanks", () => {
  it("lists each once, the subject's first", () => {
    expect(blanksOf(message)).toEqual(["your name", "student number"]);
    expect(blanksOf({ text: "None [] here" })).toEqual([]);
  });
  it("cuts a text without losing anything", () => {
    expect(splitBlanks("[a] b\n[c]")).toEqual([{ kind: "blank", blank: "a" }, { kind: "text", text: " b\n" }, { kind: "blank", blank: "c" }]);
    expect(splitBlanks(message.text).map((p) => (p.kind === "text" ? p.text : shownBlank(p.blank))).join("")).toBe(message.text);
  });
  it("shows the typed words as they are, and an empty blank in its brackets", () => {
    expect(shownBlank("your name", "  ")).toBe("[your name]");
    expect(shownBlank("your name")).toBe("[your name]");
    expect(shownBlank("your name", " $& <b>[x]</b> ")).toBe("$& <b>[x]</b>");
  });
});

describe("the schema", () => {
  it("takes a message, with or without a subject, and a page without any", () => {
    expect(accepts({})).toBe(true);
    expect(accepts({ subject: undefined })).toBe(true);
    expect(accepts({ subject: "Hello [your name]", text: "Can we talk?" })).toBe(true);
    expect(parse({}).success).toBe(true);
  });
  it.each([
    ["no blank", { subject: undefined, text: "Can we talk?" }],
    ["an open bracket", { text: "I'm [your name" }],
    ["an empty blank", { text: "I'm [your name] []" }],
    ["an email address", { text: "[your name], me@example.org" }],
    ["a phone number", { text: "[your name], +1 202 555 0100" }],
    ["a phone number in the subject", { subject: "(202) 555-0100" }],
    ["a street address", { text: "[your name], 12 Long Oak Street" }],
    ["no reader", { to: " " }],
    ["a field we don't know", { from: "me" }],
    ["701 characters", { text: `[a]${"x".repeat(698)}` }],
  ])("refuses %s", (_, over) => {
    expect(accepts(over)).toBe(false);
  });
  it("takes 700 characters, money and dates in words", () => {
    expect(accepts({ text: `[a]${"x".repeat(697)}` })).toBe(true);
    expect(accepts({ text: "[your name]: $1,200 by 5 January 2027, 12 credits" })).toBe(true);
  });
  it("refuses an empty list, and a wish the counsellor doesn't have", () => {
    expect(parse({ messages: [] }).success).toBe(false);
    expect(parse({ list: "money" }).success).toBe(true);
    for (const list of ["worry", "closing", "love"]) expect(parse({ list }).success).toBe(false);
  });
});
