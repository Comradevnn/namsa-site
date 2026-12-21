import { describe, expect, it } from "vitest";
import { renderMarkdown, slugifyHeading, splitSections } from "../src/lib/markdown-sections";

const body = `# Title

Intro line one.

<!-- editor note: never show this -->

## First part

Text with [a link](/resources/about/).

## Second, part!

More.
`;

describe("splitSections", () => {
  it("drops the H1, keeps the intro and splits at H2", () => {
    const r = splitSections(body);
    expect(r.intro).toBe("Intro line one.");
    expect(r.sections.map((s) => s.heading)).toEqual(["First part", "Second, part!"]);
    expect(r.sections.map((s) => s.id)).toEqual(["first-part", "second-part"]);
    expect(r.sections[0]!.markdown).toContain("[a link](/resources/about/)");
    expect(JSON.stringify(r)).not.toContain("editor note");
  });
  it("handles a body with no sections", () => {
    expect(splitSections("# T\n\nJust text.")).toEqual({ intro: "Just text.", sections: [] });
  });
  it("does not split inside a code fence", () => {
    const r = splitSections("# T\n\n## A\n\n```\n## not a heading\n```\n");
    expect(r.sections).toHaveLength(1);
  });
  it("slugifies", () => {
    expect(slugifyHeading("  Kept current, checked by people ")).toBe(
      "kept-current-checked-by-people",
    );
  });
});

describe("renderMarkdown", () => {
  it("prefixes the base path on root-relative links only", async () => {
    const html = await renderMarkdown(
      "[a](/resources/about/) and [b](https://example.org/)",
      "/namsa-site/",
    );
    expect(html).toContain('href="/namsa-site/resources/about/"');
    expect(html).toContain('href="https://example.org/"');
  });
  it("does not leak HTML comments as text", async () => {
    const html = await renderMarkdown(splitSections(body).intro, "/");
    expect(html).not.toContain("editor note");
    expect(html).toContain("<p>Intro line one.</p>");
  });
});
