---
name: NAMSA Resource Hub
description: Programs, deadlines and the F-1 rules around them, kept like a student's exercise book.
colors:
  paper: "#fbfcfd"
  paper-sunk: "#f2f5f9"
  rule: "#d3deeb"
  rule-strong: "#a9bcd3"
  ink: "#14213d"
  ink-2: "#46556e"
  pen: "#1d3fa8"
  pen-tint: "#e4eaf8"
  cover: "#0b4d44"
  cover-hover: "#0f6357"
  cover-tint: "#e3efec"
  on-cover: "#ffffff"
  on-cover-2: "#cfe3de"
  margin-red: "#e8a2ae"
  open-fg: "#0b6b3a"
  open-bg: "#ddf3e4"
  restricted-fg: "#a1122f"
  restricted-bg: "#fbe7eb"
  depends-fg: "#6a4a00"
  depends-bg: "#fcefc9"
  unclear-fg: "#4a4a4a"
  unclear-bg: "#efefef"
typography:
  display:
    fontFamily: "Atkinson Hyperlegible Next Variable, system-ui, sans-serif"
    fontSize: "clamp(2.25rem, 3.6vw, 3.5rem)"
    fontWeight: 750
    lineHeight: 1.2
    letterSpacing: "-0.01em"
  headline:
    fontFamily: "Atkinson Hyperlegible Next Variable, system-ui, sans-serif"
    fontSize: "2.25rem"
    fontWeight: 750
    lineHeight: 1.2
    letterSpacing: "-0.01em"
  title:
    fontFamily: "Atkinson Hyperlegible Next Variable, system-ui, sans-serif"
    fontSize: "1.75rem"
    fontWeight: 750
    lineHeight: 1.2
  body:
    fontFamily: "Atkinson Hyperlegible Next Variable, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 400
    lineHeight: 1.6
  label:
    fontFamily: "Atkinson Hyperlegible Next Variable, system-ui, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 650
    lineHeight: 1.3
  data:
    fontFamily: "Atkinson Hyperlegible Mono Variable, ui-monospace, monospace"
    fontSize: "1rem"
    fontWeight: 650
rounded:
  xs: "4px"
  sm: "8px"
  md: "10px"
  lg: "12px"
  pill: "999px"
spacing:
  s-1: "4px"
  s-2: "8px"
  s-3: "12px"
  s-4: "16px"
  s-5: "24px"
  s-6: "32px"
  s-7: "48px"
  s-8: "64px"
  s-9: "96px"
components:
  button-primary:
    backgroundColor: "{colors.cover}"
    textColor: "{colors.on-cover}"
    rounded: "{rounded.sm}"
    padding: "0 24px"
    height: "44px"
  button-primary-hover:
    backgroundColor: "{colors.cover-hover}"
    textColor: "{colors.on-cover}"
  button-quiet:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.pen}"
    rounded: "{rounded.sm}"
    padding: "0 24px"
    height: "44px"
  eligibility-open:
    backgroundColor: "{colors.open-bg}"
    textColor: "{colors.open-fg}"
    rounded: "{rounded.pill}"
  eligibility-restricted:
    backgroundColor: "{colors.restricted-bg}"
    textColor: "{colors.restricted-fg}"
    rounded: "{rounded.pill}"
  eligibility-depends:
    backgroundColor: "{colors.depends-bg}"
    textColor: "{colors.depends-fg}"
    rounded: "{rounded.pill}"
  eligibility-unclear:
    backgroundColor: "{colors.unclear-bg}"
    textColor: "{colors.unclear-fg}"
    rounded: "{rounded.pill}"
  panel-cover:
    backgroundColor: "{colors.cover-tint}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: "24px 32px"
  footer:
    backgroundColor: "{colors.cover}"
    textColor: "{colors.on-cover}"
---

# Design System: NAMSA Resource Hub

## Overview

**Creative North Star: "The Exercise Book Kept for You"**

The hub reads like a Malaysian exercise book (buku latihan) that someone has kept carefully on the student's behalf. The page is cool paper with pale ruled-blue hairlines; facts are written in ballpoint blue; the NAMSA logo's deep green is the cover, which owns the footer, the primary actions and the calm call-out panels. A guide has a soft red margin line down its left edge, and its checked date sits in the margin beside the title, the way a teacher's tick and date would.

It is a working tool more than a brochure. Density is moderate and even: rows, ruled lists and plates rather than a grid of same-size cards, and a first screen at 1440 wide that shows the pages and the next dates side by side. Empty states are honest and specific ("Deadlines appear here once NAMSA volunteers approve the first program checks"), never filler. The only image is the logo.

The system rejects the category default for student-resource sites: a photo hero over a wall of equal cards, stock smiles, gradients and shadows.

**Key Characteristics:**
- Paper, ruled hairlines, ballpoint-blue values, cover-green actions.
- One typeface family, Atkinson Hyperlegible, chosen for readers with English as a second language; its mono cut only for dates and data in columns.
- Every state is an icon plus words; colour is never the only signal.
- Flat: hairline seams and tinted panels, no decorative shadow.
- PC first (1440 and 1280), adapted down to 375 with nothing lost.

## Colors

A cool, quiet palette of paper and two inks, with the logo's green as the single strong surface colour.

### Primary
- **Exercise-Book Cover Green** (#0b4d44): the logo's green. Primary buttons, the footer ("back cover"), the borders of call-out panels (deadline list, immigration banner, subscribe block) and icons inside them. Hover deepens to **Cover Green, Lifted** (#0f6357). **Cover Wash** (#e3efec) is its tint for panel fills.

### Secondary
- **Ballpoint Blue** (#1d3fa8): links, dates, values, focus rings and the current-page underline in the nav. **Blotting Blue** (#e4eaf8) is its tint for hover rows.

### Tertiary
- **Margin Red** (#e8a2ae): the 2px margin rule beside a guide's text. Decoration only, never text and never a state.

### Neutral
- **Exercise Paper** (#fbfcfd): the page.
- **Sunk Paper** (#f2f5f9): table headers and recessed areas.
- **Ruled Blue Hairline** (#d3deeb): row dividers and quiet seams. **Strong Rule** (#a9bcd3): index borders, dotted empty-state borders and input strokes.
- **School Ink** (#14213d): body text and headings. **Faded Ink** (#46556e): secondary text such as hooks, hosts and notes.

### Eligibility and state colours
Four fixed pairs, always with their icon and words (HANDOFF §6): **Open** (#0b6b3a on #ddf3e4, check), **US citizens / PRs only** (#a1122f on #fbe7eb, lock), **Depends** (#6a4a00 on #fcefc9, info), **Not stated** (#4a4a4a on #efefef, question, dotted border). The "Depends" pair also marks a guide that is due for a re-check.

### Named Rules
**The Two Inks Rule.** Text is School Ink; anything a student acts on or reads as a value (a link, a date, a deadline) is Ballpoint Blue. No third text colour.
**The Cover Is Rare Rule.** Cover Green fills only buttons and the footer. Everywhere else it is a 1.5px border or an icon on Cover Wash.

## Typography

**Body and Display Font:** Atkinson Hyperlegible Next (variable, self-hosted), with system-ui as fallback.
**Data Font:** Atkinson Hyperlegible Mono (variable), for dates, feed addresses and "Checked" dates only.

**Character:** One family carries everything, so hierarchy comes from weight and size: heavy 750 headings over an easy 400 body at a generous 18px. Built for legibility first, it suits students reading English as a second language.

### Hierarchy
- **Display** (750, clamp(2.25rem, 3.6vw, 3.5rem), 1.2): page h1s on the hub home and root page. Guide and pathway h1s use clamp(2rem, 1.2rem + 3vw, 3rem).
- **Headline** (750, 2.25rem, 1.2): h2 in guides. Smaller (1.75rem) for section heads on the hub home.
- **Title** (750, 1.75rem / 1.375rem, 1.2): h3 and h4; program and category names.
- **Body** (400, 1.125rem, 1.6): prose, held to 70ch.
- **Label** (650, 0.8125rem to 0.875rem): eligibility marks, relative dates ("in 12 days"), meta lines.
- **Data** (mono, 650): dates such as "1 Feb 2027", right-aligned in their column.

### Named Rules
**The Weight Not Family Rule.** Never add a second sans or a serif; create emphasis with weight (400, 600, 650, 750) and size.
**The Mono Means Data Rule.** Mono appears only on machine-like values: dates, URLs to copy, check stamps. Never on headings or prose.

## Layout

A centred wrap up to 1320px with fluid side padding (clamp(20px, 4vw, 60px)). The width is used, not centred into a narrow column:
- **Hub home at 1440:** a 7:5 grid; the H1, one sentence and "What are you after?" with its eight answers as a two-column ruled index on the left; "Closing next", the six soonest dates, sticky on the right. Below, "All pages" as a full-width ruled index, two equal columns (what changed and how the hub is checked; the visa section and tracker teaser), then a full-width subscribe band.
- **Your list (from 1024):** a 300px sticky rail with the questions, the list on the right. Below 1024 the first question stands above the list and the others fold into "Narrow it down".
- **Guides, pathways, About, Subscribe (from 1200):** three columns: a 200px "On this page" contents column, the text column (70ch plus the margin rule) and a 190px right margin holding the checked state beside the title. From 960 to 1199 the margin column folds under the title; below 960 the contents become a closed "On this page" disclosure above the text.
- **Header:** two tiers from 768 up (logo, hub name and search; then the nav). Under 768 the nav sits in a no-JS "Menu" disclosure that shares a row with the search box; opened, it takes the full width and the search box moves below it.
- **Breakpoints in use:** 1200, 1100, 1024, 960, 768, 480.
- **Rhythm:** a 4px-based scale (4, 8, 12, 16, 24, 32, 48, 64, 96). Sections part with 48 to 64px; rows breathe with 10 to 12px.

## Elevation & Depth

Flat. Depth comes from hairline seams, tinted panels and borders, never from shadow. The one planned exception is the program drawer (M2.4), which floats over the directory.

### Named Rules
**The Seams Not Shadows Rule.** Divide with a 1px Ruled Blue Hairline or a 1.5px border; if something needs to stand out, give it Cover Wash or Blotting Blue, not a shadow.

## Shapes

Gently rounded and consistent: 4px for inline code and table cells, 8px for buttons, inputs and small boxes, 10px for banners, 12px for panels (deadlines, tracker teaser, subscribe band), and a full pill for eligibility marks. Borders are 1.5px for anything framed and 1px for rules. Dotted borders mean "nothing here yet" (empty states) or "not stated" (the unclear mark).

## Components

### Buttons
- **Shape:** gently curved (8px), at least 44px tall, 24px side padding, 600 weight at body size.
- **Primary:** Cover Green fill, white text, optional trailing arrow or leading calendar icon. Hover lifts to #0f6357.
- **Quiet:** paper fill, Ballpoint Blue text and 1.5px border.
- **Focus:** a 3px Ballpoint Blue outline, 2px offset (white on the green footer).

### Eligibility mark
- **Style:** a pill with icon and words in a fixed pair of colours (see Colors), 1.5px border in the text colour; compact size in lists.
- **Rule:** it never appears without its words, and on program pages (M2.3) never without its source link and checked state.

### Panels (call-outs)
- **"Closing next" on the hub home, subscribe band, immigration banner:** 1.5px Cover Green border, paper or Cover Wash fill, 10 to 12px corners, 24px padding.
- **Empty states:** text between dotted Strong Rule borders, saying what will appear and when.

### Ruled index (pathways, guides, sources)
- Rows divided by hairlines; the name in Ballpoint Blue 750 with an underline, the hook in Faded Ink at 0.875rem, a trailing arrow. Hover tints the row Blotting Blue.

### Fact row (FactItem, FactList)
- What the pages say about one thing a student can use: a ruled row at 1rem, with the next date and its label in a 7rem mono column on the left (left out when nothing in the list has a date), then the title as a link to the official page, the rule itself in one or two plain sentences a touch larger (1.0625rem) where the fact is a rule, whom it is for in Faded Ink, what it gives, "You need:", and "First:" in 650 when something comes before applying.
- The last line is quiet: the source, "Read on 24 Dec 2026" and "In the page's own words", which opens the quotes. Our English of a Malay quote says "(our words)".
- Marks only for the exceptions: "Ask first" in the Depends pair, "Not for us" in the US-citizens pair. A plain yes has none.

### Campus pages
- **The way in:** a field in the worry search's form, then every campus as a ruled index, the name on the left and the state in Faded Ink on the right, in three columns from 1024px, two from 700 and one below. The names run down each column, so the alphabet stays readable.
- **A campus:** the guides' three columns; "On this page" lists the cards by their titles, and "Checked" is the day of the oldest reading.

### Worry pages
- One order for all: title in the student's words, a lead of two or three sentences, then "Right now" as the only filled panel (Cover Wash, 1.5px Cover Green, 12px corners, steps at Medium size). Everything after it is quiet prose and ruled rows.
- **Help now** (911, 988): a Cover Green outlined panel, above the title where somebody may be in danger, after the last section elsewhere. The numbers are the largest thing in it.
- **A message you can copy:** closed ruled rows named after whom they are for; open, the blanks as fields in two columns and the message on a sheet with a Strong Rule border.
- **Leave this page:** a quiet button in the right margin from 1200px, a bar at the bottom below that. It never covers a focused field.
- **The second door** on the hub home has the same heading size and ruled row as "What are you after?": equal in rank, not louder.

### Tables in guides
- Ruled cells with a sunk header row. Under 600px a table that doesn't fit stacks: each row is a block between strong rules, its name first, the column names in Label size beside the values. Nothing scrolls sideways.
- Codes with a hyphen (F-1, I-983, E-Verify) never break across lines.

### Inputs
- **Search:** paper fill, Strong Rule 1.5px stroke, 8px corners, with a Cover Green square search button. Focus shows the Ballpoint Blue ring.

- **Answer pills (Your list):** radio buttons as full pills with a 1.5px Strong Rule border, 34px high beside the list and 44px below 1024. The chosen one has Cover Wash, a Cover Green border and a check, and keeps its width.

### Navigation
- Plain links in School Ink at 600; the current page carries a 3px Ballpoint Blue underline. The external mynamsa.org link carries an external icon.

### Signature: the nameplate (FactPlate)
The label on an exercise-book cover: a framed plate of fact rows (what it is, who may apply, the deadline, the official page) with labels on the left and Ballpoint Blue values on the right. Used for each program's key facts in the directory and its drawer (M2.4).

### Guide margin
The 2px Margin Red rule left of the text column, the checked state in the right margin, sources listed at the bottom, then "Last checked … Spotted something wrong? Report a problem".

## Do's and Don'ts

### Do:
- **Do** pair every state with an icon and words: check, lock, info, question; a due re-check uses the alert triangle.
- **Do** put dates in Atkinson Hyperlegible Mono, formatted "1 Feb 2027", with a relative hint ("in 12 days") in Label size.
- **Do** design at 1440 and 1280 first, using the width for side-by-side structure, then check 1024, 768 and 375 with nothing lost.
- **Do** keep prose at 70ch or less and body text at 1.125rem.
- **Do** write empty states that say what will appear and what it waits for.

### Don't:
- **Don't** use shadows, gradients, glass effects or photography; the logo is the only image.
- **Don't** use Margin Red for text, states or warnings.
- **Don't** use colour alone for eligibility, status or freshness.
- **Don't** build a grid of equal cards for pathways or programs; use the ruled index and the nameplate.
- **Don't** add a second typeface family.
