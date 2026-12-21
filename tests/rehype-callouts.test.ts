import { describe, expect, it } from "vitest";
import rehypeCallouts from "../src/lib/rehype-callouts";

interface N {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: N[];
}
const el = (tagName: string, properties: Record<string, unknown>, children: N[] = []): N => ({ type: "element", tagName, properties, children });
const text = (value: string): N => ({ type: "text", value });
const quote = (...paras: N[]): N => el("blockquote", {}, paras.flatMap((p) => [text("\n"), p]).concat(text("\n")));
const run = (tree: N) => (rehypeCallouts() as (t: N) => void)(tree);
const textOf = (n: N): string => (n.type === "text" ? (n.value ?? "") : (n.children ?? []).map(textOf).join(""));

describe("rehypeCallouts", () => {
  for (const [marker, kind, label] of [
    ["NOTE", "note", "Note"],
    ["IMPORTANT", "important", "Important"],
    ["CAUTION", "caution", "Caution"],
  ] as const) {
    it(`turns [!${marker}] into an aside with a label and an icon`, () => {
      const tree: N = { type: "root", children: [quote(el("p", {}, [text(`[!${marker}]\nTalk to your DSO.`)]))] };
      run(tree);
      const aside = tree.children![0]!;
      expect(aside.tagName).toBe("aside");
      expect(aside.properties).toMatchObject({ className: ["callout", `callout-${kind}`], role: "note" });
      const title = aside.children![0]!;
      expect(title.properties?.className).toEqual(["callout-title"]);
      expect(title.children![0]!.tagName).toBe("svg");
      expect(textOf(title)).toBe(label);
      expect(textOf(aside)).toContain("Talk to your DSO.");
      expect(textOf(aside)).not.toContain("[!");
    });
  }

  it("is case-insensitive and keeps the rest of a multi-paragraph body", () => {
    const tree: N = { type: "root", children: [quote(el("p", {}, [text("[!note]\nOne.")]), el("p", {}, [text("Two.")]))] };
    run(tree);
    const aside = tree.children![0]!;
    expect(aside.tagName).toBe("aside");
    expect(textOf(aside)).toContain("One.");
    expect(textOf(aside)).toContain("Two.");
  });

  it("drops the first paragraph when the marker stood alone", () => {
    const tree: N = { type: "root", children: [quote(el("p", {}, [text("[!CAUTION]")]), el("p", {}, [text("Body.")]))] };
    run(tree);
    const ps = tree.children![0]!.children!.filter((c) => c.tagName === "p");
    expect(ps.map(textOf)).toEqual(["Caution", "Body."]);
  });

  it("keeps inline markup that follows the marker", () => {
    const tree: N = { type: "root", children: [quote(el("p", {}, [text("[!IMPORTANT]\n"), el("strong", {}, [text("Bold")]), text(" text")]))] };
    run(tree);
    const p = tree.children![0]!.children!.find((c) => c.tagName === "p" && c.properties?.className === undefined)!;
    expect(p.children![0]!.tagName).toBe("strong");
  });

  it("leaves ordinary blockquotes and unknown markers untouched", () => {
    const plain = quote(el("p", {}, [text("Just a quote.")]));
    const unknown = quote(el("p", {}, [text("[!TIP]\nNot ours.")]));
    const midText = quote(el("p", {}, [text("See [!NOTE] later.")]));
    const tree: N = { type: "root", children: [plain, unknown, midText] };
    run(tree);
    expect(tree.children!.map((c) => c.tagName)).toEqual(["blockquote", "blockquote", "blockquote"]);
    expect(textOf(unknown)).toContain("[!TIP]");
  });

  it("finds callouts nested inside other elements", () => {
    const tree: N = { type: "root", children: [el("div", {}, [quote(el("p", {}, [text("[!NOTE]\nx")]))])] };
    run(tree);
    expect(tree.children![0]!.children![0]!.tagName).toBe("aside");
  });

  it("wraps tables in a focusable scroll region", () => {
    const table = el("table", {}, [el("tr", {}, [el("td", {}, [text("x")])])]);
    const tree: N = { type: "root", children: [table] };
    run(tree);
    const wrap = tree.children![0]!;
    expect(wrap.tagName).toBe("div");
    expect(wrap.properties).toMatchObject({ className: ["table-scroll"], role: "region", tabIndex: 0 });
    expect(wrap.children![0]).toBe(table);
    expect(wrap.properties).toMatchObject({ ariaLabel: "Table" });
  });

  it("labels each table region from the nearest preceding heading", () => {
    const t = () => el("table", {}, [el("tr", {}, [el("td", {}, [text("x")])])]);
    const tree: N = {
      type: "root",
      children: [el("h2", {}, [text("Fees")]), t(), el("h2", {}, [text("Dates "), el("em", {}, [text("2026")])]), t()],
    };
    run(tree);
    expect(tree.children![1]!.properties).toMatchObject({ ariaLabel: "Fees" });
    expect(tree.children![3]!.properties).toMatchObject({ ariaLabel: "Dates 2026" });
  });
});
