// "in 12 days" is written when the site is built, so it ages until the next build. This rewrites each
// hint from the visitor's own calendar day. The exact date always stands beside it, with or without this.
import { localDay, relativeDays } from "../lib/dates";

for (const hint of document.querySelectorAll<HTMLElement>("[data-rel]")) {
  hint.textContent = relativeDays(hint.dataset.rel!, localDay());
}
