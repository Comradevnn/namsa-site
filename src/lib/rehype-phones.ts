// Phone numbers in a table or a list ("+1 202 572 9700", "800-656-4673", "+603 8000 8000") become tel: links, so a phone can call them.
// So do 911, 988 and 211 when they stand in bold. The copy stays as it is.

interface HastNode {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
}

const PHONE = /(\+1 \d{3} \d{3} \d{4}|\+603 \d{4} \d{4}|(?<![\d-])(?:1-)?\d{3}-\d{3}-\d{4})(?![\d-])/;
const SHORT = /^(911|988|211)([.,]?)$/;

/** The text cut at its phone numbers: splitting on a group keeps the numbers, at the odd places. */
export const splitPhones = (text: string): string[] => text.split(PHONE);
/** Short numbers as they are, the others with the country in front. */
export const telHref = (phone: string): string => {
  const digits = phone.replace(/\D/g, "");
  return digits.length === 3 ? `tel:${digits}` : `tel:+${digits.length === 10 ? "1" : ""}${digits}`;
};

const link = (phone: string): HastNode => ({ type: "element", tagName: "a", properties: { href: telHref(phone) }, children: [{ type: "text", value: phone }] });

function walk(node: HastNode, inside: boolean): void {
  if (!node.children || node.tagName === "a") return;
  const short = node.tagName === "strong" && node.children.length === 1 ? SHORT.exec(node.children[0]!.value ?? "") : null;
  if (short) {
    node.children = [link(short[1]!), ...(short[2] ? [{ type: "text", value: short[2] }] : [])];
    return;
  }
  node.children = node.children.flatMap((c): HastNode[] => {
    if (c.type !== "text" || !inside) {
      walk(c, inside || c.tagName === "td" || c.tagName === "li");
      return [c];
    }
    return splitPhones(c.value ?? "").flatMap((value, i): HastNode[] => {
      if (i % 2 === 1) return [link(value)];
      return value === "" ? [] : [{ type: "text", value }];
    });
  });
}

export default function rehypePhones() {
  return (tree: HastNode): void => walk(tree, false);
}
