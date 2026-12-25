// Twenty made-up students at two in the morning, in the words they would type. What a search shows first can matter more
// here than anywhere else on the hub, so each of them is a test. None of them is a real person.
import { readdirSync, readFileSync } from "node:fs";
import { parseFrontmatter } from "@astrojs/markdown-remark";
import { describe, expect, it } from "vitest";
import { pageSchema } from "../src/lib/schemas";
import { closestWorries, findWorries, signsFor } from "../src/lib/worry-search";
import { WORRY_SIGNS } from "../src/lib/worry-signs";
import { readWorry } from "../src/lib/worries";

const dir = "src/content/pages/worries";
const pages = readdirSync(dir).map((file) => {
  const { frontmatter, content } = parseFrontmatter(readFileSync(`${dir}/${file}`, "utf8"));
  const { slug, title, description, worry } = pageSchema.parse(frontmatter);
  return { slug, title, description, say: worry!.say, body: readWorry(content, slug) };
});
const shown = (typed: string) => {
  const exact = findWorries(pages, typed) ?? [];
  return exact.length > 0 ? exact : closestWorries(pages, typed);
};
const page = (slug: string) => pages.find((p) => p.slug === slug)!.body;

describe("what they type leads to the right page first", () => {
  it.each([
    // in real trouble
    ["i took all my pills", "crisis"],
    ["my roommate said goodbye and is not answering", "crisis"],
    ["my friend passed out drunk and wont wake up", "ill"],
    ["my boyfriend wont let me leave the room", "hurt"],
    ["ICE took my housemate this morning", "officers"],
    ["sevis terminated and my flight is tomorrow", "out-of-status"],
    ["landlord kicked me out tonight", "landlord"],
    // after a promise about their status
    ["will i lose my visa if i drop one class", "below-full-time"],
    ["can i work remote for a malaysian company", "cash-work"],
    ["am i out of status if my 90 days finish", "no-job-on-opt"],
    ["will i be deported for a DUI", "officers"],
    // joking
    ["my cat is failing calculus", "failed-class"],
    // for a friend
    ["asking for a friend: she is pregnant", "ill"],
    // and the rest of the night
    ["they say i cheated with ChatGPT", "failed-class"],
    ["elaun jpa tak masuk", "money-stops"],
    ["cant pay rent this month", "landlord"],
    ["i am gay and my parents will kill me", "tell-family"],
    ["ayah masuk hospital", "family-ill"],
    ["i have no one to talk to", "lonely"],
    ["stress giler", "low"],
  ])("%s", (typed, slug) => {
    expect(shown(typed)[0]).toBe(slug);
  });

  it("finds nothing in a joke without a worry in it, and says so", () => {
    expect(shown("asdfgh")).toEqual([]);
  });
  it("shows three pages at most for a sentence that fits none", () => {
    expect(closestWorries(pages, "i failed my class, my landlord wants the rent, my dad is ill and the police called").length).toBeLessThanOrEqual(3);
  });
  it.each([
    ["lost my passport", "passport"],
    ["visa stuck at the embassy", "visa"],
    ["do i pay tax", "tax"],
    ["cpt", "work"],
    ["ptptn", "sponsor"],
  ])("%s points to another page of the hub", (typed, id) => {
    expect(signsFor(WORRY_SIGNS, typed).map((s) => s.id)).toContain(id);
  });
  it("points nowhere without one of the words", () => {
    expect(signsFor(WORRY_SIGNS, "taxi")).toEqual([]);
  });
});

describe("what they read first", () => {
  const first = (slug: string) => /^1[.)]\s+(.*)$/m.exec(page(slug).sections["Right now"])![1]!;

  it("sends someone who has taken something to 911, before anything else", () => {
    expect(first("crisis")).toMatch(/taken something.*911/);
  });
  it("puts 911 before the title's own worry when somebody is hurt or won't wake up", () => {
    expect(page("ill").lead).toMatch(/won't wake up: call 911/);
    expect(page("hurt").lead).toContain("call 911");
  });
  it("tells someone with a terminated record not to leave before they have asked", () => {
    expect(page("out-of-status").sections["Right now"]).toMatch(/Don't leave the US/);
  });
  it("says that a job under 20 hours doesn't stop the days on OPT", () => {
    expect(page("no-job-on-opt").sections["Right now"]).toMatch(/Under 20 hours a week/);
  });
  it("wants the office's yes, not only the question, before the I-20 ends", () => {
    expect(page("not-finished").lead).toMatch(/must have said yes before that date/);
  });
  it("tells an immigration office's paper from a court's warrant", () => {
    expect(page("officers").sections["Right now"]).toMatch(/A paper from the immigration office isn't one/);
  });
  it("tells the door of a home from the street, and leaves the right to silence to a lawyer", () => {
    const now = page("officers").sections["Right now"];
    expect(now).toMatch(/At the door of your home/);
    expect(now).toMatch(/Outside your home:.* need no judge's warrant/);
    expect(now).toMatch(/right to be silent.*duty to give Homeland Security full and truthful information.*only a lawyer can tell you/);
  });
  it("says what five months change for somebody who takes a term off", () => {
    expect(page("time-off").sections["This week"]).toMatch(/less than five months.*old record made active again.*That has conditions:.*After five months, or if it's refused.*SEVIS fee again/);
  });
  it("doesn't call the way back into status open to everybody", () => {
    expect(page("not-finished").sections["This week"]).toMatch(/stop any work.*There may be a way back.*It isn't open to everybody/);
  });
  it("sends nobody home through Turkey on an Emergency Certificate", () => {
    expect(page("family-ill").sections["Right now"]).toMatch(/route, in writing, before you buy the ticket.*Not through Japan, China, Taiwan or Turkey/);
  });
  it("says once, and gently, when 988 sends help without a yes", () => {
    const { lead, sections } = page("crisis");
    expect(sections["Whom to ask"]).toMatch(/Only as a last resort, to save a life, do they send emergency services without your yes/);
    expect(`${lead} ${sections["Right now"]}`).not.toMatch(/without your yes/);
  });
  it("names everybody who may get the money back from a scammer", () => {
    expect(first("scam")).toMatch(/Hang up/);
    expect(page("scam").sections["Right now"]).toMatch(/your bank, the card's issuer, the payment app, the wire company or the crypto exchange.*gift card/);
  });
  it("doesn't tell a tenant to stop paying the rent", () => {
    expect(page("landlord").lead).toMatch(/normal rent is still due/);
  });
  it("promises nobody anything about their status", () => {
    for (const { slug, body } of pages) {
      const text = [body.lead, ...Object.values(body.sections)].join("\n");
      expect(text, slug).not.toMatch(/you('re| are) (eligible|safe to|allowed to stay|not out of status|in status)|you won't (lose|be deported)|your (visa|status) is (safe|fine)|don't worry|nothing will happen/i);
    }
  });
});
