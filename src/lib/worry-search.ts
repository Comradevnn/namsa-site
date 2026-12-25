// Finds a worry by a few typed words, over the title, the words a student would use for it and the description. Pure and
// small, so it runs in the browser and nothing typed ever leaves it.

export interface SearchableWorry {
  slug: string;
  title: string;
  say: string[];
  description: string;
}

/** Said around a worry, not about it: "I can't pay my rent" is looked up as "cant pay rent". */
const FILLERS = new Set("a an and am are at be been do for from have i im in is it its me my of on or that the this to was with you your aku saya".split(" "));

/** Lower case, without accents and punctuation; "I-20" and "F 1" stay one word, as "i20" and "f1". */
export const wordsOf = (text: string): string[] =>
  text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/['’‘`]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/\b([a-z]) (?=\d)/g, "$1")
    .trim()
    .split(" ")
    .filter(Boolean);

/**
 * What is left of an English word without its ending, so that "harassing", "harassed" and "harassment" are one word. Malay
 * words mostly pass as they are; a word that loses too much stays whole.
 */
export function stem(word: string): string {
  let s = stems.get(word);
  if (s === undefined) stems.set(word, (s = cut(word)));
  return s;
}
/** The pages' words are cut once, not again at every key a student presses. */
const stems = new Map<string, string>();
function cut(word: string): string {
  if (word.length < 4 || /\d/.test(word)) return word;
  let s = word;
  if (/(ss|x|ch|sh|zz)es$/.test(s)) s = s.slice(0, -2);
  else if (/[^suic]s$/.test(s)) s = s.slice(0, -1);
  if (/.{4}ation$/.test(s)) s = s.slice(0, -5);
  else if (/.{4}(ment|ion)$/.test(s)) s = s.replace(/(ment|ion)$/, "");
  else if (/.{3}ing$/.test(s)) s = s.slice(0, -3);
  else if (/.{3}ed$/.test(s) && !s.endsWith("eed")) s = s.slice(0, -2);
  s = s.replace(/([bdgkmnprt])\1$/, "$1");
  if (s.length > 3) s = s.replace(/e$/, "").replace(/y$/, "i");
  return s;
}

/** A worry's words, ready to be compared. A phrase counts in full only when all of it was typed. */
interface Words {
  slug: string;
  title: string[];
  phrases: string[][];
  about: string[];
}
const prepared = new WeakMap<SearchableWorry, Words>();
function prepare(w: SearchableWorry): Words {
  let words = prepared.get(w);
  if (words === undefined) {
    words = {
      slug: w.slug,
      title: wordsOf(w.title),
      phrases: w.say.map((p) => wordsOf(p).filter((word, _, all) => !FILLERS.has(word) || all.every((x) => FILLERS.has(x)))),
      about: wordsOf(w.description),
    };
    prepared.set(w, words);
  }
  return words;
}

/** 2 for the word in any form, 1 for its start, 0 for neither. */
function hit(typed: string, words: string[]): number {
  const s = stem(typed);
  if (words.some((w) => w === typed || stem(w) === s)) return 2;
  return words.some((w) => w.startsWith(typed)) ? 1 : 0;
}
const typedIn = (phrase: string[], typed: string[]) => phrase.every((word) => hit(word, typed) === 2);

/**
 * How well one typed word fits a page: 6 in its title, or a word or a whole phrase of the student's own; 5 for the start of
 * such a word. Out of a longer phrase that wasn't typed in full it is only a half fit: 4, or 3 for its start. In the
 * description 2, or 1.
 */
function fit(word: string, page: Words, all: string[]): number {
  const own = page.phrases.filter((p) => p.length === 1 || typedIn(p, all)).flat();
  const whole = Math.max(hit(word, page.title), hit(word, own));
  const half = hit(word, page.phrases.flat());
  if (whole > 0 && (whole === 2 || half < 2)) return whole + 4;
  return half > 0 ? half + 2 : hit(word, page.about);
}
const isHalf = (score: number) => score === 3 || score === 4;

/** Where a half fit is enough: a page too many is nothing beside somebody in danger who finds none. */
const ALWAYS_NEAR = "crisis";

/**
 * The slugs of the worries that have every typed word, the best first: a word in the title or the student's own words
 * counts before one in the description, a whole word before its start, and equals keep their order. A page that only has
 * halves ("broke into my room" for somebody who is broke) goes when another page has more. Nothing typed gives undefined,
 * which is not the same as nothing found.
 */
export function findWorries(worries: SearchableWorry[], typed: string): string[] | undefined {
  const all = wordsOf(typed);
  if (all.length === 0) return undefined;
  const telling = all.filter((w) => !FILLERS.has(w));
  const wanted = telling.length > 0 ? telling : all;
  const found = worries
    .map((w) => {
      const page = prepare(w);
      const scores = wanted.map((word) => fit(word, page, all));
      return { slug: w.slug, score: scores.includes(0) ? 0 : scores.reduce((a, b) => a + b, 0), half: scores.every(isHalf) };
    })
    .filter((w) => w.score > 0);
  const better = found.some((w) => !w.half);
  return found
    .filter((w) => !w.half || w.slug === ALWAYS_NEAR || !better)
    .sort((a, b) => b.score - a.score)
    .map((w) => w.slug);
}

/** Words that say little about a worry when a student types a whole sentence. */
const LITTLE = new Set(
  "about after again all already also any anymore ask asking because before but by can cant come could day days did didnt do does doesnt doing done dont down even ever every everyone feel find first get gets getting go goes going gone good got has have he help her here him his how if into just keep know last let like long look lose lost make me month more much need never new next no not now off ok one only or our out over please problem really said say says semester she should so some someone something still sure take tell term than their them then there they thing things think time today told tomorrow tonight too tried try trying two up us use very want wanted wants we week went were what when where which who why will without wont work would year yesterday account email abang akan apa awak bila boleh buat dah dan dekat dengan di dia ini itu jadi je ke kalau kami kena la lagi lah macam mana masuk masa ni nak pun sangat sudah tak takut tu untuk yang".split(" "),
);
const CLOSEST = 3;

/**
 * For a whole sentence that no page has every word of: the few closest pages, the best first. Two things count. One of the
 * student's own phrases that is typed in full ("drop a class"), and single words of a page's title or its own, the rarer
 * among our pages the more. A word out of the middle of a phrase says nothing: "driving licence" isn't "drunk driving".
 */
export function closestWorries(worries: SearchableWorry[], typed: string): string[] {
  const all = wordsOf(typed);
  const telling = [...new Map(all.filter((w) => !FILLERS.has(w) && !LITTLE.has(w) && (w.length > 2 || /\d/.test(w))).map((w) => [stem(w), w])).values()];
  const pages = worries.map((w) => {
    const { slug, title, phrases } = prepare(w);
    return { slug, phrases, own: [...title, ...phrases.filter((p) => p.length === 1 || slug === ALWAYS_NEAR).flat()] };
  });
  const weight = new Map(telling.map((word) => [word, 1 / Math.max(1, pages.filter((p) => hit(word, p.own) === 2).length)]));
  const scored = pages
    .map(({ slug, own, phrases }) => {
      const words = telling.reduce((sum, word) => sum + (hit(word, own) === 2 ? 2 * weight.get(word)! : 0), 0);
      const inFull = phrases.filter((p) => typedIn(p, all) && p.some((word) => !LITTLE.has(word)));
      return { slug, score: words + 2 * Math.max(0, ...inFull.map((p) => p.length)) };
    })
    .filter((p) => p.score > 0)
    .sort((a, b) => b.score - a.score);
  return scored.filter((p) => p.score >= scored[0]!.score / 3).slice(0, CLOSEST).map((p) => p.slug);
}

/** Pages elsewhere on the hub that answer a word the worries don't. */
export interface Sign {
  id: string;
  words: string[];
}
export function signsFor<T extends Sign>(signs: T[], typed: string): T[] {
  const all = wordsOf(typed);
  return signs.filter((s) => s.words.some((phrase) => wordsOf(phrase).every((word) => hit(word, all) === 2)));
}

/** What the page says about a search. `closest`: no page has every word, these come nearest. */
export function foundText(count: number, closest = false): string {
  if (count === 0) return "We have no page for that yet.";
  if (closest) return count === 1 ? "This page comes closest." : `These ${count} pages come closest.`;
  return `${count} ${count === 1 ? "page" : "pages"} found`;
}
