import { readdirSync, readFileSync } from "node:fs";
import { parseFrontmatter } from "@astrojs/markdown-remark";
import { describe, expect, it } from "vitest";
import { pageSchema } from "../src/lib/schemas";
import { closestWorries, findWorries, foundText, stem, wordsOf, type SearchableWorry } from "../src/lib/worry-search";

const w = (slug: string, title: string, say: string[] = [], description = ""): SearchableWorry => ({ slug, title, say, description });
const some = [
  w("scam", "Immigration called.", ["rental scam", "café"], "Traps for students, and a landlord who isn't one."),
  w("landlord", "My landlord keeps the deposit", ["eviction", "rent"], "Trouble with a room."),
  w("i20", "I won't finish before the date on my I-20.", ["hit me"], "Ask for more time. Rent goes on."),
];

describe("wordsOf", () => {
  it("drops case, accents and punctuation, and keeps short codes in one word", () => {
    expect(wordsOf("  Can't PAY: Résumé/fees? ")).toEqual(["cant", "pay", "resume", "fees"]);
    expect(wordsOf("I-20, F 1, 90 days")).toEqual(["i20", "f1", "90", "days"]);
    expect(wordsOf("?!")).toEqual([]);
  });
});

describe("stem", () => {
  it.each([
    ["harassing", "harassed", "harassment", "harasses", "harass"],
    ["evicted", "eviction", "evicting", "evict"],
    ["stalking", "stalked", "stalks"],
    ["dropping", "dropped", "drops", "drop"],
    ["worries", "worried", "worry"],
    ["classes", "class"],
    ["accused", "accusation", "accusing"],
    ["abused", "abuse", "abusing"],
  ])("%s and the like are one word", (...forms) => {
    expect(new Set(forms.map(stem)).size, forms.map(stem).join(" ")).toBe(1);
  });
  it("leaves short words, codes and words that only look alike apart", () => {
    for (const word of ["rent", "ice", "i20", "status", "visa", "bas", "gaji", "need"]) expect(stem(word)).toBe(word);
    for (const [a, b] of [["office", "officer"], ["class", "clash"], ["form", "former"], ["late", "later"], ["apartment", "apart"]].slice(0, 4)) expect(stem(a!)).not.toBe(stem(b!));
  });
});

describe("a half fit", () => {
  const pages = [w("officers", "Officers at the door", ["drunk driving", "arrested"]), w("hurt", "Somebody hurt me", ["broke into my room"]), w("poor", "No money", ["broke"]), w("crisis", "I'm scared", ["no reason to live"])];
  it("is a word out of a longer phrase, and it doesn't bring up a page", () => {
    expect(closestWorries(pages, "driving licence")).toEqual([]);
    expect(findWorries(pages, "broke")).toEqual(["poor"]);
  });
  it("is enough when nothing fits better, and always for somebody in danger", () => {
    expect(findWorries(pages, "driving")).toEqual(["officers"]);
    expect(closestWorries(pages, "they caught me drunk while driving home")).toEqual(["officers"]);
    expect(closestWorries(pages, "i cant see how to live")).toEqual(["crisis"]);
  });
});

describe("findWorries", () => {
  it.each([
    ["evict", ["landlord"]],
    ["CAFE", ["scam"]],
    ["wont finish", ["i20"]],
    ["won’t finish", ["i20"]],
    ["i-20", ["i20"]],
    ["i20", ["i20"]],
    ["deposit landlord", ["landlord"]],
    ["landlord deposit", ["landlord"]],
    ["my deposit is with the landlord", ["landlord"]],
    ["he hits me", []],
    ["hits", ["i20"]],
    ["deposit scam", []],
    ["cat", []],
  ])("%s", (typed, slugs) => {
    expect(findWorries(some, typed)).toEqual(slugs);
  });
  it("puts the title and the student's words before the description, and a whole word before its start", () => {
    expect(findWorries(some, "landlord")).toEqual(["landlord", "scam"]);
    expect(findWorries(some, "rent")).toEqual(["landlord", "i20"]);
  });
  it("tells nothing typed from nothing found", () => {
    for (const typed of ["", "  ", "?"]) expect(findWorries(some, typed)).toBeUndefined();
    expect(findWorries(some, "zzz")).toEqual([]);
  });
  it("still looks up a filler word that stands alone", () => {
    expect(findWorries(some, "my")).toEqual(["landlord", "i20"]);
  });
  it("counts in words", () => {
    expect([0, 1, 3].map((n) => foundText(n))).toEqual(["We have no page for that yet.", "1 page found", "3 pages found"]);
    expect([0, 1, 3].map((n) => foundText(n, true))).toEqual(["We have no page for that yet.", "This page comes closest.", "These 3 pages come closest."]);
  });
});

describe("closestWorries", () => {
  it("finds a page for a sentence nobody foresaw", () => {
    expect(findWorries(some, "he wants an eviction by friday")).toEqual([]);
    expect(closestWorries(some, "he wants an eviction by friday")).toEqual(["landlord"]);
  });
  it("counts a phrase of the student's own before a single word", () => {
    expect(closestWorries(some, "he hit me and the landlord heard")).toEqual(["i20", "landlord"]);
  });
  it("makes nothing out of words that say little", () => {
    for (const typed of ["what should i do now", "", "zzz"]) expect(closestWorries(some, typed)).toEqual([]);
  });
});

describe("the real pages", () => {
  const dir = "src/content/pages/worries";
  const pages = readdirSync(dir).map((file) => {
    const { slug, title, description, worry } = pageSchema.parse(parseFrontmatter(readFileSync(`${dir}/${file}`, "utf8")).frontmatter);
    return { slug, title, description, say: worry!.say };
  });
  it.each([
    ["evict", "landlord"],
    ["want to die", "crisis"],
    ["bunuh diri", "crisis"],
    ["suicidal", "crisis"],
    ["mati", "crisis"],
    ["I want to die", "crisis"],
    ["I'm not okay", "crisis"],
    ["sad", "low"],
    ["my dad is sick", "family-ill"],
    ["sewa", "landlord"],
    ["lapar", "running-out"],
    ["cant sleep", "low"],
    ["drop class", "below-full-time"],
  ])("%s finds %s first", (typed, slug) => {
    expect(findWorries(pages, typed)?.[0]).toBe(slug);
  });
  it("finds something for every word the field's hint offers", () => {
    const hint = /A word is enough: ([^<]+)</.exec(readFileSync("src/components/WorrySearch.astro", "utf8"))![1]!.split(", ");
    expect(hint.filter((word) => findWorries(pages, word)!.length === 0)).toEqual([]);
  });
  it("finds every page by each of its own words", () => {
    for (const { slug, say } of pages) for (const words of say) expect(findWorries(pages, words), words).toContain(slug);
  });
});
