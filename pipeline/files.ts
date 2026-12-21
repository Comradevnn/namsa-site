// Reading and writing the repo's own files for the pipeline. Everything read is checked against its
// schema, and file names only ever come from a safe slug or id.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { ZodType } from "zod";
import {
  checksFileSchema,
  policySchema,
  programSchema,
  reviewedSourceSchema,
  runsFileSchema,
  sourceSchema,
  updateSchema,
  type ChecksFile,
  type PolicyItem,
  type Program,
  type ReviewedSource,
  type RunSummary,
  type UpdateEntry,
  type WatchedSource,
} from "../src/lib/schemas";

export const PATHS = {
  programs: "src/content/programs",
  policy: "src/content/policy",
  updates: "src/content/updates",
  guides: "src/content/pages/immigration",
  sources: "src/content/sources.json",
  checks: "data/state/checks.json",
  runs: "data/state/runs.json",
  reviewed: "data/reviewed",
  digests: "digests",
  proposals: "data/proposals",
} as const;

const SAFE_NAME = /^[a-z0-9][a-z0-9._-]*$/;
export function safeName(name: string): string {
  if (!SAFE_NAME.test(name) || name.includes("..")) throw new Error(`Not a safe file name: ${JSON.stringify(name)}`);
  return name;
}

const readJson = (file: string): unknown => JSON.parse(readFileSync(file, "utf8"));
export const toJson = (data: unknown): string => `${JSON.stringify(data, null, 2)}\n`;

function readFolder<T>(root: string, dir: string, schema: ZodType<T>): T[] {
  const folder = join(root, dir);
  if (!existsSync(folder)) return [];
  return readdirSync(folder)
    .filter((f) => f.endsWith(".json") && !f.startsWith("_"))
    .sort()
    .map((f) => schema.parse(readJson(join(folder, f))));
}

export interface Guide {
  slug: string;
  markdown: string;
}
export interface Repo {
  programs: Program[];
  policies: PolicyItem[];
  updates: UpdateEntry[];
  sources: WatchedSource[];
  guides: Guide[];
  checks: ChecksFile;
  runs: RunSummary[];
  /** Keyed like the machine state: `policy:<id>` and `guide:<id>`. */
  reviewed: Record<string, ReviewedSource>;
}

export function readRepo(root = "."): Repo {
  const optional = <T>(file: string, schema: ZodType<T>, fallback: T): T => (existsSync(join(root, file)) ? schema.parse(readJson(join(root, file))) : fallback);
  const reviewedDir = join(root, PATHS.reviewed);
  const guidesDir = join(root, PATHS.guides);
  return {
    programs: readFolder(root, PATHS.programs, programSchema),
    policies: readFolder(root, PATHS.policy, policySchema),
    updates: readFolder(root, PATHS.updates, updateSchema),
    sources: sourceSchema.array().parse(readJson(join(root, PATHS.sources))),
    guides: existsSync(guidesDir)
      ? readdirSync(guidesDir)
          .filter((f) => f.endsWith(".md"))
          .map((f) => ({ slug: f.replace(/\.md$/, ""), markdown: readFileSync(join(guidesDir, f), "utf8") }))
      : [],
    checks: optional(PATHS.checks, checksFileSchema, {}),
    runs: optional(PATHS.runs, runsFileSchema, []),
    reviewed: existsSync(reviewedDir)
      ? Object.fromEntries(
          readdirSync(reviewedDir)
            .filter((f) => f.endsWith(".json"))
            .map((f) => [f.replace(/\.json$/, "").replace("-", ":"), reviewedSourceSchema.parse(readJson(join(reviewedDir, f)))]),
        )
      : {},
  };
}

/** `policy:pa-ds` → `data/reviewed/policy-pa-ds.json`. */
export function reviewedPath(key: string): string {
  return `${PATHS.reviewed}/${safeName(key.replace(":", "-"))}.json`;
}

/** Repo path → new content. */
export type FileChanges = Record<string, string>;

export function writeFiles(root: string, files: FileChanges): void {
  for (const [path, content] of Object.entries(files)) {
    const file = join(root, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, content, "utf8");
  }
}
