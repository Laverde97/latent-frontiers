# Course ledger

One line per finished batch. All content is pending human review. In the
development branch it is served by the local preview (`EFL_PREVIEW_DRAFTS=1`); the
beta release has it in `data/`.

| Level | Weeks | Lessons | Challenges | Real videos (practice) | Exam (forms) |
|---|---|---|---|---|---|
| A1 | 1–4 | 20 / 20 | 4 / 4 | 4 / 4 | A, B |
| A2 | 5–8 | 20 / 20 | 4 / 4 | 4 / 4 | A, B |
| B1 | 9–14 | 30 / 30 | 6 / 6 | 6 / 6 | A, B |
| B2 | 15–20 | 30 / 30 | 6 / 6 | 6 / 6 | A, B |
| C1 | 21–26 | 30 / 30 | 6 / 6 | 6 / 6 | A, B |
| **Total** | **26** | **130 / 130** | **26 / 26** | **26 / 26** | **5 exams, 10 forms** |

Assessment videos: 10 / 10 (one per form). Distinct real videos: 36.

## Batches

| Date | Batch | Checks |
|---|---|---|
| 2026-12-23 | Engine: audio failure handling, "not assessed" items, locked exam scoring, whole-video activities, structure 2 lessons, loading by week and level, draft preview, course compiler | validator OK; 124 unit tests; 37 related browser tests (simulated speech and microphone) |
| 2026-12-23 | Weeks 2, 5, 9, 15 and 21 with their challenges and one real video each (VOA lessons 8 and 24; TED: Treasure, Ryan, Forsyth) | validator OK; every lesson and video activity completed in the browser with simulated speech; site, audit and no-placeholder tests 29/29 |
| 2026-12-23 | Weeks 3 and 4 with challenges; videos for weeks 1, 3, 4, 6, 7 and 8 (VOA lessons 1, 12, 30, 17, 47, 48) | validator OK; 12 lessons and 6 video activities completed in the browser (simulated speech) |
| 2026-12-23 | Weeks 6, 7 and 8 with challenges | validator OK; 18 lessons completed in the browser (simulated speech) |
| 2026-12-23 | A1 exam videos; A2 exam, forms A and B; exam practice mode; lesson links for missed answers | validator OK; 129 unit tests; both forms of A1 and A2 completed in the browser, plus practice and "video unavailable" |
| 2026-12-23 | B1 weeks 10–14 with challenges and videos; B1 exam, forms A and B | validator OK; every lesson, video and both exam forms completed in the browser (simulated speech) |
| 2026-12-23 | B2 weeks 16–20 with challenges and videos; B2 exam, forms A and B | validator OK; every lesson, video and both exam forms completed in the browser (simulated speech) |
| 2026-12-23 | C1 weeks 22–26 with challenges and videos (TED: Goldacre, Veitch, Harford, Fry, Russell); C1 exam, forms A and B | validator OK; every lesson, video and both exam forms completed in the browser (simulated speech) |
| 2026-12-23 | Draft exclusion: the A1 exam and four scripted scenes, still marked as draft, moved out of the published `data/` folder; `_tests/check-site.mjs` checks the generated site | clean on the real `_site`; rejects a tampered copy with a draft, private material and a service token |
| 2026-12-23 | Live check of the sources: the 36 pages answer (HTTP 200) and the 36 videos play | player events only: 12 VOA videos on VOA's own page, 18 TED talks in the embedded player inside the app, 6 TED exam talks in the official player opened directly. Nobody has confirmed the sound by ear |
| 2026-12-23 | Final verification | validator OK; 129 unit and 18 database tests; browser: 76 on the published version and 227 on the drafts. In the full draft run 225 passed and 11 failed: nine were scripted or planned scenes wrongly included in the real-video test (now excluded; the four scripted ones have their own tests), and two were outdated tests, corrected and passed when rerun |
| 2026-12-23 | Audit: all weeks and exams read; two blind passes (3,021 and 637 questions); 36 videos against their exact edition; learner journeys; fair answer order, quoted evidence after a mistake, more dictation in B1–C1 | validator OK; 132 unit and 18 database tests; full browser suites, drafts and published version; details in `audit/FINDINGS.md` |
| 2026-12-23 | Adaptive vocabulary review (`b018c7f`): daily quota for 15, 30 and 60 minutes, waiting list for new words, difficult words first, spoken recall from the meaning; simulator of the 26 weeks | unit: 8 new tests, and the 5 related files passed before the last small change to the waiting list; browser with drafts: 41 / 41 in audit, cinema, today and repeat. Full suites run in the next batch |
| 2026-12-23 | Beta 1.0 prepared, not published: notices on every screen, licences page, six answer disagreements settled, review-load report, public README and release notes; two defects fixed (one line marked a scene as watched; inaccurate text about browser voices) | on the generated beta site: 309 browser and 138 unit tests; 18 database tests; validator, site and release checks OK |
