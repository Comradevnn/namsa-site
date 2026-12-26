import { defineCollection } from "astro:content";
import { file, glob } from "astro/loaders";
import { campusNotesSchema, factSchema, linkCategorySchema, pageSchema, policySchema, programSchema, sourceSchema, updateSchema } from "./lib/schemas";

const pages = defineCollection({
  loader: glob({ pattern: ["**/*.md", "!campus/**"], base: "./src/content/pages" }),
  schema: pageSchema,
});
/** Our own sentences about one campus, for its page. Most of a campus is facts, so there is nothing to say on top, and no file is fine. */
const campusNotes = defineCollection({
  loader: glob({ pattern: "*.md", base: "./src/content/pages/campus" }),
  schema: campusNotesSchema,
});
const programs = defineCollection({
  loader: glob({ pattern: ["*.json", "!_*"], base: "./src/content/programs" }),
  schema: programSchema,
});
const policy = defineCollection({
  loader: glob({ pattern: "*.json", base: "./src/content/policy" }),
  schema: policySchema,
});
const facts = defineCollection({
  loader: glob({ pattern: "*.json", base: "./src/content/facts" }),
  schema: factSchema,
});
const updates = defineCollection({
  loader: glob({ pattern: "*.json", base: "./src/content/updates" }),
  schema: updateSchema,
});
const links = defineCollection({
  loader: file("./src/content/links.json"),
  schema: linkCategorySchema,
});
const sources = defineCollection({
  loader: file("./src/content/sources.json"),
  schema: sourceSchema,
});

export const collections = { pages, campusNotes, programs, policy, facts, updates, links, sources };
