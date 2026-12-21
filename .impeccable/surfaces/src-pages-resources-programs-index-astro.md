---
version: 1
slug: "src-pages-resources-programs-index-astro"
primary_target: "src/pages/resources/programs/index.astro"
related_targets: ["src/components/ProgramRow.astro","src/components/ProgramFacts.astro"]
---

# Surface brief: programs directory

Scope: `/resources/programs/` (list, filters, `?p=<slug>` drawer). Mode: Operate (the visitor finds a program they can apply to and its deadline).
Audience and job: see PRODUCT.md. Action: narrow the list, open a program, check who may apply and the quote it rests on, take the deadline, follow the official link.
Constraints: static build, CSP `script-src 'self'` (the filter island is an external script); works without JS (full list, every fact reachable); only published programs that pass the display rule render; empty until volunteers merge the first pull requests, and must say so usefully.
Chosen in a Claude Code session without a decision round (the owner asked for design choices to be made and logged). The roll ran degraded (offline, no challengers).

## Direction contract

THESIS: The directory is the student's homework diary of deadlines: programs are grouped under the month their next deadline falls in, each row's date written in a mono margin column, so the list reads as "what closes when". It refuses the category default: a grid of equal program cards with filters hidden behind a button.

OWN-WORLD: The established exercise-book world (DESIGN.md): paper, ruled-blue hairlines between rows, ballpoint-blue names and dates, cover-green only on buttons and the selected filter state, eligibility marks in their fixed colour pairs, the nameplate (FactPlate) for a program's full facts. The drawer is the one floating surface.

STORY: The student sees how many programs fit, narrows by pathway and "Open to F-1 students", reads each row's eligibility, source and checked state without opening anything, opens one to read the quoted rule and every deadline, and leaves through the official page.

FIRST VIEWPORT (1440x900): header; a 280px sticky filter column on the left (search, "Open to F-1 students only", pathways, F-1 label, CC-friendly, paid, deadline window, application status, sort, reset); on the right the H1, one sentence, the live result count, then month groups ("January 2027") of ruled rows: date column (mono date, relative hint), name and org with pathway, compact eligibility badge with source and checked state, cost or stipend, and "Official page" one tap away at the row's right.

FORM: Month-grouped deadline ledger with a filter rail; position 3 of 7 on the ordered list (dealt lead, position 7, eligibility lanes, set aside: it breaks the single deadline order HANDOFF §8 requires); seed:f67863683900f2be.
Raise (from position 2, master-detail): the drawer opens beside the list at PC width and keeps the list visible behind it.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
