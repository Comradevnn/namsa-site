import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { draftProgram, newProgram } from "../scripts/new-program";
import { PILLARS, programSchema } from "../src/lib/schemas";

const input = { slug: "example-summer", url: "https://example.org/summer", pillar: "summer" };
let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "new-program-"));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe("new:program", () => {
  it("writes a draft that passes the schema", () => {
    const file = newProgram({ ...input, name: "Example Summer", org: "Example University" }, root);
    expect(file).toBe(join(root, "src", "content", "programs", "example-summer.json"));
    const program = programSchema.parse(JSON.parse(readFileSync(file, "utf8")));
    expect(program).toMatchObject({ slug: "example-summer", name: "Example Summer", kind: "program", status: "draft", f1: { label: "unclear" } });
  });

  it("uses the slug and host name until a volunteer edits them", () => {
    expect(draftProgram(input)).toMatchObject({ name: "example-summer", org: "example.org" });
  });

  it("never replaces an existing file", () => {
    const file = newProgram(input, root);
    const before = readFileSync(file, "utf8");
    expect(() => newProgram({ ...input, name: "Other" }, root)).toThrow(/already exists/);
    expect(readFileSync(file, "utf8")).toBe(before);
  });

  it.each(["", "../escape", "a/b", "a\\b", "Upper", "_template", "a..b", "-a"])("refuses the unsafe slug %j", (slug) => {
    expect(() => newProgram({ ...input, slug }, root)).toThrow(/--slug/);
    expect(existsSync(join(root, "src"))).toBe(false);
  });

  it("refuses a bad pillar and lists the choices", () => {
    expect(() => draftProgram({ ...input, pillar: "winter" })).toThrow(PILLARS.join(", "));
  });

  it.each(["", "example.org", "javascript:alert(1)", "file:///etc/passwd", "ftp://example.org"])("refuses the address %j", (url) => {
    expect(() => draftProgram({ ...input, url })).toThrow(/--url/);
  });

  it("refuses an unknown kind", () => {
    expect(() => draftProgram({ ...input, kind: "club" })).toThrow(/--kind/);
  });

  it("keeps the template a valid draft", () => {
    const template = programSchema.parse(JSON.parse(readFileSync("src/content/programs/_template.json", "utf8")));
    expect(template).toMatchObject({ status: "draft", f1: { label: "unclear" } });
    expect(new URL(template.officialUrl).hostname).toBe("example.org");
  });
});
