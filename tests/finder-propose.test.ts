import { describe, expect, it } from "vitest";
import { proposeFacts, type ReadPage } from "../pipeline/finder/propose";
import { factSchema, type Fact } from "../src/lib/schemas";

const today = "2027-02-01";
const url = "https://www.yayasan-contoh.org.my/biasiswa";
const page = (more: Partial<ReadPage> = {}): ReadPage => ({
  url,
  readOn: today,
  title: "Example Scholarship",
  subject: "sponsor",
  lines: ["Eligibility", "Malaysian citizen", "CGPA of 3.50 and above", "Currently pursuing a degree at a local or overseas university", "The closing date is 30 April 2027."],
  ...more,
});
const fact = (more: Record<string, unknown> = {}): Fact =>
  factSchema.parse({
    slug: "example",
    title: "Example",
    org: "Example",
    topic: "money",
    answer: "yes",
    who: "Anyone",
    says: [{ quote: "Currently pursuing a degree at a local or overseas university", lang: "en", url, source: "Example" }],
    dates: [{ label: "Closes", date: "2027-04-30", url }],
    readOn: "2026-12-24",
    status: "published",
    ...more,
  });
const run = (pages: ReadPage[], facts: Fact[]) => proposeFacts(pages, facts, { today });

describe("facts already on the site", () => {
  it("still standing: only the day it was read moves", () => {
    const p = run([page()], [fact()]);
    expect(p.held).toEqual(["example"]);
    expect(p.again).toEqual([]);
    expect(JSON.parse(p.files["src/content/facts/example.json"]!)).toEqual({ ...fact(), readOn: today });
  });
  it("a quote that is gone is shown to a person, and nothing is changed", () => {
    const p = run([page({ lines: ["Eligibility", "Malaysian citizen studying in Malaysia"] })], [fact()]);
    expect(p.again[0]).toMatchObject({ slug: "example", why: [expect.stringContaining("no longer on")] });
    expect(p.files).toEqual({});
    expect(p.held).toEqual([]);
  });
  it.each([
    [["This scholarship has been discontinued."], /closed or stopped/],
    [["Applications for 2027 are closed."], /closed or stopped/],
    [["Students at universities in the United States are not eligible."], /a no we don't have/],
    [["Open to Bumiputera only."], /a limit we don't have/],
  ])("a quote still there is not enough when the page now adds: %s", (extra, why) => {
    const p = run([page({ lines: [...page().lines, ...extra] })], [fact()]);
    expect(p).toMatchObject({ held: [], files: {}, again: [{ slug: "example", why: [expect.stringMatching(why)] }] });
    // Once the fact tells it, it is no news.
    expect(run([page({ lines: [...page().lines, ...extra] })], [fact({ needs: extra })]).held).toEqual(["example"]);
  });
  it("a quote that now stands in a list of who may not apply, or behind a no, is shown to a person", () => {
    const citizen = fact({ says: [{ quote: "Malaysian citizen", lang: "en", url, source: "Example" }], dates: [] });
    for (const lines of [["Who is not eligible", "Malaysian citizen"], ["No Malaysian citizens may apply."]]) expect(run([page({ lines })], [citizen])).toMatchObject({ held: [], files: {}, again: [{ slug: "example" }] });
  });
  it("a new closing date is pointed out, never written in", () => {
    const p = run([page()], [fact({ dates: [] })]);
    expect(p.again[0]!.why[0]).toMatch(/30 Apr 2027/);
    expect(p.files).toEqual({});
  });
  it("a new deadline of something that isn't for us is no news", () => {
    expect(run([page()], [fact({ dates: [], answer: "no" })]).again).toEqual([]);
  });
  it("the days a programme runs are not a closing date", () => {
    const p = run([page({ lines: [...page().lines, "Programme dates", "June 7 through August 13, 2027"] })], [fact()]);
    expect(p.again).toEqual([]);
  });
  it("a page the finder didn't reach says nothing about the fact", () => {
    const p = run([], [fact()]);
    expect(p).toMatchObject({ held: [], again: [], files: {} });
  });
  it("a fact on two pages needs both", () => {
    const two = fact({ says: [...fact().says, { quote: "Another sentence.", lang: "en", url: "https://example.org/b", source: "B" }] });
    expect(run([page()], [two])).toMatchObject({ held: [], again: [], files: {} });
  });
});

describe("new pages", () => {
  it("even the plainest welcome is only listed for a person, first and with its limits, and makes no file", () => {
    const doubtful = page({ url: `${url}/2`, lines: ["Eligibility", "Malaysian citizens", "CGPA of 3.50 and above"] });
    const p = run([doubtful, page()], []);
    expect(p.files).toEqual({});
    expect(p.looks.map((l) => l.url)).toEqual([url, `${url}/2`]);
    expect(p.looks[0]!.but).toMatch(/our rules can be tricked: read all of it/);
    expect(p.body).toMatch(/Limits we saw:[^\n]*3\.50/);
  });
  it("a page that a fact speaks of already isn't listed", () => {
    expect(run([page()], [fact()]).looks).toEqual([]);
    expect(run([page()], [fact({ status: "archived" })]).looks).toEqual([]);
  });
  it("aid that has nothing to do with studying is left out", () => {
    const p = run([page({ title: "Bantuan Bina Rumah", url: "https://www.yayasan-contoh.org.my/bantuan-rumah", lines: ["Syarat Kelayakan", "Warganegara Malaysia", "Berumur tidak melebihi 65 tahun"] })], []);
    expect(p.looks).toEqual([]);
  });
  it("an address with broken encoding doesn't stop the run", () => {
    expect(run([page({ url: "https://www.contoh.org.my/biasiswa/%E0%A4%A" })], []).looks).toHaveLength(1);
  });
  it("a welcome with a doubt is listed for a person with both sentences, and no file is made", () => {
    const doubtful = page({ lines: [...page().lines, "Sponsorship to the United States depends on current policy."] });
    const p = run([doubtful], []);
    expect(p.files).toEqual({});
    expect(p.looks).toEqual([{ url, quote: "Malaysian citizen", but: "Sponsorship to the United States depends on current policy." }]);
    expect(p.body).toMatch(/### Worth a look[\s\S]*Malaysian citizen[\s\S]*But: ` Sponsorship to the United States/);
  });
  it("so is a page that never says whether studying abroad is fine", () => {
    const p = run([page({ lines: ["Eligibility", "Malaysian citizen", "CGPA of 3.50 and above"] })], []);
    expect(p).toMatchObject({ files: {}, looks: [{ but: "The page doesn't say whether studying abroad is fine." }] });
  });
  it("a sentence from a site's menu is listed once, not for every page", () => {
    const lines = ["Eligibility", "Malaysian citizen", "CGPA of 3.50 and above"];
    expect(run([page({ lines }), page({ lines, url: `${url}/2` })], []).looks).toHaveLength(1);
  });
  it("a page that turns our reader away isn't listed at all", () => {
    expect(run([page({ lines: ["Eligibility", "Malaysian citizen", "Studies at local public universities only"] })], []).looks).toEqual([]);
  });
  it.each(["[click](https://evil.example) @someone <img src=x> ../../etc", "www.evil.example/login", "Fixes #12", "`` ends `the` span ``` @someone", "a\n\n# b\r\n::error::x", "\u202eevil <!-- x"])(
    "text from a page stays inside a code span in the pull request: %j",
    (title) => {
      const p = run([page({ title, url: "https://www.contoh.org.my/../..%2f..%2fetc", lines: ["Eligibility", "Malaysian citizen", `See ${title}`, "Studying at a local or overseas university"] })], []);
      expect(p.looks).toHaveLength(1);
      expect(p.body).toContain("evil.example".slice(0, title.includes("evil.example") ? 12 : 0));
      // A span opens and closes with the same run of backticks: take them out, and nothing of the page is left.
      const rest = p.body.replace(/(?<!`)(`+)(?!`)[^\n]*?(?<!`)\1(?!`)/g, "");
      expect(rest).not.toMatch(/evil|@someone|#12|::error|<img|<!--|\u202e|ends|^# b/m);
      expect(p.files).toEqual({});
    },
  );
  it("eight limits are shown, and how many more there are", () => {
    const limits = ["Below 25 years of age", "CGPA of 3.50 and above", "Household income below RM5,000", "Second-year students", "Bachelor's degree students", "Fields of study: engineering", "Full-time student", "Completed two semesters", "Prior research experience", "Must be a Bumiputera"];
    const p = run([page({ lines: ["Eligibility", "Malaysian citizen", "Studying at a local or overseas university", ...limits] })], []);
    expect(p.body).toContain("; and 3 more: read the page");
  });
  it("a limit too long to quote doesn't vanish: the page goes to a person", () => {
    const long = `Applicants must be Bumiputera ${"and have a strong record of service to the community ".repeat(14)}`;
    expect(run([page({ lines: [...page().lines, long] })], [])).toMatchObject({ files: {}, looks: [{ but: "A rule on the page is too long to quote." }] });
  });
  it("names the address the page was read at", () => {
    const moved = run([page({ finalUrl: "https://www.yayasan-contoh.org.my/new" }), page({ url: `${url}/old`, finalUrl: "https://www.yayasan-contoh.org.my/new" })], []);
    expect(moved.looks).toHaveLength(1);
    expect(moved.body).toContain("`https://www.yayasan-contoh.org.my/new`");
  });
});
