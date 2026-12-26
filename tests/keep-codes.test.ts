import { describe, expect, it } from "vitest";
import { splitCodes } from "../src/lib/keep-codes";
import { renderMarkdown } from "../src/lib/markdown-sections";

const kept = (t: string) => splitCodes(t).filter((p) => p.keep).map((p) => p.text);

describe("splitCodes", () => {
  it("finds visa, form and program codes", () => {
    expect(kept("From F-1 to H-1B: Form I-983, DS-2019, the I-20 and E-Verify.")).toEqual(["F-1", "H-1B", "I-983", "DS-2019", "I-20", "E-Verify"]);
  });

  it("finds US phone numbers, and the ministry's in Malaysia", () => {
    expect(kept("Call +1 202 375 4396.")).toEqual(["+1 202 375 4396"]);
    expect(kept("At night +603 8887 4570.")).toEqual(["+603 8887 4570"]);
  });

  it("leaves ordinary hyphens, years and ranges alone", () => {
    expect(kept("A full-time, 24-month co-op in 2026-27, 2-3 programs, pre-1999")).toEqual([]);
  });

  it("never changes the text", () => {
    for (const t of ["", "F-1", "On F-1, then H-1B.", "No codes here"]) expect(splitCodes(t).map((p) => p.text).join("")).toBe(t);
  });
});

describe("rehypeKeepCodes", () => {
  it("wraps codes in rendered Markdown, inside links and bold text too", async () => {
    const html = await renderMarkdown("On **F-1** see [Form I-765](https://www.uscis.gov/i-765).");
    expect(html).toContain('<strong><span class="keep">F-1</span></strong>');
    expect(html).toContain('Form <span class="keep">I-765</span></a>');
    expect(html).toContain('href="https://www.uscis.gov/i-765"');
  });

  it("leaves code alone", async () => {
    expect(await renderMarkdown("`F-1`")).toContain("<code>F-1</code>");
  });
});
