// The F-1 classifier (HANDOFF §7.4, §15). The bar: never a wrong "open" or "restricted"; "unclear" is fine.
import { describe, expect, it } from "vitest";
import { classifyF1 } from "../pipeline/classify";

const label = (kind: string, ...sentences: string[]) => classifyF1(sentences.map((text) => ({ text })), kind).label;
const program = (...s: string[]) => label("program", ...s);

describe("sentences from real pages", () => {
  const real = [
    ["scholarship", "restricted", "Only U.S. citizens or U.S. nationals are eligible to apply for a Gilman Scholarship."],
    ["scholarship", "restricted", "Must be a U.S. citizen or permanent resident at the time of application."],
    ["scholarship", "open", "Scholarships are available to all students accepted into an SIT Study Abroad program irrespective of citizenship, national origin, or home school."],
    ["scholarship", "open", "Non-U.S. citizens attending a college or university in the U.S. are eligible to be considered for IES Abroad scholarships and aid."],
    ["program", "restricted", "Undergraduate student participants supported with NSF funds must be citizens or permanent residents of the United States or its possessions."],
    ["program", "restricted", "Applicants must be U.S. citizens, U.S. nationals, or permanent residents of the United States."],
  ] as const;
  for (const [kind, expected, sentence] of real) {
    // The NSF wording names citizens "of the United States" and money, so "unclear" or "check" is also safe.
    it(`${expected}: ${sentence.slice(0, 60)}`, () => {
      const got = label(kind, sentence);
      if (sentence.includes("NSF funds")) expect(["restricted", "check_with_program", "unclear"]).toContain(got);
      else expect(got).toBe(expected);
    });
  }
  it("treats 'from around the world' as a hint only", () => {
    const r = classifyF1([{ text: "The program brings undergraduate scientists from around the world to the Laboratory." }]);
    expect(r).toMatchObject({ label: "open", strong: false, flags: ["weak_signal"] });
  });
});

describe("restricted", () => {
  const cases = [
    "You must be a US citizen or permanent resident to apply.",
    "Applicants must be U.S. Citizens or Permanent Residents.",
    "Applicants need to be United States citizens.",
    "This program is open to U.S. citizens and permanent residents only.",
    "Eligibility is limited to U.S. citizens and nationals.",
    "U.S. citizenship or permanent residency is required.",
    "Citizenship: U.S. citizen or lawful permanent resident",
    "International students are not eligible for this program.",
    "Unfortunately, international applicants cannot be considered.",
    "Students on F-1 visas are ineligible.",
    "This opportunity is not open to international students.",
    "We are unable to accept applications from foreign nationals.",
    "Applicants must be U.S. citizens or permanent residents; F-1 visa holders are not eligible.",
    "Must be a U.S. citizen, permanent resident, or DACA recipient.",
    "Applicants must be citizens or permanent residents of the United States.",
    "Citizenship: Must be a United States Citizen or Lawful Permanent Resident at the time of application.",
    "Undergraduates who are U.S. citizens, permanent residents or U.S. nationals are eligible to apply.",
  ];
  for (const c of cases) it(c, () => expect(program(c)).toBe("restricted"));
});

describe("open", () => {
  const cases = [
    "International students are eligible to apply.",
    "International students are welcome to apply to the summer program.",
    "Non-U.S. citizens may apply.",
    "Students of any nationality may apply.",
    "All applicants are considered regardless of citizenship.",
    "Applicants need not be U.S. citizens, but must hold valid F-1 status.",
    "You do not need to be a U.S. citizen to participate.",
    "U.S. citizenship is not required.",
    "There is no citizenship requirement.",
    "The program does not require U.S. citizenship.",
    "We welcome applications from international students.",
    "The program is open to domestic and international undergraduates.",
    "Students in F-1 status are eligible to participate.",
    "Both U.S. citizens and permanent residents and international students are eligible.",
  ];
  for (const c of cases) it(c, () => expect(program(c)).toBe("open"));
});

describe("check with program", () => {
  const cases = [
    "Eligibility for international students varies by site.",
    "Citizenship requirements depend on the funding source.",
    "Some positions are open to international students.",
    "Certain projects are restricted to U.S. citizens.",
    "Applicants must be U.S. citizens, permanent residents, or international students with a valid F-1 visa.",
    "Stipends are only available to U.S. citizens and permanent residents.",
    "International students are not eligible for federal financial aid.",
    "We cannot sponsor J-1 visas for visiting students.",
  ];
  for (const c of cases) it(c, () => expect(program(c)).toBe("check_with_program"));

  it("is the answer when a page says both things", () => {
    const r = classifyF1([
      { text: "Applicants must be U.S. citizens or permanent residents." },
      { text: "International students may apply for privately funded places." },
    ]);
    expect(r.label).toBe("check_with_program");
    expect(r.flags).toContain("conflicting_statements");
    expect(r.matches).toHaveLength(2);
  });
});

describe("never a confident label from something else", () => {
  const cases = [
    "The deadline for all applicants is February 1.",
    "The University does not discriminate on the basis of race, religion, citizenship or national origin.",
    "All qualified applicants receive consideration regardless of race, sex, citizenship status or veteran status.",
    "International students are eligible for CPT after one academic year.",
    "International students may apply for on-campus jobs.",
    "International students are eligible for scholarships from the department.",
    "International students may not apply for on-campus jobs before they arrive.",
    "International students may apply for a visa once they receive their I-20.",
    "International students should contact the international office.",
    "International students must submit English test scores.",
    "The program covers international travel.",
    "U.S. citizens do not need a visa to visit Germany.",
    "Learn about American national parks.",
    "Contact the International Student Office with questions about visas.",
    "U.S. citizens and permanent residents complete Form W-9.",
    "International students are not required to file this form.",
    "The stipend depends on the program length.",
  ];
  for (const c of cases) it(c, () => expect(["unclear", "check_with_program"]).toContain(program(c)));
  it("says unclear when nothing matches", () => {
    expect(classifyF1([])).toEqual({ label: "unclear", strong: false, flags: [], matches: [] });
  });
});

describe("list items", () => {
  const item = "A citizen or national of the United States;";
  it("take their meaning from the line that opens the list", () => {
    expect(classifyF1([{ text: item, intro: "Applicants must be:" }], "scholarship")).toMatchObject({ label: "restricted", strong: true, quote: item });
  });
  it("say nothing firm without it", () => {
    expect(classifyF1([{ text: item }]).label).toBe("unclear");
    expect(classifyF1([{ text: "U.S. citizen", intro: "Select your status:" }]).label).toBe("unclear");
  });
});

describe("limits on the funding, not the program", () => {
  it("don't hide that the program itself is open", () => {
    const r = classifyF1([
      { text: "Students of any nationality are eligible for the program." },
      { text: "Students supported by NSF must be citizens or permanent residents of the United States or its territories." },
    ]);
    expect(r).toMatchObject({ label: "open", strong: true });
    expect(r.matches[1]).toMatchObject({ verdict: "check", flags: ["funding_limited"] });
  });
});

describe("the quote", () => {
  it("is the page's sentence, character for character", () => {
    const text = "Applicants must be U.S. citizens – or permanent residents – at the time they’re selected.";
    expect(classifyF1([{ text: "Hello." }, { text }]).quote).toBe(text);
  });
  it("flags a condition so the reviewer reads it", () => {
    expect(classifyF1([{ text: "International students may apply only if they attend a U.S. college." }])).toMatchObject({
      label: "check_with_program",
      strong: false,
      flags: ["conditional"],
    });
  });
});

// Found by review: each of these once gave a firm label that the sentence doesn't support.
describe("sentences that turn around", () => {
  it.each([
    "No international students are eligible for this program.",
    "Neither international students nor DACA recipients are eligible.",
    "International students are considered ineligible.",
    "Open to all undergraduates, excluding international students.",
    "This program is open to U.S. citizens; international students should look elsewhere.",
    "International applicants may only apply if they hold a green card.",
    "Our campus welcomes international students from 90 countries.",
    "All students regardless of citizenship must complete a background check.",
    "Few international students are accepted.",
    "International students who are permanent residents may apply.",
    "Is the program open to international students?",
    "We used to accept international students.",
    "International students are eligible except in STEM fields.",
  ])("not a firm open: %s", (text) => {
    const r = classifyF1([{ text }]);
    expect(r.label === "open" && r.strong).toBe(false);
  });
  it.each([
    "U.S. citizens and permanent residents are not eligible for this exchange program.",
    "If you are not a U.S. citizen or permanent resident, you must submit a copy of your visa.",
    "Applicants must be U.S. citizens or eligible to study in the United States.",
    "The program is not only for U.S. citizens.",
    "Do I need to be a U.S. citizen?",
    "Applicants must indicate whether they are U.S. citizens or permanent residents.",
    "Students who are U.S. citizens or permanent residents do not need a visa.",
  ])("not restricted: %s", (text) => {
    expect(classifyF1([{ text }]).label).not.toBe("restricted");
  });
  it("reads a list as a whole", () => {
    const list = (intro: string, ...items: string[]) => classifyF1(items.map((text) => ({ text, intro }))).label;
    expect(list("Eligible applicants include:", "U.S. citizens", "U.S. permanent residents", "International students")).not.toBe("restricted");
    expect(list("The following applicants are not eligible:", "U.S. citizens")).not.toBe("restricted");
    expect(list("Applicants must be:", "U.S. citizens", "Enrolled full-time")).toBe("restricted");
  });
  it("never lets a firm open stand beside a sentence that turns students away", () => {
    const r = classifyF1([{ text: "International students are eligible to apply." }, { text: "No international students are eligible for the summer session." }]);
    expect(r).toMatchObject({ label: "check_with_program", strong: false });
  });
});
