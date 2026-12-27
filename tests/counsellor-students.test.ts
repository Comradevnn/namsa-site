// Twenty invented students beside the three in counsellor.test.ts (M8.7), each read as that student would read it. The
// day is fixed, so the lists stay as they were judged; five of them are awkward on purpose.
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildList, officeFor, type Answers } from "../src/lib/counsellor";
import { askedOnly } from "../src/lib/counsellor-page";
import { factSchema, type Fact } from "../src/lib/schemas";

const dir = "src/content/facts/";
const facts: Fact[] = readdirSync(dir).map((f) => factSchema.parse(JSON.parse(readFileSync(dir + f, "utf8"))));
const today = "2026-12-25";

interface Student {
  who: string;
  taps: Answers;
  /** The sponsor's rule on top, or whom to write to when we don't know its rule. */
  first?: string;
  ask?: "mara" | "other";
  /** Everything with a date to come, in order. */
  coming: string[];
  /** Must be on the list, dated or not. */
  has?: string[];
  /** Must be under "Not for you". */
  not?: string[];
  /** Must be nowhere among the open lines. */
  never?: string[];
  nothing?: true;
  office?: string;
}

const SUMMER_LIFE = ["cshl-urp", "purdue-surf", "stanford-summer-session", "mcw-spur", "rockefeller-surf", "mayo-surf", "caltech-surf"];
const TAX = ["us-tax-return", "form-8843"];

const students: Student[] = [
  {
    who: "Hafiz, community college in Washington state, MARA pays, wants to transfer",
    taps: { after: "transfer", stage: "community_college", sponsor: "mara", state: "WA" },
    first: "mara-change-course",
    coming: ["minnesota-new-students", "drexel-transfers", "oregon-new-students", "css-profile-closed", "virginia-tech-new-students", "michigan-state-new-students", "oregon-state-new-students", "tulsa-new-students", "mit-new-students", "yale-new-students", "brown-transfers", "oklahoma-transfers", "princeton-transfers", "michigan-new-students"],
    has: ["iowa-state-merit"],
    never: ["ucla-tap"], // only for California's community colleges
    office: "office-los-angeles",
  },
  {
    who: "Mei Ling, community college in California, her family pays, wants to transfer",
    taps: { after: "transfer", stage: "community_college", sponsor: "self", state: "CA" },
    coming: ["minnesota-new-students", "asu-transfer-award", "drexel-transfers", "oregon-new-students", "css-profile-closed", "virginia-tech-new-students", "ucla-tap", "michigan-state-new-students", "oregon-state-new-students", "tulsa-new-students", "mit-new-students", "yale-new-students", "brown-transfers", "oklahoma-transfers", "princeton-transfers", "michigan-new-students"],
    has: ["iowa-state-merit"],
    not: ["spm-to-us", "taylors-adtp"],
  },
  {
    who: "Arjun, third year in engineering, JPA pays, wants work",
    taps: { after: "work", stage: "university", year: "third", field: "engineering", sponsor: "jpa", state: "TX" },
    first: "jpa-rules",
    coming: [],
    has: ["ey-summer-internship", "mysip", "engineers-bem"],
    not: ["jpa-work-abroad", "khazanah-trainee"], // both are for his last year
    office: "office-washington",
  },
  {
    who: "Siti, PhD in life sciences, a foundation pays, wants her passport renewed",
    taps: { after: "papers", stage: "graduate", sponsor: "other", state: "MA" },
    coming: TAX, // nobody's yes is needed for a passport
    has: ["passport-new-york", "office-new-york"],
    never: ["passport-washington", "passport-los-angeles"],
    office: "office-new-york",
  },
  {
    who: "Nurul, just graduated and bonded to JPA, wants work (awkward: bonded)",
    taps: { after: "work", stage: "graduated", field: "science", sponsor: "jpa", state: "IL" },
    first: "jpa-finish",
    coming: ["khazanah-trainee"],
    has: ["teach-for-malaysia", "mqa-degree-check"],
    not: ["jpa-work-abroad"], // asked for in the final year
  },
  {
    who: "Daniel, lost his passport and must fly home (awkward: no passport left)",
    taps: { after: "papers", stage: "university", sponsor: "self", state: "NY" },
    coming: TAX,
    has: ["lost-passport", "emergency-certificate", "office-new-york"],
    office: "office-new-york",
  },
  {
    who: "Farah, final year, worried about her status, taps Work (awkward: asks about her status)",
    taps: { after: "work", stage: "university", year: "final", field: "other", sponsor: "self", state: "GA" },
    coming: ["khazanah-trainee"],
    has: ["ey-summer-internship", "teach-for-malaysia"],
    never: ["engineers-bem", "jpa-work-abroad"],
  },
  {
    who: "Kumar, second year in biology, wants an NIH or NSF summer (awkward: barred by citizenship)",
    taps: { after: "summer", stage: "university", year: "second", field: "life", sponsor: "self", state: "OH" },
    coming: SUMMER_LIFE, // what he can have instead stands above the refusal
    not: ["closed-summer-programs"],
  },
  {
    who: "Jia Hui, first year in design, wants a full scholarship now (awkward: there is none)",
    taps: { after: "money", stage: "university", year: "first", sponsor: "self", state: "PA" },
    coming: ["penang-zakat-grant", "asu-transfer-award", "css-profile-closed", "ies-abroad-aid", "michigan-new-students"],
    has: ["gamuda-scholarship", "genting-scholarship"],
    not: ["mara-overseas", "jpa-national-programme", "kings-scholarship", "fulbright-malaysia"],
  },
  {
    who: "Amir, SPM done, wants a US engineering degree",
    taps: { after: "transfer", stage: "malaysia", sponsor: "self" },
    coming: ["georgetown-first-years", "minnesota-new-students", "northeastern-first-years", "princeton-first-years", "johns-hopkins-first-years", "northwestern-first-years", "caltech-first-years", "chicago-first-years", "brown-first-years", "nyu-first-years", "asu-transfer-award", "drexel-first-years", "oregon-new-students", "css-profile-closed", "virginia-tech-new-students", "michigan-state-new-students", "oregon-state-new-students", "tulsa-new-students", "mit-new-students", "yale-new-students", "brown-transfers", "oklahoma-transfers", "princeton-transfers", "michigan-new-students", "iowa-state-adtp"],
    has: ["spm-to-us", "taylors-adtp", "sunway-adtp"],
    not: ["ucla-tap"],
    never: ["mara-change-course"],
  },
  {
    who: "Grace, Master's in chemistry, wants a summer",
    taps: { after: "summer", stage: "graduate", field: "science", sponsor: "self", state: "MI" },
    coming: ["stanford-summer-session"],
    has: ["kaust-vsrp", "mysip"],
    not: ["purdue-surf", "caltech-surf", "mcw-spur"],
  },
  {
    who: "Izzat, Master's in engineering, wants to know MARA's rules",
    taps: { after: "sponsor", stage: "graduate", sponsor: "mara", state: "IN" },
    coming: [],
    has: ["mara-change-course", "mara-loan-reduction"],
    never: ["jpa-rules"],
  },
  {
    who: "Shalini, just graduated, wants money for a Master's",
    taps: { after: "money", stage: "graduated", sponsor: "self", state: "CA" },
    coming: [],
    has: ["kings-scholarship", "jpa-masters-loan", "peo-peace-scholarship", "fulbright-malaysia"],
    not: ["genting-scholarship"],
  },
  {
    who: "Wei Ming, third year in business, wants a term abroad",
    taps: { after: "term_abroad", stage: "university", year: "third", sponsor: "self", state: "WA" },
    coming: ["isep-exchange", "ies-abroad-aid"],
    not: ["closed-abroad-awards", "global-ugrad"], // Global UGRAD takes nobody who already studies in the US
  },
  {
    who: "Alia, final year in engineering, MARA pays, wants work",
    taps: { after: "work", stage: "university", year: "final", field: "engineering", sponsor: "mara", state: "TX" },
    ask: "mara", // we know its rule on changing course, not on jobs
    coming: ["khazanah-trainee"],
    has: ["engineers-bem", "mqa-degree-check"],
    never: ["mara-change-course", "jpa-work-abroad"],
  },
  {
    who: "Ravi, second year in physics, JPA pays, doesn't know what he wants",
    taps: { after: "closing", stage: "university", year: "second", field: "science", sponsor: "jpa", state: "NV" },
    first: "jpa-rules",
    coming: ["penang-zakat-grant", "minnesota-new-students", "cshl-urp", "oregon-new-students", "purdue-surf", "css-profile-closed", "virginia-tech-new-students", "cmu-riss", "stanford-summer-session", "mcw-spur", "michigan-state-new-students", "oregon-state-new-students", "rockefeller-surf", "stanford-engineering-surf", "tulsa-new-students", "mayo-surf", "mit-new-students", "yale-new-students", "caltech-surf", "brown-transfers", "isep-exchange", "oklahoma-transfers", "princeton-transfers", "ies-abroad-aid", "michigan-new-students", ...TAX],
    never: ["khazanah-trainee", "global-ugrad"],
  },
  {
    who: "Chloe, second year at a community college, biology, wants a summer",
    taps: { after: "summer", stage: "community_college", year: "second", field: "life", sponsor: "self", state: "AZ" },
    coming: SUMMER_LIFE.filter((s) => s !== "purdue-surf"), // Purdue: "pursuing a bachelor's degree"
    not: ["purdue-surf", "closed-summer-programs", "ey-summer-internship"],
  },
  {
    who: "Haziq, final year at a university in Malaysia, wants money for a Master's in the US",
    taps: { after: "money", stage: "malaysia", year: "final", sponsor: "self" },
    coming: ["penang-zakat-grant", "asu-transfer-award", "css-profile-closed", "michigan-new-students", "iowa-state-adtp"],
    has: ["fulbright-malaysia", "kings-scholarship", "jpa-masters-loan"],
    not: ["ies-abroad-aid"],
  },
  {
    who: "Balqis, first year in history, MARA pays, wants a summer",
    taps: { after: "summer", stage: "university", year: "first", field: "other", sponsor: "mara", state: "FL" },
    ask: "mara",
    coming: ["purdue-surf", "stanford-summer-session"], // Purdue: "We do not have any major requirements"
    has: ["mysip", "ucla-summer-sessions"],
    not: ["cshl-urp"],
  },
  {
    who: "Ethan, just graduated, still hopes for a term abroad, and we know of none",
    taps: { after: "term_abroad", stage: "graduated", sponsor: "self", state: "NC" },
    coming: [],
    not: ["isep-exchange", "ies-abroad-aid"],
    nothing: true,
  },
];

describe("twenty more invented students", () => {
  it("are twenty", () => expect(students).toHaveLength(20));

  it.each(students)("$who", (s) => {
    const answers = askedOnly(facts, s.taps);
    const list = buildList(facts, answers, today);
    const slugs = (some: Fact[]) => some.map((f) => f.slug);
    const open = slugs([...list.first, ...list.coming, ...list.anyTime]);
    const not = slugs(list.notForYou);
    expect(slugs(list.first)).toEqual(s.first === undefined ? [] : [s.first]);
    expect(list.askSponsor).toBe(s.ask);
    expect(slugs(list.coming)).toEqual(s.coming);
    expect(open).toEqual(expect.arrayContaining(s.has ?? []));
    expect(not).toEqual(expect.arrayContaining(s.not ?? []));
    for (const slug of [...(s.not ?? []), ...(s.never ?? [])]) expect(open).not.toContain(slug);
    expect(list.nothing).toBe(s.nothing ?? false);
    if (s.office) expect(officeFor(facts, answers.state)).toBe(s.office);
  });

  it("someone past their first degree reads that a summer is for undergraduates, not a riddle", () => {
    const { notForYou } = buildList(facts, { after: "summer", stage: "graduate" }, today);
    for (const f of notForYou.filter((x) => x.answer !== "no")) expect(f.who, f.slug).toMatch(/undergraduate|(second|third|last two) years?|two years/i);
  });

  it("nobody is told a trade isn't for them because of their year: its board matters most near the end", () => {
    for (const year of ["first", "second", "third", "final"] as const) {
      const { anyTime } = buildList(facts, { after: "work", stage: "university", year, field: "engineering" }, today);
      expect(anyTime.map((f) => f.slug)).toContain("engineers-bem");
    }
  });
});

// L4: two in Malaysia, for the two awards in the US that name people like them.
describe("invented students still in Malaysia, looking at US universities", () => {
  const list = (taps: Answers) => buildList(facts, askedOnly(facts, taps), today);
  const all = (l: ReturnType<typeof list>) => [...l.first, ...l.coming, ...l.anyTime].map((f) => f.slug);
  it("Aiman, halfway through an ADTP at Sunway: Arizona State's award, also when he skips who pays; if a sponsor does, he reads why not", () => {
    for (const sponsor of [undefined, "self"] as const) expect(all(list({ after: "transfer", stage: "malaysia", sponsor })), sponsor).toContain("asu-transfer-award");
    for (const sponsor of ["jpa", "mara", "other"] as const) {
      const mine = list({ after: "transfer", stage: "malaysia", sponsor });
      expect(all(mine), sponsor).not.toContain("asu-transfer-award");
      expect(mine.notForYou.find((f) => f.slug === "asu-transfer-award")?.who, sponsor).toMatch(/not if a sponsor pays/i);
    }
  });
  it("Priya, about to finish school, no money at home: Wisconsin's full scholarship; nobody already in the US sees it", () => {
    expect(all(list({ after: "money", stage: "malaysia" }))).toContain("king-morgridge");
    for (const stage of ["university", "community_college", "graduate"] as const) expect(all(list({ after: "money", stage }))).not.toContain("king-morgridge");
  });
});

// M9.8: students at the campuses we have read. What is theirs alone comes on top of everything above.
describe("invented students at a campus we have read", () => {
  const atCampus = (taps: Answers) => {
    const list = buildList(facts, askedOnly(facts, taps), today);
    const slugs = (some: Fact[]) => some.map((f) => f.slug);
    return { own: slugs(list.atCampus), not: slugs(list.notForYou), first: slugs(list.first), rest: slugs([...list.coming, ...list.anyTime]) };
  };

  it("Kavitha, first year at Iowa State, whose family's money falls through: the emergency award, and why not the scholarship yet", () => {
    const { own, not } = atCampus({ after: "money", stage: "university", year: "first", sponsor: "self", state: "IA", campus: "iowa-state" });
    expect(own).toContain("iowa-state-emergency");
    expect(not).toContain("iowa-state-tuition-help"); // after two semesters only
  });
  it("Jun, final year at UCLA, JPA pays, wants work: JPA's rule first, then what UCLA itself asks for", () => {
    const { own, first } = atCampus({ after: "work", stage: "university", year: "final", field: "engineering", sponsor: "jpa", state: "CA", campus: "ucla" });
    expect(first).toEqual(["jpa-rules"]);
    expect(own).toEqual(["ucla-cpt", "ucla-opt"]);
  });
  it("Anis, PhD at Harvard, wants money for fieldwork at home: the graduates' grant, not the undergraduates'", () => {
    const { own, not } = atCampus({ after: "money", stage: "graduate", field: "other", sponsor: "self", state: "MA", campus: "harvard" });
    expect(own).toEqual(["harvard-asia-grant-graduate"]);
    expect(not).toContain("harvard-asia-grant");
  });
  it("Ravi, third year at Ohio State, only wants to know what closes soon: his campus's date is there too", () => {
    const { own, rest } = atCampus({ after: "closing", stage: "university", year: "third", state: "OH", campus: "ohio-state" });
    expect(own).toEqual(["ohio-state-grant"]);
    expect(rest).not.toContain("ohio-state-grant");
  });
  it("Hafiz, PhD at Penn State, wants money for a conference: the travel grant that opens in January comes first", () => {
    const { own, not } = atCampus({ after: "money", stage: "graduate", field: "science", sponsor: "self", state: "PA", campus: "penn-state" });
    expect(own[0]).toBe("penn-state-travel-grant");
    expect(own).toEqual(expect.arrayContaining(["penn-state-tuition-help", "penn-state-emergency", "penn-state-insurance"]));
    expect(not.filter((s) => s.startsWith("penn-state"))).toEqual([]);
  });
  it("Li Wen, second year at Wisconsin-Madison, JPA pays, wants an internship: JPA's rule first, then the agreement CPT needs there", () => {
    const { own, first } = atCampus({ after: "work", stage: "university", year: "second", field: "engineering", sponsor: "jpa", state: "WI", campus: "wisconsin-madison" });
    expect(first).toEqual(["jpa-rules"]);
    expect(own).toEqual(["wisconsin-madison-cpt", "wisconsin-madison-opt"]);
  });
  it("Suraya, second year at UC San Diego, can't pay for food: the grocery card made for international students, and no graduate's money", () => {
    const { own } = atCampus({ after: "money", stage: "university", year: "second", sponsor: "self", state: "CA", campus: "uc-san-diego" });
    expect(own).toEqual(expect.arrayContaining(["uc-san-diego-food", "uc-san-diego-emergency-loan", "uc-san-diego-fellowship"]));
    expect(own.filter((s) => !s.startsWith("uc-san-diego"))).toEqual([]);
  });
  it("Daniel, third year at Arizona State, transferred from Sunway: what would end the scholarship, and a grant with a date", () => {
    const { own } = atCampus({ after: "money", stage: "university", year: "third", sponsor: "self", state: "AZ", campus: "arizona-state" });
    expect(own).toEqual(["arizona-state-tuition-help", "arizona-state-grant", "arizona-state-emergency-loan"]);
  });
  it("Farah, second year at Illinois, whose father's business has closed: the office's own funds, the pantry, and the days to leave the insurance", () => {
    const { own, not } = atCampus({ after: "money", stage: "university", year: "second", sponsor: "self", state: "IL", campus: "illinois" });
    expect(own).toEqual(["illinois-insurance", "illinois-emergency", "illinois-food"]);
    expect(not.filter((s) => s.startsWith("illinois"))).toEqual([]);
  });
  it("Arjun, a Master's at Michigan on Kelantan's music: the Southeast Asia prize and the grants for graduates; Nabila, a third year there, sees neither", () => {
    const arjun = atCampus({ after: "money", stage: "graduate", field: "other", sponsor: "self", state: "MI", campus: "michigan" }).own;
    expect(arjun).toEqual(expect.arrayContaining(["michigan-travel-grant", "michigan-research-prize", "michigan-conference-grant", "michigan-emergency"]));
    const nabila = atCampus({ after: "money", stage: "university", year: "third", sponsor: "self", state: "MI", campus: "michigan" });
    expect(nabila.own).toEqual(["michigan-travel-grant", "michigan-emergency"]);
    expect(nabila.not).toEqual(expect.arrayContaining(["michigan-research-prize", "michigan-conference-grant"]));
  });
  it("Wei Ling, final year at Washington, MARA pays, wants to work: what the office there asks, after a word to MARA", () => {
    const { own } = atCampus({ after: "work", stage: "university", year: "final", field: "science", sponsor: "mara", state: "WA", campus: "washington" });
    expect(own).toEqual(["washington-cpt", "washington-opt"]);
  });
  it("Nadia, third year at Cornell, wants to do research at home in the summer: the scholarship that names Malaysians comes first", () => {
    const { own } = atCampus({ after: "summer", stage: "university", year: "third", field: "life", sponsor: "self", state: "NY", campus: "cornell" });
    expect(own[0]).toBe("cornell-malaysia-scholarship");
    expect(own).toContain("cornell-asia-grant");
  });
  it("Aiman, second year at Penn, wants a summer that costs nothing: the place abroad with its date, then the ten weeks with a professor", () => {
    const { own, not } = atCampus({ after: "summer", stage: "university", year: "second", field: "engineering", sponsor: "self", state: "PA", campus: "penn" });
    expect(own).toEqual(["penn-summer-abroad", "penn-research-grant"]);
    expect(not.filter((s) => s.startsWith("penn-"))).toEqual([]);
  });
  it("Yi Xuan, PhD at Penn, short of money: the graduates' grants and the insurance; the first years' research is not for her", () => {
    const { own, not } = atCampus({ after: "money", stage: "graduate", field: "science", sponsor: "self", state: "PA", campus: "penn" });
    expect(own).toEqual(expect.arrayContaining(["penn-conference-grant", "penn-emergency", "penn-visa-fund", "penn-insurance"]));
    expect(not).toContain("penn-research-grant");
    expect(own.filter((s) => s.startsWith("penn-state"))).toEqual([]);
  });
  it("Hana, a Master's at USC, has an offer for the spring: when CPT is possible there, with its last day, then the STEM extension", () => {
    const { own } = atCampus({ after: "work", stage: "graduate", field: "engineering", sponsor: "self", state: "CA", campus: "usc" });
    expect(own).toEqual(["usc-cpt", "usc-opt"]);
  });
  it("Faris, a third year at Stanford, wants a summer of his own research: the Major Grant with its dates; the emergency money for graduates isn't for him", () => {
    const { own, not } = atCampus({ after: "summer", stage: "university", year: "third", field: "life", sponsor: "self", state: "CA", campus: "stanford" });
    expect(own).toContain("stanford-research-grant");
    expect(own).not.toContain("stanford-emergency");
    expect(not).not.toContain("stanford-research-grant");
  });
  it("Li Shan, PhD at Stanford, after a hospital bill: the emergency grant and what the insurance costs, not the undergraduates' aid", () => {
    const { own, not } = atCampus({ after: "money", stage: "graduate", field: "science", sponsor: "self", state: "CA", campus: "stanford" });
    expect(own).toEqual(expect.arrayContaining(["stanford-emergency", "stanford-insurance"]));
    expect(not).toEqual(expect.arrayContaining(["stanford-college-aid", "stanford-research-grant"]));
  });
  it("Aina, third year at Minnesota, whose father's company has closed: help with tuition and both emergency funds, not the graduates' money", () => {
    const { own, not } = atCampus({ after: "money", stage: "university", year: "third", field: "business", sponsor: "self", state: "MN", campus: "minnesota" });
    expect(own).toEqual(["minnesota-emergency", "minnesota-tuition-help"]);
    expect(not).toEqual(expect.arrayContaining(["minnesota-fellowship", "minnesota-travel-grant"]));
  });
  it("Danial, final year at Indiana, nobody sponsors him, short of money before he graduates: the ASEAN award, the emergency money with its day, the loan", () => {
    const { own, not } = atCampus({ after: "money", stage: "university", year: "final", field: "science", sponsor: "self", state: "IN", campus: "indiana" });
    expect(own[0]).toBe("indiana-emergency"); // the form opens on January 11
    expect(own).toEqual(expect.arrayContaining(["indiana-asia-grant", "indiana-emergency-loan", "indiana-insurance"]));
    expect(not.filter((s) => s.startsWith("indiana"))).toEqual([]);
  });
  it("Sofea, first year at Indiana: neither the ASEAN award nor the loan for the last year is hers yet", () => {
    const { own, not } = atCampus({ after: "money", stage: "university", year: "first", sponsor: "self", state: "IN", campus: "indiana" });
    expect(own).toEqual(["indiana-emergency", "indiana-insurance"]);
    expect(not).toEqual(expect.arrayContaining(["indiana-asia-grant", "indiana-emergency-loan"]));
  });
  it("Hui Min, second year at Wichita State, has an offer for the spring (awkward: her degree may not demand an internship): the CPT card with its last days", () => {
    const { own } = atCampus({ after: "work", stage: "university", year: "second", field: "business", sponsor: "self", state: "KS", campus: "wichita-state" });
    expect(own).toEqual(["wichita-state-cpt"]);
  });
  it("Irfan, a Master's at Western Michigan, wants money for his research: the emergency fund, and the grants that close in February with a word to ask first", () => {
    const { own, not } = atCampus({ after: "money", stage: "graduate", field: "science", sponsor: "self", state: "MI", campus: "western-michigan" });
    expect(own).toEqual(["western-michigan-emergency", "western-michigan-insurance", "western-michigan-research-grant"]);
    expect(not.filter((s) => s.startsWith("western-michigan"))).toEqual([]);
  });
  it("Wei Jie, second year at Caltech, whose visa interview was cancelled: the fund for that, the deans' money, and aid only with the first year's behind it", () => {
    const { own, not } = atCampus({ after: "money", stage: "university", year: "second", field: "science", sponsor: "self", state: "CA", campus: "caltech" });
    expect(own).toEqual(expect.arrayContaining(["caltech-visa-fund", "caltech-emergency-loan", "caltech-college-aid", "caltech-insurance"]));
    expect(not).toContain("caltech-emergency"); // for graduate students
    expect(own).not.toContain("caltech-first-years"); // for people who aren't at any university yet
  });
  it("Nadia, a PhD student at Caltech, short of money: the graduates' fund and the fund for immigration costs, not the undergraduates' loan", () => {
    const { own, not } = atCampus({ after: "money", stage: "graduate", field: "science", sponsor: "self", state: "CA", campus: "caltech" });
    expect(own).toEqual(expect.arrayContaining(["caltech-visa-fund", "caltech-emergency", "caltech-insurance"]));
    expect(not).toEqual(expect.arrayContaining(["caltech-emergency-loan", "caltech-college-aid"]));
  });
  it("Syafiq, third year at Colorado, has a summer offer in Texas: the CPT card, which says when work outside the state is allowed", () => {
    const { own } = atCampus({ after: "work", stage: "university", year: "third", field: "engineering", sponsor: "self", state: "CO", campus: "colorado" });
    expect(own).toContain("colorado-cpt");
  });
  it("Li Wen, a Master's at Colorado, short of money in January: the insurance day first, then the pantry, the scholarships and the emergency fund", () => {
    const { own, not } = atCampus({ after: "money", stage: "graduate", field: "science", sponsor: "self", state: "CO", campus: "colorado" });
    expect([...own].sort()).toEqual(["colorado-emergency", "colorado-food", "colorado-grant", "colorado-insurance"]);
    expect(not.filter((s) => s.startsWith("colorado"))).toEqual([]);
  });
  it("Hana, first year at Oregon, short of money: half her tuition for sharing Malaysia's culture, the fee she can be let off, and a small loan", () => {
    const { own, not } = atCampus({ after: "money", stage: "university", year: "first", field: "business", sponsor: "self", state: "OR", campus: "oregon" });
    expect(own).toEqual(expect.arrayContaining(["oregon-tuition-help", "oregon-fee-waiver", "oregon-insurance", "oregon-emergency"]));
    expect(not).toContain("oregon-fellowship"); // for graduate students
  });
  it("Ravi, a Master's at Oregon State without an assistantship: the tuition help his department asks for, and the award for good grades", () => {
    const { own, not } = atCampus({ after: "money", stage: "graduate", field: "engineering", sponsor: "self", state: "OR", campus: "oregon-state" });
    expect([...own].sort()).toEqual(["oregon-state-emergency-loan", "oregon-state-grant", "oregon-state-insurance", "oregon-state-tuition-help"]);
    expect(not.filter((s) => s.startsWith("oregon-state"))).toEqual([]);
  });
  it("Sofea, a Master's at Columbia, after money: the insurance day and the fund for visa trouble, and the College's aid rule isn't hers", () => {
    const { own, not } = atCampus({ after: "money", stage: "graduate", field: "other", sponsor: "self", state: "NY", campus: "columbia" });
    expect([...own].sort()).toEqual(["columbia-emergency", "columbia-insurance"]);
    expect(not).toContain("columbia-college-aid");
  });
  it("Aisyah, second year at NYU, has to fly home because her father is dying: the emergency fund, and the insurance day", () => {
    const { own, not } = atCampus({ after: "money", stage: "university", year: "second", field: "business", sponsor: "self", state: "NY", campus: "nyu" });
    expect([...own].sort()).toEqual(["nyu-emergency", "nyu-insurance"]);
    expect(own).not.toContain("nyu-first-years"); // for people who aren't at any university yet
    expect(not.filter((s) => s.startsWith("nyu"))).toEqual([]);
  });
  it("Daniel, second year in computer science at MIT, has a summer offer: the department's CPT rules. After money: aid for next year, the emergency fund, the insurance", () => {
    const daniel = { stage: "university", year: "second", field: "engineering", sponsor: "self", state: "MA", campus: "mit" } as const;
    expect(atCampus({ after: "work", ...daniel }).own).toContain("mit-cpt");
    expect([...atCampus({ after: "money", ...daniel }).own].sort()).toEqual(["mit-college-aid", "mit-emergency", "mit-insurance"]);
  });
  it("Nurul, a PhD student at Yale who wants to do research in Kelantan: the Southeast Asia grant, not the College's aid or its summer money", () => {
    const { own, not } = atCampus({ after: "money", stage: "graduate", field: "other", sponsor: "self", state: "CT", campus: "yale" });
    expect(own).toEqual(expect.arrayContaining(["yale-asia-grant", "yale-emergency", "yale-insurance"]));
    expect(not).toEqual(expect.arrayContaining(["yale-college-aid", "yale-summer-scholarship"]));
  });
  it("Wei Jie, second year in biology at Northwestern without aid, needs money for the summer: the research grant and the insurance", () => {
    const { own, not } = atCampus({ after: "money", stage: "university", year: "second", field: "life", sponsor: "self", state: "IL", campus: "northwestern" });
    expect([...own].sort()).toEqual(["northwestern-college-aid", "northwestern-emergency", "northwestern-insurance", "northwestern-research-grant"]);
    expect(not).toContain("northwestern-grant"); // the Graduate School's
    expect(own).not.toContain("northwestern-first-years"); // for people who aren't at any university yet
  });
  it("Priya, Master's student at Chicago, has only her thesis left: the extension she can't get comes under papers, Malaysia's grant under money", () => {
    const priya = { stage: "graduate", field: "other", sponsor: "self", state: "IL", campus: "chicago" } as const;
    expect(atCampus({ after: "papers", ...priya }).own).toContain("chicago-extension");
    const money = atCampus({ after: "money", ...priya });
    expect(money.own).toEqual(expect.arrayContaining(["chicago-asia-grant", "chicago-emergency", "chicago-insurance"]));
    expect(money.not).toContain("chicago-college-aid");
  });
  it("Farah, with MARA behind her at Michigan State: the insurance she may ask to leave, and the loan", () => {
    const { own, not } = atCampus({ after: "money", stage: "university", year: "third", field: "engineering", sponsor: "mara", state: "MI", campus: "michigan-state" });
    expect([...own].sort()).toEqual(["michigan-state-emergency", "michigan-state-insurance"]);
    expect(not).toContain("michigan-state-grant");
  });
  it("Hakim, third year at Missouri State, has an offer in Texas: CPT there only in the summer", () => {
    const hakim = { stage: "university", year: "third", field: "business", sponsor: "self", state: "MO", campus: "missouri-state" } as const;
    expect(atCampus({ after: "work", ...hakim }).own).toEqual(expect.arrayContaining(["missouri-state-cpt", "missouri-state-opt"]));
    expect(atCampus({ after: "money", ...hakim }).not).toContain("missouri-state-tuition-help"); // for new graduate students
  });
  it("Kavin, second year in computer science at Carnegie Mellon, wants a summer: the research money first, and CPT with its warning", () => {
    const kavin = { stage: "university", year: "second", field: "engineering", sponsor: "self", state: "PA", campus: "carnegie-mellon" } as const;
    expect(atCampus({ after: "summer", ...kavin }).own).toEqual(expect.arrayContaining(["carnegie-mellon-research-grant", "carnegie-mellon-cpt"]));
    const money = atCampus({ after: "money", ...kavin });
    expect(money.own).toEqual(expect.arrayContaining(["carnegie-mellon-research-grant", "carnegie-mellon-emergency", "carnegie-mellon-insurance"]));
    expect(money.not).toContain("carnegie-mellon-travel-grant"); // for graduate students
  });
  it("Sofea, third year at Northeastern, has a second co-op offer: CPT with its count of days, and OPT", () => {
    const sofea = { stage: "university", year: "third", field: "business", sponsor: "self", state: "MA", campus: "northeastern" } as const;
    expect(atCampus({ after: "work", ...sofea }).own).toEqual(expect.arrayContaining(["northeastern-cpt", "northeastern-opt"]));
    expect(atCampus({ after: "money", ...sofea }).own).not.toContain("northeastern-first-years"); // for people who aren't at any university yet
  });
  it("Hui Min, second year at Boston University, has an internship nobody demands: CPT with its pause, and the free lawyer under papers", () => {
    const min = { stage: "university", year: "second", field: "business", sponsor: "self", state: "MA", campus: "boston-university" } as const;
    expect(atCampus({ after: "work", ...min }).own).toEqual(expect.arrayContaining(["boston-university-cpt", "boston-university-opt"]));
    expect(atCampus({ after: "papers", ...min }).own).toEqual(expect.arrayContaining(["boston-university-lawyer", "boston-university-extension"]));
  });
  it("Arif, first year at Johns Hopkins without aid: none later, and the plan he can't waive", () => {
    const { own } = atCampus({ after: "money", stage: "university", year: "first", field: "life", sponsor: "self", state: "MD", campus: "johns-hopkins" });
    expect([...own].sort()).toEqual(["johns-hopkins-college-aid", "johns-hopkins-grant", "johns-hopkins-insurance"]);
  });
  it("Iman, second year at Texas A&M with a parent's plan from home: the insurance, the form by February 1, and no CPT promise", () => {
    const iman = { stage: "university", year: "second", field: "engineering", sponsor: "self", state: "TX", campus: "texas-am" } as const;
    expect(atCampus({ after: "money", ...iman }).own).toEqual(expect.arrayContaining(["texas-am-insurance", "texas-am-grant", "texas-am-tuition-help"]));
    expect(atCampus({ after: "work", ...iman }).own).toContain("texas-am-cpt");
  });
  it("Jia Wen, third year at Georgia Tech, whose father has lost his job: the waiver first, and the summer's CPT", () => {
    const wen = { stage: "university", year: "third", field: "engineering", sponsor: "self", state: "GA", campus: "georgia-tech" } as const;
    expect(atCampus({ after: "money", ...wen }).own).toEqual(expect.arrayContaining(["georgia-tech-tuition-help", "georgia-tech-emergency", "georgia-tech-insurance"]));
    expect(atCampus({ after: "summer", ...wen }).own).toEqual(expect.arrayContaining(["georgia-tech-cpt", "georgia-tech-research-grant"]));
  });
  it("Aisyah, with JPA behind her at UT Austin: the CPT that wants her sponsor's yes, and the extension that does too", () => {
    const aisyah = { stage: "university", year: "third", field: "science", sponsor: "jpa", state: "TX", campus: "ut-austin" } as const;
    expect(atCampus({ after: "work", ...aisyah }).own).toEqual(expect.arrayContaining(["ut-austin-cpt", "ut-austin-opt"]));
    expect(atCampus({ after: "papers", ...aisyah }).own).toEqual(expect.arrayContaining(["ut-austin-extension", "ut-austin-tax"]));
  });
  it("Wei Han, Master's student at UT Dallas, finished in December: OPT with its day in February, and the check-in under papers", () => {
    const han = { stage: "graduate", field: "business", sponsor: "self", state: "TX", campus: "ut-dallas" } as const;
    expect(atCampus({ after: "work", ...han }).own).toEqual(expect.arrayContaining(["ut-dallas-opt", "ut-dallas-cpt"]));
    expect(atCampus({ after: "papers", ...han }).own).toContain("ut-dallas-travel");
  });
  it("Daniel, second year in Tulsa on his parents' money: the credit that comes in the spring, and the insurance by February 15", () => {
    const daniel = { stage: "university", year: "second", field: "engineering", sponsor: "self", state: "OK", campus: "tulsa" } as const;
    expect(atCampus({ after: "money", ...daniel }).own).toEqual(expect.arrayContaining(["tulsa-tuition-help", "tulsa-insurance"]));
    expect(atCampus({ after: "summer", ...daniel }).own).toContain("tulsa-cpt");
  });
  it("Nurul, with MARA behind her at Oklahoma: the fee for sponsored students, the insurance waiver, and CPT that opens again", () => {
    const nurul = { stage: "university", year: "third", field: "engineering", sponsor: "mara", state: "OK", campus: "oklahoma" } as const;
    expect(atCampus({ after: "money", ...nurul }).own).toEqual(expect.arrayContaining(["oklahoma-office-fees", "oklahoma-insurance", "oklahoma-emergency"]));
    expect(atCampus({ after: "work", ...nurul }).own).toEqual(expect.arrayContaining(["oklahoma-cpt", "oklahoma-opt"]));
  });
  it("Kavitha, new at Central Oklahoma after a semester off: reinstatement first, and what the insurance leaves out", () => {
    const kavitha = { stage: "university", year: "second", field: "business", sponsor: "self", state: "OK", campus: "central-oklahoma" } as const;
    expect(atCampus({ after: "papers", ...kavitha }).own).toContain("central-oklahoma-transfer");
    expect(atCampus({ after: "money", ...kavitha }).own).toEqual(expect.arrayContaining(["central-oklahoma-insurance", "central-oklahoma-food"]));
  });
  it("Marcus, first year at Purdue in Indianapolis: his own campus's cards, not West Lafayette's", () => {
    const marcus = { stage: "university", year: "first", field: "engineering", sponsor: "self", state: "IN", campus: "purdue-indianapolis" } as const;
    const { own } = atCampus({ after: "money", ...marcus });
    expect(own).toEqual(expect.arrayContaining(["purdue-indianapolis-insurance", "purdue-indianapolis-emergency-loan", "purdue-indianapolis-travel-grant"]));
    expect(own).not.toContain("purdue-emergency-loan");
  });
  it("Aina, second year at Brown with JPA behind her: the insurance waiver by January 25, a paid summer with a professor, and CPT for some courses", () => {
    const aina = { stage: "university", year: "second", field: "science", sponsor: "jpa", state: "RI", campus: "brown" } as const;
    expect(atCampus({ after: "money", ...aina }).own).toEqual(expect.arrayContaining(["brown-insurance", "brown-emergency", "brown-fellowship"]));
    expect(atCampus({ after: "summer", ...aina }).own).toEqual(expect.arrayContaining(["brown-fellowship", "brown-cpt"]));
  });
  it("Jia Wen, first year at Princeton on its own aid: the health plan it can pay, the form for next year, and the tax on the grant", () => {
    const jiaWen = { stage: "university", year: "first", field: "engineering", sponsor: "self", state: "NJ", campus: "princeton" } as const;
    expect(atCampus({ after: "money", ...jiaWen }).own).toEqual(expect.arrayContaining(["princeton-emergency", "princeton-insurance", "princeton-college-aid"]));
    expect(atCampus({ after: "papers", ...jiaWen }).own).toContain("princeton-tax");
  });
  it("Farid, a Master's student at Georgetown: two small grants in February, the insurance by January 31, and CPT behind the login", () => {
    const farid = { stage: "graduate", field: "other", sponsor: "self", state: "DC", campus: "georgetown" } as const;
    expect(atCampus({ after: "money", ...farid }).own).toEqual(expect.arrayContaining(["georgetown-travel-grant", "georgetown-insurance"]));
    expect(atCampus({ after: "work", ...farid }).own).toEqual(expect.arrayContaining(["georgetown-cpt", "georgetown-opt"]));
  });
  it("Shalini, third year at Maryland on her parents' money: the grant for a crisis, the insurance, and CPT only where the degree asks for it", () => {
    const shalini = { stage: "university", year: "third", field: "business", sponsor: "self", state: "MD", campus: "maryland" } as const;
    expect(atCampus({ after: "money", ...shalini }).own).toEqual(expect.arrayContaining(["maryland-emergency", "maryland-insurance"]));
    expect(atCampus({ after: "summer", ...shalini }).own).toContain("maryland-cpt");
  });
  it("Daniel, second year at Rutgers with MARA behind him: the insurance by February 10, sudden costs, and CPT by the older rules", () => {
    const daniel = { stage: "university", year: "second", field: "engineering", sponsor: "mara", state: "NJ", campus: "rutgers" } as const;
    expect(atCampus({ after: "money", ...daniel }).own).toEqual(expect.arrayContaining(["rutgers-insurance", "rutgers-emergency"]));
    expect(atCampus({ after: "summer", ...daniel }).own).toContain("rutgers-cpt");
  });
  it("Kavitha, third year at Virginia Tech on her parents' money: the scholarship form by January 22, the insurance, and the trip to a conference", () => {
    const kavitha = { stage: "university", year: "third", field: "engineering", sponsor: "self", state: "VA", campus: "virginia-tech" } as const;
    expect(atCampus({ after: "money", ...kavitha }).own).toEqual(expect.arrayContaining(["virginia-tech-grant", "virginia-tech-insurance"]));
    expect(atCampus({ after: "summer", ...kavitha }).own).toContain("virginia-tech-cpt");
  });
  it("Wei Jie, second year at Drexel before the second co-op: the days that can cost the OPT, CPT for each one, and the grant after losing it", () => {
    const weiJie = { stage: "university", year: "second", field: "engineering", sponsor: "self", state: "PA", campus: "drexel" } as const;
    expect(atCampus({ after: "work", ...weiJie }).own).toEqual(expect.arrayContaining(["drexel-opt", "drexel-cpt"]));
    expect(atCampus({ after: "money", ...weiJie }).own).toEqual(expect.arrayContaining(["drexel-emergency", "drexel-insurance"]));
  });
  it("Jia Hui, second year at Foothill on her family's money, wants a UC: the TAG, UCLA through honors, leaving, and what closes on December 31", () => {
    const jiaHui = { stage: "community_college", year: "second", field: "business", sponsor: "self", state: "CA", campus: "foothill" } as const;
    expect(atCampus({ after: "transfer", ...jiaHui }).own).toEqual(expect.arrayContaining(["foothill-transfer-promise", "foothill-honors", "foothill-transfer-out"]));
    expect(atCampus({ after: "money", ...jiaHui }).own).toEqual(expect.arrayContaining(["foothill-scholarships", "foothill-insurance"]));
  });
  it("Irfan, first year at Green River with MARA behind him: MARA's rule first, the promised places, his A-Levels, and the insurance", () => {
    const irfan = { stage: "community_college", year: "first", field: "engineering", sponsor: "mara", state: "WA", campus: "green-river" } as const;
    const transfer = atCampus({ after: "transfer", ...irfan });
    expect(transfer.first).toEqual(["mara-change-course"]);
    expect(transfer.own).toEqual(expect.arrayContaining(["green-river-transfer-promise", "green-river-degree", "green-river-a-level"]));
    expect(atCampus({ after: "money", ...irfan }).own).toEqual(expect.arrayContaining(["green-river-insurance", "green-river-scholarships"]));
  });
  it("Priyanka, second year at Pima: Arizona's award, the promise at Arizona State, what Pima2NAU can cost, and an I-20 for one semester", () => {
    const priyanka = { stage: "community_college", year: "second", field: "science", sponsor: "self", state: "AZ", campus: "pima" } as const;
    expect(atCampus({ after: "transfer", ...priyanka }).own).toEqual(expect.arrayContaining(["pima-arizona-award", "pima-transfer-promise", "pima-nau-award"]));
    expect(atCampus({ after: "papers", ...priyanka }).own).toContain("pima-i20");
  });
  it("Aisyah, second year at Fresno State on her family's money: the waiver by April 15, the one form by March 2, and CPT by the newest form", () => {
    const aisyah = { stage: "university", year: "second", field: "business", sponsor: "self", state: "CA", campus: "fresno-state" } as const;
    expect(atCampus({ after: "money", ...aisyah }).own).toEqual(expect.arrayContaining(["fresno-state-tuition-waiver", "fresno-state-scholarships", "fresno-state-insurance"]));
    expect(atCampus({ after: "summer", ...aisyah }).own).toContain("fresno-state-cpt");
  });
  it("Harith, third year at Connecticut with a sponsor: research in the summer by February 1, CPT only where the degree demands it, and the fees", () => {
    const harith = { stage: "university", year: "third", field: "science", sponsor: "other", state: "CT", campus: "connecticut" } as const;
    expect(atCampus({ after: "summer", ...harith }).own).toEqual(expect.arrayContaining(["connecticut-fellowship", "connecticut-cpt"]));
    expect(atCampus({ after: "money", ...harith }).own).toEqual(expect.arrayContaining(["connecticut-insurance", "connecticut-office-fees", "connecticut-emergency"]));
  });
  it("Grace, first year at BYU–Hawaii on her family's money: IWORK as something to ask about, the health cover, and CPT a semester ahead", () => {
    const grace = { stage: "university", year: "first", field: "other", sponsor: "self", state: "HI", campus: "byu-hawaii" } as const;
    expect(atCampus({ after: "money", ...grace }).own).toEqual(expect.arrayContaining(["byu-hawaii-iwork", "byu-hawaii-insurance", "byu-hawaii-scholarships"]));
    expect(atCampus({ after: "work", ...grace }).own).toContain("byu-hawaii-cpt");
  });
  it("Hafiz, third year at Mines on a Malaysian company's money, with an offer for the summer: CPT is paused, two forms for the bill, and the insurance", () => {
    const hafiz = { stage: "university", year: "third", field: "engineering", sponsor: "other", state: "CO", campus: "colorado-mines" } as const;
    expect(atCampus({ after: "summer", ...hafiz }).own).toContain("colorado-mines-cpt");
    expect(atCampus({ after: "money", ...hafiz }).own).toEqual(expect.arrayContaining(["colorado-mines-sponsored", "colorado-mines-insurance", "colorado-mines-emergency"]));
  });
  it("Mei, at a community college in California (awkward: an old link says UCLA), sees no university's cards", () => {
    expect(atCampus({ after: "money", stage: "community_college", state: "CA", campus: "ucla" }).own).toEqual([]);
  });
});
