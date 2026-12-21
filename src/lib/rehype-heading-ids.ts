// Explicit heading ids: "## Our crawler {#bot}" becomes <h2 id="bot">Our crawler</h2>.
// Only ids made of [a-z0-9-] are accepted; anything else is left as written. The tree walk is by hand.

interface HastNode {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
}

const HEADING = /^h[1-6]$/;
const SUFFIX = /\s+\{#([a-z0-9-]+)\}\s*$/;

function lastText(node: HastNode): HastNode | undefined {
  const kids = node.children ?? [];
  for (let i = kids.length - 1; i >= 0; i--) {
    const k = kids[i]!;
    if (k.type === "text") {
      if ((k.value ?? "").trim() === "" && i > 0) continue;
      return k;
    }
    if (k.type === "element") {
      const inner = lastText(k);
      if (inner) return inner;
    }
  }
  return undefined;
}

function walk(node: HastNode): void {
  if (node.type === "element" && node.tagName && HEADING.test(node.tagName)) {
    const t = lastText(node);
    const m = t ? SUFFIX.exec(t.value ?? "") : null;
    if (t && m) {
      t.value = (t.value ?? "").replace(SUFFIX, "");
      node.properties = { ...(node.properties ?? {}), id: m[1] };
    }
    return;
  }
  for (const c of node.children ?? []) walk(c);
}

export default function rehypeHeadingIds() {
  return (tree: HastNode) => walk(tree);
}
