// npm run links: the same link check as .github/workflows/links.yml. It needs lychee, a free program that
// isn't an npm package: https://lychee.cli.rs/guides/getting-started/
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

if (spawnSync("lychee", ["--version"]).status !== 0) {
  console.error("lychee isn't installed. See https://lychee.cli.rs/guides/getting-started/, or run the Links workflow on GitHub.");
  process.exit(1);
}
const env = { ...process.env, SITE_URL: "https://hub.invalid/", BASE_PATH: "/" };
const build = spawnSync("npm run build", { stdio: "inherit", env, shell: true });
if (build.status !== 0) process.exit(build.status ?? 1);
const check = spawnSync("lychee", ["--config", "lychee.toml", "--root-dir", resolve("dist"), "dist/**/*.html", "src/content/**/*.json"], { stdio: "inherit" });
process.exit(check.status ?? 1);
