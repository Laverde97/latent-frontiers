# Course source format

The lessons, real-video activities and exams of the course are written in
compact text files and compiled to the JSON that the app reads. Nothing in
this folder is published: Quarto never copies folders that start with `_`.

```bash
node _tools/course/build.mjs          # every week, every video, every exam
node _tools/course/build.mjs w22      # one week (videos and exams are always rebuilt)
node _tests/validate-content.js       # published content + drafts
node _tests/validate-content.js --published
```

| Source | Output (draft, `_drafts/data/`) |
|---|---|
| `wNN.txt` | `lessons/wNN-*.json`, `dialogues/d-wNN-*.json`, `vocab/` |
| `videos/<id>.txt` | `cinema/scenes/<id>.json`, `cinema/index.json` |
| `exams/<id>.txt` | `assessment/exams/<id>.json` |
| `exams/a1.base.json` | the original A1 exam; `a1.txt` adds only its videos |

Never edit the generated files. Four scripted Cinema English scenes are
written by hand in `_drafts/data/cinema/scenes/`; the compiler leaves them alone.

## General rules

- `English | Spanish` separates the two languages. `;` separates alternatives.
- Empty lines and lines that start with `//` are ignored.
- Words and answers accept valid British and American variants.
- Everything is original. Never paste a transcript, subtitles or a quotation
  from a publisher; write a short paraphrase and an evidence reference.

## Lessons: `=== w22-l1 | 60`

Lesson id and minutes, then `goal:` and `back:` (a task for the next day).
`wNN-review` is the weekly challenge: a new situation, not a repetition.

Every core lesson needs `# grammar`, `# speaking`, `# vocab`, `# retrieval`
and at least one of `# listening` or `# reading`. Over a week, all nine step
types must appear, with listening in at least three core lessons.

| Section | Lines |
|---|---|
| `# vocab Title` | `* word \| /ipa/ \| part of speech \| es \| example \| collocations \| trap en // trap es \| accepted; variants` |
| `# listening Title` | `intro:`, then `Name (en-GB): text \| es`; `shadow: 2,5` |
| `# reading Title` | `gloss: word = es; word = es`, one paragraph per line, then questions |
| `# grammar Title` | `en:`, `es:`, `table:`, `row:`, `ex:` (two or more), `watch:`, then questions |
| `# pronunciation Title` | `focus:`, `tip:`, `rep: text \| es \| ipa`, then questions |
| `# speaking Title` | `rep:` ×3, `task:`, `secs: 90 130`, `think:`, `prep:`, `model:`, `follow:`, `check:` ×2–3 |
| `# dialogue Title` | `bot:`, `set:`, `goal:`, `[node] line \| es`, then `+`, `o` or `-` options: `text -> node ! feedback en \| es` |
| `# writing Title` | `task:`, `chk:`, `check:` ×2 or more, `model:` (one line per paragraph) |
| `# retrieval From memory` | questions |

Accents: en-US, en-GB, en-AU, en-CA, en-IE, en-IN, en-NZ, en-ZA. They choose a
browser voice; they are never a claim about an authentic recording.

IPA: length marks everywhere (/iː uː ɑː ɔː ɜː/). A1 and A2 use General American
(/ɛ/, /ɜːr/, /ər/); B1 to C1 use Standard Southern British (/e/, /ɜː/, /ə/).

## Questions

| Line | Exercise |
|---|---|
| `? prompt \| *right \| wrong \| wrong` | multiple choice |
| `_ prompt with ___ \| answer ; variant` | gap |
| `" sentence` | dictation |
| `~ sentence` | word order |
| `= say / other` | minimal pair |

Lines below a question: `> explanation en | es` (required in grammar and
pronunciation, and in exams), `! wrong ; wrong => explanation` (specific
feedback), `@ vocabulary word`, `a:` audio text, `v:` accent, `k:`
gist, detail, vocab or inference, `r:` evidence reference, `l:` remedial lesson
(exams, core lessons only), `e: 2,3` numbers of the dialogue lines or paragraphs
that prove the answer. After an answer the app quotes them, so a listening or
reading question needs `e:` or `>`; without either, a mistake teaches nothing.

`\|` writes a literal bar inside a text.

The right answer must not be recognisable by its length: keep the three options
within about a third of each other. `node _tests/audit-course.mjs --check`
measures it, along with questions without feedback and usage from Spain.

`chk:` accepts `min N`, `max N`, `any <regex> | en | es` and
`no <regex> | en | es`. The model answer must pass every check.

## Real videos

`ted: Title — Speaker | slug` or the VOA equivalent, `checked:` (date),
`screen:` (permanent on-screen text, humour, difficult content, year of the
figures), `focus:`. `accent: en-GB | where it is documented` only when a source
documents it. Then `# understand`, `# repeat`, `# speak`, `# expressions`,
`# remember`. Lines to repeat are paraphrases, not quotations. Evidence points
to a part of the talk; never invent a timestamp.

## Exams

`level:`, `accent:`, `words: minimum recommended accepted`, `listening:`; then
`== A` and `== B`, each with `# reading`, `# listening`, `# video`, `# grammar`,
`# vocabulary`, `# writing`, `# speaking`. The two forms have the same number
of items and share no item and no video. An assessment video can't be used in
practice. The validator checks all of this.

## What the validator rejects

Unknown lessons or words, repeated prompts, a right option that stands out by
its length, a guided exercise without an explanation, a model answer that fails
its own checks, a dialogue node nobody can reach, a week with a missing step
type, an exam video used twice.
