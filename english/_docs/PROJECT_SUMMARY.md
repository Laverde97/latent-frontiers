# English Fluency Lab: project summary

**Beta 1.0 · December 2026 · Juan Sebastián Laverde Chunza · Latent Frontiers**

> **Status.** This is an experimental educational beta. The content was written
> with the assistance of artificial intelligence, and no qualified teacher has
> reviewed it. It is not certified, and no study with learners has been carried out.

## Abstract

English Fluency Lab is a free, browser-based English course for Spanish speakers
from Latin America. It covers levels A1 to C1 of the Common European Framework of
Reference for Languages (CEFR) in 26 weeks of material: 130 lessons, 26 weekly
challenges, 36 official videos and five examinations with two forms each. It gives
priority to speaking and listening, combines retrieval practice with adaptive
spaced repetition, and keeps every kind of evidence separate. This document
describes its design, its quality controls and, with equal care, what has not been
demonstrated.

## 1. Educational vision and methodology

**Aim.** To help Spanish speakers to understand and speak English in real
situations, at no cost and without an account.

**Principles**

| Principle | How the course applies it |
|---|---|
| Speaking and listening first | Target share of practice time: speaking 40 %, listening 35 %, reading 15 %, writing 10 %. This is a design target, not a CEFR weighting |
| Communicative goals | Every lesson has one observable goal ("I can…") and ends with a use of it in a new situation |
| Active recall | Learners produce an answer before they see it, in lessons, vocabulary review and "My mistakes" |
| Spaced practice | Words and mistakes return after increasing intervals |
| Specific feedback | Every question explains the answer after a mistake; listening and reading questions quote the line that proves it, where one exists |
| Gradual independence | Support in Spanish can be switched off, and it decreases as the level rises |
| Intelligibility over accent | A Latin American accent is never penalised |
| Honest measurement | Automatic, self-rated and self-reported results are never added together |

**A daily session** lasts 15, 30 or 60 minutes and follows a single path: review
due words, repair recent mistakes, continue with the next lesson and, in the long
session, watch an authentic video and speak without a script.

## 2. CEFR curriculum, A1 to C1

| Level | Weeks | Lessons | Challenges | Focus |
|---|---|---|---|---|
| A1 | 1–4 | 20 | 4 | Introductions, routines, family, places, shopping, polite requests |
| A2 | 5–8 | 20 | 4 | Past and future, travel, appointments, experiences, simple opinions |
| B1 | 9–14 | 30 | 6 | Extended conversation, storytelling, work and studies, problem solving, short talks |
| B2 | 15–20 | 30 | 6 | Argument, meetings, negotiation, inference, accents, science and AI |
| C1 | 21–26 | 30 | 6 | Precision and nuance, lectures, critical reading, synthesis, academic and professional English |
| **Total** | **26** | **130** | **26** | |

A lesson combines vocabulary, listening or reading, grammar in context,
pronunciation or interaction, a speaking or writing task and final retrieval. The
course holds 2,979 automatically checked exercises, 1,070 vocabulary items and 47
branching dialogues. British English leads from B1, with characters from other
English-speaking countries. All titles are in the [appendix](#appendix-lessons-and-weekly-challenges).

**Alignment.** Goals were compared with the official CEFR self-assessment grid.
The result is a judgement made by an AI model during development, not an
accreditation: see [CEFR_ALIGNMENT.md](audit/CEFR_ALIGNMENT.md). "26 weeks" orders
the material; it does not promise a level. Moving from A1 to C1 normally takes far
longer.

## 3. Authentic audiovisual learning

- **36 complete official videos:** 12 from VOA Learning English (A1–A2) and 24 TED
  talks (B1–C1). Of them, 26 are for weekly practice and 10 are reserved for the
  examinations, so learners meet those for the first time there.
- **Five phases in practice:** watch, understand, repeat, speak and remember.
- **Respect for the sources:** each video plays in its publisher's own player, and
  only when the learner asks. The project stores no video, audio, transcript or
  subtitle.
- **Scripted scenes:** "Cinema English" adds four original dialogues, read by the
  browser's voices.

Questions were compared with the exact edition through captions and images: 27
activities were confirmed and nine corrected. Nobody has yet checked them by ear:
see [VIDEO_VERIFICATION.md](audit/VIDEO_VERIFICATION.md).

## 4. Assessment Center

| Instrument | Content | Result |
|---|---|---|
| Adaptive diagnostic | 40 questions, A1 to C1 | A suggested starting level |
| Weekly challenges | 26 | Use of the week's language in a new situation |
| Level examinations | Five levels, forms A and B; reading, listening, grammar, vocabulary, writing and speaking | Indicative result by skill |
| External catalogue | Links to tests from other institutions | Self-reported, always marked as not verified |

- In an examination, answers are locked; a practice mode allows retries.
- Pass marks (60 % in each automatic part and 2.5 out of 4 in self-assessment) are
  **experimental**: no psychometric study supports them.
- Writing and speaking are self-assessed with rubrics. Automatic checks look at
  form, not quality.
- If audio or video fails, the item is "not assessed". It never counts as an error
  and never improves a result.

## 5. Adaptive spaced repetition

The scheduler adapts the SM-2 algorithm. Each day it builds a queue in three steps:

1. **Priority** to words that fail often and to those most overdue for their interval.
2. **A limit** of 8, 14 or 20 review minutes in sessions of 15, 30 or 60 minutes.
3. **New words** only if there is room. The rest wait, and are not counted as overdue.

### Simulated outcomes, not student evidence

| | Simulated outcomes | Evidence from real students |
|---|---|---|
| What exists | A 26-week simulation of 11 learner profiles | **None yet** |
| How it was obtained | The scheduler of the application, tested against an independent mathematical model of memory (FSRS-4 formulas) | – |
| What it can show | How the workload behaves, and how two versions compare | Whether people learn, how much and how fast |
| What it cannot show | That any learner will remember these words | – |

In the simulation at full course pace, with 30 minutes a day, words due per day in
week 26 fall from 873 with the previous scheduler to 51. Much of the simulated gain
in memory comes from more review time, not from the method alone. With 15 minutes a
day at the same pace, about 278 words are still waiting at the end. Full results
and limits: [REVIEW_LOAD.md](audit/REVIEW_LOAD.md).

## 6. Technical architecture

| Layer | Technology |
|---|---|
| Site | Quarto, static pages on GitHub Pages |
| Application | JavaScript ES modules, with no framework and no build step |
| Content | JSON, compiled from plain-text sources and validated by schema and rules |
| Learner state | Versioned document in `localStorage`, with migrations, export and import |
| Audio | Web Speech API, MediaRecorder and Web Audio |
| Optional accounts | Supabase (PostgreSQL with row-level security). **Switched off in this beta** |

The learning logic (scoring, scheduling, recommendations and merging of progress)
is a set of pure functions, separate from the interface, so it can be tested alone.
Recommendations follow visible rules. The course itself uses no generative AI at
run time. More in [ARCHITECTURE.md](ARCHITECTURE.md).

## 7. Testing and quality assurance

| Control | Result (December 2026) |
|---|---|
| Browser tests on the generated site | 309 passed, 1 not applicable |
| Unit tests | 138 of 138 |
| Database security tests (local PostgreSQL) | 18 of 18 |
| Content validator | 2,979 automatically checked exercises, no errors |
| Independent answering without the key, by AI reviewers | First pass: 3,016 of 3,021 answers agreed. Second pass, on corrected questions: 636 of 637 |
| Disagreements | Six, each resolved and documented |
| Learner journeys | Five levels, on desktop and phone sizes |

**How to read these figures.** The browser tests simulate speech, microphone and
video, and run only in Chromium. They show that the software behaves as designed.
Agreement between AI models shows that an answer key is consistent, not that a
question works for learners. Findings, fixes and open points are in
[FINDINGS.md](audit/FINDINGS.md).

## 8. Privacy and accessibility

**Privacy**

- No account is needed, and the project adds no analytics or trackers.
- Progress stays in the learner's browser. Recordings stay on the device.
- Videos connect to their publisher only after the learner's action.
- Speech recognition is optional. It and some browser voices may use online
  services of the browser's vendor; the application says so.

Details: [PRIVACY.md](PRIVACY.md).

**Accessibility**

- Automated checks against WCAG 2.2 level AA on the main screens, with no
  violations found.
- Keyboard navigation, visible focus, live announcements and text alternatives when
  audio is not available.
- Interface in Spanish and English.
- Not yet tested with people who use screen readers or other assistive technology,
  so no claim of conformance is made.

## 9. Licensing of the educational content

| Part | Licence |
|---|---|
| Original educational content, © 2026 Juan Sebastián Laverde Chunza | [CC BY-NC-SA 4.0](../LICENSE-CONTENT.txt) |
| Software | [MIT](../../LICENSE) |
| VOA, TED and other third-party material | Its owners' terms; not covered by either licence |

Teachers and learners can use, share and adapt the content for free, with credit
and under the same licence. Commercial redistribution or resale needs the author's
written permission. The content of week 1 and a few early materials were published
earlier under MIT, and that permission stays valid for those versions. The licence
file lists them. AI-assisted content may have limited copyright protection in some
countries.

**Suggested credit:** "English Fluency Lab" by Juan Sebastián Laverde Chunza
(Latent Frontiers), CC BY-NC-SA 4.0.

## 10. Known limitations

1. **No human review.** No qualified teacher or examiner has validated the content,
   the levels or the examinations.
2. **No evidence of effectiveness.** There are no data from real students.
3. **Sound not confirmed by ear**, including VOA's embedded player, accents and
   intonation tasks.
4. **Synthetic voices** vary by device and reproduce rhythm, emotion and irony badly.
5. **Speaking and writing are self-assessed**, and there is no live partner.
6. **Listening in the B1–C1 examinations** has one speaker and one question per recording.
7. **C1 vocabulary** returns in only 12 % of cases in later weeks.
8. **Pronunciation** practice is thin after A1.
9. **Browsers:** automated tests cover only Chromium.
10. **Results certify nothing** and do not replace a recognised examination.

## 11. Development roadmap

| Stage | Goal | Evidence needed to complete it |
|---|---|---|
| Before launch | Check the sound, VOA's player and other browsers by hand | Signed checklist |
| 1. Teacher review | At least one full week and one examination per level | Reviewer, date, scope and corrections on record |
| 2. Pilot with learners | Small group, with informed consent | Completion, usability and real review load |
| 3. Better listening | Recorded human voices; dialogues and several questions per recording in B1–C1 | Rights on file; new review |
| 4. Pronunciation and recycling | One pronunciation step per week from A2; C1 words that return | Content checks |
| 5. Assessment study | Item analysis and revised pass marks | Data from the pilot |
| 6. Optional accounts | Synchronised progress | Security and privacy review before activation |

No dates are promised. Each stage depends on the evidence from the one before.

## Contributing

Report a mistake through
[GitHub issues](https://github.com/Laverde97/latent-frontiers/issues/new?title=English%20Fluency%20Lab%3A%20)
with the lesson and the question. Reviews by qualified English teachers are
especially valuable.

## Appendix: lessons and weekly challenges

### A1 (weeks 1–4)

| Week | Theme | Five lessons | Weekly challenge |
|---|---|---|---|
| 1 | First English Words | Hello! Greetings and spelling your name · I am, you are: the verb to be · Where are you from? Countries and nationalities · Numbers, age and phone numbers · Getting to know you: personal questions | Week 1 communication check: introduce yourself |
| 2 | My Everyday Life | Daily verbs and routines · Simple Present: I, you, we, they · He, she, it: -s and does · Days, times and schedules · How often? Adverbs of frequency | Week 2 check: my daily routine |
| 3 | People and Places | My family · Jobs and workplaces · Describing people: adjectives · There is / there are in my city · Where is it? Prepositions of place | Week 3 check: people and places |
| 4 | Everyday Survival English | Buying food · How much is it? Prices · At the restaurant · Getting around: transport and directions · Can / can't and polite requests | A1 integrated assessment |

### A2 (weeks 5–8)

| Week | Theme | Five lessons | Weekly challenge |
|---|---|---|---|
| 5 | Talking About the Past | Was / were · Regular verbs in the past · Common irregular verbs · Past questions and negatives · Telling a short story | Week 5 check: my last weekend |
| 6 | Plans and the Future | Going to: plans · Will: predictions and offers · Invitations · Making arrangements · Agreeing and declining politely | Week 6 check: making plans |
| 7 | Real-World Conversations | Travel and the airport · At the hotel · Shopping and returns · Services and appointments · Phone conversations | Week 7 check: travel role-plays |
| 8 | Describing Experiences | Present Perfect: Have you ever…? · Experiences and achievements · Comparatives · Superlatives · Giving simple opinions | A2 integrated assessment |

### B1 (weeks 9–14)

| Week | Theme | Five lessons | Weekly challenge |
|---|---|---|---|
| 9 | Extended Conversations | Keeping a conversation going · Follow-up questions · Giving and asking for opinions · Agreeing and disagreeing · Asking for clarification | Week 9 check: a 5-minute conversation |
| 10 | Storytelling | Past Continuous · Past Continuous vs Simple Past · Past Perfect: introduction · Sequencing and connectors · Telling an anecdote | Week 10 check: tell a story |
| 11 | Work and Education | Talking about your studies · Professions and skills · Job interviews: the basics · Describing your experience · Taking part in a meeting | Week 11 check: job interview role-play |
| 12 | Problem Solving | Modals of advice and obligation · Zero and first conditionals · Second conditional · Making decisions · Solving a problem together | Week 12 check: solve a problem |
| 13 | Natural Conversations | Connected speech · Common idioms · Phrasal verbs for daily life · Spontaneous responses · Small talk | Week 13 check: spontaneous conversation |
| 14 | B1 Communication Challenge | Preparing a short presentation · Delivering a presentation · Semi-spontaneous conversation · Understanding interviews · Writing an organised text | B1 integrated assessment |

### B2 (weeks 15–20)

| Week | Theme | Five lessons | Weekly challenge |
|---|---|---|---|
| 15 | Argumentation | Expressing complex opinions · Justifying arguments · Debating respectfully · Organising ideas · Hedging and softening | Week 15 check: argue a position |
| 16 | Professional English | Work meetings · Presentations at work · Negotiation basics · Professional emails · Advanced job interviews | Week 16 check: professional role-plays |
| 17 | Advanced Listening | Fast conversations · Long interviews · Accents and varieties of English · Inference · Implicit information | Week 17 check: extended listening |
| 18 | Grammar for Fluency | Passive voice · Reported speech · Relative clauses · Advanced conditionals · Discourse markers | Week 18 check: grammar in use |
| 19 | Complex Topics | Science · Technology · Education · Culture and society · Environment | Week 19 check: discuss a complex topic |
| 20 | B2 Communication Challenge | Structured debate · Argued presentation · Understanding extended conversations · Structured writing · Peer feedback | B2 integrated assessment |

### C1 (weeks 21–26)

| Week | Theme | Five lessons | Weekly challenge |
|---|---|---|---|
| 21 | Advanced Fluency | Extended speech · Paraphrasing and reformulation · Semantic nuance · Lexical precision · Argumentative fluency | Week 21 check: extended speech |
| 22 | Academic English | Following lectures · Academic presentations · Critical reading · Synthesis · Discussing research | Week 22 check: academic presentation |
| 23 | Complex Listening | Complex talks and debates · Implicit language · Recognising stance · Irony in context · Linguistic variation | Week 23 check: complex listening |
| 24 | Persuasive Communication | Persuasion · Negotiation · Structured debates · Arguments and counterarguments · Formal and informal registers | Week 24 check: persuasive debate |
| 25 | Advanced Real-World English | Conflict resolution · Professional meetings · Multidisciplinary discussions · Explaining complex topics · Spontaneous responses | Week 25 check: real-world simulation |
| 26 | Final Communication Project | Planning the final project · Extended oral presentation · Interactive conversation · Complex listening and advanced reading · Argumentative essay and self-assessment | Final competence-based assessment |
