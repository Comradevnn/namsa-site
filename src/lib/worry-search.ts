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

/** 2 for the whole word, 1 for its start, 0 for neither. "hits" also finds "hit". */
function hit(typed: string, words: string[]): number {
  const forms = typed.length > 3 && typed.endsWith("s") ? [typed, typed.slice(0, -1)] : [typed];
  if (forms.some((f) => words.includes(f))) return 2;
  return forms.some((f) => words.some((w) => w.startsWith(f))) ? 1 : 0;
}

/**
 * The slugs of the worries that have every typed word, the best first: a word in the title or the student's own words
 * counts before one in the description, a whole word before its start, and equals keep their order. Nothing typed gives
 * undefined, which is not the same as nothing found.
 */
export function findWorries(worries: SearchableWorry[], typed: string): string[] | undefined {
  const all = wordsOf(typed);
  if (all.length === 0) return undefined;
  const telling = all.filter((w) => !FILLERS.has(w));
  const wanted = telling.length > 0 ? telling : all;
  return worries
    .map((w) => {
      const own = wordsOf([w.title, ...w.say].join(" / "));
      const about = wordsOf(w.description);
      const scores = wanted.map((word) => {
        const inOwn = hit(word, own);
        return inOwn > 0 ? inOwn + 2 : hit(word, about);
      });
      return { slug: w.slug, score: scores.includes(0) ? 0 : scores.reduce((a, b) => a + b, 0) };
    })
    .filter((w) => w.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((w) => w.slug);
}

/** What the page says about a search. */
export const foundText = (count: number): string =>
  count === 0 ? "We have no page for that yet." : `${count} ${count === 1 ? "page" : "pages"} found`;
