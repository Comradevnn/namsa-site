// Starts the dev server with the sample programs for design review (never real data, never in a build).
// `--force` renders the Markdown afresh: Astro keeps old output when only one of our Markdown plugins changed.
// Extra arguments pass through to `astro dev`, e.g. `npm run dev:fixtures -- --port 4333`.
import { spawn } from "node:child_process";

const child = spawn(process.execPath, ["node_modules/astro/bin/astro.mjs", "dev", "--force", ...process.argv.slice(2)], {
  stdio: "inherit",
  env: { ...process.env, NAMSA_FIXTURES: "1" },
});
child.on("exit", (code) => process.exit(code ?? 0));
