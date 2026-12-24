# Review load: before and after the adaptive review

2026-12-23. **This is a simulation, not evidence about real learners.** Run it
again with `node _tests/simulate-reviews.mjs` (about 15 seconds).

## The problem

Every word of a lesson became due at once. The session showed 16, 20 or 28 cards,
the oldest first. At the pace of the course (about 41 new words a week) the
backlog never stopped growing, and difficult words waited behind easy ones.

## What changed

| Need | How the review works now |
|---|---|
| Difficult and forgotten words first | Recent mistakes, total lapses, ease and relative delay decide the order. A word missed in the session is asked once more at its end |
| New words follow the load | A new word waits, without being "overdue", and enters when there is room: at most 10, 12 or 15 a day for 15, 30 or 60 minutes, and none when reviews fill the session |
| 15, 30 and 60 minutes | Reviews take at most 8, 14 or 20 minutes. The lesson gives up that time, so the pace slows down when words pile up. The app remembers the chosen length |
| No excessive backlog | One quota per day. The rest is shown as optional, never as a debt |
| Long-term retention | A late success counts for more; a lapse keeps a quarter of the interval (7 days at most); intervals stop at 180 days |
| Active recall | Three ways: say the meaning, listen and type, and, for words already known, say the English word from its meaning |
| Existing progress | Same document version (3). No card or history is changed or deleted. Two optional fields in a card (`on`, `keep`) and one setting (`sessionMinutes`) |

## How the simulation works

- It covers 26 weeks, 6 days a week, with the real lessons and their 1,070 words.
  Each figure is the mean of 8 runs.
- The app's own code decides what is asked and when a word returns. A separate
  memory model (FSRS-4 formulas with its published default weights) decides
  whether the learner remembers. The scheduler never sees it.
- "Before" is the version of commit `1c9383b`.
- "Course pace" does six units a week, whatever the time. "Own pace" does only
  the lessons that fit in the session.

## Workload (before → after)

| Profile | Due per day, week 4 | Week 14 | Week 26 | Worst day | Review minutes per day | Right answers (%) |
|---|---|---|---|---|---|---|
| Regular, 60 min | 63 → 24 | 309 → 37 | 689 → 48 | 702 → 86 | 7 → 11 | 79 → 92 |
| Regular, 30 min | 111 → 24 | 419 → 38 | 873 → 51 | 885 → 85 | 5 → 11 | 68 → 92 |
| Regular, 15 min | 136 → 25 | 459 → 33 | 941 → 36 | 965 → 68 | 4 → 8 | 61 → 92 |
| Forgets easily, 30 min | 130 → 30 | 471 → 51 | 951 → 66 | 975 → 110 | 5 → 13 | 56 → 85 |
| Remembers well, 30 min | 96 → 21 | 383 → 32 | 810 → 44 | 825 → 77 | 5 → 10 | 75 → 94 |
| Irregular (about 3 days a week), 30 min | 153 → 48 | 519 → 88 | 1,007 → 83 | 1,020 → 148 | 5 → 13 | 50 → 89 |
| Two-week break in week 11, 30 min | 111 → 24 | 373 → 28 | 798 → 48 | 819 → 229 | 5 → 11 | 67 → 91 |
| Changes to the new system in week 15 with the old backlog, 30 min | 111 → 111 | 419 → 419 | 873 → 65 | 885 → 434 | 5 → 9 | 68 → 86 |
| Own pace, 60 min (22 for video and speaking) | 23 → 15 | 42 → 21 | 97 → 24 | 112 → 47 | 6 → 6 | 92 → 92 |
| Own pace, 30 min | 21 → 13 | 78 → 18 | 175 → 19 | 182 → 39 | 5 → 5 | 88 → 91 |
| Own pace, 15 min | 17 → 9 | 12 → 8 | 16 → 11 | 32 → 26 | 3 → 3 | 93 → 91 |

The first eight rows follow the course pace. The learner who changes system in
week 15 starts with the old backlog of 434 words; by week 20 it is down to 51.

## Words remembered after 26 weeks

"Old system, more time" is the old system with the new review minutes. It
separates the effect of the time from the effect of the method.

| Profile | Words met | Before | Old system, more time | After | 30 days later | Difficult words (%) | Still waiting | Backlog of "more time", week 26 |
|---|---|---|---|---|---|---|---|---|
| Regular, 60 min | 1,070 | 859 | 1,026 | **1,025** | 741 → 950 | 77 → 94 | 0 | 62 |
| Regular, 30 min | 1,070 | 729 | 1,024 | **1,024** | 601 → 949 | 64 → 94 | 2 | 115 |
| Regular, 15 min | 1,070 | 652 | 907 | **826** | 522 → 751 | 57 → 77 | 278 | 604 |
| Forgets easily, 30 min | 1,070 | 604 | 952 | **939** | 453 → 799 | 54 → 86 | 79 | 436 |
| Remembers well, 30 min | 1,070 | 808 | 1,042 | **1,043** | 691 → 996 | 72 → 96 | 0 | 65 |
| Irregular (about 3 days a week), 30 min | 1,069 | 536 | 854 | **716** | 411 → 634 | 47 → 66 | 434 | 718 |
| Two-week break in week 11, 30 min | 980 | 685 | 940 | **938** | 565 → 868 | 66 → 94 | 1 | 85 |
| Changes to the new system in week 15 with the old backlog, 30 min | 1,070 | 729 | 1,024 | **905** | 601 → 830 | 64 → 86 | 176 | 115 |
| Own pace, 60 min (22 for video and speaking) | 626 | 600 | 591 | **598** | 560 → 560 | 95 → 94 | 0 | 30 |
| Own pace, 30 min | 517 | 483 | 482 | **485** | 441 → 453 | 92 → 94 | 2 | 26 |
| Own pace, 15 min | 274 | 263 | 263 | **263** | 248 → 247 | 95 → 95 | 0 | 14 |

## What the results say

1. **The backlog is solved in every profile.** The words due per day level off
   instead of growing for 26 weeks.
2. **Most of the extra memory comes from more review time.** With 30 or 60
   minutes, the old system with the new minutes remembers about the same.
3. **There is a price in two cases.** With 15 minutes, or about three days a week,
   at full course pace, the new system remembers fewer words than the old one
   with more time (826 against 907, and 716 against 854). It keeps words waiting
   so that the backlog doesn't grow without limit. Six lessons of about an hour a
   week don't fit in 15 minutes a day: at their own pace, those learners have no
   words waiting.
4. **Own pace is slow.** With 30 minutes a day a learner finishes about 72 of the
   156 units in 26 weeks, and with 15 minutes about 36. "26 weeks" describes the
   course, not every learner.

## Limits

- The memory model describes an average learner and ignores words met again in
  lessons, so real results may be better or worse.
- Learners grade themselves in two of the three modes. The model assumes honest
  answers.
- Only real use can confirm these figures. Check them after the first weeks of beta.
