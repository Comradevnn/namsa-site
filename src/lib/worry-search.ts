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

/** Words that say little about a worry when a student types a whole sentence. */
const LITTLE = new Set(
  "about after again all already also any anymore ask asking because before but by can cant come could day days did didnt do does doesnt doing done dont down even ever every everyone feel find first get gets getting go goes going gone good got has have he help her here him his how if into just keep know last let like long look lose lost make me month more much need never new next no not now off ok one only or our out over please problem really said say says semester she should so some someone something still sure take tell term than their them then there they thing things think time today told tomorrow tonight too tried try trying two up us use very want wanted wants we week went were what when where which who why will without wont work would year yesterday abang akan apa awak bila boleh buat dah dan dekat dengan di dia ini itu jadi je ke kalau kami kena la lagi lah macam mana masuk masa ni nak pun sangat sudah tak takut tu untuk yang".split(" "),
);
const CLOSEST = 3;

/**
 * For a whole sentence that no page has every word of: the few closest pages, the best first. Two things count. One of the
 * student's own phrases that is typed in full ("drop a class"), and single words, the rarer among our pages the more.
 */
export function closestWorries(worries: SearchableWorry[], typed: string): string[] {
  const all = wordsOf(typed);
  const telling = [...new Set(all)].filter((w) => !FILLERS.has(w) && !LITTLE.has(w) && (w.length > 2 || /\d/.test(w)));
  const pages = worries.map((w) => ({
    slug: w.slug,
    own: wordsOf([w.title, ...w.say].join(" / ")),
    phrases: w.say.map((p) => wordsOf(p).filter((word) => !FILLERS.has(word))).filter((p) => p.length > 0),
  }));
  const weight = new Map(telling.map((word) => [word, 1 / Math.max(1, pages.filter((p) => hit(word, p.own) === 2).length)]));
  const scored = pages
    .map(({ slug, own, phrases }) => {
      const words = telling.reduce((sum, word) => sum + (hit(word, own) === 2 ? 2 * weight.get(word)! : 0), 0);
      const typedIn = phrases.filter((p) => p.every((word) => hit(word, all) === 2) && p.some((word) => !LITTLE.has(word)));
      return { slug, score: words + 2 * Math.max(0, ...typedIn.map((p) => p.length)) };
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
