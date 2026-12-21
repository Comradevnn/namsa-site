// The programs directory island: narrows and sorts the server-rendered rows, and opens a program's
// facts in a drawer. The page works without it (every row is in the HTML and every fact is in a
// <details>); the filters stay hidden until this script reveals them. Row data comes from the
// `data-*` attributes the page wrote, and the rules come from lib/program-directory.ts.
import "./relative-dates";
import { localDay } from "../lib/dates";
import {
  DEFAULT_FILTERS,
  countLabel,
  filterItems,
  itemFromData,
  sortItems,
  type DeadlineWindow,
  type DirectoryFilters,
  type DirectoryItem,
  type SortKey,
} from "../lib/program-directory";

interface Row {
  item: DirectoryItem;
  li: HTMLLIElement;
}

const results = document.getElementById("results");

function setupFilters(results: HTMLElement) {
  const wrapper = document.getElementById("program-filters");
  const form = document.getElementById("filter-form") as HTMLFormElement | null;
  const count = document.getElementById("result-count");
  const noMatch = document.getElementById("no-match");
  const groups = document.getElementById("groups");
  const flat = document.getElementById("flat-list");
  if (!wrapper || !form || !count || !noMatch || !groups || !flat) return;

  // The visitor's own day, so "within 30 days" is right however old the build is.
  const today = localDay();
  const rows: Row[] = [...results.querySelectorAll<HTMLElement>("article.program-row")].flatMap((article) => {
    const li = article.closest("li");
    return li ? [{ item: itemFromData(article.dataset), li }] : [];
  });
  const groupLists = new Map<string, HTMLElement>(
    [...groups.querySelectorAll<HTMLElement>("[data-group-list]")].map((ol) => [ol.dataset.groupList ?? "", ol]),
  );

  function readFilters(): DirectoryFilters {
    const data = new FormData(form!);
    const all = (name: string) => data.getAll(name).map(String);
    const win = Number(data.get("window"));
    return {
      ...DEFAULT_FILTERS,
      q: String(data.get("q") ?? ""),
      f1Only: data.has("f1only"),
      pillars: all("pillar"),
      f1Labels: all("f1"),
      ccFriendly: data.has("cc"),
      paid: data.has("paid"),
      window: (win === 30 || win === 60 || win === 90 ? win : 0) as DeadlineWindow,
      status: String(data.get("status") ?? ""),
      sort: (data.get("sort") === "name" ? "name" : "deadline") as SortKey,
    };
  }

  function apply() {
    const f = readFilters();
    const shown = new Set(filterItems(rows.map((r) => r.item), f, today).map((i) => i.slug));
    const byName = f.sort === "name";

    if (byName) {
      const order = sortItems(rows.map((r) => r.item), "name");
      for (const item of order) {
        const row = rows.find((r) => r.item.slug === item.slug);
        if (row) flat!.append(row.li);
      }
    } else {
      const inOrder = [...rows].sort((a, b) => (a.li.dataset.order ?? "").localeCompare(b.li.dataset.order ?? ""));
      for (const row of inOrder) groupLists.get(row.li.dataset.group ?? "")?.append(row.li);
    }
    groups!.hidden = byName;
    flat!.hidden = !byName;

    for (const row of rows) row.li.hidden = !shown.has(row.item.slug);
    for (const section of groups!.querySelectorAll<HTMLElement>("section.group")) {
      section.hidden = ![...section.querySelectorAll("li")].some((li) => !li.hidden);
    }
    count!.textContent = countLabel(shown.size);
    noMatch!.hidden = shown.size > 0;
  }

  function reset() {
    form!.reset();
    apply();
    form!.querySelector<HTMLElement>("#f-q")?.focus();
  }

  form.addEventListener("input", apply);
  form.addEventListener("change", apply);
  form.addEventListener("submit", (e) => e.preventDefault());
  document.getElementById("filter-reset")?.addEventListener("click", reset);
  document.getElementById("no-match-reset")?.addEventListener("click", reset);

  // Beside the results from 1024px up (always open); a closed "Filters" disclosure above them below.
  const disclosure = wrapper.querySelector("details");
  const wide = window.matchMedia("(min-width: 1024px)");
  const place = () => {
    if (disclosure) disclosure.open = wide.matches;
  };
  place();
  wide.addEventListener("change", place);
  wrapper.hidden = false;
  apply();
}

function setupDrawer(results: HTMLElement) {
  const dialog = document.getElementById("program-drawer") as HTMLDialogElement | null;
  const title = document.getElementById("drawer-title");
  const body = document.getElementById("drawer-body");
  if (!dialog || !title || !body || typeof dialog.showModal !== "function") return;
  let opener: HTMLElement | null = null;

  function open(slug: string, from: HTMLElement | null): boolean {
    const article = document.getElementById(`p-${slug}`);
    const facts = article?.querySelector(".program-facts");
    const name = article?.querySelector(".name-link");
    if (!article || !facts || !name) return false;
    title!.textContent = name.textContent;
    body!.replaceChildren(facts.cloneNode(true));
    opener = from ?? (name as HTMLElement);
    if (!dialog!.open) dialog!.showModal();
    dialog!.scrollTop = 0;
    return true;
  }

  results.addEventListener("click", (e) => {
    const link = (e.target as Element).closest<HTMLAnchorElement>("a.name-link");
    if (!link || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const slug = link.closest("article")?.dataset.slug;
    if (!slug || !open(slug, link)) return;
    e.preventDefault();
    history.pushState({ drawer: true }, "", `?p=${encodeURIComponent(slug)}`);
  });

  dialog.addEventListener("click", (e) => {
    if (e.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close();
  });
  document.getElementById("drawer-close")?.addEventListener("click", () => dialog.close());

  // Closing by button, backdrop or Esc all end here: put the URL and the focus back.
  dialog.addEventListener("close", () => {
    const state = history.state as { drawer?: boolean } | null;
    if (state?.drawer) history.back();
    else if (new URL(location.href).searchParams.has("p")) {
      history.replaceState(null, "", location.pathname + location.hash);
    }
    opener?.focus();
    opener = null;
  });

  function sync() {
    const slug = new URL(location.href).searchParams.get("p");
    if (slug) open(slug, null);
    else if (dialog!.open) dialog!.close();
  }
  window.addEventListener("popstate", sync);
  // An unknown ?p= slug opens nothing and the list stays as it is.
  sync();
}

if (results) {
  setupFilters(results);
  setupDrawer(results);
}
