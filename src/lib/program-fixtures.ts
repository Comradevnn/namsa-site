// Sample programs for design review. Read only by the dev server when NAMSA_FIXTURES=1 (see
// pages/resources/programs/index.astro); a production build never reaches this file. Never real data.
import fs from "node:fs";
import path from "node:path";
import { programSchema, checksFileSchema, type ChecksFile, type Program } from "./schemas";

export function loadFixturePrograms(dir = "tests/fixtures/programs"): Program[] {
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .sort()
    .map((f) => programSchema.parse(JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"))));
}

export function loadFixtureChecks(file = "tests/fixtures/programs-checks.json"): ChecksFile {
  return checksFileSchema.parse(JSON.parse(fs.readFileSync(file, "utf8")));
}
