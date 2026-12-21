import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { validateContent } from "../scripts/validate-content";

let root = "";
afterEach(() => rmSync(root, { recursive: true, force: true }));

const policy = {
  slug: "good",
  title: "T",
  status: "unclear",
  summary: "s",
  whoItAffects: "w",
  whatToDo: "d",
  timeline: [],
  officialSources: [],
  trackers: [],
  published: false,
  needsVerification: true,
};

function setup(): void {
  root = mkdtempSync(join(tmpdir(), "vc-"));
  for (const d of ["programs", "policy", "updates"]) mkdirSync(join(root, "src", "content", d), { recursive: true });
  mkdirSync(join(root, "data", "state"), { recursive: true });
  writeFileSync(join(root, "src/content/links.json"), "[]");
  writeFileSync(join(root, "src/content/sources.json"), "[]");
  writeFileSync(join(root, "data/state/checks.json"), "{}");
  writeFileSync(join(root, "data/state/runs.json"), "[]");
}

describe("validateContent", () => {
  it("passes on a good tree", () => {
    setup();
    writeFileSync(join(root, "src/content/policy/good.json"), JSON.stringify(policy));
    const r = validateContent(root);
    expect(r.errors).toEqual([]);
    expect(r.counts.policy).toBe(1);
  });
  it("reports schema errors, slug mismatches and bad update names", () => {
    setup();
    writeFileSync(join(root, "src/content/policy/good.json"), JSON.stringify(policy));
    writeFileSync(join(root, "src/content/policy/bad.json"), JSON.stringify({ ...policy, status: "nope" }));
    writeFileSync(join(root, "src/content/policy/other.json"), JSON.stringify(policy));
    const upd = { date: "2026-12-21", entityType: "page", entitySlug: "home", summary: "s", sourceUrl: "https://a.org/" };
    writeFileSync(join(root, "src/content/updates/wrong-name.json"), JSON.stringify(upd));
    writeFileSync(join(root, "src/content/updates/2026-12-21-home.json"), JSON.stringify(upd));
    const { errors } = validateContent(root);
    const text = errors.join("\n");
    expect(text).toContain("policy/bad.json: status");
    expect(text).toContain('policy/other.json: slug "good" does not match');
    expect(text).toContain("updates/wrong-name.json");
    expect(text).not.toContain("2026-12-21-home.json");
  });
  it("reports invalid JSON", () => {
    setup();
    writeFileSync(join(root, "src/content/policy/broken.json"), "{");
    expect(validateContent(root).errors.join()).toContain("invalid JSON");
  });
});
