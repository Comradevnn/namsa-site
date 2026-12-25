// The field on the worry index: hides what doesn't match and puts the best match first, all in the browser.
import { closestWorries, findWorries, foundText, signsFor, type SearchableWorry, type Sign } from "../lib/worry-search";

const root = document.getElementById("worry-search");
if (root) {
  const worries = JSON.parse(root.dataset.worries!) as SearchableWorry[];
  const signs = JSON.parse(root.dataset.signs!) as Sign[];
  const signList = document.getElementById("worry-signs")!;
  const field = root.querySelector("input")!;
  const count = document.getElementById("worry-count")!;
  const none = document.getElementById("worry-none")!;
  const parts = document.getElementById("worry-parts")!;
  // As the page was built, which is how they stand again when the field is empty.
  const sections = [...parts.children].map((section) => ({
    section: section as HTMLElement,
    list: section.querySelector("ul")!,
    rows: [...section.querySelectorAll<HTMLElement>("[data-worry]")],
  }));

  const show = () => {
    const exact = findWorries(worries, field.value);
    const closest = exact?.length === 0;
    const found = closest ? closestWorries(worries, field.value) : exact;
    const pointed = signsFor(signs, field.value).map((s) => s.id);
    const place = (row: HTMLElement) => found?.indexOf(row.dataset.worry!) ?? 0;
    const sorted = sections.map((s) => {
      for (const row of s.rows) row.hidden = place(row) < 0;
      const rows = [...s.rows].sort((a, b) => place(a) - place(b));
      s.list.append(...rows);
      const shown = rows.filter((row) => !row.hidden);
      s.section.hidden = shown.length === 0;
      return { section: s.section, best: shown[0] ? place(shown[0]) : Infinity };
    });
    parts.append(...sorted.sort((a, b) => (a.best === b.best ? 0 : a.best - b.best)).map((s) => s.section));
    count.textContent = found && (found.length > 0 || pointed.length === 0) ? foundText(found.length, closest) : "";
    for (const row of signList.querySelectorAll<HTMLElement>("[data-sign]")) row.hidden = !pointed.includes(row.dataset.sign!);
    signList.hidden = pointed.length === 0;
    none.hidden = !closest; // also under the closest ones: they may be the wrong ones
  };

  field.addEventListener("input", show);
  document.getElementById("worry-all")!.addEventListener("click", (e) => {
    e.preventDefault();
    field.value = "";
    show();
    field.focus();
  });
  window.addEventListener("pageshow", show); // Back may bring the typed words along
  root.hidden = false;
}
