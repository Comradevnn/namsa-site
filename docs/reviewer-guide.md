# Reviewer guide

For NAMSA volunteers. You only need a web browser and a GitHub account that can edit this repository. You never need Git.

A bot reads official pages and suggests changes. A suggestion is a "pull request". **Merging it puts the content live within minutes.** Nothing it suggests shows on the site before that, apart from a warning that a source changed.

## Review a pull request

1. Open the repository on GitHub and click **Pull requests**.
2. Open **Review program changes** (updated weekly) or **Review policy changes** (updated daily). If there is neither, look under **Issues** for the same titles: the bot opens an issue with a link when GitHub does not let it open the pull request. If that is missing too, there is nothing to review.
3. For each item, open the official page from the link.
4. Find each quote on that page and compare it word for word.
5. Check the facts in the Before and After table against the quote.
6. Tick the box for that item. A tick is only your note.
7. Open any page listed under **Manual checks needed** yourself.
8. When every item is checked, fixed or left out, click **Merge pull request**, then **Confirm merge**.

**The bot and your edits.** Until someone edits a file in the pull request, every run rebuilds it, and your ticks go with the old version. After the first edit, the bot leaves that pull request alone until you merge or close it. Then run the check by hand (last section) to pick up anything new.

## What the flags mean

"Look closely" lists these.

| Flag | Meaning |
|---|---|
| `weak_signal` | The eligibility sentence only hints at the answer. |
| `conflicting_statements` | The page says different things about who can apply. |
| `funding_limited` | A limit seems to apply to money or funding, so check whether it also limits joining. |
| `visa_sponsorship` | The page says something about not sponsoring or providing visas. |
| `conditional` | The sentence has a condition such as "unless" or "only if". |
| `year_inferred` | A date had no year, so the bot worked it out from elsewhere on the page. |
| `year_missing` | A date has no year and the bot could not work one out. |
| `multiple_amounts` | The page gives more than one amount for a cost or stipend. |
| `conflicting_status` | The page gives different answers on whether applications are open. |
| `disagrees_with_research` | The label differs from what NAMSA's earlier research expected. |
| `eligibility_not_stated` | The bot could not tell from the page who can apply. |
| `label_changed` | A published program's F-1 label would change. |
| `deadlines_removed` | Deadlines listed before are no longer found. |

**Choose "unclear" whenever the page does not say. Never guess.** Quotes are whole sentences copied exactly from the page.

## Edit, leave out, publish

**Edit a file in the pull request**

1. In the pull request, click **Files changed**.
2. On the file, click the **...** menu, then **Edit file**.
3. Make the change. Click **Commit changes**, to the same branch.
4. Wait for the green tick. A red cross means a file breaks a rule; open it to read why.

The F-1 labels are `open`, `restricted`, `check_with_program` and `unclear`. All but `unclear` need a `quote` and a `sourceUrl`.

**Leave one item out**

1. Open the file on the `main` branch and copy all of it.
2. Edit the same file in the pull request, paste, and commit.
3. If the file is new, delete it in the pull request instead.
4. Do the same for its change note in `src/content/updates/`.

A program left out comes back on the next run. A deleted policy draft does not: merging marks its document as reviewed.

`data/reviewed/` records what a volunteer last approved for each watched source, and merging updates it. If you have not checked a changed source, leave its file out too.

**Publish a draft program**

1. Open its file in `src/content/programs/`.
2. Check every fact against the official page.
3. Set `"status"` to `"published"` and `"verifiedAt"` to today (`YYYY-MM-DD`).
4. Keep `approvedEvidenceHash` as the bot's proposal wrote it. Never make one up. If there is none, run the program check first.

## What the finder found

**Review what the finder found** comes from a third bot. It reads the official sites on our list and looks for things a Malaysian student in the US can use. It runs only when someone starts **Find facts** (last section). Its pull request has up to three parts:

- **Facts that still stand.** The files under `src/content/facts/` where only `readOn` changed: every quote is still on its page. Nothing to do.
- **Look at these again.** A quote is gone from its page or now stands beside a no, or the page has a new date, a new limit, or says the program is closed. The bot changes nothing here. Open the page, then edit the fact's file yourself.
- **Worth a look.** Pages that seem to welcome people like us and that no fact speaks of yet, the plainest first, each with the limits and doubts the bot saw. It claims nothing and makes no file: **read the whole page yourself.** In a test with made-up pages its rules were tricked more often than not. If it is for us, copy a fact like it in `src/content/facts/`, write it out in plain words with its limits (age, grade, year, field), set `answer`, and put its slug on a page, as in `<!-- facts: slug-a, slug-b -->`.

A fact is `yes` only when the page itself says that someone like us may apply. When it doesn't settle it, the answer is `ask`, and `first` says what to ask. When you have checked a fact against its page, set `verifiedAt` to today: the site then says "Checked by a NAMSA volunteer" instead of "Read on".

## The weekly look

Every Wednesday a bot asks the pages behind our facts, and the official sites on our list, what has changed. If there is news, it writes an issue called **The weekly look** (under **Issues**). A quiet week writes nothing. Nothing on the site changes by it: it only says where to look.

1. **Facts that may no longer stand:** our quote is gone from its page, or the page now says a no or a closing we don't have. Open the page. If the fact is still right, leave it, or take a new quote from the page. If not, edit its file in `src/content/facts/`.
2. **Dates passed or announced:** see whether there is a next round, and put its date into the fact.
3. **New pages worth a look:** read them as described under "Worth a look" above.
4. **Told before and still so:** only a reminder.
5. **What we couldn't read:** what is new on this list needs a person from now on, because the bot can't watch it.

Tick what you have done and close the issue when you are through. While it is open, the next weeks are added below it, so nothing gets lost.

## Read one university

`npm run campus -- cornell` reads Cornell's public pages for about five minutes and writes `data/proposals/campus/cornell/sheet.html`: whole sentences from its pages by topic, each with its link. `npm run campus` alone lists the universities it knows and shows how to add one.

It only finds sentences. Before one becomes a card, open the page: read what stands around it, look for conditions the sheet left out, and have somebody else read the card. Pages that refused us are listed at the end, to be opened by hand.

## Write a policy summary

Say what the rule does, its status, its dates, who it affects and where to verify it. Stay neutral: no opinion and no prediction. `whatToDo` always sends students to their DSO (the school's international student office).

Before you set `"published": true`, all of these must be true:

- `"needsVerification": false`
- `"verifiedAt"` is the date you checked it
- `officialSources` has an official link
- `whatToDo` mentions the DSO

## Add a program

1. In `src/content/programs/`, open `_template.json` and copy it.
2. Click **Add file**, **Create new file**. Name it `your-program.json` in the same folder.
3. Paste, then fill it in. `slug` must match the file name without `.json`.
4. Leave it as a draft. Choose **Create a new branch** and open a pull request.
5. After merging, run the program check. It reads the page and proposes the facts.

With the project on a computer, you can instead run `npm run new:program -- --slug <slug> --url <url> --pillar <pillar>`.

## Add a university to "On your campus"

Only what is **different there**, at most ten lines, each with the page's own sentence. What every campus has stays out.

1. In `src/lib/campuses.ts`, add one line, in its place by name: its short name, its name and its state. Everything that lists the universities follows.
2. In `src/content/facts/`, copy a file of a campus that is already there, such as `ohio-state-grant.json`, once for each line. Name it after the university's short name. Change everything in it, `campus` too. Start with `rule`: the rule itself in one or two plain sentences. `answer` is `ask` when the page doesn't say whether international students may.
3. The page, `/resources/campus/<short name>/`, makes itself. Is there something to say that is no fact, such as a page nobody could open? Write it in `src/content/pages/campus/<short name>.md`. The green tick only comes with four to ten files for each university.

## Fix wording on a page

1. Open the page's Markdown file in `src/content/pages/` and click the pencil.
2. Change the text. If you changed what it says, set `updated` to today.
3. Change `lastVerified` ("last checked") only if you checked the page against its sources today.
4. Commit to a new branch, open a pull request, and merge after the green tick.

## Run a check by hand

1. Click **Actions**.
2. Pick the program check (`check-programs.yml`), the policy watch (`watch-policy.yml`), the weekly look (`weekly-look.yml`, about ten minutes) or the finder (`find-facts.yml`, about half an hour).
3. Click **Run workflow**, then the green **Run workflow** button.
