import { describe, expect, it } from "vitest";
import rehypeHeadingIds from "../src/lib/rehype-heading-ids";

interface N {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: N[];
}
const el = (tagName: string, properties: Record<string, unknown>, children: N[] = []): N => ({ type: "element", tagName, properties, children });
const text = (value: string): N => ({ type: "text", value });
const run = (tree: N) => (rehypeHeadingIds() as (t: N) => void)(tree);
const root = (...c: N[]): N => ({ type: "root", children: c });

describe("rehypeHeadingIds", () => {
  it("strips the suffix and sets the id", () => {
    const h = el("h2", {}, [text("Our crawler {#bot}")]);
    run(root(h));
    expect(h.properties?.id).toBe("bot");
    expect(h.children![0]!.value).toBe("Our crawler");
  });

  it("works for any heading level and nested inline text", () => {
    const h = el("h4", {}, [text("A "), el("em", {}, [text("big {#a-1}")])]);
    run(root(h));
    expect(h.properties?.id).toBe("a-1");
    expect(h.children![1]!.children![0]!.value).toBe("big");
  });

  it("leaves headings without a suffix alone", () => {
    const h = el("h2", { id: "x" }, [text("Plain")]);
    run(root(h));
    expect(h.properties?.id).toBe("x");
    expect(h.children![0]!.value).toBe("Plain");
  });

  it("rejects ids with other characters", () => {
    const h = el("h2", {}, [text("Bad {#Bad_Id}")]);
    run(root(h));
    expect(h.properties?.id).toBeUndefined();
    expect(h.children![0]!.value).toBe("Bad {#Bad_Id}");
  });

  it("ignores a suffix that is not at the end, and non-headings", () => {
    const h = el("h2", {}, [text("Mid {#x} end")]);
    const p = el("p", {}, [text("Para {#y}")]);
    run(root(h, p));
    expect(h.properties?.id).toBeUndefined();
    expect(p.properties?.id).toBeUndefined();
    expect(p.children![0]!.value).toBe("Para {#y}");
  });
});
