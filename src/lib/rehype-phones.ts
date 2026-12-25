// US phone numbers in a table ("+1 202 572 9700") become tel: links, so a phone can call them. The copy stays as it is.

interface HastNode {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
}

const PHONE = /(\+1 \d{3} \d{3} \d{4})(?!\d)/;

function walk(node: HastNode, inCell: boolean): void {
  if (!node.children || node.tagName === "a") return;
  node.children = node.children.flatMap((c): HastNode[] => {
    if (c.type !== "text" || !inCell) {
      walk(c, inCell || c.tagName === "td");
      return [c];
    }
    // Splitting on a group keeps the numbers: they are at the odd places.
    return (c.value ?? "").split(PHONE).flatMap((value, i): HastNode[] => {
      const text: HastNode = { type: "text", value };
      if (i % 2 === 1) return [{ type: "element", tagName: "a", properties: { href: `tel:${value.replaceAll(" ", "")}` }, children: [text] }];
      return value === "" ? [] : [text];
    });
  });
}

export default function rehypePhones() {
  return (tree: HastNode): void => walk(tree, false);
}
