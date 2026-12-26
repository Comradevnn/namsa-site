// Made-up programs, policy items and updates for design review. Read only by the dev server when
// NAMSA_FIXTURES=1 (see live-data.ts); a production build never reaches this file. Never real data.
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { addDays, daysBetween } from "./dates";
import {
  checksFileSchema,
  policySchema,
  programSchema,
  sourceSchema,
  updateSchema,
  type ChecksFile,
  type PolicyItem,
  type Program,
  type UpdateEntry,
  type WatchedSource,
} from "./schemas";

const ROOT = "tests/fixtures";
const readJson = (file: string): unknown => JSON.parse(fs.readFileSync(file, "utf8"));

function loadFolder<T>(dir: string, schema: z.ZodType<T>): T[] {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .sort()
    .map((f) => schema.parse(readJson(path.join(dir, f))));
}

export function loadFixturePrograms(dir = `${ROOT}/programs`): Program[] {
  return loadFolder(dir, programSchema);
}

/** The day the sample deadlines were written for. */
const FIXTURE_DAY = "2026-12-21";

/**
 * Moves the sample deadlines on with the calendar, so the filled layouts never run dry. Dates only, not quotes. One of them is
 * always a week away: "Closing next" has room for six, and the real dates share it.
 */
export function withCurrentDeadlines(programs: Program[], today: string): Program[] {
  const days = daysBetween(FIXTURE_DAY, today);
  return programs.map((p) => ({
    ...p,
    deadlines: p.deadlines.map((d) => (d.date === null ? d : { ...d, date: addDays(d.date, days) })),
  }));
}

export function loadFixturePolicies(dir = `${ROOT}/policy`): PolicyItem[] {
  return loadFolder(dir, policySchema);
}

export function loadFixtureUpdates(dir = `${ROOT}/updates`): UpdateEntry[] {
  return loadFolder(dir, updateSchema);
}

export function loadFixtureSources(file = `${ROOT}/policy-sources.json`): WatchedSource[] {
  return fs.existsSync(file) ? z.array(sourceSchema).parse(readJson(file)) : [];
}

export function loadFixtureChecks(file = `${ROOT}/programs-checks.json`): ChecksFile {
  return checksFileSchema.parse(readJson(file));
}
