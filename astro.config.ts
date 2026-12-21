import { defineConfig } from "astro/config";
import { unified } from "@astrojs/markdown-remark";
import { site } from "./src/config/site";
import rehypeBaseLinks from "./src/lib/rehype-base-links";
import rehypeCallouts from "./src/lib/rehype-callouts";
import rehypeStripComments from "./src/lib/rehype-strip-comments";
import rehypeHeadingIds from "./src/lib/rehype-heading-ids";
import sitemap from "@astrojs/sitemap";
import verifyGuard from "./src/integrations/verify-guard";

const base = site.basePath;

export default defineConfig({
  output: "static",
  site: new URL(site.siteUrl).origin,
  base: base.replace(/\/+$/, "") || "/",
  trailingSlash: "always",
  // A production build fails while any inline TODO(verify) remains in the page copy (HANDOFF §12).
  integrations: [verifyGuard(), sitemap({ filter: (page) => !/\/(404|resources\/search)\/?$/.test(page) })],
  // Content files use canonical /resources/… links; this prefixes the base path at build time (HANDOFF §8).
  markdown: {
    processor: unified({
      rehypePlugins: [[rehypeBaseLinks, { base }], rehypeCallouts, rehypeHeadingIds, rehypeStripComments],
    }),
  },
});
