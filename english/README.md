# English Fluency Lab

> **This project has moved.** It is developed at
> [Laverde97/english-fluency-lab](https://github.com/Laverde97/english-fluency-lab),
> with its own website: <https://laverde97.github.io/english-fluency-lab/>.
> The earlier address redirects there and keeps the parameters of each link.
> This folder stays for a time, for compatibility and as a way back.
> It is no longer updated.

**Beta 1.0. Experimental and educational. No teacher has reviewed it yet.**

A free English course for Spanish speakers from Latin America, from A1 to C1,
centred on speaking and listening. It runs in the browser, with no account.

**Open it:** <https://laverde97.github.io/english-fluency-lab/>

## What it contains

- 26 weeks, 130 lessons and 26 weekly challenges
- 36 official videos from VOA Learning English and TED, in their own players
- Five exams (A1, A2, B1, B2, C1), each with two forms, and a diagnostic
- Daily sessions of 15, 30 or 60 minutes, with adaptive vocabulary review
- Help in Spanish, which can be switched off

## What you should know

- The course was written with AI assistance and may contain mistakes.
- Results are indicative. They are not a certificate or an official CEFR level.
- Except in the videos, the voices come from your browser and vary by device.
- Writing and speaking are rated by the learner, not by an examiner.
- Progress stays in your browser. Export it before you clear the browser's data.

## Report a mistake

Use "Report a mistake" in the course, or
[open an issue](https://github.com/Laverde97/english-fluency-lab/issues/new/choose).
Say which lesson and which question. English teachers are especially welcome.

## Run it locally

```bash
quarto render                                    # from the repository root
cd english && npm install
PORT=4173 node _tests/serve.js
# http://127.0.0.1:4173/latent-frontiers/english/ (redirects to the new website)
```

## Documentation

[Project summary](_docs/PROJECT_SUMMARY.md) ·
[Course guide](_docs/COURSE_GUIDE.md) ·
[Architecture](_docs/ARCHITECTURE.md) ·
[Scoring](_docs/ASSESSMENT.md) ·
[Privacy](_docs/PRIVACY.md) ·
[Audit findings](_docs/audit/FINDINGS.md) ·
[Video checks](_docs/audit/VIDEO_VERIFICATION.md) ·
[Review load](_docs/audit/REVIEW_LOAD.md) ·
[Release notes](_docs/RELEASE_NOTES.md)

## Licensing

- **Educational content:** © 2026 Juan Sebastián Laverde Chunza, English Fluency
  Lab, Latent Frontiers. [CC BY-NC-SA 4.0](LICENSE-CONTENT.txt): free to use and
  adapt with credit, under the same licence, and not for commercial purposes.
- **Software:** [MIT](../LICENSE).
- **Videos and other third-party material:** not covered by either licence.

The licence file lists the early content that was published under MIT.

VOA and TED don't take part in this course or endorse it. The talks are © TED.
