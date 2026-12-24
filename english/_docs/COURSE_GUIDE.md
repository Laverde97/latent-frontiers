# English Fluency Lab: the A1–C1 course

**Status (2026-12-23):** Beta 1.0, experimental. The whole course is written and
is **pending review by a teacher**; every screen says so. In the development
branch, everything except week 1 lives in `_drafts/data`. The release branch has
it in `data/` and needs no preview variable. Progress by week is in
[COURSE_LEDGER.md](COURSE_LEDGER.md); the source format is in
[`_tools/course/FORMAT.md`](../_tools/course/FORMAT.md).

## Open it

```bash
cd /path/to/latent-frontiers/english
PORT=8766 EFL_PREVIEW_DRAFTS=1 node _tests/serve.js
# http://127.0.0.1:8766/latent-frontiers/english/
```

The server needs a generated `_site` (`quarto render` at the repository root).
Add `EFL_SOURCE=1` to serve the app and its data from the working tree instead,
without rendering after each change. Without `EFL_PREVIEW_DRAFTS=1` the same
server shows what a published site would show: week 1 only.

Guest mode only: progress stays in that browser. A different address or port is
a different, empty progress.

## What the course contains

| Level | Weeks | Core lessons | Challenges | Practice videos | Exam |
|---|---|---|---|---|---|
| A1 | 1–4 | 20 | 4 | 4 (VOA Learning English) | forms A and B |
| A2 | 5–8 | 20 | 4 | 4 (VOA Learning English) | forms A and B |
| B1 | 9–14 | 30 | 6 | 6 (TED) | forms A and B |
| B2 | 15–20 | 30 | 6 | 6 (TED) | forms A and B |
| C1 | 21–26 | 30 | 6 | 6 (TED) | forms A and B |

Each exam form also has its own video, never used in practice: 36 distinct
videos in all.

## A study session

1. **Today** answers "What should I practise today?" for 15, 30 or 60 minutes:
   today's review cards, recent mistakes, the next lesson or challenge, a real video and
   speaking.
2. The learner chooses a start level by hand or after the diagnostic. A weekly
   challenge passed first marks that week as *demonstrated*; its lessons are not
   counted as completed.
3. **My mistakes** brings back missed questions. Repairing one never changes the
   score of the lesson.
4. A real video has five phases: watch, understand, repeat, speak, remember.
   Nothing is requested from the publisher before the learner presses the button.

## Audio

- "Test audio" checks the tone, a media file, the voice and an official video,
  each with help in Spanish, a retry and a direct link.
- Speech that fails or never starts is reported on screen.
- "I can't hear it" records an item as **not assessed**: never as a mistake, and
  never as a point.

Keep three kinds of evidence apart: tests with simulated speech, events of a real
player, and a person who confirms the sound. A player that advances doesn't
prove that anybody heard it.

## Scoring

| Source | How it is produced |
|---|---|
| Automatic | objective questions |
| Mechanical | form of a text: words, required elements, capital letters |
| Self-rated | rubrics for writing and speaking, 1–4 |
| Self-reported | results of external tests, never verified |

They are always shown apart. Thresholds: 3 of 4 per diagnostic block, 60 % in
each objective part, 2.5 of 4 in the self-rating. All are experimental, and every
result is indicative: it is not a certificate or an official level.

- **Exam mode:** one locked answer per question; solutions appear when the part
  is finished. Results are stored under `center:exam:<id>@locked`. Attempts from
  the earlier mode, which allowed a second try, keep their score and their key.
- **Incomplete:** an exam with unavailable audio or video never reaches the
  level and never becomes the best result.
- **Practice mode:** retries and explanations, and no exam result.
- Missed questions link to a lesson, and the result offers the other form.

## Sources and rights

- VOA states that its Learning English material is in the public domain, except
  agency content. TED talks are shown only in TED's own player.
- No video, transcript, subtitle or quotation is stored. Questions carry an
  evidence reference to the part of the source, not a timestamp.
- Questions were checked against the exact edition through captions and picture
  ([audit/VIDEO_VERIFICATION.md](audit/VIDEO_VERIFICATION.md)). A person still
  has to confirm the sound and VOA's embedded player.
- An accent is stated only when the source documents it.
- BBC pages exclude AI agents and the British Council refuses automated access.
  Neither is used.

## Drafts never reach a build

Drafts live in `_drafts/data/`, which Quarto doesn't copy. After rendering:

```bash
node _tests/check-site.mjs
```

It fails if the generated site has a draft (even an unlinked JSON file), the
private working material, a working folder or a credential.

In the beta, the author decided to publish every level before the review, so the
release has no `_drafts` folder and its content is marked `pending-human-review`.

## Audit, release and promotion

- [audit/FINDINGS.md](audit/FINDINGS.md): what was checked, fixed and left open.
- `node _tests/audit-course.mjs --check`: length clues, feedback, repeated words.
- `EFL_PREVIEW_DRAFTS=1 node _tests/journey.mjs`: one learner per level, desktop
  and phone.
- `node _tools/check-release.mjs`: run it in a publication branch before a push.
- `node _tools/promote.mjs <english folder>`: moves every draft to `data/`. It
  marks nothing as reviewed.

## Review and publish one item

1. Watch, listen to and read the item in the local preview.
2. Correct its source in `_tools/course/` and compile it again.
3. Set `review.status` to the real result of the review, with the reviewer.
4. Move the JSON file to `data/` and set its entry to `available` in the matching
   index (`curriculum.json`, `cinema/index.json`, `assessment/exams/index.json`).
   Real videos also need their entry copied from the draft index.
5. Run the checks below. Publishing itself is the author's decision.

## Checks

```bash
node _tests/validate-content.js               # published content and drafts
node _tests/validate-content.js --published   # published content only
npm run test:unit && npm run test:db
EFL_PREVIEW_DRAFTS=1 EFL_WORKERS=6 npm run test:e2e   # course, exams, videos
npm run test:e2e                              # published version
node _tests/live-video.mjs <scene id>         # uses the internet; not in the suite
```
