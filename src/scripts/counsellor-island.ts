// The counsellor's page: reads the answers, sorts the facts by the rules in lib/counsellor.ts and puts the page's own
// rendered facts in place. The answers live only in the address after "#", which a browser never sends. Nothing is
// stored, and no HTML is built from a visitor's words. One file is fetched, the campuses' cards: by everybody, once, before
// any answer, so the request is the same whoever asks and whatever they pick.
import { type Campus, CAMPUSES, fitsStage } from "../lib/campuses";
import { buildList, officeFor, questionsFor, type Answers } from "../lib/counsellor";
import { answersInWords, askedOnly, countText, QUESTIONS, readAnswers, writeAnswers, type ListFact } from "../lib/counsellor-page";
import { formatDate, localDay, relativeDays } from "../lib/dates";
import { comingDates, factRead, factWhen } from "../lib/facts";
import { buildListCalendar } from "../lib/list-calendar";
import { openForPrint } from "./print-open";

const NOT_SHOWN = 5;
const SPONSOR_NAMES: Partial<Record<NonNullable<Answers["sponsor"]>, string>> = { jpa: "JPA", mara: "MARA", other: "Your sponsor" };

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const linesOf = (id: string) => document.querySelector<HTMLUListElement>(`#${id} > .lines`)!;

function start(root: HTMLElement) {
  const facts = JSON.parse(el("list-facts").textContent!) as ListFact[];
  const form = el<HTMLFormElement>("questions");
  const narrow = el<HTMLDetailsElement>("narrow");
  const rendered = el<HTMLTemplateElement>("all-facts").content;
  const askSponsor = [...document.querySelectorAll<HTMLElement>("[data-ask]")];
  /** The way in to the campuses, on screen and on paper: a campus's own page is right behind it. */
  const campusLink = el<HTMLAnchorElement>("campus-link");
  const wayIn = { href: campusLink.href, address: campusLink.dataset.address! };
  const notLine = el<HTMLTemplateElement>("not-line").content.querySelector("li")!;

  /** The campuses' cards, once their file is here. */
  let campusCards: Document | undefined;
  let campusLost = false;
  /** A fact's card as the site rendered it, or null while a campus's isn't here. */
  const cardOf = (slug: string) => rendered.getElementById(`f-${slug}`) ?? campusCards?.getElementById(`f-${slug}`) ?? null;
  const hasCard = (fact: ListFact) => cardOf(fact.slug) !== null;

  /** The visitor's own day, and never one before the page was built (a clock can be wrong). */
  const dayNow = () => (localDay() > root.dataset.today! ? localDay() : root.dataset.today!);
  let today = dayNow();
  let answers: Answers = {};
  /** What "Add the dates to my calendar" adds. */
  let dated: ListFact[] = [];

  // One node per fact, kept while the page is open, so quotes a student opened stay open.
  let nodes = new Map<string, { li: HTMLElement; when: HTMLElement }>();
  function nodeOf(fact: ListFact) {
    let node = nodes.get(fact.slug);
    if (!node) {
      const li = document.importNode(cardOf(fact.slug)!, true);
      const when = li.querySelector<HTMLElement>(".when")!;
      setDates(li, when, fact);
      node = { li, when };
      nodes.set(fact.slug, node);
    }
    return node;
  }

  /** The page was built on another day: bring the row's dates to today. */
  function setDates(li: HTMLElement, when: HTMLElement, fact: ListFact) {
    const read = factRead(fact, today);
    const readLine = li.querySelector<HTMLElement>(".read")!;
    if (read.stale && !readLine.classList.contains("stale")) {
      readLine.classList.add("stale");
      readLine.textContent = read.text;
    }
    const time = when.querySelector("time");
    if (!time) return; // it had no date to come when the page was built, so it has none now
    const label = when.querySelector<HTMLElement>(".label")!;
    const now = factWhen(fact, today);
    const thenTime = li.querySelector<HTMLTimeElement>(".later");
    const thenLine = thenTime?.closest("p");
    if (now.kind === "date") {
      when.querySelector(".rel")!.textContent = relativeDays(now.date, today);
      if (time.dateTime === now.date) return;
      time.dateTime = now.date;
      time.textContent = formatDate(now.date);
      label.textContent = now.label;
      const later = comingDates(fact, today).slice(1);
      if (later.length === 0) thenLine?.remove();
      else if (thenLine && thenTime) {
        const parts = later.flatMap((d, i) => {
          const t = thenTime.cloneNode() as HTMLTimeElement;
          t.dateTime = d.date;
          t.textContent = formatDate(d.date);
          return [i > 0 ? " · " : " ", t, ` ${d.label}`];
        });
        thenLine.replaceChildren(thenLine.querySelector(".k")!, ...parts);
      }
      return;
    }
    // Its last date is over: say so where the page would.
    label.className = "no-date";
    label.textContent = now.kind === "rolling" ? "Any time" : "No date yet";
    when.replaceChildren(label);
    li.querySelector(".after")?.remove();
    li.querySelector(".first")?.remove(); // it was for that date
    thenLine?.remove();
    const note = li.querySelector(".who")!.cloneNode() as HTMLElement;
    note.className = "";
    note.textContent = now.text;
    li.querySelector(".origin")!.before(note);
  }

  /** Fills one ruled list; the date column goes when no line in it has a date, as in FactList. */
  function fill(list: HTMLElement, items: ListFact[]) {
    const dated = items.some((f) => factWhen(f, today).kind !== "none");
    list.replaceChildren(
      ...items.filter(hasCard).map((fact) => {
        const { li, when } = nodeOf(fact);
        li.classList.toggle("dated", dated);
        if (dated) li.prepend(when);
        else when.remove();
        return li;
      }),
    );
  }

  function notFor(fact: ListFact): HTMLElement {
    const row = document.importNode(cardOf(fact.slug)!, true);
    const link = row.querySelector<HTMLAnchorElement>("h3 a")!;
    const line = notLine.cloneNode(true) as HTMLElement;
    const a = line.querySelector("a")!;
    a.href = link.href;
    a.append(...link.cloneNode(true).childNodes);
    line.querySelector("span")!.append(...row.querySelector(".who")!.cloneNode(true).childNodes);
    return line;
  }

  const campusSelect = form.elements.namedItem("campus") as HTMLSelectElement;
  const campusOptions = [...campusSelect.options];
  /** Offers only the campuses that fit where the student is now: the universities, or the community colleges. */
  function showCampuses() {
    const fit = campusOptions.filter(({ value }) => value === "" || fitsStage(value as Campus, answers.stage));
    if (fit.length !== campusSelect.options.length || fit.some((o, i) => o !== campusSelect.options[i])) campusSelect.replaceChildren(...fit);
  }

  function showQuestions() {
    const asked = questionsFor(facts, answers);
    showCampuses();
    for (const { key } of QUESTIONS) {
      if (key !== "after") form.querySelector<HTMLElement>(`[data-question="${key}"]`)!.hidden = !asked.includes(key);
      const field = form.elements.namedItem(key);
      if (field instanceof RadioNodeList) for (const radio of field as unknown as Iterable<HTMLInputElement>) radio.checked = radio.value === (answers[key] ?? "");
      else (field as HTMLSelectElement).value = answers[key] ?? "";
    }
    narrow.hidden = asked.length === 0;
    el("narrow-count").textContent = `: ${asked.filter((key) => answers[key]).length} of ${asked.length} answered`;
  }

  function show() {
    if (today !== dayNow()) {
      today = dayNow();
      nodes = new Map();
    }
    const list = buildList(facts, answers, today);
    const { first, coming, atCampus, notForYou } = list;
    const started = answers.after !== undefined;
    dated = [...coming, ...atCampus.filter((f) => comingDates(f, today).length > 0)];
    showQuestions();

    el("start").hidden = started;
    el("list-count").textContent = started ? countText(list) : "";
    el("print-answers").textContent = answersInWords(answers);
    el("actions").hidden = !started;
    el("do-print").hidden = first.length + coming.length + atCampus.length + list.anyTime.length + notForYou.length === 0;
    el("do-calendar").hidden = dated.length === 0;

    const askOffice = el("ask-office");
    askOffice.hidden = !list.askOffice;
    for (const note of askSponsor) note.hidden = note.dataset.ask !== list.askSponsor;
    fill(linesOf("s-first"), first);
    linesOf("s-first").append(...askSponsor, askOffice);
    el("s-first").hidden = first.length === 0 && !list.askSponsor && !list.askOffice;

    el("s-here").hidden = list.workHere === undefined;
    for (const line of document.querySelectorAll<HTMLElement>("[data-here]")) line.hidden = !line.dataset.here!.includes(list.workHere ?? "-");

    const papers = answers.after === "papers";
    const urgent = document.getElementById("urgent");
    if (urgent) urgent.hidden = !papers;
    el("nothing").hidden = !list.nothing;
    for (const more of document.querySelectorAll<HTMLElement>("[data-more]")) more.hidden = more.dataset.more !== answers.after;

    fill(linesOf("s-coming"), coming);
    el("s-coming").hidden = coming.length === 0;
    fill(linesOf("s-campus"), atCampus);
    const waiting = atCampus.some((f) => !hasCard(f));
    el("campus-wait").hidden = !waiting || campusLost;
    el("campus-lost").hidden = !waiting || !campusLost;
    const { campus } = answers;
    el("s-campus").hidden = campus === undefined;
    if (campus) {
      for (const name of document.querySelectorAll("[data-campus-name]")) name.textContent = CAMPUSES[campus].name;
      campusLink.href = `${wayIn.href}${campus}/`;
      campusLink.dataset.address = `${wayIn.address}${campus}/`;
    }
    fill(linesOf("s-any"), list.anyTime);
    el("s-any").hidden = list.anyTime.length === 0;
    // Someone after their passport needs the offices before next spring's tax forms.
    const order = papers ? ["s-campus", "s-any", "s-coming"] : ["s-coming", "s-campus", "s-any"];
    el("nothing").after(...order.map((id) => el(id)));

    const barred = notForYou.filter(hasCard);
    const rest = barred.slice(NOT_SHOWN);
    linesOf("s-not").replaceChildren(...barred.slice(0, NOT_SHOWN).map(notFor));
    linesOf("not-more").replaceChildren(...rest.map(notFor));
    document.querySelector("#not-more > summary")!.textContent = `${rest.length} more that ${rest.length === 1 ? "isn't" : "aren't"} for you`;
    el("not-more").hidden = rest.length === 0;
    el("s-not").hidden = barred.length === 0;

    const sponsor = answers.sponsor && SPONSOR_NAMES[answers.sponsor];
    el("sponsor-name").textContent = sponsor ?? "";
    el("person-sponsor").hidden = sponsor === undefined;
    // A student still in Malaysia has no international office in the US yet.
    const atHome = answers.stage === "malaysia";
    el("person-office").hidden = atHome;
    // In the final year the question is a Master's, not which credits move.
    el("person-college").hidden = !atHome || answers.year === "final";
    el("person-abroad").hidden = answers.after !== "term_abroad" || atHome || answers.stage === "graduated";
    el("person-macee").hidden = !atHome;
    const office = officeFor(facts, answers.state);
    for (const line of document.querySelectorAll<HTMLElement>("[data-office]")) line.hidden = line.dataset.office !== office;
    el("any-office").hidden = office !== undefined;
  }

  function change(next: Answers, changed?: string) {
    answers = askedOnly(facts, next, changed);
    const hash = writeAnswers(answers);
    if (hash !== location.hash) history.pushState(null, "", hash || location.pathname + location.search);
    show();
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) el("sections").animate([{ opacity: 0.3 }, { opacity: 1 }], 160);
  }

  function fromAddress() {
    answers = askedOnly(facts, readAnswers(location.hash));
    show();
  }

  form.addEventListener("change", (e) => {
    const given = [...new FormData(form)].map(([key, value]) => [key, String(value)]);
    change(readAnswers(new URLSearchParams(given).toString()), (e.target as HTMLInputElement).name);
  });
  form.addEventListener("submit", (e) => e.preventDefault());
  window.addEventListener("popstate", fromAddress);

  el("do-clear").addEventListener("click", () => {
    change({});
    form.querySelector<HTMLElement>("input")!.focus();
  });

  // The skip link would put "#main" where the answers stand, so it moves the focus only.
  document.querySelector(".skip-link")?.addEventListener("click", (e) => {
    e.preventDefault();
    el("main").focus();
  });

  el("do-print").addEventListener("click", () => window.print());
  openForPrint(root);

  el("do-calendar").addEventListener("click", () => {
    const url = URL.createObjectURL(new Blob([buildListCalendar(dated, today)], { type: "text/calendar;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "my-namsa-dates.ics";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  });

  // Beside the list from 1024px up, always open; one closed line above it below that.
  const wide = matchMedia("(min-width: 1024px)");
  const place = () => {
    narrow.open = wide.matches;
  };
  place();
  wide.addEventListener("change", place);

  async function loadCampusCards() {
    try {
      const answer = await fetch(root.dataset.campusCards!);
      if (!answer.ok) throw new Error(`${answer.status}`);
      campusCards = new DOMParser().parseFromString(await answer.text(), "text/html");
    } catch {
      campusLost = true;
    }
    root.dataset.campusState = campusLost ? "lost" : "here";
    show();
  }

  fromAddress();
  void loadCampusCards();
  for (const part of document.querySelectorAll<HTMLElement>("[data-app]")) part.hidden = false;
}

const root = document.getElementById("your-list");
if (root) start(root);
