// Sentences a second reviewer used to turn the rules around. A firm label, open or restricted, needs a plain
// sentence of its own and nothing else on the page that may take it back.
import { describe, expect, it } from "vitest";
import { classifyF1 } from "../pipeline/classify";
import { extractDeadlines } from "../pipeline/dates";
import { collectEvidence, evidenceHash } from "../pipeline/evidence";
import { extractStatus } from "../pipeline/status";

const TODAY = "2026-12-21";
const page = (...lines: string[]) => classifyF1(collectEvidence(lines));
const OPEN = "International students are eligible to apply.";

describe("a firm open", () => {
  it.each([
    "Applicants must be permanent residents.",
    "Applicants must be citizens.",
    "Applicants must hold a U.S. passport.",
    "A green card is required.",
    "F-1 and J-1 students are not eligible.",
    "Participants must be on a J-1 visa.",
    "Students who require visa sponsorship are not eligible.",
    "The program is closed to international students.",
    "International students are not allowed.",
    "Overseas students cannot apply.",
    "Foreign nationals are not permitted at the laboratory.",
    "We only accept applicants from the United States.",
    "Applicants must be Pell Grant eligible.",
    "A security clearance is required.",
    "Applicants must have unrestricted work authorization.",
    "Eligibility: US citizen or permanent resident",
    "US citizen or permanent resident",
    "US Citizenship: Yes",
    "Americans only.",
  ])("does not stand beside %j", (limit) => {
    const r = page(OPEN, limit);
    expect(r.label).toBe("check_with_program");
    expect(r.flags).toContain("conflicting_statements");
  });

  it("quotes the limit, whole, when it takes an open back", () => {
    expect(page("U.S. citizenship is not required.", "Applicants must be permanent residents.").quote).toBe("Applicants must be permanent residents.");
  });

  it.each([
    "International students must submit TOEFL scores.",
    "International students need to contact their international office about CPT.",
    "All applicants must submit transcripts.",
    "Foreign students are eligible only if they are currently enrolled full-time at a U.S. college on a student visa.",
    "The university does not discriminate on the basis of national origin, race or citizenship.",
    "Whether or not you are a U.S. citizen, you need two letters.",
  ])("stands beside %j", (sentence) => {
    expect(page(OPEN, sentence)).toMatchObject({ label: "open", strong: true, quote: OPEN });
  });

  it("reads the answer beside a question or a label", () => {
    expect(page("Open to international students", "No").label).toBe("unclear");
    expect(page("Open to international students", "Yes")).toMatchObject({ label: "open", strong: true });
    expect(page("International students may apply", "No").label).toBe("unclear");
  });

  it.each(["Open to international scholars.", "International students are eligible for the scholarship.", "International students are welcome to attend."])("is not made of %j", (text) => {
    expect(page(text).strong).toBe(false);
  });

  it("is not a list of what the program isn't", () => {
    expect(page("This program is not:", "Open to international students").label).toBe("unclear");
    expect(page("Other programs you may like:", "Open to international students").label).toBe("unclear");
  });

  it("is not even a hint when a green card is asked for, or when it's about something else", () => {
    expect(page("U.S. citizenship is not required, but permanent residency is.").label).not.toBe("open");
    expect(page("International students are welcome to join the mailing list for future opportunities.").label).toBe("unclear");
    expect(page("International students are considered out-of-state.").label).toBe("unclear");
  });
});

describe("a firm restricted", () => {
  it.each([
    "Applicants must be U.S. citizens or full-time students at a U.S. university.",
    "Applicants must be U.S. citizens or have an I-20 from a U.S. university.",
    "Applicants must be citizens of the United States or Malaysia.",
    "Open to US citizens, permanent residents, and students from around the world.",
    "The program is open to U.S. citizens and nationals of other countries.",
    "The faculty mentor must be a U.S. citizen or permanent resident.",
    "At least one team member must be a U.S. citizen.",
    "Study abroad participants must be U.S. citizens to enter Cuba.",
    "Applicants must be non-U.S. citizens.",
    "Only non-U.S. citizens may apply.",
    "Citizenship: U.S. citizen, permanent resident, other",
    "U.S. citizens only: attach a copy of your passport.",
    "International students cannot participate in the program without CPT authorization.",
    "International students cannot apply to the program directly and must be nominated by their university.",
    "International students are not eligible to enroll in online courses.",
    "International students who have not completed one year of study are not eligible to apply.",
    "International students at non-U.S. institutions cannot apply.",
    "International students are not accepted for the fall session.",
    "We do not consider international students separately.",
  ])("is not made of %j", (text) => {
    const r = page(text);
    expect(r.label === "restricted" && r.strong).toBe(false);
  });

  it("is not one way of several in a list", () => {
    expect(page("Applicants must meet one of the following requirements:", "U.S. citizen", "Enrolled full time at a U.S. university").strong).toBe(false);
    expect(page("Applicants must be:", "U.S. citizens; or", "Full-time students at an accredited U.S. university").strong).toBe(false);
    expect(page("Applicants must be:", "A citizen of the United States; or", "A permanent resident of the United States")).toMatchObject({ label: "restricted", strong: true });
  });

  it.each([
    "Applicants must be U.S. citizens, U.S. nationals, or permanent residents of the United States.",
    "You must be a U.S. citizen or legal permanent resident (green card holder).",
    "Applicants must be U.S. citizens or permanent residents and at least 18 years old.",
    "Students must be a citizen or permanent resident of the United States or its possessions.",
    "The program is for U.S. citizens and permanent residents.",
    "International students (F-1 or J-1 visa) are not eligible.",
    "F-1 and J-1 students are not eligible.",
    "International students are not eligible for this program.",
    "Unfortunately, we cannot accept international students at this time.",
  ])("still reads %j", (text) => {
    expect(page(text)).toMatchObject({ label: "restricted", strong: true, quote: text });
  });

  it("reads a status under a heading with no colon", () => {
    expect(page("Eligibility", "U.S. citizen or permanent resident")).toMatchObject({ label: "restricted", strong: true });
  });
});

describe("deadlines", () => {
  const dates = (...lines: string[]) =>
    extractDeadlines(collectEvidence(lines), { today: TODAY, pageText: lines.join("\n") }).deadlines.map((d) => `${d.label}: ${d.date}`);
  it.each<[string, string[]]>([
    ["Applications are due February 1, 2027 for the June 1, 2027 session.", ["Application deadline: 2027-02-01"]],
    ["Apply by February 1, 2027 for the summer program (June 1, 2027 - August 6, 2027).", ["Application deadline: 2027-02-01"]],
    ["Applications are due two weeks before the June 1, 2027 start date.", []],
    ["Selected applicants must accept their offer no later than April 15, 2027.", []],
    ["Accepted students must reply by the May 1, 2027 deadline.", []],
    ["Applicants must be 18 no later than June 1, 2027.", []],
    ["The new application deadline is January 29, 2027, not January 15, 2027.", ["New application deadline: 2027-01-29"]],
    ["The original deadline of January 15, 2027 has been extended to January 29, 2027.", ["Application deadline: 2027-01-29"]],
    ["Application deadline (U.S. citizens): March 1, 2027", ["Application deadline for U.S. citizens: 2027-03-01"]],
    [
      "International students must apply by January 15, 2027; domestic students must apply by March 1, 2027.",
      ["Application deadline for international students: 2027-01-15", "Application deadline for domestic students: 2027-03-01"],
    ],
    [
      "For U.S. citizens, the application deadline is March 1, 2027, and for international students it is January 15, 2027.",
      ["Application deadline for international students: 2027-01-15", "Application deadline for U.S. citizens: 2027-03-01"],
    ],
    ["Applications are due February 1, 2027 and October 1, 2027.", ["Application deadline: 2027-02-01", "Application deadline: 2027-10-01"]],
  ])("reads %j", (text, expected) => {
    expect(dates(text)).toEqual(expected);
  });

  it("takes a time of day beside a bare date, and no date under a whole sentence", () => {
    expect(dates("Application deadline", "February 1, 2027 at 11:59 pm ET")).toEqual(["Application deadline: 2027-02-01"]);
    expect(dates("Applications are due February 1, 2027.", "December 22, 2026")).toEqual(["Application deadline: 2027-02-01"]);
  });

  it("stays quick on an endless line", () => {
    const start = performance.now();
    dates(`Applications are due ${"42 days ".repeat(2500)}`);
    expect(performance.now() - start).toBeLessThan(1500);
  });
});

describe("change detection", () => {
  const hash = (...lines: string[]) => evidenceHash(collectEvidence(lines));
  it.each<[string, string[], string[]]>([
    ["applications have closed", [], ["Applications have closed."]],
    ["applications for a season are closed", [], ["Applications for summer 2027 are now closed."]],
    ["a cancellation in an update", [], ["Updated: the program is cancelled for 2027."]],
    ["positions are filled", [], ["All positions for 2027 have been filled."]],
    ["an answer turns round", ["Can international students apply?", "Yes"], ["Can international students apply?", "No"]],
    ["an answer in the same line turns round", ["Can international students apply? Yes."], ["Can international students apply? No."]],
    ["a list is negated", ["The following students may apply:", "International students"], ["The following students may not apply:", "International students"]],
    [
      "two sessions swap their dates and times",
      ["Session A deadline", "February 1, 2027 at 5 pm", "Session B deadline", "March 1, 2027 at 5 pm"],
      ["Session A deadline", "March 1, 2027 at 5 pm", "Session B deadline", "February 1, 2027 at 5 pm"],
    ],
    ["a date under a term moves", ["Application deadlines", "Fall", "March 1, 2027"], ["Application deadlines", "Fall", "February 1, 2027"]],
    ["cost and stipend swap", ["Program cost", "$6,000", "Stipend", "$5,000"], ["Program cost", "$5,000", "Stipend", "$6,000"]],
    ["an ordinal date moves", ["Send your form by February 1st."], ["Send your form by February 5th."]],
  ])("sees that %s", (_, before, after) => {
    expect(hash(...before)).not.toBe(hash(...after));
  });

  it.each([
    ["Applications close in 42 days.", "Applications close in 41 days."],
    ["42 days until the deadline", "41 days until the deadline"],
    ["42 days, 3 hours, 5 minutes until the application deadline", "41 days, 2 hours, 9 minutes until the application deadline"],
    ["Today is December 21, 2026", "Today is December 22, 2026"],
    ["This page was last updated on December 21, 2026.", "This page was last updated on December 22, 2026."],
    ["Monday, December 21, 2026 10:15 AM", "Tuesday, December 22, 2026 10:16 AM"],
  ])("does not call %j a change the next day", (today, tomorrow) => {
    expect(hash("Application deadline: February 1, 2027", today)).toBe(hash("Application deadline: February 1, 2027", tomorrow));
  });
});

describe("application status", () => {
  const status = (...lines: string[]) => extractStatus(collectEvidence(lines), TODAY).status;
  it.each([
    ["Applications have closed.", "closed"],
    ["Applications are no longer being accepted.", "closed"],
    ["The application period has ended.", "closed"],
    ["Applications are being accepted.", "open"],
    ["The application portal is now open.", "open"],
    ["Applications are now open for Summer 2026.", "unknown"],
    ["The 2020 program was cancelled due to COVID-19.", "unknown"],
    ["The program was suspended in 2020 and is running again.", "unknown"],
    ["The housing deadline has passed.", "unknown"],
    ["The deadline to request a fee waiver has passed.", "unknown"],
    ["We are no longer accepting paper applications.", "unknown"],
    ["The program is cancelled for 2027.", "closed"],
  ])("reads %j as %s", (text, expected) => {
    expect(status(text)).toBe(expected);
  });
});
