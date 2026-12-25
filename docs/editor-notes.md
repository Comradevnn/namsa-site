# Editor notes (not site content)

Notes for Revnn and future volunteers. Claude Code adds to the "Verification log" as it resolves `verify` items.

## Carried over from the Content Plan (Oct 9, 2026)
- **Provider scale claims** (INTI's "150+ agreements / 300+ universities" and similar) come from the providers' own marketing. The page attributes them ("by its own count") rather than stating them as fact.
- **Sunway–ASU:** both presidents confirmed it in press coverage, but no ASU-hosted page naming Sunway turned up. The page calls it a partnership with defined credit transfer and avoids "guaranteed admission".
- **Iowa State:** the exact ADTP–Malaysia page URL still has to be added (inline TODO in `pathways/cc-adtp-transfer.md`).
- **Malaysian fee figures** are approximate and partly from aggregators citing provider fee schedules.
- **Contacts:** every pillar shows "To be announced". Adding names takes five minutes once they're known: set `contact` in each page's frontmatter.
- **Essay examples:** the Pillar 1 essay section stays generic. Whether to feature Revnn's own essays or a contributor's is still an open call.

## Changes made on 2026-12-21
- **Duration of status:** the Study Abroad and Exchange notes now say "F-1 rules have been changing quickly" and point to the live tracker, instead of describing the Sept 2026 injunction. The rule was vacated on Nov 16, 2026, and the tracker holds the details.
- **Visa renewal:** Study Abroad, Exchange and Travel & visas now say to plan renewals in Kuala Lumpur, because of the State Department's country-of-nationality-or-residence guidance (Sept 2025) and in-person interviews for most applicants.
- **CPT:** the research page notes that CPT policy has been in flux, links to the tracker, and adds a link to Working on F-1.
- **New:** the Immigration & Status landing page and six guides. An F-1 transfer note was added to Pillars 1 and 2, and F-1 notes to Pillar 3.
- **v2 (free-first):** all internal links now use `/resources/…` paths, matching today's Wix Resources URL. "Get an email" became calendar and RSS subscriptions (new `subscribe.md`). The About page describes the checker as rule-based rather than AI. The new `root.md` is a placeholder landing page for NAMSA's future site.

## Open decisions for Revnn
- Should pillar pages show the pillar rep's name and email, or route everything to a single NAMSA address?
- Does Welfare & Advocacy have its own email, or should `secretariat@mynamsa.org` stay the contact? Who reads it, and how often?
- Is NAMSA a 501(c)(3), an international equivalent, fiscally sponsored, or a student org? This decides eligibility for Claude for Nonprofits and the Bright Initiative (from the Cal Hacks doc).
- Should the hub get Malay or Mandarin versions later? The UI strings are kept in one place to make that easier.

## Verification log
- 2026-12-21 · cc-adtp-transfer#1 · https://admission.universityofcalifornia.edu/admission-requirements/transfer-requirements/uc-transfer-programs/transfer-admission-guarantee-tag.html · changed · dropped the CS/engineering example, added San Diego to non-participants
- 2026-12-21 · cc-adtp-transfer#2 · https://tap.ucla.edu/about-tap-transfer-and-admission · changed · two-year minimum kept, "six honors courses" now "honors coursework"
- 2026-12-21 · cc-adtp-transfer#3 · https://admission.universityofcalifornia.edu/counselors/preparing-transfer-students/transfer-credit-practice.html · ok · no change
- 2026-12-21 · cc-adtp-transfer#4 · https://admission.universityofcalifornia.edu/how-to-apply/applying-as-a-transfer/ · changed · UC application window now Oct 1–Nov 30; Jan 31 TAU ok
- 2026-12-21 · cc-adtp-transfer#5 · https://admission.universityofcalifornia.edu/ · ok · no change
- 2026-12-21 · cc-adtp-transfer#6 · Columbia CDS (PDF unreadable) · not confirmed · removed the ~30% / 52% figures, kept a general sentence
- 2026-12-21 · cc-adtp-transfer#7 · https://www.sps.nyu.edu/join/undergraduate-admissions/tuition-and-financial-aid/daus-scholarships.html · ok · no change
- 2026-12-21 · cc-adtp-transfer#8 · https://as.cornell.edu/admissions/admissions-requirements-and-process · changed · Cornell Transfer Option reworded as not an offer of admission; Yale/Harvard five years, Brown six or more; dropped Cornell volume claim
- 2026-12-21 · cc-adtp-transfer#9 · https://www.iastate.edu/admission-and-aid/admissions/international-admissions/american-degree-transfer-program · ok · added "check the page for current terms"
- 2026-12-21 · cc-adtp-transfer#10 · https://poweredby.asu.edu/sunway-university-powered-by-asu · changed · kept "partnership", noted ASU admission requirements, removed "since March 2024"
- 2026-12-21 · cc-adtp-transfer#11 · https://university.taylors.edu.my/en/study/undergraduate/liberal-arts-and-sciences/adp.html · changed · removed "Running since" column and unconfirmed provider years and fees; Taylor's fee range attributed
- 2026-12-21 · cc-adtp-transfer#TODO · https://www.iastate.edu/admission-and-aid/admissions/international-admissions/american-degree-transfer-program · ok · inline TODO already replaced by the Iowa State link (not touched)
- 2026-12-21 · university-transfer#1 · https://transferology.com · not confirmed · dropped "400+", "free" and "run by CollegeSource"; neutral description kept
- 2026-12-21 · university-transfer#2 · https://www.commonapp.org/transfer · ok · added as a source
- 2026-12-21 · university-transfer#3 · https://coalitionforcollegeaccess.org/transfer-students · ok · added as a source
- 2026-12-21 · university-transfer#4 · https://admission.universityofcalifornia.edu/ · changed · UC statement only; dropped the CSU claim
- 2026-12-21 · summer-programs#1 · https://foothill.edu/foothill-connect/stanford-summer-session.html · ok · reworded; added that the class isn't guaranteed to transfer
- 2026-12-21 · summer-programs#2 · https://cccp.ucla.edu/?p=141 · changed · dropped "11 programs" and "hundreds"
- 2026-12-21 · summer-programs#3 · https://engineering.berkeley.edu/tte · changed · TTE now described as on indefinite hiatus
- 2026-12-21 · summer-programs#4 · https://www.fullerton.edu/projectraise/community-college-students/ure/ · ok · added "International students aren't eligible"; dropped "eight-week"
- 2026-12-21 · summer-programs#5 · Cornell CU Research Transfer (site unreachable) · not confirmed · removed the bullet
- 2026-12-21 · summer-programs#6 · https://summer.harvard.edu/high-school-programs/pre-college-program/cost-and-financial-aid/ · changed · Harvard and Columbia aid limits stated separately
- 2026-12-21 · study-abroad#1 · https://ciee.org/go-abroad/college-study-abroad/blog/how-much-does-it-cost-study-abroad-2026 · changed · dropped "2026"; attributed to CIEE's cost guide as estimates
- 2026-12-21 · study-abroad#2 · https://www.iesabroad.org/scholarships-aid · changed · removed "last year"; removed the "explicitly open to non-US citizens" claim
- 2026-12-21 · study-abroad#3 · https://www.aifsabroad.com/newsroom/first-cohort-of-community-college-access-scholarship-ccas-recipients-announced-by-aifs-forum-on-education-abroad · changed · dropped the May 2027 end date; first awarded for Spring and Summer 2027
- 2026-12-21 · study-abroad#4 · https://as.sbcc.edu/studyabroad/about.php · ok · no change (source added)
- 2026-12-21 · study-abroad#5 · AIFS regional consortia · not confirmed · removed the four consortia, kept a general line
- 2026-12-21 · study-abroad#6 · provider list · changed · removed Arcadia and ISA; CEA CAPA kept (needs JavaScript, link checker covers it); IFSA named in full
- 2026-12-21 · exchange-programs#1 · https://www.isepstudyabroad.org/ · changed · "member universities in more than 50 countries"; dropped "300+" and "up to 10"
- 2026-12-21 · exchange-programs#2 · https://uceap.universityofcalifornia.edu/ · changed · "programs in 40+ countries"; dropped 115 and 42
- 2026-12-21 · exchange-programs#3 · https://catalog.csun.edu/about/the-california-state-university-international-programs/ · changed · "70+ universities in 18 countries"; dropped $6,838
- 2026-12-21 · exchange-programs#4 · https://nse.org/ · not confirmed · removed the 1968 and 125,000+ sentence
- 2026-12-21 · exchange-programs#5 · https://www.csuohio.edu/international/reciprocal-international-exchanges · changed · Cleveland State $150 a term and Iowa $400 per program kept; UT Austin example and source removed
- 2026-12-21 · undergraduate-research#1 · https://www.nsf.gov/funding/opportunities/research-experiences-undergraduates-reu/nsf23-601/solicitation · changed · kept ~$700/week attributed to NSF; dropped 8–10 weeks and housing
- 2026-12-21 · undergraduate-research#2 · https://etap.nsf.gov/ · changed · ETAP described as a system some REU sites use
- 2026-12-21 · undergraduate-research#3 · https://cra.org/cra-wp/dreu/ · changed · DREU restricted to US citizens, permanent residents and nationals, stated plainly
- 2026-12-21 · undergraduate-research#4 · https://ceee.colorado.edu/programs/reccs · changed · RECCS five-state scope; US citizens and permanent residents only
- 2026-12-21 · undergraduate-research#5 · https://www.cshl.edu/education/undergraduate-research-program/ · ok · any nationality; non-US students need full-time US enrollment; dropped "10-week"
- 2026-12-21 · undergraduate-research#6 · https://sfp.caltech.edu/undergraduate-research/programs/surf/eligibility_requirements · changed · open on campus; JPL limited to US citizens and permanent residents
- 2026-12-21 · links · F-1 regulations (8 CFR 214.2) https://www.ecfr.gov/current/title-8/chapter-I/subchapter-B/part-214/section-214.2 · ok · URL kept; bots are blocked
- 2026-12-21 · links · OPT for F-1 students (USCIS) · ok · no change
- 2026-12-21 · links · STEM OPT Hub · ok · no change
- 2026-12-21 · links · SEVP Portal help · ok · no change
- 2026-12-21 · links · US Embassy Kuala Lumpur: visas https://my.usembassy.gov/visas/ · ok · kept; 403 to bots
- 2026-12-21 · links · Visa reciprocity: Malaysia (travel.state.gov) · ok · kept; 403 to bots
- 2026-12-21 · links · Duration of status litigation (Presidents' Alliance) · ok · no change
- 2026-12-21 · links · Consulate General of Malaysia, Los Angeles · changed · new URL https://www.kln.gov.my/web/usa_los-angeles/travel_advisory; note now covers consular services and the states covered
- 2026-12-21 · links · Consulate General of Malaysia, New York · changed · new URL https://www.kln.gov.my/web/usa_new-york/home; dropped the "northeastern states" claim
- 2026-12-21 · links · MACEE · changed · label and note no longer claim EducationUSA advising
- 2026-12-21 · links · Avoid scams · changed · new URL https://www.uscis.gov/avoidscams (old URL was 404)

- 2026-12-21 · after-graduation#1 · https://studyinthestates.dhs.gov/students/maintaining-status · ok · 60-day grace period confirmed ("F students have 60 days after completion of your program."); the (f)(5)(iv) cite in the old note was wrong and isn't used in the copy; source added.
- 2026-12-21 · after-graduation#2 · https://www.uscis.gov/working-in-the-united-states/temporary-workers/h-1b-specialty-occupations/extension-of-post-completion-optional-practical-training-opt-and-f-1-status-for-eligible-students · ok · cap-gap to April 1 confirmed; added as a source.
- 2026-12-21 · after-graduation#3 · https://www.uscis.gov/working-in-the-united-states/h-1b-specialty-occupations · changed · cap-exempt employers confirmed ("are not subject to this numerical cap"); "can file at any time of year" isn't on the page, so it became "the annual H-1B cap doesn't apply to them".
- 2026-12-21 · after-graduation#4 · https://www.uscis.gov/working-in-the-united-states/h-1b-specialty-occupations · ok · URL resolves; added as a source.
- 2026-12-21 · getting-help#1 · https://www.kln.gov.my/web/usa_washington/home · changed · the Embassy page lists +1 (202) 375 4396 "(FOR EMERGENCIES ONLY)" as its own line, not an Education Malaysia 24/7 hotline; copy now says so. The Education Malaysia email stays attributed to NAMSA's list; it needs a person to confirm (placeholder `education-malaysia-contacts`).
- 2026-12-21 · getting-help#2 · https://www.mynamsa.org/resources · needs a person · the general email stays; whether Welfare & Advocacy has its own address is placeholder `welfare-contact`.
- 2026-12-21 · getting-help#3 · https://www.uscis.gov/avoidscams · changed · the old avoid-scams URL is 404; the current USCIS page added as a source.
- 2026-12-21 · maintaining-status#1 · https://www.uscis.gov/policy-manual/volume-2-part-f-chapter-3 · ok · 12 credits for undergraduates ("Undergraduate study at a college or university consisting of at least 12 semester or quarter hours") and the one-class/three-credit online limit confirmed; 10-day reporting confirmed at https://studyinthestates.dhs.gov/sevp-portal-help/maintain-information/opt-student-reporting-requirements ("International students must report the following changes to their DSO or via the SEVP Portal within 10 days"); 60-day grace period as above. Sources added.
- 2026-12-21 · transferring-schools#1 · https://www.ice.gov/sevis/f1-transfers · changed · ICE: "The student must start attending classes within five months of the last day he or she attended classes"; copy now measures from the last day attended.
- 2026-12-21 · transferring-schools#2 · https://www.ice.gov/sevis/f1-transfers · ok · 15 days after the program start date confirmed; ICE page added as a source.
- 2026-12-21 · travel-and-visas#1 · https://studyinthestates.dhs.gov/schools/report/maintaining-accurate-sevis-records · ok · one year while studying and six months on post-completion OPT; added as a source.
- 2026-12-21 · travel-and-visas#2 · https://travel.state.gov/content/travel/en/News/visas-news/interview-waiver-update-sept-18-2025.html · ok (source only) · the copy gives no exact date; the State Department update (Sept 18, 2025, from the search index; travel.state.gov blocks bots) added as a source. The in-person-interview fact matches the 2026-12-21 policy check (HANDOFF §19).
- 2026-12-21 · travel-and-visas#3 · https://my.usembassy.gov/visas/ · ok (blocks bots) · kept; listed for the link checker's exclusions.
- 2026-12-21 · working-on-f1#1 · 8 CFR 214.2(f)(9)(i) (eCFR) · ok · "Employment authorized under this paragraph (f)(9)(i) must not exceed 20 hours a week while school is in session".
- 2026-12-21 · working-on-f1#2 · https://studyinthestates.dhs.gov/sevis-help-hub/student-records/fm-student-employment/curricular-practical-training-cpt · ok · full academic year first; "One year of full-time CPT eliminates a student's eligibility for OPT."; source added.
- 2026-12-21 · working-on-f1#3 · https://studyinthestates.dhs.gov/sevis-help-hub/student-records/fm-student-employment/f-1-optional-practical-training-opt · ok · 12 months per level, 30 days after the DSO recommendation, "It cannot be more than 60 days after the Program End Date."; source added.
- 2026-12-21 · working-on-f1#4 · https://studyinthestates.dhs.gov/stem-opt-frequently-asked-questions · ok · E-Verify and Form I-983 confirmed; 24 months on the STEM OPT Hub; source added.
- 2026-12-21 · working-on-f1#5 · USCIS OPT page and STEM OPT Hub · ok · both resolve.

### Summer and research for students at any US school (M1.4b, 2026-12-21)
Both pages now put what students at any US college can apply to first, and label what is for community college students only. No program was added; each one named was confirmed in the M1.1 checks above, and these points were checked again at the official pages:
- 2026-12-21 · summer-programs · https://cccp.ucla.edu/?p=141 · changed · added that CCCP is for California community college students who are California residents, and that students on an F-1 or other US visa aren't eligible
- 2026-12-21 · summer-programs · structure · changed · "Open to students at any US college" comes first; the pipelines are under "For community college students only"; the pre-college aid note is labelled for high school students
- 2026-12-21 · undergraduate-research · https://sfp.caltech.edu/undergraduate-research/programs/surf/eligibility_requirements · changed · SURF takes visiting students from other colleges; international students at another US school need off-campus work authorization approved before SURF begins
- 2026-12-21 · undergraduate-research · https://cra.org/cra-wp/dreu/ · changed · DREU encourages community college and four-year college students
- 2026-12-21 · undergraduate-research · structure · changed · programs grouped as open to international students, US citizens and permanent residents only, and community college students only; the intro no longer says programs are built for international students

### Official URLs for the seed programs (M2.2 slice 1, 2026-12-21)
The 18 seed programs without an official URL were looked up from their `findHint`. Each URL is a page on the running organisation's own site; the outcome is also in each program's `urlCheck` in `data/seed/programs.seed.json`.
- Set and seeded as drafts (13): mayo-surf, rockefeller-surf, csuf-ure, reccs-colorado, uncw-ccure, stanford-foothill-summer, ucla-cccp, uc-tag, ucla-tap, uc-transfer-application, iowa-state-adtp, nyu-daus-cctop, cornell-transfer-option.
- Left out (5): janelia-usp (Janelia says the program was not run in Summer 2023), leadership-alliance-sreip (no SR-EIP page with eligibility found), berkeley-tte (on indefinite hiatus), cornell-cu-research-transfer (no page found; the likely successor's site did not resolve), aifs-forum-ccas (only a press release found).
- Worth knowing for review: UC's Fall 2027 transfer filing period is October 1 to November 30; NYU's CCTOP scholarship is for US citizens and permanent residents; UCLA CCCP excludes students on an F-1 or other US visa.

### Watched sources (M2.2 slice 3, 2026-12-21)
All 16 sources in `data/seed/sources.seed.json` were loaded once. 13 load and are the right page for their label; the Federal Register API answers the documented query without a key. 3 are on hosts that refuse automated requests (travel.state.gov twice, my.usembassy.gov), so the watcher lists them for a manual check. Each result is in the source's `urlCheck`.

### Policy items (M2.2 slice 2, 2026-12-21)
Each item's evidence is in its `verificationNotes` in `data/seed/policy-items.seed.json`. All 11 stay unpublished.
- Confirmed at the Federal Register (API): `opt-fees-proposal` (proposed), `h1b-cap-petition-fee-proposal` (proposed; the summary now follows the rule's own wording), `h1b-weighted-selection` (in effect), `entry-restrictions-39-countries` (in effect). Federal Register documents were added as official sources.
- Set to `unclear` because the status was seen only through trackers: `ds-fixed-admission-rule` (court vacatur), `cpt-sevp-guidance-2026` (broadcasts and court stay), `h1b-100k-payment` (court rulings). On 2026-12-25 `ds-fixed-admission-rule` went back to `vacated`: ICE's own page for students states the court order of November 16, 2026.
- Set to `unclear` because the official host refuses automated requests: `visa-interview-waiver-narrowed`, `online-presence-review`, `visa-integrity-fee`.

**Manual checks needed** (a person, or the pipeline's browser fetch in M3.1; `PLACEHOLDER: crawl-blocked`): the court orders for the D/S rule, the CPT broadcasts and the $100,000 payment; travel.state.gov and my.usembassy.gov pages for the visa items.

### Review fixes to the copy (M1.7, 2026-12-21)
A fresh review of the built pages asked for these. Policy statements in the guides are now dated, and anything not confirmed at an official source was taken out rather than attributed.
- 2026-12-21 · working-on-f1 (CPT caution) · secondary sources only · changed · the August 2026 SEVP guidance and the Nov 17 court pause were seen only through trackers, so the specifics came out; the caution now says the current federal guidance couldn't be confirmed at an official source as of Dec 21, 2026, that schools may handle it differently, and to ask the DSO. Re-check when the policy item `cpt-sevp-guidance-2026` is confirmed.
- 2026-12-21 · working-on-f1 (OPT fees) · https://www.federalregister.gov/api/v1/documents/2026-20660.json · ok · proposed rule of Oct 8, 2026 confirmed: "$70,000 for initial OPT; and $30,000 for any subsequent OPT"; the rule text says schools pay, STEM OPT counts as subsequent OPT, and the fee applies to DSO recommendations dated on or after a final rule's effective date. No final rule found (Federal Register search, Dec 21, 2026); dated "As of Dec 21, 2026".
- 2026-12-21 · after-graduation (fees) · https://www.federalregister.gov/api/v1/documents/2026-17324.json · changed · "courts have blocked" the $100,000 payment isn't confirmed at an official source, so it came out; the paragraph names the September 2025 proclamation and DHS's Aug 25, 2026 proposal of "a $103,265 fee, payable at the time of filing, for all H-1B cap-subject petitions" (no final rule found), and says the payment's current status couldn't be confirmed as of Dec 21, 2026.
- 2026-12-21 · study-abroad (visa renewal) · matches travel-and-visas · changed · "generally not an option" overstated the State Department guidance; now "no longer encouraged and may be harder", as in Travel & visas.
- 2026-12-21 · study-abroad (scholarships) · structure · changed · the Gilman, Freeman-ASIA and Fund for Education Abroad citizenship limit moved to the top of "Programs worth knowing" (limits stated early).
- 2026-12-21 · summer-programs, undergraduate-research · structure · changed · removed "The live list below shows ..." until the program list renders (M2.5 shows that line with the list).
- 2026-12-21 · immigration landing, study-abroad, exchange-programs · wording · changed · "changing quickly" became "changed several times since 2025" (neutral, no prediction).
- 2026-12-21 · getting-help, about · placeholders · changed · `PLACEHOLDER` markers added beside the Education Malaysia contacts, the Welfare & Advocacy address and the contact email, so `npm run placeholders` lists them; editor comments are stripped from built pages.

### Link-checker notes
Sites that block bots; exclusion candidates for M4.3:
- ecfr.gov
- my.usembassy.gov
- travel.state.gov
- transferology.com
- calstate.edu

**M7.1 spot check, 2026-12-21** (ten facts drawn at random, plus every external link):
- Confirmed: the five-month rule (Study in the States), who files an H-1B petition and the OPT filing window (USCIS), the $350 I-901 fee (ICE), and the OPT and H-1B fee proposals (Federal Register).
- after-graduation · https://www.uscis.gov/working-in-the-united-states/h-1b-specialty-occupations · changed · USCIS's page now gives the June 8 and July 24, 2026 court orders on the $100,000 payment, so the guide says so and links to it.
- travel-and-visas · https://studyinthestates.dhs.gov/schools/report/maintaining-accurate-sevis-records · changed · the six-month travel signature is for post-completion OPT; the page gives a "1-year validity period" for "F-1 travel in all circumstances other than post-completion OPT".
- ds-fixed-admission-rule (draft) · the August 28, 2025 row now links to the proposed rule itself, document 2025-16554.
- Not reachable by a robot today: the $185 visa fee and the home-country interview rule (travel.state.gov refuses them). `HANDOFF.md` §19 records both as read on that site on 2026-12-21.
- Links: 129 checked, two dead ones replaced (National Student Exchange's fees page, Caltech WAVE).
- 2026-12-21 · travel-and-visas · https://www.federalregister.gov/d/2025-23570 · changed · the 39-country statement now has its date and source; counted in the proclamation (19 full, 20 partial), Malaysia not named, no later proclamation on the subject found through the Federal Register API
- 2026-12-21 · after-graduation · https://www.federalregister.gov/d/2026-17324 · changed · the proposed $103,265 fee now links to its notice (published Aug 25, 2026, still a proposal)
