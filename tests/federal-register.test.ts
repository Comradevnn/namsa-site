import { describe, expect, it } from "vitest";
import { buildQueries, collectDocuments, fetchDocuments, filterRelevant, matchExisting, statusFor, toDraftPolicy, toTimelineRow, type FrDocument } from "../pipeline/federalRegister";
import { policySchema, type PolicyItem } from "../src/lib/schemas";

const TODAY = "2026-12-21";
const PARAMS = { agencies: ["homeland-security-department", "state-department"], terms: ["F-1", "practical training"] };
const doc = (over: Partial<FrDocument> = {}): FrDocument => ({
  document_number: "2026-11111",
  title: "Changes to Practical Training for Students",
  type: "Proposed Rule",
  abstract: "DHS proposes changes for F-1 students. Comments are welcome.",
  html_url: "https://www.federalregister.gov/documents/2026/12/10/2026-11111/changes",
  publication_date: "2026-12-10",
  effective_on: null,
  docket_ids: ["DHS Docket No. ICEB-2026-0100"],
  ...over,
});
const item = (over: Partial<PolicyItem> = {}): PolicyItem => ({ ...toDraftPolicy(doc({ document_number: "2026-00001", docket_ids: [], html_url: "https://www.federalregister.gov/d/2026-00001" }), TODAY), title: "Something else entirely", ...over });

describe("queries and collecting", () => {
  it("builds one query per term, quoting phrases", () => {
    const [one, two] = buildQueries(PARAMS, "2026-12-01").map((u) => new URL(u));
    expect(one!.origin + one!.pathname).toBe("https://www.federalregister.gov/api/v1/documents.json");
    expect(one!.searchParams.get("conditions[term]")).toBe("F-1");
    expect(two!.searchParams.get("conditions[term]")).toBe('"practical training"');
    expect(one!.searchParams.getAll("conditions[agencies][]")).toEqual(PARAMS.agencies);
    expect(one!.searchParams.get("conditions[publication_date][gte]")).toBe("2026-12-01");
    expect(one!.searchParams.get("per_page")).toBe("100");
    expect(one!.searchParams.get("order")).toBe("newest");
    expect(one!.searchParams.getAll("fields[]")).toContain("effective_on");
  });
  it("de-duplicates, drops seen documents and counts unusable ones", () => {
    const bad = [doc({ document_number: "../../etc" }), doc({ document_number: "2026-3", html_url: "javascript:alert(1)" })];
    const out = collectDocuments([{ count: 2, results: [doc(), doc({ document_number: "2026-2" })] }, { results: [doc(), ...bad] }, { count: 0 }, { errors: "x" }], ["2026-2"]);
    expect(out.documents.map((d) => d.document_number)).toEqual(["2026-11111"]);
    expect(out.invalid).toBe(3);
  });
  it("keeps student documents and sets paperwork notices aside", () => {
    const paperwork = doc({ document_number: "2", title: "Agency Information Collection Activities; Form I-20", type: "Notice" });
    const fish = doc({ document_number: "3", title: "Fishing quotas", abstract: null });
    const hyphen = doc({ document_number: "4", title: "Fee for H\u20111B petitions", abstract: null });
    const out = filterRelevant([doc(), paperwork, fish, hyphen]);
    expect(out.relevant.map((d) => d.document_number)).toEqual(["2026-11111", "4"]);
    expect(out.routine).toEqual([paperwork]);
  });
  it("follows next pages on the same API only, and reports failures", async () => {
    const asked: string[] = [];
    const next = "https://www.federalregister.gov/api/v1/documents?page=2";
    const out = await fetchDocuments(
      async (url) => {
        asked.push(url);
        if (url === next) return { outcome: "ok", data: { count: 2, results: [doc({ document_number: "2026-2" })], next_page_url: "https://evil.example.org/" } };
        if (url.includes("F-1")) return { outcome: "ok", data: { count: 2, results: [doc()], next_page_url: next } };
        return { outcome: "http_error", httpStatus: 500 };
      },
      PARAMS,
      "2026-12-01",
      [],
    );
    expect(asked).toHaveLength(3);
    expect(out.seen).toEqual(["2026-11111", "2026-2"]);
    expect(out.failures).toMatchObject([{ outcome: "http_error", httpStatus: 500 }]);
    expect(out.incomplete).toBe(false);
  });
});

describe("drafts", () => {
  it.each([
    ["Proposed Rule", null, "proposed"],
    ["Rule", "2026-12-21", "in_effect"],
    ["Rule", "2026-01-01", "in_effect"],
    ["Rule", "2027-01-01", "final_not_yet_effective"],
    ["Rule", null, "unclear"],
    ["Presidential Document", "2026-01-01", "unclear"],
    ["Notice", null, "unclear"],
  ])("%s effective %s is %s", (type, effective_on, expected) => {
    expect(statusFor({ type, effective_on }, TODAY)).toBe(expected);
  });
  it("makes an unpublished draft that passes the schema", () => {
    const sentence = "This rule changes how F-1 students apply for training. ";
    const draft = toDraftPolicy(doc({ document_number: "C1-2026-9", type: "Rule", effective_on: "2027-02-01", abstract: sentence.repeat(30) }), TODAY);
    expect(policySchema.safeParse(draft).success).toBe(true);
    expect(draft).toMatchObject({ slug: "fr-c1-2026-9", status: "final_not_yet_effective", published: false, needsVerification: true, trackers: [] });
    expect(draft.summary.length).toBeLessThanOrEqual(700);
    expect(draft.summary.endsWith("training.")).toBe(true);
    expect(draft.timeline.map((t) => t.date)).toEqual(["2026-12-10", "2027-02-01"]);
    expect(draft.timeline.every((t) => t.sourceUrl)).toBe(true);
    expect(draft.verificationNotes).toMatch(/^rewrite_plain_language:/);
  });
  it("copes with a missing abstract", () => {
    expect(policySchema.safeParse(toDraftPolicy(doc({ abstract: null }), TODAY)).success).toBe(true);
  });
});

describe("matching", () => {
  it("matches a docket or document number in URLs, notes or timeline", () => {
    const byDocket = item({ officialSources: [{ label: "Docket", url: "https://www.regulations.gov/document/ICEB-2026-0100-0001" }] });
    const byNumber = item({ verificationNotes: "See document 2026-11111." });
    expect(matchExisting(doc(), [item(), byDocket])).toBe(byDocket);
    expect(matchExisting(doc(), [item(), byNumber])).toBe(byNumber);
    expect(matchExisting(doc(), [item({ verificationNotes: "Document 2026-111112." })])).toBeUndefined();
  });
  it("matches a very similar title and nothing weaker", () => {
    const close = item({ title: "Proposed changes to practical training for F-1 students" });
    expect(matchExisting(doc({ title: "Changes to Practical Training for F-1 Students" }), [close])).toBe(close);
    expect(matchExisting(doc(), [item({ title: "Fees for visa services" })])).toBeUndefined();
  });
  it("offers a timeline row", () => {
    expect(toTimelineRow(doc())).toEqual({ date: "2026-12-10", event: "Proposed rule published in the Federal Register: Changes to Practical Training for Students", sourceUrl: doc().html_url });
  });
});
