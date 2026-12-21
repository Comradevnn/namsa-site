// The F-1 badge wording (HANDOFF §6), in one place for the badge, the calendars and the bot's pull requests.
import type { F1_LABELS } from "./schemas";

export type F1Label = (typeof F1_LABELS)[number];

export const F1_TEXT: Record<F1Label, string> = {
  open: "Open to F-1 students",
  restricted: "US citizens / PRs only",
  check_with_program: "Depends: check with program",
  unclear: "Not stated: ask the program",
};
