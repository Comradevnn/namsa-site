import { readdirSync, readFileSync, statSync, existsSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

export interface Row {
  id: string;
  what: string;
  standIn: string;
}
export interface Ref {
  id: string;
  file: string;
  line: number;
}

export function parseTable(md: string): Row[] {
  const rows: Row[] = [];
  for (const line of md.split(/\r?\n/)) {
    const cells = line.split("|").map((c) => c.trim());
    const m = /^`([a-z0-9-]+)`$/.exec(cells[1] ?? "");
    if (m && m[1]) rows.push({ id: m[1], what: cells[2] ?? "", standIn: cells[3] ?? "" });
  }
  return rows;
}

const MARK = /PLACEHOLDER:\s*([a-z][a-z0-9-]*)/g;

export function scanText(text: string, file: string): Ref[] {
  const refs: Ref[] = [];
  text.split(/\r?\n/).forEach((l, i) => {
    for (const m of l.matchAll(MARK)) if (m[1]) refs.push({ id: m[1], file, line: i + 1 });
  });
  return refs;
}

const EXT = /\.(ts|mjs|js|astro|md|mdx|yml|yaml|json)$/;

function walkFiles(path: string, out: string[]): void {
  if (!existsSync(path)) return;
  if (statSync(path).isFile()) {
    out.push(path);
    return;
  }
  for (const e of readdirSync(path, { withFileTypes: true })) {
    if (e.name === "node_modules" || e.name === ".astro") continue;
    const p = join(path, e.name);
    if (e.isDirectory()) walkFiles(p, out);
    else if (EXT.test(e.name)) out.push(p);
  }
}

export function scanRepo(root: string): Ref[] {
  const files: string[] = [];
  for (const d of ["src", "scripts", "pipeline", ".github"]) walkFiles(join(root, d), files);
  for (const f of readdirSync(root)) if (/^astro\.config\./.test(f)) files.push(join(root, f));
  const refs: Ref[] = [];
  for (const f of files) {
    if (f.endsWith("placeholders.ts")) continue;
    refs.push(...scanText(readFileSync(f, "utf8"), relative(root, f).replace(/\\/g, "/")));
  }
  return refs;
}

export function compare(rows: Row[], refs: Ref[]) {
  const rowIds = new Set(rows.map((r) => r.id));
  const refIds = new Set(refs.map((r) => r.id));
  return {
    undocumented: [...refIds].filter((i) => !rowIds.has(i)),
    unreferenced: [...rowIds].filter((i) => !refIds.has(i)),
  };
}

function main(): number {
  const root = process.cwd();
  const rows = parseTable(readFileSync(join(root, "PLACEHOLDERS.md"), "utf8"));
  const refs = scanRepo(root);
  for (const r of rows) {
    console.log(`${r.id}: ${r.what}\n  stand-in: ${r.standIn}`);
    for (const ref of refs.filter((x) => x.id === r.id)) console.log(`  at ${ref.file}:${ref.line}`);
  }
  const { undocumented, unreferenced } = compare(rows, refs);
  for (const i of undocumented) console.error(`Used in code but no row in PLACEHOLDERS.md: ${i}`);
  for (const i of unreferenced) console.error(`Row has no code reference: ${i}`);
  console.log(`\n${rows.length} open placeholders.`);
  return undocumented.length || unreferenced.length ? 1 : 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) process.exit(main());
