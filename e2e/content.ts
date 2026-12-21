// What the repo's content has approved, so the tests of the built site stay true as volunteers publish.
import fs from "node:fs";

const read = <T>(dir: string): T[] =>
  fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".json") && !f.startsWith("_"))
    .map((f) => JSON.parse(fs.readFileSync(`${dir}/${f}`, "utf8")) as T);

export const publishedPrograms = read<{ status: string; pillar: string; deadlines: { date: string | null }[] }>("src/content/programs").filter(
  (p) => p.status === "published",
);
export const policies = read<{ title: string; published: boolean }>("src/content/policy");
export const publishedPolicies = policies.filter((p) => p.published);
export const updates = read("src/content/updates");
