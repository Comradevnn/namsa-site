// Tables that don't fit a phone stack there: each row becomes a small block (the CSS is in src/styles/prose.css). With
// three or more columns the column names stand beside the values; with two, a long text just runs under its row's name.
// This adds what that needs: a class, each cell's column name, and the table roles, because browsers drop a table's
// meaning for screen readers once its rows are no longer laid out as one.

interface HastNode {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
}

/** A two-column table with a cell longer than this stacks as well. */
const LONG_CELL = 90;

const ROLES: Record<string, string> = {
  table: "table",
  thead: "rowgroup",
  tbody: "rowgroup",
  tr: "row",
  th: "columnheader",
  td: "cell",
};

const textOf = (n: HastNode): string => (n.type === "text" ? (n.value ?? "") : (n.children ?? []).map(textOf).join(""));

function collect(node: HastNode, tag: string, out: HastNode[] = []): HastNode[] {
  for (const c of node.children ?? []) {
    if (c.tagName === tag) out.push(c);
    else collect(c, tag, out);
  }
  return out;
}

function addRoles(node: HastNode): void {
  const role = ROLES[node.tagName ?? ""];
  if (role) node.properties = { ...node.properties, role };
  for (const c of node.children ?? []) addRoles(c);
}

function label(table: HastNode): void {
  const heads = collect(table, "th").map((th) => textOf(th).replace(/\s+/g, " ").trim());
  const named = heads.length >= 3;
  const long = collect(table, "td").some((td) => textOf(td).length > LONG_CELL);
  if (!named && !(heads.length === 2 && long)) return;
  table.properties = { ...table.properties, className: ["stacks"] };
  addRoles(table);
  if (!named) return;
  for (const row of collect(table, "tr")) {
    collect(row, "td").forEach((td, i) => {
      if (i > 0 && heads[i]) td.properties = { ...td.properties, dataLabel: heads[i] };
    });
  }
}

function walk(node: HastNode): void {
  for (const c of node.children ?? []) {
    if (c.tagName === "table") label(c);
    else walk(c);
  }
}

export default function rehypeTables() {
  return (tree: HastNode): void => walk(tree);
}
