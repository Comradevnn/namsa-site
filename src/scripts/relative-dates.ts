// "in 12 days" is written when the site is built, so it ages until the next build. This rewrites each
// hint from the visitor's own calendar day. The exact date always stands beside it, with or without this.
import { localDay, relativeDays } from "../lib/dates";

const today = localDay();
for (const hint of document.querySelectorAll<HTMLElement>("[data-rel]")) {
  const date = hint.dataset.rel!;
  hint.textContent = date < today ? "has passed" : relativeDays(date, today);
  // "Closing next" holds only what can still be done.
  const row = hint.closest<HTMLElement>("[data-closing]");
  if (row) row.hidden = date < today;
}
