import { defineConfig } from "astro/config";
import { unified } from "@astrojs/markdown-remark";
import { site } from "./src/config/site";
import rehypeBaseLinks from "./src/lib/rehype-base-links";

const base = site.basePath;

export default defineConfig({
  output: "static",
  site: new URL(site.siteUrl).origin,
  base: base.replace(/\/+$/, "") || "/",
  trailingSlash: "always",
  integrations: [],
  // Content files use canonical /resources/… links; this prefixes the base path at build time (HANDOFF §8).
  markdown: {
    processor: unified({ rehypePlugins: [[rehypeBaseLinks, { base }]] }),
  },
});
