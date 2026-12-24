/* =========================================================================
   srs.js — spaced repetition (adapted SM-2).

   Each vocabulary item has a card { ef, reps, interval, due, lapses,
   history }. A review is graded with a quality q in 0..5 that comes from
   performance, never from simply viewing the item:

     5  correct on first try, quickly (typed / chosen without hint)
     4  correct on first try
     3  correct after a second attempt or rated "Hard" after recall
     1  wrong, or rated "Again"

   Rules (Wozniak's SM-2, with documented adaptations):
     - q < 3  -> lapse: reps = 0, interval = 0, due in 10 minutes (relearn in
                 the same session; SM-2 uses 1 day). A quarter of the lost
                 interval is kept in `keep` (at most 7 days), so a word that
                 was known for months doesn't start again from nothing.
     - q >= 3 -> reps += 1; interval = 1 day (reps 1; 3 if it was easy; `keep`
                 after a lapse), then 3 days or twice the last interval
                 (reps 2; SM-2 uses 6), else round(interval * ef).
                 A word recalled late proved more than its interval: half of
                 the delay is added before multiplying. "Hard" grows by 1.2.
                 At most 180 days.
     - ef' = max(1.3, ef + 0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)); a lapse
       takes 0.2 instead of 0.54, or two mistakes would leave a word in
       almost daily review for ever.
   An item counts as "learned" only after 2+ successful reviews with
   interval >= 3 days, and "mastered" from interval >= 21 days.
   Optional fields, absent in older cards: keep (above), on (when the word
   entered the review queue; see review-queue.js).
   ========================================================================= */

const DAY = 24 * 60 * 60 * 1000;
const RELEARN_MS = 10 * 60 * 1000;
const MAX_INTERVAL = 180;

export function newCard(now = new Date()) {
  return { ef: 2.5, reps: 0, interval: 0, due: now.toISOString(), lapses: 0, history: [] };
}

export function review(card, q, now = new Date()) {
  if (!(q >= 0 && q <= 5)) { throw new RangeError('quality must be 0..5'); }
  const c = { ...card, history: [...(card.history || [])] };
  if (q < 3) {
    if (c.interval >= 4) { c.keep = Math.min(7, Math.round(c.interval / 4)); }
    c.reps = 0;
    c.interval = 0;
    c.lapses = (c.lapses || 0) + 1;
    c.due = new Date(now.getTime() + RELEARN_MS).toISOString();
    c.ef = Math.max(1.3, c.ef - 0.2);
  } else {
    c.reps += 1;
    const late = Math.max(0, (now.getTime() - new Date(card.due).getTime()) / DAY);
    if (c.reps === 1) { c.interval = c.keep || (q === 5 ? 3 : 1); }
    else if (c.reps === 2) { c.interval = Math.max(3, c.interval * 2); }
    else { c.interval = Math.max(c.interval + 1, Math.round((c.interval + late / 2) * (q === 3 ? 1.2 : c.ef))); }
    c.interval = Math.min(MAX_INTERVAL, c.interval);
    if (c.reps === 2) { delete c.keep; }
    c.due = new Date(now.getTime() + c.interval * DAY).toISOString();
    c.ef = Math.max(1.3, c.ef + 0.1 - (5 - q) * (0.08 + (5 - q) * 0.02));
  }
  c.ef = Math.round(c.ef * 1000) / 1000;
  c.history.push({ at: now.toISOString(), q });
  if (c.history.length > 50) { c.history = c.history.slice(-50); }
  return c;
}

export function isDue(card, now = new Date()) {
  return !card || new Date(card.due).getTime() <= now.getTime();
}

export function cardStage(card) {
  if (!card || card.reps === 0) { return card && card.history.length ? 'learning' : 'new'; }
  if (card.interval >= 21) { return 'mastered'; }
  if (card.reps >= 2 && card.interval >= 3) { return 'learned'; }
  return 'learning';
}

/* Quality from an objective attempt. */
export function qualityFromAttempt({ correct, attempts = 1, hinted = false, fast = false }) {
  if (!correct) { return 1; }
  if (attempts > 1 || hinted) { return 3; }
  return fast ? 5 : 4;
}

export function countDue(srs, now = new Date()) {
  return Object.values(srs).filter((c) => isDue(c, now)).length;
}

/* On a REPEAT of an activity a card is reviewed only if it is due or was
   answered wrongly: practising again right away must not push its interval
   forward. (The first attempt always reviews.) */
export function reviewOnRepeat(card, correct, now = new Date()) {
  return !card || !correct || isDue(card, now);
}
