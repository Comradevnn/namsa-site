import { defineCollection } from "astro:content";
import { file, glob } from "astro/loaders";
import { factSchema, linkCategorySchema, pageSchema, policySchema, programSchema, sourceSchema, updateSchema } from "./lib/schemas";

const pages = defineCollection({
  loader: glob({ pattern: "**/*.md", base: "./src/content/pages" }),
  schema: pageSchema,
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

export const collections = { pages, programs, policy, facts, updates, links, sources };
