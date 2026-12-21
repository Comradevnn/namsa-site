import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { loadChecks } from "../src/lib/state";

describe("loadChecks", () => {
  const dir = mkdtempSync(join(tmpdir(), "namsa-state-"));

  it("reads the repo's checks.json", () => {
    expect(typeof loadChecks()).toBe("object");
  });

  it("a missing file means no checks yet", () => {
    expect(loadChecks(join(dir, "missing.json"))).toEqual({});
  });

  it("validates the state it reads", () => {
    const good = join(dir, "good.json");
    writeFileSync(good, JSON.stringify({ "program:mayo-surf": { url: "https://example.org/", fetcher: "fetch", lastFetchedAt: "2026-12-20T06:00:00Z", consecutiveFailures: 0 } }));
    expect(Object.keys(loadChecks(good))).toEqual(["program:mayo-surf"]);
  });

  it("a malformed file fails the build", () => {
    const bad = join(dir, "bad.json");
    writeFileSync(bad, JSON.stringify({ "mayo-surf": { url: "https://example.org/", fetcher: "fetch", lastFetchedAt: "x", consecutiveFailures: 0 } }));
    expect(() => loadChecks(bad)).toThrow();
  });
});
