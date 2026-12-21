// Which policy items may render, and in what order (HANDOFF §6, §8). An unpublished item is dropped
// here, so it never reaches a card, a feed or the hub home.
import { policyCheck, type PolicyCheckView } from "./display-rule";
import type { ChecksFile, PolicyItem, WatchedSource } from "./schemas";

export interface PublishedPolicy {
  item: PolicyItem;
  check: PolicyCheckView;
}

/** The newest date in an item's timeline, or its review date when the timeline is empty. */
export function latestPolicyDate(item: Pick<PolicyItem, "timeline" | "verifiedAt">): string {
  return item.timeline.reduce((newest, row) => (row.date > newest ? row.date : newest), "") || (item.verifiedAt ?? "");
}

/** Published items with their checked state, the most recent development first. */
export function selectPolicies(
  items: PolicyItem[],
  sources: Pick<WatchedSource, "id" | "kind" | "relatesTo">[],
  checks: ChecksFile,
): PublishedPolicy[] {
  const out: PublishedPolicy[] = [];
  for (const item of items) {
    const check = policyCheck(item, sources, checks);
    if (check) out.push({ item, check });
  }
  return out.sort((a, b) => {
    const byDate = latestPolicyDate(b.item).localeCompare(latestPolicyDate(a.item));
    return byDate !== 0 ? byDate : a.item.title.localeCompare(b.item.title, "en");
  });
}

/** Where a published item sits on the immigration landing page. */
export function policyRoute(slug: string): string {
  return `/resources/immigration/#policy-${encodeURIComponent(slug)}`;
}
