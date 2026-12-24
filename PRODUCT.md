# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Malaysian students in the US on F-1 visas. Confirmed 2026-12-21: when a page cannot serve everyone equally, students already in the US come first, at any school and in any year. Transfer, summer and research options are for all of them, not only for community college students; a program that takes community college students only says so.

Confirmed 2026-12-23: the hub keeps to what is specifically available to Malaysian students. That means it is made for Malaysians, or the official page says in words that someone like them may use it (any nationality, international or F-1 students). "Not stated" is not enough to be listed.

Next come students in Malaysia's ADTP and ADP programmes who are heading to US universities.

They mainly use the site on a computer (confirmed 2026-12-21), so a laptop or desktop screen is the first case. A phone is the second and loses nothing.

The job: find a real next step (a program, a transfer route, an exchange, a research place), see whether an F-1 student can take it, and know its deadline and its official page.

Volunteers are the second kind of user. They approve every change by merging a pull request on GitHub, and need no other tool.

## Product Purpose

The NAMSA Resource Hub is a personal counsellor for Malaysian students in the US. A student says a few things about themselves (where they are, their year, field, sponsor and state) and gets their own short list: what they can go for, by when, what their sponsor wants from them first, and whom to ask. Behind it stand checked facts: money and sponsors from Malaysia, programs open to F-1 students, routes from Malaysian colleges, work at home, Malaysian offices and papers, and the F-1 rules they need.

It stays current: official program pages are checked weekly and immigration sources daily, a changed rule is quoted word for word, and a volunteer approves it before it shows.

Success, confirmed 2026-12-21: a visit most often ends with a program the student can apply to and its deadline in their calendar. Understanding a rule change, or finding a pathway they had not considered, are good visits too, but come second.

## Positioning

It is not another transfer one-stop shop. It is the source for one community, kept current in the open: every eligibility label and policy item shows the sentence it came from, a link to the official page, and when it was last checked, or that an update is waiting for review.

## Operating Context

- The hub lives at `/resources/`, the path NAMSA's Wix site uses for its Resources page today. NAMSA may leave Wix in 2027, and this repo is meant to grow into its whole site. Until then `/` is a short holding page that points to mynamsa.org.
- Students come to browse, or arrive from NAMSA's WhatsApp groups, Instagram or newsletter on a link to one program, guide or policy item.
- Deadlines leave the site through calendar feeds, changes through RSS and a weekly digest that volunteers paste into NAMSA's channels.
- Until volunteers merge the first pull requests, the programs list, the policy tracker and the updates page are empty, and must say so in a useful way.

## Capabilities and Constraints

- A static site with no accounts, forms, cookies or analytics, and nothing paid. The full specification is `HANDOFF.md`.
- It never answers a question about a student's own immigration status. No chatbot, no question box, no eligibility checker. The counsellor is a set of buttons: it sorts checked facts by year, field, sponsor and place, shows the official page's own words, and never asks about a visa or status or says "you are eligible". Answers stay in the student's browser and can be cleared. Immigration pages explain general rules and send students to their DSO (their school's international student office).
- Four eligibility labels: open to F-1 students, US citizens and permanent residents only, depends (check with the program), not stated. "Not stated" beats a guess.
- Quotes from official pages are word for word. Policy text is neutral: what a rule does, its status, its dates, who it affects, where to check.
- Program and policy text comes from crawled pages and is always shown as plain text.
- Undecided: who the contact for each pathway is ("To be announced" until named), whether Malay or Mandarin versions will come.

## Brand Commitments

- Name: NAMSA, the National Assembly of Malaysian Students in America. The section is the "NAMSA Resource Hub". NAMSA's tagline is "Malaysians in Motion".
- Confirmed 2026-12-21: **only the logo must stay.** Colours and type may change from today's mynamsa.org; `data/seed/brand.json` records today's values for reference.
- Voice: students helping students. Warm, direct, plain. It leads with what is available and states citizenship limits early and plainly.

## Evidence on Hand

- Page copy for the hub home, the pathways, six immigration guides, about and subscribe: `src/content/pages/`.
- Research of 2026-12-24 on sponsors, services, routes, work at home and programs: every row has its quote, link and date, and was read again by a second reader. It is the source for the new pages and the counsellor.
- Seed programs, 11 policy items, 16 watched sources and a directory of official links: `data/seed/`. All of it is a draft until checked and approved.
- NAMSA's logo.
- There are no photographs, testimonials, member numbers, usage figures or partner endorsements. Do not invent any, and do not show made-up students.

## Product Principles

1. **The next step is on the page.** Program, eligibility, deadline and official link are seen together, without digging.
2. **The source is one click away.** A wrong label should cost a click, never a deadline.
3. **Say what is not known.** Unclear, waiting for review and could not check are shown as plainly as good news.
4. **Limits early, options first.** Nobody reads a whole page to learn at the end that they cannot apply. Well-known programs that are closed to F-1 students get one sentence, not an entry.
5. **General rules here, personal answers at the DSO.**

## Accessibility & Inclusion

WCAG 2.2 AA. Meaning is never carried by colour alone: every label has an icon and words. The filters and the program drawer work by keyboard. English is a second language for many readers, so sentences are short and US admissions and visa terms are explained where they first appear.
