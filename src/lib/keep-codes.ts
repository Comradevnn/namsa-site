// Keeps phone numbers ("+1 202 572 9700", "+603 8000 8000") and short codes with a hyphen on one line: "F-1", "H-1B", "I-983", "DS-2019" and "E-Verify" read badly when a line
// breaks after the hyphen. The text itself is unchanged (no special hyphen), so search and copying still work.

const CODES = /\b(?:[A-Z]{1,3}-\d+[A-Z]?|E-Verify)\b|\+1 \d{3} \d{3} \d{4}\b|\+603 \d{4} \d{4}\b/g;

export interface TextPart {
  text: string;
  keep: boolean;
}

/** "On an F-1 visa" -> ["On an ", keep "F-1", " visa"]. The parts always join back to the same text. */
export function splitCodes(text: string): TextPart[] {
  const parts: TextPart[] = [];
  let at = 0;
  for (const m of text.matchAll(CODES)) {
    if (m.index > at) parts.push({ text: text.slice(at, m.index), keep: false });
    parts.push({ text: m[0], keep: true });
    at = m.index + m[0].length;
  }
  if (at < text.length) parts.push({ text: text.slice(at), keep: false });
  return parts;
}

interface HastNode {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
}

const SKIP = new Set(["code", "pre", "svg", "script", "style"]);

function walk(node: HastNode): void {
  if (!node.children || SKIP.has(node.tagName ?? "")) return;
  node.children = node.children.flatMap((c): HastNode[] => {
    if (c.type !== "text" || !c.value) {
      walk(c);
      return [c];
    }
    const parts = splitCodes(c.value);
    if (!parts.some((p) => p.keep)) return [c];
    return parts.map((p) =>
      p.keep
        ? { type: "element", tagName: "span", properties: { className: ["keep"] }, children: [{ type: "text", value: p.text }] }
        : { type: "text", value: p.text },
    );
  });
}

export default function rehypeKeepCodes() {
  return (tree: HastNode): void => walk(tree);
}
