import { describe, expect, it } from "vitest";
import rehypeBaseLinks from "../src/lib/rehype-base-links";

const el = (tagName: string, properties: Record<string, unknown>, children: unknown[] = []) => ({
  type: "element",
  tagName,
  properties,
  children,
});

describe("rehypeBaseLinks", () => {
  it("rewrites a[href] and img[src], nested, and leaves the rest", () => {
    const tree = {
      type: "root",
      children: [
        el("p", {}, [
          el("a", { href: "/resources/x/" }),
          el("a", { href: "https://e.org/" }),
          el("a", { href: "#a" }),
          el("img", { src: "/resources/i.png" }),
          el("div", { href: "/resources/keep/" }, [el("a", { href: "/resources/deep/?q=1#h" })]),
          { type: "text", value: "hi" },
        ]),
      ],
    };
    rehypeBaseLinks({ base: "/namsa-site/" })(tree as Parameters<ReturnType<typeof rehypeBaseLinks>>[0]);
    const p = tree.children[0]!.children as ReturnType<typeof el>[];
    expect(p[0]!.properties.href).toBe("/namsa-site/resources/x/");
    expect(p[1]!.properties.href).toBe("https://e.org/");
    expect(p[2]!.properties.href).toBe("#a");
    expect(p[3]!.properties.src).toBe("/namsa-site/resources/i.png");
    expect(p[4]!.properties.href).toBe("/resources/keep/");
    expect((p[4]!.children as ReturnType<typeof el>[])[0]!.properties.href).toBe(
      "/namsa-site/resources/deep/?q=1#h",
    );
  });
});
