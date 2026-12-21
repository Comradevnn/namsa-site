import { describe, expect, it } from "vitest";
import rehypeStripComments from "../src/lib/rehype-strip-comments";

describe("rehypeStripComments", () => {
  it("removes comment nodes at any depth and keeps the rest", () => {
    const tree = {
      type: "root",
      children: [
        { type: "comment", value: " note " },
        { type: "element", children: [{ type: "text" }, { type: "comment" }] },
      ],
    };
    rehypeStripComments()(tree);
    expect(tree.children).toHaveLength(1);
    expect(tree.children[0]!.children).toEqual([{ type: "text" }]);
  });

  it("removes comments inside raw HTML nodes and drops empty ones", () => {
    const tree = {
      type: "root",
      children: [
        { type: "raw", value: "<!-- editor note\nmore -->" },
        { type: "raw", value: "<b>x</b><!-- y -->" },
      ],
    };
    rehypeStripComments()(tree);
    expect(tree.children).toEqual([{ type: "raw", value: "<b>x</b>" }]);
  });
});
