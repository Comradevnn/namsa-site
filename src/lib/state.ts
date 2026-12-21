// Reads the bot's machine state (HANDOFF §6) at build time. A missing file means no check has run yet;
// a malformed one fails the build rather than show a checked state it can't back up.
import fs from "node:fs";
import { checksFileSchema, type ChecksFile } from "./schemas";

export function loadChecks(path = "data/state/checks.json"): ChecksFile {
  if (!fs.existsSync(path)) return {};
  return checksFileSchema.parse(JSON.parse(fs.readFileSync(path, "utf8")));
}
