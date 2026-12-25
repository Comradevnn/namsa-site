import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import type { ZodType } from "zod";
import {
  checksFileSchema,
  factSchema,
  linkCategorySchema,
  policySchema,
  programSchema,
  reviewedSourceSchema,
  runsFileSchema,
  sourceSchema,
  updateSchema,
} from "../src/lib/schemas";

export interface ValidationResult {
  counts: Record<string, number>;
  errors: string[];
}

function readJson(file: string, errors: string[]): unknown {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch (e) {
    errors.push(`${file}: invalid JSON (${(e as Error).message})`);
    return undefined;
  }
}

function check(schema: ZodType, data: unknown, label: string, errors: string[]): boolean {
  const r = schema.safeParse(data);
  if (r.success) return true;
  for (const i of r.error.issues) errors.push(`${label}: ${i.path.join(".") || "(root)"}: ${i.message}`);
  return false;
}

function jsonFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((n) => n.endsWith(".json") && !n.startsWith("_"))
    .sort()
    .map((n) => join(dir, n));
}

export function validateContent(root: string = process.cwd()): ValidationResult {
  const errors: string[] = [];
  const counts: Record<string, number> = {};
  const content = join(root, "src", "content");

  const dirCollections: [string, ZodType, (file: string, data: unknown) => string | null][] = [
    ["programs", programSchema, (f, d) => slugCheck(f, d)],
    ["policy", policySchema, (f, d) => slugCheck(f, d)],
    ["facts", factSchema, (f, d) => slugCheck(f, d)],
    ["updates", updateSchema, (f, d) => updateNameCheck(f, d)],
  ];
  for (const [name, schema, nameCheck] of dirCollections) {
    const files = jsonFiles(join(content, name));
    counts[name] = files.length;
    for (const file of files) {
      const data = readJson(file, errors);
      if (data === undefined) continue;
      const ok = check(schema, data, `${name}/${basename(file)}`, errors);
      if (ok) {
        const msg = nameCheck(file, data);
        if (msg) errors.push(`${name}/${basename(file)}: ${msg}`);
      }
    }
  }

  for (const [name, schema] of [
    ["links", linkCategorySchema],
    ["sources", sourceSchema],
  ] as const) {
    const file = join(content, `${name}.json`);
    if (!existsSync(file)) {
      errors.push(`${name}.json: file is missing`);
      continue;
    }
    const data = readJson(file, errors);
    if (data === undefined) continue;
    if (!Array.isArray(data)) {
      errors.push(`${name}.json: expected an array`);
      continue;
    }
    counts[name] = data.length;
    data.forEach((item, i) => check(schema, item, `${name}.json[${i}]`, errors));
  }

  for (const [name, schema] of [
    ["checks", checksFileSchema],
    ["runs", runsFileSchema],
  ] as const) {
    const file = join(root, "data", "state", `${name}.json`);
    if (!existsSync(file)) {
      errors.push(`data/state/${name}.json: file is missing`);
      continue;
    }
    const data = readJson(file, errors);
    if (data === undefined) continue;
    counts[name] = Array.isArray(data) ? data.length : Object.keys(data as object).length;
    check(schema, data, `data/state/${name}.json`, errors);
  }

  for (const file of jsonFiles(join(root, "data", "reviewed"))) {
    const data = readJson(file, errors);
    if (data === undefined) continue;
    counts.reviewed = (counts.reviewed ?? 0) + 1;
    check(reviewedSourceSchema, data, `data/reviewed/${basename(file)}`, errors);
  }

  return { counts, errors };
}

function slugCheck(file: string, data: unknown): string | null {
  const slug = (data as { slug?: string }).slug;
  const expected = basename(file, ".json");
  return slug === expected ? null : `slug "${slug}" does not match file name "${expected}"`;
}

function updateNameCheck(file: string, data: unknown): string | null {
  const { date } = data as { date: string };
  const m = /^(\d{4}-\d{2}-\d{2})-(.+)\.json$/.exec(basename(file));
  if (!m) return `file name must be <date>-<slug>.json`;
  return m[1] === date ? null : `file name date ${m[1]} does not match date ${date}`;
}

function main(): void {
  const { counts, errors } = validateContent();
  for (const [name, n] of Object.entries(counts)) console.log(`${name}: ${n}`);
  if (errors.length > 0) {
    console.error(`\n${errors.length} problem(s):`);
    for (const e of errors) console.error(`  - ${e}`);
    process.exit(1);
  }
  console.log("Content OK");
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main();
