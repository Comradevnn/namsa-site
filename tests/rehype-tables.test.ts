import { describe, expect, it } from "vitest";
import rehypeTables from "../src/lib/rehype-tables";
import { renderMarkdown } from "../src/lib/markdown-sections";

interface N {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: N[];
}
const el = (tagName: string, children: N[] = []): N => ({ type: "element", tagName, properties: {}, children });
const text = (value: string): N => ({ type: "text", value });
const table = (...rows: string[][]): N => {
  const [head = [], ...body] = rows;
  return el("table", [
    el("thead", [el("tr", head.map((h) => el("th", [text(h)])))]),
    el("tbody", body.map((r) => el("tr", r.map((c) => el("td", [text(c)]))))),
  ]);
};
const run = (...children: N[]) => (rehypeTables() as (t: N) => void)({ type: "root", children });

describe("rehypeTables", () => {
  it("names each cell after its column, except the one that names the row", () => {
    const t = table(["Type", "Who approves", "When"], ["CPT", "Your DSO", "After a year"]);
    run(el("div", [t]));
    const cells = t.children![1]!.children![0]!.children!;
    expect(cells.map((c) => c.properties?.dataLabel)).toEqual([undefined, "Who approves", "When"]);
    expect(t.properties).toMatchObject({ className: ["stacks"], role: "table" });
  });

  it("keeps the table's meaning for screen readers", () => {
    const t = table(["A", "B", "C"], ["1", "2", "3"]);
    run(t);
    const [thead, tbody] = t.children!;
    expect(thead!.properties?.role).toBe("rowgroup");
    expect(thead!.children![0]!.children![0]!.properties?.role).toBe("columnheader");
    expect(tbody!.children![0]!.properties?.role).toBe("row");
    expect(tbody!.children![0]!.children![0]!.properties?.role).toBe("cell");
  });

  it("stacks two columns only when a text is long, and then without column names", () => {
    const t = table(["Type", "What it is"], ["Dual enrollment", "High schoolers taking college classes. ".repeat(4)]);
    run(t);
    expect(t.properties).toMatchObject({ className: ["stacks"], role: "table" });
    expect(t.children![1]!.children![0]!.children![1]!.properties).not.toHaveProperty("dataLabel");
  });

  it("leaves a short two-column table alone: it fits a phone as it is", () => {
    const t = table(["Type", "What it is"], ["CPT", "Work"]);
    run(t);
    expect(t.properties).toEqual({});
  });

  it("works on rendered Markdown", async () => {
    const html = await renderMarkdown("| Type | **Who** approves | When |\n|---|---|---|\n| CPT | Your DSO | Later |\n");
    expect(html).toContain('data-label="Who approves"');
    expect(html).toContain('class="stacks"');
    expect(html).toContain('class="table-scroll"');
  });
});
