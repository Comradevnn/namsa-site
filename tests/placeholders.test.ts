import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { compare, parseTable, scanRepo, scanText } from "../scripts/placeholders";

describe("placeholders", () => {
  it("parses the table and scans text", () => {
    expect(parseTable("| `a-b` | what | now |\n|---|---|---|\n| id | x | y |")).toEqual([
      { id: "a-b", what: "what", standIn: "now" },
    ]);
    expect(scanText("x // PLACEHOLDER: a-b\n<!-- PLACEHOLDER: c -->", "f")).toEqual([
      { id: "a-b", file: "f", line: 1 },
      { id: "c", file: "f", line: 2 },
    ]);
  });
  it("repo code and PLACEHOLDERS.md are in sync", () => {
    const rows = parseTable(readFileSync("PLACEHOLDERS.md", "utf8"));
    expect(rows.length).toBeGreaterThan(0);
    expect(compare(rows, scanRepo(process.cwd()))).toEqual({ undocumented: [], unreferenced: [] });
  }, 30_000); // It opens every source file: under a second alone, but it once waited over five for a disk busy with a build.
});
