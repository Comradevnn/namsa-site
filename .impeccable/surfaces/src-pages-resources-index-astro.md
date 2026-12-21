---
version: 1
slug: "src-pages-resources-index-astro"
primary_target: "src/pages/resources/index.astro"
related_targets: ["src/layouts/BaseLayout.astro"]
---

# Surface brief: hub home and the hub's shared shell

Scope: `/resources/` (hub home) and the shell every hub page shares (header, footer, tokens). Mode: Operate (the visitor finds a program and its deadline); guides inside the same world are Read.
Audience and job: see PRODUCT.md. Action: open a program, check who may apply, take its deadline to a calendar, follow the official link.
Constraints: static, no JS needed for the shell; empty until volunteers merge the first pull requests, and must say so usefully.
Chosen in a Claude Code session without a decision round (Revnn asked for the design to be chosen and logged).

## Direction contract

THESIS: The hub is a Malaysian exercise book (buku latihan) kept for the student: every program is a filled-in cover nameplate (what it is, who may apply, the deadline, the official page) and every claim carries its checked date in the margin. It refuses the category default: a photo hero over a grid of same-size pathway cards.

OWN-WORLD: Cool exercise-paper white with pale ruled-blue hairlines; ballpoint-blue ink for values, links and dates; the logo's deep green as the cover colour, owning the footer "back cover", primary actions and selection; a soft margin red used only as the guide margin rule. Atkinson Hyperlegible Next throughout, heavy weights for headings; Atkinson Hyperlegible Mono only for dates in columns. Hairline seams, no decorative shadow. Eligibility keeps icon plus words: check (open), lock (citizens/PR only), info (depends), question (not stated).

STORY: The student lands, sees the next deadlines and the six pathways at once, reads eligibility without reading paragraphs, opens a program, and leaves with its deadline in their calendar and the official link.

FIRST VIEWPORT (1440x900): paper header: logo left, nav and search right. Left 7 columns: H1, one sentence, primary action "Find a program", then the six pathways as a ruled index (name, one-line hook). Right 5 columns: the "Next 60 days" nameplate list (date in mono, program, eligibility mark, calendar link) with "Add all deadlines to your calendar"; when empty it says plainly that deadlines appear once volunteers approve the first checks.

FORM: Exercise-book nameplate fact plates with a margin evidence column; position 6 of 7 on the ordered list; seed:df1d277504fe50c1.
Raise (from the airline timetable rack): state is a mark in a fixed cell; the eligibility mark always sits in the same column.
Raise (from the cassette j-card): dates right-aligned tight against the plate's margin.
Raise (from the developer console): panels divide with hairline seams, never shadow (the drawer alone floats).

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
