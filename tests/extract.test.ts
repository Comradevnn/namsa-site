import { describe, expect, it } from "vitest";
import { extractDeadlines, upcomingCycles } from "../pipeline/dates";
import { collectEvidence, evidenceHash } from "../pipeline/evidence";
import { extract } from "../pipeline/extract";
import { extractMoney } from "../pipeline/money";
import { normalise } from "../pipeline/normalise";
import { sentences } from "../pipeline/sentences";
import { extractStatus } from "../pipeline/status";

const TODAY = "2026-12-21";
const units = (...lines: string[]) => collectEvidence(lines);
const filler = "<p>The laboratory runs seminars, workshops and social events all summer long for everyone who takes part.</p>".repeat(5);
const page = (body: string, extra = "") => `<!doctype html><html><head><title>Example Summer 2027</title></head><body>
  <nav>Home | International students are eligible</nav><header>Site header</header>${extra}
  <main><h1>Example program</h1>${body}${filler}</main><footer>© 2026 Example. Apply by May 1, 2027.</footer>
  <script>var deadline = "June 1, 2027";</script></body></html>`;
const facts = `<p>Applicants must be U.S. citizens or permanent residents. The stipend is $6,000.</p>
  <ul><li>Application deadline: <b>February 1, 2027</b></li></ul>`;

describe("normalise", () => {
  it("keeps the page's own content and drops the frame around it", () => {
    const { lines, title, jsShell } = normalise(page(facts));
    expect(title).toBe("Example Summer 2027");
    expect(lines).toContain("Application deadline: February 1, 2027");
    expect(lines.join(" ")).not.toMatch(/Site header|© 2026|International students are eligible|June 1/);
    expect(jsShell).toBe(false);
  });
  it("keeps table cells apart and rows on their own line", () => {
    const { lines } = normalise(`<body><table><tr><td>Deadline</td><td>March 3, 2027</td></tr><tr><td>Fee</td><td>$50</td></tr></table></body>`);
    expect(lines).toEqual(["Deadline March 3, 2027", "Fee $50"]);
  });
  it("spots a JavaScript shell", () => {
    expect(normalise(`<body><div id="root"></div><script src="app.js"></script></body>`).jsShell).toBe(true);
  });
  it("treats markup inside text as text", () => {
    expect(normalise("<main><p>Use &lt;script&gt; tags</p></main>").lines).toEqual(["Use <script> tags"]);
  });
});

describe("sentences", () => {
  it("doesn't cut a rule in half after U.S.", () => {
    expect(sentences("Applicants must be U.S. Citizens or nationals. Apply by Feb. 1, 2027. Good luck!")).toEqual([
      "Applicants must be U.S. Citizens or nationals.",
      "Apply by Feb. 1, 2027.",
      "Good luck!",
    ]);
  });
});

describe("evidence", () => {
  const hashOf = (html: string) => extract(html, { today: TODAY }).evidenceHash;
  it("is stable across cookie banners, navigation, update stamps and news", () => {
    const base = hashOf(page(facts));
    expect(hashOf(page(facts, `<div class="cookie-banner">We use cookies. Accept fees?</div>`))).toBe(base);
    expect(hashOf(page(`${facts}<p>Last updated: December 20, 2026</p><p>12 days left</p>`))).toBe(base);
    expect(hashOf(page(`<p>Our choir sang in the new hall.</p>${facts}`))).toBe(base);
    expect(hashOf(page(facts).replace("February 1", "February 8"))).not.toBe(base);
    expect(hashOf(page(facts).replace("must be", "need not be"))).not.toBe(base);
  });
  it("ignores order and repeats", () => {
    expect(evidenceHash([{ text: "a" }, { text: "b" }])).toBe(evidenceHash([{ text: "b" }, { text: "a" }, { text: "b" }]));
  });
});

describe("deadlines", () => {
  const run = (text: string[], pageText = "") => extractDeadlines(units(...text), { today: TODAY, pageText });
  const brief = (text: string[], pageText = "") => run(text, pageText).deadlines.map((d) => `${d.label} | ${d.date}`);

  it("reads a dated deadline and keeps its sentence", () => {
    const { deadlines, flags } = run(["The application deadline is February 1, 2027 at 5 p.m. ET."]);
    expect(deadlines).toEqual([
      {
        label: "Application deadline",
        date: "2027-02-01",
        rolling: false,
        rawText: expect.stringContaining("February 1, 2027"),
        quote: "The application deadline is February 1, 2027 at 5 p.m. ET.",
      },
    ]);
    expect(flags).toEqual([]);
  });
  it("tells opening dates from closing dates", () => {
    expect(brief(["Applications open November 1, 2026 and close January 15, 2027."])).toEqual(["Application deadline | 2027-01-15"]);
    expect(brief(["The program begins June 7, 2027.", "Decisions are announced by March 15, 2027."])).toEqual([]);
  });
  it("names priority and final deadlines", () => {
    expect(brief(["Priority deadline: January 10, 2027", "Final deadline: March 1, 2027"])).toEqual([
      "Priority deadline | 2027-01-10",
      "Final deadline | 2027-03-01",
    ]);
  });
  it("reads a bare date under a deadline heading, and no other bare date", () => {
    const { deadlines } = run(["Application Deadline", "February 1, 2027", "News", "February 3, 2027"]);
    expect(deadlines.map((d) => [d.date, d.quote])).toEqual([["2027-02-01", "February 1, 2027"]]);
    expect(deadlines[0]!.label).toBe("Application Deadline");
  });
  it("infers a missing year only from the page's own upcoming cycle, and says so", () => {
    const inferred = run(["Applications are due February 1."], "Summer 2026 is over. Apply for Summer 2027.");
    expect(inferred.deadlines[0]!.date).toBe("2027-02-01");
    expect(inferred.flags).toEqual(["year_inferred"]);
    expect(run(["Applications are due November 15."], "Summer 2027").deadlines[0]!.date).toBe("2026-11-15");
    const missing = run(["Applications are due February 1."], "No cycle named here.");
    expect(missing.deadlines[0]).toMatchObject({ date: null, rawText: "February 1" });
    expect(missing.flags).toEqual(["year_missing"]);
  });
  it("drops dates far outside the window and impossible ones", () => {
    expect(brief(["The deadline was February 1, 2019.", "The deadline is March 1, 2031."])).toEqual([]);
  });
  it("records rolling deadlines", () => {
    expect(run(["Applications are reviewed on a rolling basis."]).deadlines).toEqual([
      expect.objectContaining({ label: "Rolling deadline", date: null, rolling: true }),
    ]);
    expect(run(["Admission is not rolling."]).deadlines).toEqual([]);
    expect(run(["Offers of acceptance will go out by email on a rolling basis from mid-February."]).deadlines).toEqual([]);
  });
  it("takes the end of a range, and one entry for the same undated day", () => {
    expect(brief(["The application period closes: October 1, 2026 - November 30, 2026"])).toEqual(["Application deadline | 2026-11-30"]);
    expect(run(["Applications must be submitted by January 15.", "The deadline is January 15 at 11:59 pm."]).deadlines).toHaveLength(1);
  });
  it("reads the year from the cycle named beside the date, and never picks between two", () => {
    const both = "Spring 2027 applications are closed. Summer 2027 is next.";
    expect(run(["Summer 2027 application deadline: February 1"], both).deadlines[0]!.date).toBe("2027-02-01");
    expect(run(["Applications are due February 1."], both)).toMatchObject({ deadlines: [{ date: null }], flags: ["year_missing"] });
  });
  it("leaves out due dates that aren't about applying", () => {
    expect(run(["Housing deposit due May 1, 2027", "Tuition is due August 15, 2027.", "Letters of recommendation are due February 8, 2027."]).deadlines).toEqual([]);
    expect(run(["Applications and letters of recommendation are due February 8, 2027."]).deadlines[0]!.label).toBe("Application deadline");
    expect(run(["Submit by February 8, 2027."]).deadlines[0]!.label).toBe("Deadline");
  });
  it("sees a deadline that starts with 'Updated', but not a page's own date stamp", () => {
    const hash = (...lines: string[]) => evidenceHash(collectEvidence(lines));
    expect(hash("Eligibility: any student", "Updated deadline: January 10, 2027")).not.toBe(hash("Eligibility: any student"));
    expect(hash("Eligibility: any student", "Updated January 10, 2027")).toBe(hash("Eligibility: any student"));
  });
  it("joins a sentence that a <br> broke, and keeps other lines apart", () => {
    const { lines } = normalise("<main><p>The program is not<br>open to international students.<br>Applicants must be a<br>U.S. citizen.</p></main>");
    expect(lines).toEqual(["The program is not open to international students.", "Applicants must be a U.S. citizen."]);
  });
  it("finds the next cycles a page names", () => {
    expect(upcomingCycles("Fall 2026, Summer 2027 and Spring 2028", TODAY)).toEqual(["2027-06-01", "2028-01-01"]);
    expect(upcomingCycles("Summer 2025", TODAY)).toEqual([]);
  });
});

describe("money", () => {
  it("tells what the student is paid from what the student pays", () => {
    const r = extractMoney([{ text: "Participants receive a stipend of $700 per week." }, { text: "The application fee is US$50." }]);
    expect(r.stipend).toEqual({ text: "$700 per week", amount: 700, currency: "USD", quote: "Participants receive a stipend of $700 per week." });
    expect(r.cost).toMatchObject({ text: "US$50", amount: 50 });
    expect(r.flags).toEqual([]);
  });
  it("ignores amounts with nothing to say what they are", () => {
    expect(extractMoney([{ text: "The lab won a $2,000,000 building." }])).toEqual({ flags: [] });
  });
  it("flags several amounts", () => {
    expect(extractMoney([{ text: "Tuition is $1,200 per unit or $4,800 for the session." }]).flags).toEqual(["multiple_amounts"]);
  });
});

describe("application status", () => {
  const status = (...t: string[]) => extractStatus(t.map((text) => ({ text })));
  it("reads open, closed and opening soon", () => {
    expect(status("Applications for Summer 2027 are now open.").status).toBe("open");
    expect(status("The application period is currently closed.").status).toBe("closed");
    expect(status("We are not currently accepting applications.").status).toBe("closed");
    expect(status("Applications for 2027 will open in January.").status).toBe("opens_soon");
  });
  it("doesn't read 'open to' as open now, or guess between two answers", () => {
    expect(status("Applications are open to all majors.").status).toBe("unknown");
    expect(status("Applications are now open.", "Applications for the program are closed.")).toEqual({ status: "unknown", flags: ["conflicting_status"] });
    expect(status("Applications are now open.", "Applications for housing are closed.").status).toBe("open");
  });
});

describe("extract", () => {
  it("gives every fact with its own sentence", () => {
    const x = extract(page(facts), { today: TODAY });
    expect(x.f1).toMatchObject({ label: "restricted", strong: true, quote: "Applicants must be U.S. citizens or permanent residents." });
    expect(x.dates.deadlines.map((d) => d.date)).toEqual(["2027-02-01"]);
    expect(x.money.stipend).toMatchObject({ amount: 6000, quote: "The stipend is $6,000." });
    expect(x.status.status).toBe("unknown");
  });
});
