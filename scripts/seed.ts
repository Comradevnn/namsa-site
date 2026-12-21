/**
 * npm run seed [-- --dry-run]
 * Splits data/seed/*.json into src/content files. Programs import as drafts only.
 * Nothing a volunteer approved is ever overwritten (HANDOFF §12, CLAUDE.md hard rules).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { linkCategorySchema, policySchema, programSchema, sourceSchema } from "../src/lib/schemas";

type Json = Record<string, unknown>;

export interface SeedProgram {
  slug: string;
  name: string;
  org: string;
  pillar: string;
  kind: string;
  officialUrl: string | null;
  findHint?: string | null;
  ccFriendly?: boolean | null;
  expectedF1?: string | null;
  researchNotes?: string | null;
  researchQuote?: string | null;
  tags?: string[];
}

export type ProgramMapping =
  | { outcome: "ok"; program: Json }
  | { outcome: "left_out"; slug: string; reason: string }
  | { outcome: "invalid"; slug: string; errors: string[] };

const SAFE_SLUG = /^[a-z0-9][a-z0-9-]*$/;

/** Map one seed program to a draft. Research text goes to seedMeta only, never to a quote field. */
export function mapProgram(seed: SeedProgram): ProgramMapping {
  if (!seed.officialUrl) return { outcome: "left_out", slug: seed.slug, reason: "no official URL yet (resolved from findHint in M2.2)" };
  if (!SAFE_SLUG.test(seed.slug)) return { outcome: "invalid", slug: seed.slug, errors: ["slug: not a safe file name"] };
  const program: Json = {
    slug: seed.slug,
    name: seed.name,
    org: seed.org,
    pillar: seed.pillar,
    kind: seed.kind,
    officialUrl: seed.officialUrl,
    // The seed has no summary. A plain statement of known facts only; the reviewer writes the real one.
    summary: `${seed.name}, run by ${seed.org}.`.slice(0, 280),
    ...(typeof seed.ccFriendly === "boolean" ? { ccFriendly: seed.ccFriendly } : {}),
    deadlines: [],
    applicationStatus: "unknown",
    // No verbatim eligibility quote with a source URL in the seed, so the label is always "unclear".
    f1: { label: "unclear" },
    status: "draft",
    tags: [...(seed.tags ?? [])],
    seedMeta: {
      expectedF1: seed.expectedF1 ?? null,
      researchNotes: seed.researchNotes ?? null,
      researchQuote: seed.researchQuote ?? null,
      findHint: seed.findHint ?? null,
    },
  };
  const r = programSchema.safeParse(program);
  if (!r.success) return { outcome: "invalid", slug: seed.slug, errors: r.error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`) };
  return { outcome: "ok", program };
}

/** A file is kept (never overwritten) if a volunteer approved anything in it. */
export function isApproved(existing: unknown): boolean {
  if (!existing || typeof existing !== "object") return false;
  const e = existing as Json;
  if ("published" in e) { if (e.published !== false) return true; } // policy items: "status" is the policy state, not a review state
  else if ("status" in e && e.status !== "draft") return true; // programs
  return e.verifiedAt !== undefined || e.approvedEvidenceHash !== undefined;
}

export type PolicyMapping =
  | { outcome: "ok"; item: Json }
  | { outcome: "invalid"; slug: string; errors: string[] };

export function mapPolicy(seed: Json): PolicyMapping {
  const slug = String(seed.slug ?? "");
  const item: Json = {
    slug,
    title: seed.title,
    status: seed.status,
    summary: seed.summary,
    whoItAffects: seed.whoItAffects,
    whatToDo: seed.whatToDo,
    timeline: seed.timeline,
    officialSources: seed.officialSources,
    trackers: seed.trackers,
    published: false,
    needsVerification: seed.needsVerification,
    ...(typeof seed.verificationNotes === "string" ? { verificationNotes: seed.verificationNotes } : {}),
  };
  if (!SAFE_SLUG.test(slug)) return { outcome: "invalid", slug, errors: ["slug: not a safe file name"] };
  const r = policySchema.safeParse(item);
  if (!r.success) return { outcome: "invalid", slug, errors: r.error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`) };
  return { outcome: "ok", item };
}

export function mapLinks(categories: Json[]): { links: Json[]; errors: string[] } {
  const errors: string[] = [];
  const links: Json[] = [];
  for (const c of categories) {
    const mapped = {
      id: c.id,
      title: c.title,
      links: ((c.links as Json[]) ?? []).map((l) => ({
        label: l.label,
        url: l.url,
        org: l.org,
        official: l.official,
        ...(typeof l.note === "string" ? { note: l.note } : {}),
      })),
    };
    const r = linkCategorySchema.safeParse(mapped);
    if (r.success) links.push(mapped);
    else for (const i of r.error.issues) errors.push(`links/${String(c.id)}: ${i.path.join(".")}: ${i.message}`);
  }
  return { links, errors };
}

export function mapSources(sources: Json[]): { sources: Json[]; errors: string[] } {
  const errors: string[] = [];
  const out: Json[] = [];
  for (const s of sources) {
    const mapped: Json = {
      id: s.id,
      kind: s.kind,
      label: s.label,
      url: s.url,
      cadence: s.cadence,
      relatesTo: s.relatesTo,
      ...(s.params ? { params: s.params } : {}),
    };
    const r = sourceSchema.safeParse(mapped);
    if (r.success) out.push(mapped);
    else for (const i of r.error.issues) errors.push(`sources/${String(s.id)}: ${i.path.join(".")}: ${i.message}`);
  }
  return { sources: out, errors };
}

/** URLs the M1.1 link check recorded as "new URL <url>" in docs/editor-notes.md. */
export function replacedLinkUrls(notes: string): string[] {
  const urls: string[] = [];
  for (const line of notes.split("\n")) {
    if (!/·\s*links\s*·/.test(line)) continue;
    const m = /new URL (https?:\/\/\S+?)(?:\s|;|,|$)/.exec(line);
    if (m) urls.push(m[1]!);
  }
  return urls;
}

/** 2-space JSON with a final newline. Key order follows the mapping functions, so output is stable. */
export function serialize(data: unknown): string {
  return `${JSON.stringify(data, null, 2)}\n`;
}

export interface SeedSummary {
  written: string[];
  unchanged: string[];
  kept: string[];
  leftOut: string[];
  invalid: string[];
  warnings: string[];
  counts: { programs: number; policy: number; linkCategories: number; sources: number };
}

function readJson(file: string): unknown {
  return JSON.parse(readFileSync(file, "utf8"));
}

export function runSeed(root: string, dryRun: boolean): SeedSummary {
  const s: SeedSummary = { written: [], unchanged: [], kept: [], leftOut: [], invalid: [], warnings: [], counts: { programs: 0, policy: 0, linkCategories: 0, sources: 0 } };
  const content = join(root, "src", "content");

  const put = (file: string, data: unknown, label: string, guard: boolean): boolean => {
    const text = serialize(data);
    if (existsSync(file)) {
      if (guard) {
        let existing: unknown;
        try {
          existing = readJson(file);
        } catch {
          existing = undefined;
        }
        if (isApproved(existing)) {
          s.kept.push(label);
          return false;
        }
      }
      if (readFileSync(file, "utf8") === text) {
        s.unchanged.push(label);
        return true;
      }
    }
    if (!dryRun) {
      mkdirSync(join(file, ".."), { recursive: true });
      writeFileSync(file, text);
    }
    s.written.push(label);
    return true;
  };

  const programs = (readJson(join(root, "data/seed/programs.seed.json")) as { programs: SeedProgram[] }).programs;
  for (const seed of programs) {
    const m = mapProgram(seed);
    if (m.outcome === "left_out") s.leftOut.push(m.slug);
    else if (m.outcome === "invalid") s.invalid.push(`program ${m.slug}: ${m.errors.join("; ")}`);
    else if (put(join(content, "programs", `${seed.slug}.json`), m.program, `programs/${seed.slug}`, true)) s.counts.programs++;
  }

  const items = (readJson(join(root, "data/seed/policy-items.seed.json")) as { items: Json[] }).items;
  for (const seed of items) {
    const m = mapPolicy(seed);
    if (m.outcome === "invalid") s.invalid.push(`policy ${m.slug}: ${m.errors.join("; ")}`);
    else if (put(join(content, "policy", `${String(m.item.slug)}.json`), m.item, `policy/${String(m.item.slug)}`, true)) s.counts.policy++;
  }

  const cats = (readJson(join(root, "data/seed/links.seed.json")) as { categories: Json[] }).categories;
  const l = mapLinks(cats);
  s.invalid.push(...l.errors);
  if (l.errors.length === 0) {
    put(join(content, "links.json"), l.links, "links.json", false);
    s.counts.linkCategories = l.links.length;
    const notesFile = join(root, "docs", "editor-notes.md");
    if (existsSync(notesFile)) {
      const have = new Set(l.links.flatMap((c) => ((c.links as Json[]) ?? []).map((x) => x.url)));
      for (const u of replacedLinkUrls(readFileSync(notesFile, "utf8"))) {
        if (!have.has(u)) s.warnings.push(`editor-notes records a replaced link URL that is not in links.json: ${u}`);
      }
    }
  }

  const srcs = (readJson(join(root, "data/seed/sources.seed.json")) as { sources: Json[] }).sources;
  const ms = mapSources(srcs);
  s.invalid.push(...ms.errors);
  if (ms.errors.length === 0) {
    put(join(content, "sources.json"), ms.sources, "sources.json", false);
    s.counts.sources = ms.sources.length;
  }
  return s;
}

function main() {
  const dryRun = process.argv.includes("--dry-run");
  const s = runSeed(process.cwd(), dryRun);
  const list = (title: string, xs: string[]) => {
    console.log(`${title}: ${xs.length}`);
    for (const x of xs) console.log(`  - ${x}`);
  };
  console.log(dryRun ? "Seed (dry run, nothing written)" : "Seed");
  console.log(`Programs ${s.counts.programs}, policy items ${s.counts.policy}, link categories ${s.counts.linkCategories}, sources ${s.counts.sources}`);
  list(dryRun ? "Would write" : "Written", s.written);
  console.log(`Unchanged: ${s.unchanged.length}`);
  list("Kept (approved by a volunteer, not touched)", s.kept);
  list("Left out: no official URL yet (resolved from findHint in M2.2)", s.leftOut);
  list("Invalid (nothing written)", s.invalid);
  list("Warnings", s.warnings);
  if (s.invalid.length > 0) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main();
