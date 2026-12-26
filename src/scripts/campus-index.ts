// The way in to the campuses: brings an old address to the page it means now, and hides what doesn't match the words typed.
// Without scripts the whole list stands there, and an old address stops at the campus's row.
import { findCampuses, movedTo } from "../lib/campuses";

function follow() {
  const moved = movedTo(location.hash);
  if (moved) location.replace(new URL(moved, location.origin + location.pathname));
}
follow();
window.addEventListener("hashchange", follow);

const find = document.getElementById("campus-find");
if (find) {
  const field = find.querySelector("input")!;
  const count = document.getElementById("campus-count")!;
  const rows = [...document.querySelectorAll<HTMLElement>("[data-campus]")];
  const show = () => {
    const found = findCampuses(field.value);
    for (const row of rows) row.hidden = found !== undefined && !found.some((id) => id === row.dataset.campus);
    if (!found) count.textContent = "";
    else if (found.length === 0) count.textContent = "We haven't read that one yet.";
    else count.textContent = found.length === 1 ? "1 university" : `${found.length} universities`;
  };
  field.addEventListener("input", show);
  window.addEventListener("pageshow", show); // Back may bring the typed words along
  find.hidden = false;
}
