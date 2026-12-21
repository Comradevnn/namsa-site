// Sentences from the final review (M7.2) that once gave a wrong firm label, a wrong deadline or a page that still
// read as "checked" after its facts had changed. Each stays here so it can't come back.
import { describe, expect, it } from "vitest";
import { classifyF1 } from "../pipeline/classify";
import { extractDeadlines } from "../pipeline/dates";
import { collectEvidence, evidenceHash } from "../pipeline/evidence";
import { sentences } from "../pipeline/sentences";
import { extractStatus } from "../pipeline/status";

const TODAY = "2026-12-21";
const f1 = (...texts: string[]) => classifyF1(texts.map((text) => ({ text })));
const dates = (lines: string[], pageText = "Summer 2027") => extractDeadlines(collectEvidence(lines), { today: TODAY, pageText }).deadlines.map((d) => `${d.label} | ${d.date}`);

describe("a firm open only from a plain statement about this program", () => {
  it.each([
    "International students are eligible to apply.",
    "International students are eligible for this program.",
    "International students may apply.",
    "Non-U.S. citizens may apply to this program.",
    "Both U.S. citizens and permanent residents and international students are eligible.",
    "Domestic and international students are encouraged to apply.",
    "The program is open to domestic and international undergraduates.",
    "This summer research program is open to international students.",
    "Open to international students.",
    "We welcome applications from international students.",
    "Students of any nationality are eligible for the program.",
    "All applicants are considered regardless of citizenship.",
    "Students may apply regardless of citizenship or immigration status.",
    "U.S. citizenship is not required.",
    "There is no citizenship requirement for this program.",
    "You do not need to be a U.S. citizen or permanent resident to participate.",
    "The program does not require U.S. citizenship.",
    "There are no citizenship restrictions.",
    "International and domestic students are eligible.",
    "International students studying at U.S. institutions are eligible to apply.",
    "International students enrolled full time at a U.S. college or university may apply.",
    "International students with F-1 visas are eligible to apply.",
    "Undergraduates from any country may apply.",
    "Open to students of any nationality.",
  ])("firm: %s", (text) => {
    expect(f1(text)).toMatchObject({ label: "open", strong: true, quote: text });
  });

  it.each([
    "We rarely accept international students.",
    "International students are seldom accepted into the program.",
    "International students are barred from this program but are welcome at our seminars.",
    "Federal rules prohibit the program from being open to international students.",
    "The 2023 program was open to international applicants.",
    "Beginning in 2028, the program will be open to international students.",
    "International students may apply once they obtain a green card.",
    "International students are encouraged to apply to the Global Scholars Program instead.",
    "International students can participate in campus clubs.",
    "International students are welcome to apply to our degree programs.",
    "International students may apply, but places are reserved for U.S. citizens.",
    "International students are eligible to apply after two years of permanent residency.",
    "International students are eligible to apply to partner universities in Asia.",
    "Applicants do not need to be U.S. citizens but must be permanent residents.",
    "International students may apply for the waitlist.",
    "A small number of international students may apply each year with approval.",
    "Starting in summer 2028, international students may apply.",
  ])("not firm: %s", (text) => {
    const r = f1(text);
    expect(r.label === "open" && r.strong).toBe(false);
  });

  it.each([
    "We rarely accept international students.",
    "International students are seldom accepted into the program.",
    "Federal rules prohibit the program from being open to international students.",
    "The 2023 program was open to international applicants.",
    "Beginning in 2028, the program will be open to international students.",
    "International students may apply once they obtain a green card.",
    "International students are encouraged to apply to the Global Scholars Program instead.",
    "International students can participate in campus clubs.",
  ])("not even a hint of open: %s", (text) => {
    expect(f1(text).label).not.toBe("open");
  });

  it.each([
    "U.S. citizenship or permanent residency required.",
    "Applicants must hold U.S. citizenship.",
    "Applicants must be U. S. Citizens.",
    "For 2027 this program is open to domestic students only.",
    "We can only take American students this year.",
    "International students are rarely selected.",
    "International students need not apply.",
    "Participants must be a citizen, national, or permanent resident of the United States.",
    "Applications from international students will not be considered.",
    "You must be a U.S. citizen to work at this site.",
  ])("a limit stops a firm open elsewhere on the page: %s", (limit) => {
    const r = f1("International students are eligible to apply.", limit);
    expect(r.label).toBe("check_with_program");
    expect(r.quote).toBe(limit);
  });
});

describe("a firm restricted only from a limit on joining this program", () => {
  it.each([
    "U.S. citizenship or permanent residency required.",
    "Applicants must hold U.S. citizenship.",
    "Applicants must be U. S. Citizens.",
    "U.S. citizens only.",
    "Participants must be a citizen, national, or permanent resident of the United States.",
    "NSF requires that REU participants be U.S. citizens, nationals, or permanent residents.",
    "In order to apply, you must be a U.S. citizen or permanent resident.",
    "Applications from international students will not be considered.",
    "International students will not be accepted.",
    "International students are no longer eligible to apply.",
    "Only U.S. citizens and permanent residents may apply.",
    "This internship is limited to U.S. citizens.",
    "Applicants must be U.S. citizens to be eligible.",
    "International students are not eligible to apply.",
    "International students are not eligible.",
    "International students are not eligible for our summer program at this time.",
    "Applicants must be U.S. citizens, permanent residents, refugees or asylees.",
  ])("firm: %s", (text) => {
    expect(f1(text)).toMatchObject({ label: "restricted", strong: true, quote: text });
  });

  it("asks the program when a page wants permission to work", () => {
    expect(f1("Applicants must be authorized to work in the United States.")).toMatchObject({ label: "check_with_program", strong: false });
  });

  it.each([
    "There is no requirement that applicants must be U.S. citizens.",
    "Applicants must be U.S. citizens or hold a visa that permits study in the United States.",
    "Applicants must be U.S. citizens, permanent residents, or J-1 exchange visitors.",
    "You must be a U.S. citizen to receive federal work-study.",
    "To qualify for in-state rates you must be a U.S. citizen or permanent resident.",
    "You must be a U.S. citizen to vote in the student election.",
    "Applicants must be U.S. citizens or have work authorization.",
    "International students are not eligible to live in Smith Hall.",
    "Applicants must be U.S. citizens unless they attend a partner university.",
    "U.S. citizenship is not strictly required.",
    "It is a myth that applicants must be U.S. citizens.",
    "Applicants must be U.S. citizens or enrolled at a U.S. college.",
    "The Department of Defense track is limited to U.S. citizens.",
    "Ten positions are reserved for U.S. citizens only.",
    "Participants who are U.S. citizens only need a passport to enter the UK.",
    "Only U.S. citizens can skip the visa step.",
    "Students must be U.S. citizens to be covered by the travel insurance plan.",
  ])("not restricted: %s", (text) => {
    expect(f1(text).label).not.toBe("restricted");
  });
});

describe("deadlines are upcoming, and about applying", () => {
  it.each([
    [["Summer 2026 applications were due February 1."]],
    [["The 2026 application deadline was February 1."]],
    [["Last year's deadline was February 10."]],
    [["2026 application deadline: February 1"]],
    [["Applications open", "January 5, 2027"]],
    [["Do not submit applications before January 10, 2027."]],
    [["Applications will be accepted no earlier than January 10, 2027."]],
    [["Our office will close December 23, 2026 and reopen January 4, 2027."]],
    [["The closing ceremony is August 13, 2027."]],
    [["Housing deposit deadline: May 1, 2027"]],
    [["Tuition payment deadline: June 1, 2027"]],
    [["Recommendation letter deadline: February 8, 2027"]],
    [["Withdrawal deadline: June 15, 2027"]],
    [["Final transcript deadline", "July 1, 2027"]],
    [["FAFSA priority deadline: March 2, 2027"]],
    [["The deadline to apply for graduation is March 5, 2027."]],
    [["Registration for the information session closes January 12, 2027."]],
    [["Be eligible for fall term registration before beginning your project and no later than July 1, 2027."]],
    [["I-20 requests must be submitted by May 10, 2027."]],
    [["Applications are reviewed after the deadline and applicants are notified by March 30, 2027."]],
  ])("no deadline in %j", (lines) => {
    expect(dates(lines)).toEqual([]);
  });

  it.each([
    [["Closing date", "February 1, 2027"], "Deadline | 2027-02-01"],
    [["Last day to apply", "February 1, 2027"], "Application deadline | 2027-02-01"],
    [["Applications are due February 1, 2027 (42 days left)."], "Application deadline | 2027-02-01"],
    [["Applications close January 15, 2027."], "Application deadline | 2027-01-15"],
    [["Applications for Summer 2027 are due February 1."], "Application deadline | 2027-02-01"],
    [["The deadline was extended to January 29, 2027."], "2027-01-29"],
    [["Applications and letters of recommendation are due February 1, 2027."], "Application deadline | 2027-02-01"],
    [["Applications open November 1, 2026 and close January 31, 2027."], "Application deadline | 2027-01-31"],
    [["Application period: November 1, 2026 – February 1, 2027"], "Application deadline | 2027-02-01"],
    [["Applications accepted November 15, 2026 through January 31, 2027."], "Application deadline | 2027-01-31"],
    [["Applications are accepted between January 5, 2027 and February 10, 2027."], "Application deadline | 2027-02-10"],
  ])("a deadline in %j", (lines, expected) => {
    const got = dates(lines);
    expect(got).toHaveLength(1);
    expect(got[0]).toContain(expected);
  });

  it("keeps both dates when citizens and international students have different ones", () => {
    expect(dates(["The application deadline is February 15, 2027 for U.S. citizens and January 15, 2027 for international students."])).toEqual([
      "Application deadline for international students | 2027-01-15",
      "Application deadline for U.S. citizens | 2027-02-15",
    ]);
  });
  it("names each of two rounds", () => {
    expect(dates(["Early decision deadline is January 5, 2027 and regular deadline is February 5, 2027."])).toEqual(["Early deadline | 2027-01-05", "Regular deadline | 2027-02-05"]);
  });
  it("reads the real deadline beside the day applications open", () => {
    expect(dates(["Don't submit applications before January 10, 2027; the deadline is March 1, 2027."])).toEqual(["Deadline | 2027-03-01"]);
    expect(dates(["The application deadline has been extended to January 29, 2027."])).toEqual(["Application deadline | 2027-01-29"]);
    expect(dates(["Applications are due February 1, 2027, and move-in is June 10, 2027."])).toEqual(["Application deadline | 2027-02-01"]);
  });

  it("doesn't call a deadline rolling when the page says there is no rolling admission", () => {
    const r = extractDeadlines(collectEvidence(["There is no rolling admission; the application deadline is January 31, 2027."]), { today: TODAY, pageText: "" });
    expect(r.deadlines).toMatchObject([{ date: "2027-01-31", rolling: false }]);
  });
});

describe("a changed page never keeps its old hash", () => {
  const hash = (...lines: string[]) => evidenceHash(collectEvidence(["International students are eligible to apply.", ...lines]));
  it.each([
    ["two sessions swap dates", ["Session A deadline", "February 1, 2027", "Session B deadline", "March 1, 2027"], ["Session A deadline", "March 1, 2027", "Session B deadline", "February 1, 2027"]],
    ["a closing date moves", ["Closing date", "February 1, 2027"], ["Closing date", "January 10, 2027"]],
    ["the last day to apply moves", ["Last day to apply", "February 1, 2027"], ["Last day to apply", "January 10, 2027"]],
    ["a date beside a countdown moves", ["Applications are due February 1, 2027 (42 days left)."], ["Applications are due January 10, 2027 (20 days left)."]],
    ["domestic students only", [], ["For 2027 this program is open to domestic students only."]],
    ["American students only", [], ["We can only take American students this year."]],
    ["the program is cancelled", [], ["The 2027 program has been cancelled."]],
    ["the program is on hold", [], ["The program is on hiatus this year."]],
  ])("%s", (_, before, after) => {
    expect(hash(...after)).not.toBe(hash(...before));
  });
  it("but a countdown alone changes nothing", () => {
    expect(hash("Applications are due February 1, 2027 (42 days left).")).toBe(hash("Applications are due February 1, 2027 (41 days left)."));
    expect(hash("12 days left")).toBe(hash());
    expect(hash("Only 3 days left to apply!")).toBe(hash("Only 2 days left to apply!"));
  });
});

describe("whether applications are open", () => {
  it.each(["When applications are open, you will see a link here.", "Once the application is open, create an account.", "After applications have closed, reviewers read every file.", "Check back to see if applications are open."])("unknown: %s", (text) => {
    expect(extractStatus([{ text }]).status).toBe("unknown");
  });
  it.each([
    ["open", "Applications are now open."],
    ["closed", "Applications are closed."],
    ["closed", "The 2027 program has been cancelled."],
    ["opens_soon", "Applications will open in January."],
  ])("%s: %s", (status, text) => {
    expect(extractStatus([{ text }]).status).toBe(status);
  });
});

describe("whole sentences around abbreviations", () => {
  it("keeps U.K. and a spaced U. S. inside their sentence", () => {
    expect(sentences("Open to U.K. Students and others. Apply soon.")).toEqual(["Open to U.K. Students and others.", "Apply soon."]);
    expect(sentences("Applicants must be U. S. Citizens. Apply soon.")).toEqual(["Applicants must be U. S. Citizens.", "Apply soon."]);
  });
  it("splits when U.S. ends one sentence and a new one starts", () => {
    expect(sentences("Interns work in the U.S. International students are not eligible.")).toEqual(["Interns work in the U.S.", "International students are not eligible."]);
    expect(sentences("Labs are across the U.S. The program lasts ten weeks.")).toEqual(["Labs are across the U.S.", "The program lasts ten weeks."]);
  });
});
