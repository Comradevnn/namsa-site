import { prefixBase } from "./paths";

interface HastNode {
  type: string;
  tagName?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
}

export interface RehypeBaseLinksOptions {
  base: string;
}

function walk(node: HastNode, base: string): void {
  if (node.type === "element" && node.properties) {
    const attr = node.tagName === "a" ? "href" : node.tagName === "img" ? "src" : null;
    const value = attr ? node.properties[attr] : undefined;
    if (attr && typeof value === "string") node.properties[attr] = prefixBase(base, value);
  }
  for (const child of node.children ?? []) walk(child, base);
}

export default function rehypeBaseLinks(options: RehypeBaseLinksOptions) {
  return (tree: HastNode): void => walk(tree, options.base);
}
