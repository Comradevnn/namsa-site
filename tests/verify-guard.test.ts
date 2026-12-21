import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import verifyGuard, { findVerifyTodos } from "../src/integrations/verify-guard";

let dir = "";
afterEach(() => rmSync(dir, { recursive: true, force: true }));

function fixture(): string {
  dir = mkdtempSync(join(tmpdir(), "guard-"));
  mkdirSync(join(dir, "sub"));
  writeFileSync(join(dir, "clean.md"), "# ok\nnothing here\n");
  writeFileSync(join(dir, "sub", "bad.md"), "a\nclaim TODO(verify: check this) end\n");
  writeFileSync(join(dir, "note.txt"), "TODO(verify: ignored, not markdown)\n");
  return dir;
}

describe("findVerifyTodos", () => {
  it("reports file, line and text for markdown only", () => {
    const hits = findVerifyTodos(fixture());
    expect(hits).toHaveLength(1);
    expect(hits[0].file).toContain("bad.md");
    expect(hits[0].line).toBe(2);
    expect(hits[0].text).toContain("TODO(verify");
  });
  it("returns [] for a missing dir", () => {
    expect(findVerifyTodos(join(tmpdir(), "does-not-exist-xyz"))).toEqual([]);
  });
});

describe("integration", () => {
  it("only acts on build and has the hook", () => {
    const hook = verifyGuard().hooks["astro:config:setup"] as (o: { command: string }) => void;
    expect(() => hook({ command: "dev" })).not.toThrow();
  });
});
