// Offline pages for `--fixtures` runs, the rule eval and tests (HANDOFF §15). `fixtures/manifest.json`
// lists each page, the program it stands for and what a person says the right answer is.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { F1_LABELS, PROGRAM_KINDS } from "../src/lib/schemas";
import type { PolicyReader } from "./policy";

export const fixtureSchema = z.strictObject({
  id: z.string().min(1),
  file: z.string().regex(/^[a-z0-9-]+\.(?:html|json)$/),
  /** The address the page stands for. */
  url: z.url(),
  kind: z.enum(PROGRAM_KINDS).default("program"),
  httpStatus: z.number().int().default(200),
  /** The label a person gives the page after reading it. */
  expected: z.enum(F1_LABELS),
  note: z.string().optional(),
});
export type Fixture = z.infer<typeof fixtureSchema>;

export function readFixtures(root = "."): Fixture[] {
  return fixtureSchema.array().parse(JSON.parse(readFileSync(join(root, "fixtures", "manifest.json"), "utf8")));
}
export const fixtureHtml = (f: Fixture, root = "."): string => readFileSync(join(root, "fixtures", f.file), "utf8");

/** A reader that never touches the network: a page without a fixture answers 404. */
export function fixtureReader(root = "."): PolicyReader {
  const byUrl = new Map(readFixtures(root).map((f) => [f.url, f]));
  const frFile = join(root, "fixtures", "federal-register.json");
  return {
    page: (url) => {
      const f = byUrl.get(url);
      const httpStatus = f?.httpStatus ?? 404;
      return Promise.resolve(
        f && httpStatus < 400
          ? { url, finalUrl: url, outcome: "ok", httpStatus, body: fixtureHtml(f, root), fetcher: "fetch" }
          : { url, finalUrl: url, outcome: httpStatus === 403 ? "blocked" : "http_error", httpStatus, fetcher: "fetch" },
      );
    },
    allowed: () => Promise.resolve(true),
    json: () => Promise.resolve({ outcome: "ok", httpStatus: 200, data: existsSync(frFile) ? JSON.parse(readFileSync(frFile, "utf8")) : { results: [] } }),
  };
}
