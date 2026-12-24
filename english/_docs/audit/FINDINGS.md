# Audit findings

Audit of 2026-12-23, by Claude (AI) with independent AI reviewers. **No teacher
or examiner took part.** The course is not certified or professionally validated.

## How it was done

1. **Reading.** Every source file of weeks 1–26 and of the five exams was read
   with its key. From week 5 on it was a condensed view with the English, the
   key and the explanations. There, the Spanish was checked by the reviewers and
   by automatic searches, not line by line.
2. **First blind pass.** Five independent AI reviewers, one per level, answered
   3,021 questions without the key: 3,016 agreed with it. They also raised 521
   flags. Every flag was decided one by one.
3. **Second blind pass.** The 637 questions changed by the audit were answered
   again, without the key: 636 agreed. Another 61 flags were decided.
4. **Measurements.** `_tests/audit-course.mjs`, before and after.
5. **Videos.** See [VIDEO_VERIFICATION.md](VIDEO_VERIFICATION.md).
6. **Levels.** See [CEFR_ALIGNMENT.md](CEFR_ALIGNMENT.md).

Agreement between AI models shows that a key is consistent. It doesn't show that
a real learner will find the question clear.

## Before and after

| Measure | A1 | A2 | B1 | B2 | C1 |
|---|---|---|---|---|---|
| Right option clearly the longest, lessons (%) | 17 → 7 | 19 → 1 | 25 → 0 | 31 → 0 | 26 → 0 |
| The same, exams (%) | 13 → 5 | 15 → 2 | 36 → 2 | 27 → 0 | 5 → 0 |
| Right option shown last (%; fair is 33) | 53 → 31 | 53 → 33 | 54 → 33 | 43 → 35 | 52 → 35 |
| Questions that explain nothing after a mistake | 139 → 0 | 95 → 0 | 57 → 0 | 157 → 0 | 267 → 0 |
| Dictations | 42 → 42 | 36 → 36 | 30 → 42 | 20 → 34 | 7 → 32 |

## Fixed

| # | Finding | Severity | Evidence | Commit |
|---|---|---|---|---|
| F1 | The right option was shown last about half of the time. The shuffle avoided the original order, and the sources list the right option first | High | Position measured over 1,648 lesson questions (weeks 2–26); now tested per level | `a54be22` |
| F2 | The right option was often the longest one, so a learner could guess | High | `audit-course.mjs`; limits now enforced | `8295812` to `cff1535` |
| F3 | 715 questions gave no explanation after a mistake. Listening and reading questions now quote the line that proves the answer | High | `audit-course.mjs` | `8295812` to `cff1535` |
| F4 | Questions with two right options, or gaps whose key rejected a natural answer | High | Blind passes and reading; full forms and contractions are now equal | `8295812` to `a54be22` |
| F5 | Answers not supported by the text, or a text that contradicted itself | High | Reading (for example, w23–w26 and the second pass) | `a3233b7` to `a54be22` |
| F6 | Factual errors: origin of the "four-hour target", the definition of a p-value, how a vaccine monitor is read | High | Reading | `906aad7` |
| F7 | The A1 exam tested topics that A1 never teaches (weather, clothes, months, headache) | High | Exam compared with weeks 1–4 | `cff1535` |
| F8 | Nine video items didn't match the exact edition | High | VIDEO_VERIFICATION.md | `0a5bf0c` |
| F9 | Truncated or wrong grammar notes, and one invented expression | High | Reading | `a3233b7`, `ee0c3bc` |
| F10 | In guided dialogues, the best reply was always the first | Medium | Reading of the app | `8295812` |
| F11 | Exam listening at A1 was one short sentence, and the wrong options were never heard | Medium | Reading | `cff1535` |
| F12 | Few grammar items in the A1 and A2 exams | Medium | Two more per form | `cff1535` |
| F13 | Dictation almost disappeared from B2 to C1 | Medium | `audit-course.mjs` | `cff1535` |
| F14 | Spanish from Spain in support for Latin American learners | Medium | Automatic search and reading | `8295812` to `cff1535` |
| F15 | IPA with two notations for American English | Low | 137 forms converted | `cff1535` |
| F16 | Glossaries with words that weren't in the text | Low | 142 candidates checked | `8295812` to `906aad7` |
| F17 | "No data sent to any server" on the home page, although videos load from their publishers | Medium | App and text compared | the commit that adds this file |
| F18 | The licences page didn't mention the VOA and TED players | Medium | Page and course compared | the commit that adds this file |
| F19 | On a phone, the page header filled the first screen of every lesson and activity | Medium | Journeys, 5 levels × 8 screens × 2 sizes (`_tests/journey.mjs`) | the commit that adds this file |
| F20 | The word list of a level was up to 110 phone screens long | Medium | The same journeys; now 24 words at a time | the commit that adds this file |
| F21 | A review stopped after 20 cards with no way to go on | Low | Reading of the app; now "Review 20 more" | the commit that adds this file |
| F22 | B2 and C1 lessons said "Prior knowledge: none" | Low | Journeys | the commit that adds this file |
| F23 | Diagnostic: four keys stood out by their length, and one B2 word was too easy | Low | Reading of the 40 questions | the following commit |
| F24 | The review queue outgrew every session (was O3) | Medium | Simulation of 26 weeks, 11 learner profiles: [REVIEW_LOAD.md](REVIEW_LOAD.md) | `b018c7f` |
| F25 | In a scripted scene, playing one line marked the whole scene as watched | Medium | A test that failed only sometimes; now checked every time | Beta 1.0 |
| F26 | The licences page said that voices never send anything to a server. Some browser voices are online services | Medium | Page compared with how Chrome and Edge voices work; corrected there, in Settings and in PRIVACY.md | Beta 1.0 |

## Answer disagreements

The six questions where a blind reviewer and the key differed, one by one. All
are settled by Claude (AI); a teacher should confirm them.

| Question | Reviewer said | Key | Decision |
|---|---|---|---|
| `w02-l4/s6/q1` | Thursday | on Thursday | **Both accepted.** "Thursday night" without *on* is natural American English |
| `w12-l2/s5/q5` | Write down the number otherwise… | Write the number down otherwise… | **Both accepted.** The particle can go before or after the noun |
| `w09-l2/s2/g1` | Have | Haven't | **Key kept.** The echo of a sentence with *never* is negative: "Haven't you?" The app explains it to whoever writes "Have" |
| `w17-l3/s3/l2` | Declan, by phone | Sunita, with the app | **Question replaced** during the audit. It asked who found "the real explanation", and two characters found part of it. Now: "How do they find the driver?" |
| `w21-l4/s5/q4` | The new study sheds light on memory. | The study sheds new light on memory. | **Sentence replaced** during the audit: both orders were right. The new one has a single order |
| `w21-l1/s2/l4` (second pass) | Working at night in winter | Wanting it to be true | **Key kept.** The speaker says it: "the mistake wasn't in the data. It was in how much I'd wanted it to be true" |

## Open

| # | Finding | Severity | Why it is open |
|---|---|---|---|
| O1 | No human has reviewed the course | High | Needs a qualified teacher |
| O2 | Nobody has confirmed the sound on real speakers. All listening except the videos uses the browser's computer voices, which vary by device and do prosody and irony badly | High | Needs a person; recorded voices would be a new project |
| O4 | Speaking and writing are self-rated or checked mechanically | Medium | By design; honest labels are shown. Real evidence needs a teacher or examiner |
| O5 | Exam listening from B1 to C1 has one speaker and one question about the main idea per item | Medium | Dialogues and several questions per recording would change the exam |
| O6 | Exam speaking is a monologue with follow-up questions, not a conversation | Medium | Needs a second person |
| O7 | C1 words come back in only 12 % of cases in a later week (A1 94 %, A2 89 %, B1 62 %, B2 50 %) | Medium | C1 is the end of the path, so part of this is unavoidable |
| O8 | Minimal pairs almost disappear after A1 (32, 4, 0, 1, 0), and there are only four to six pronunciation steps per later level | Low | New content |
| O9 | 63 words are taught twice | Low | Treated as deliberate review; not justified one by one |
| O10 | Pass marks are experimental | Medium | Needs trials |

## Flags rejected

| Flag | Why |
|---|---|
| "The writing prompts give no word count" | The range is shown on screen; the review packets left it out |
| "The speaking tasks give no time" | Same reason |
| "Form B of A1 has no model" | It has one |
| "Pregnant" at B1 | A useful false friend for Spanish speakers (*embarrassed*) |
| "The careful option is always right" at C1 | Partly true: keys were reworded where a hedge gave them away. Careful claims are also what C1 teaches |
| British spelling inside A2 | Only in the lines of British characters, on purpose |
| More synonyms for open gaps | Accepted where natural. Where the gap points to one word, the hint or first letter decides |
