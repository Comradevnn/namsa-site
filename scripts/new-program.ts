// npm run new:program -- --slug <slug> --url <url> --pillar <pillar> [--name "..."] [--org "..."] [--kind program]
// Writes a draft program file for a volunteer to fill in. It never fetches anything.
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { PILLARS, PROGRAM_KINDS, programSchema, type Program } from "../src/lib/schemas";

export interface NewProgram {
  slug?: string | undefined;
  url?: string | undefined;
  pillar?: string | undefined;
  name?: string | undefined;
  org?: string | undefined;
  kind?: string | undefined;
}

const SAFE_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const isOneOf = <T extends string>(list: readonly T[], value: string): value is T => (list as readonly string[]).includes(value);

/** A draft that passes `programSchema`. Name and organisation are stand-ins until a volunteer edits them. */
export function draftProgram(input: NewProgram): Program {
  const { slug = "", url = "", pillar = "", kind = "program" } = input;
  if (!SAFE_SLUG.test(slug)) throw new Error(`--slug must be lower-case letters, numbers and single hyphens, like "example-summer". Got ${JSON.stringify(slug)}.`);
  if (!isOneOf(PILLARS, pillar)) throw new Error(`--pillar must be one of: ${PILLARS.join(", ")}. Got ${JSON.stringify(pillar)}.`);
  if (!isOneOf(PROGRAM_KINDS, kind)) throw new Error(`--kind must be one of: ${PROGRAM_KINDS.join(", ")}. Got ${JSON.stringify(kind)}.`);
  const address = URL.canParse(url) ? new URL(url) : undefined;
  if (address?.protocol !== "http:" && address?.protocol !== "https:") throw new Error(`--url must be a full http or https address. Got ${JSON.stringify(url)}.`);

  const name = input.name?.trim() || slug;
  const org = input.org?.trim() || address.hostname;
  return programSchema.parse({
    slug,
    name,
    org,
    pillar,
    kind,
    officialUrl: address.href,
    summary: `${name}, run by ${org}.`,
    deadlines: [],
    applicationStatus: "unknown",
    f1: { label: "unclear" },
    status: "draft",
    tags: [],
  });
}

/** Writes `src/content/programs/<slug>.json` under `root` and returns its path. Never replaces a file. */
export function newProgram(input: NewProgram, root = "."): string {
  const program = draftProgram(input);
  const folder = join(root, "src", "content", "programs");
  const file = join(folder, `${program.slug}.json`);
  mkdirSync(folder, { recursive: true });
  try {
    writeFileSync(file, `${JSON.stringify(program, null, 2)}\n`, { encoding: "utf8", flag: "wx" });
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "EEXIST") throw new Error(`${file} already exists. Edit that file, or choose another slug.`, { cause: e });
    throw e;
  }
  return file;
}

function main(): number {
  try {
    const { values } = parseArgs({
      options: {
        slug: { type: "string" },
        url: { type: "string" },
        pillar: { type: "string" },
        name: { type: "string" },
        org: { type: "string" },
        kind: { type: "string" },
      },
    });
    const file = newProgram(values);
    console.log(`Wrote ${file}. It is a draft: check the name, organisation and summary against the official page.`);
    return 0;
  } catch (e) {
    console.error(e instanceof Error ? e.message : e);
    return 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) process.exit(main());
