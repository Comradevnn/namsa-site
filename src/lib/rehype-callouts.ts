// Also wraps each table in a keyboard-focusable scroll region, so wide tables scroll instead of crushing on a phone.
// Turns `> [!NOTE]`, `> [!IMPORTANT]` and `> [!CAUTION]` blockquotes into labelled asides (HANDOFF §12).
// Ordinary blockquotes are left alone. The tree walk is by hand; no extra package.

interface HastNode {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
}

const KINDS = {
  note: "Note",
  important: "Important",
  caution: "Caution",
} as const;
type Kind = keyof typeof KINDS;

const MARKER = /^\s*\[!(NOTE|IMPORTANT|CAUTION)\][ \t]*\r?\n?/i;

// One drawn icon per kind, so the kind never rests on colour alone: info circle, exclamation circle, triangle.
const ICONS: Record<Kind, HastNode[]> = {
  note: [
    { type: "element", tagName: "circle", properties: { cx: 12, cy: 12, r: 9 }, children: [] },
    { type: "element", tagName: "path", properties: { d: "M12 11v5M12 8h.01" }, children: [] },
  ],
  important: [
    { type: "element", tagName: "circle", properties: { cx: 12, cy: 12, r: 9 }, children: [] },
    { type: "element", tagName: "path", properties: { d: "M12 7.5v5.5M12 16.5h.01" }, children: [] },
  ],
  caution: [
    { type: "element", tagName: "path", properties: { d: "M12 4l9 16H3z" }, children: [] },
    { type: "element", tagName: "path", properties: { d: "M12 10v4.5M12 17.5h.01" }, children: [] },
  ],
};

const isElement = (n: HastNode, tag?: string) => n.type === "element" && (tag === undefined || n.tagName === tag);
const isBlank = (n: HastNode) => n.type === "text" && (n.value ?? "").trim() === "";

function detect(bq: HastNode): { kind: Kind; paragraph: HastNode } | null {
  const paragraph = (bq.children ?? []).find((c) => !isBlank(c));
  if (!paragraph || !isElement(paragraph, "p")) return null;
  const first = paragraph.children?.[0];
  if (!first || first.type !== "text" || first.value === undefined) return null;
  const m = MARKER.exec(first.value);
  if (!m?.[1]) return null;
  return { kind: m[1].toLowerCase() as Kind, paragraph };
}

function convert(bq: HastNode, kind: Kind, paragraph: HastNode): HastNode {
  const first = paragraph.children![0]!;
  first.value = (first.value ?? "").replace(MARKER, "");
  if (first.value === "") paragraph.children!.shift();
  const rest = (bq.children ?? []).filter((c) => !(c === paragraph && (paragraph.children ?? []).every(isBlank)));
  const title: HastNode = {
    type: "element",
    tagName: "p",
    properties: { className: ["callout-title"] },
    children: [
      {
        type: "element",
        tagName: "svg",
        properties: {
          xmlns: "http://www.w3.org/2000/svg",
          viewBox: "0 0 24 24",
          width: 20,
          height: 20,
          fill: "none",
          stroke: "currentColor",
          strokeWidth: 2,
          strokeLinecap: "round",
          strokeLinejoin: "round",
          ariaHidden: "true",
          focusable: "false",
        },
        children: ICONS[kind].map((n) => ({ ...n, properties: { ...n.properties } })),
      },
      { type: "element", tagName: "span", properties: {}, children: [{ type: "text", value: KINDS[kind] }] },
    ],
  };
  return {
    type: "element",
    tagName: "aside",
    properties: { className: ["callout", `callout-${kind}`], role: "note" },
    children: [title, ...rest],
  };
}

function textOf(node: HastNode): string {
  if (node.type === "text") return node.value ?? "";
  return (node.children ?? []).map(textOf).join("");
}

function walk(node: HastNode, ctx: { heading: string } = { heading: "" }): void {
  const children = node.children;
  if (!children) return;
  for (let i = 0; i < children.length; i++) {
    const child = children[i]!;
    if (child.type === "element" && /^h[1-6]$/.test(child.tagName ?? "")) {
      ctx.heading = textOf(child).replace(/\s+/g, " ").trim();
    }
    if (isElement(child, "blockquote")) {
      const hit = detect(child);
      if (hit) {
        children[i] = convert(child, hit.kind, hit.paragraph);
        walk(children[i]!, ctx);
        continue;
      }
    }
    if (isElement(child, "table")) {
      children[i] = {
        type: "element",
        tagName: "div",
        properties: { className: ["table-scroll"], role: "region", ariaLabel: ctx.heading || "Table", tabIndex: 0 },
        children: [child],
      };
    }
    walk(child, ctx);
  }
}

export default function rehypeCallouts() {
  return (tree: HastNode): void => walk(tree);
}
