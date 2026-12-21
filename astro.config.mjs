import { defineConfig } from "astro/config";

export default defineConfig({
  output: "static",
  // PLACEHOLDER: site-url
  site: process.env.SITE_URL ?? "https://OWNER.github.io",
  // PLACEHOLDER: site-url
  base: process.env.BASE_PATH ?? "/namsa-site",
  trailingSlash: "always",
});
