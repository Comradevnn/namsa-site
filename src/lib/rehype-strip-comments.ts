// Removes HTML comments (editor notes in the Markdown) so they never ship in built pages.
// Handles parsed `comment` nodes and the `raw` HTML nodes Markdown produces for inline/block HTML.

interface HastNode {
  type: string;
  value?: string;
  children?: HastNode[];
}

const COMMENT = /<!--[\s\S]*?-->/g;

function strip(node: HastNode): void {
  if (!node.children) return;
  node.children = node.children.filter((c) => {
    if (c.type === "comment") return false;
    if (c.type === "raw" && typeof c.value === "string") {
      c.value = c.value.replace(COMMENT, "");
      return c.value.trim() !== "";
    }
    return true;
  });
  for (const c of node.children) strip(c);
}

export default function rehypeStripComments() {
  return (tree: HastNode): void => strip(tree);
}
