// The StatusChip wording (HANDOFF §8), kept out of the component so the RSS feed says the same.
import type { PolicyItem } from "./schemas";

export const STATUS_TEXT: Record<PolicyItem["status"], string> = {
  proposed: "Proposed, not in effect",
  final_not_yet_effective: "Final, not yet in effect",
  in_effect: "In effect",
  paused_by_court: "Paused by a court",
  vacated: "Struck down by a court",
  not_being_enforced: "Not being enforced",
  enacted_not_collected: "Law passed, not yet collected",
  withdrawn: "Withdrawn",
  unclear: "Unclear: check sources",
};
