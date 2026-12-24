/* =========================================================================
   review-queue.js — which words to review today, and how many.

   A word is in one of two places:
     - in review: it was missed at least once, reviewed on a later day, or let
       in from the waiting list (card.on). It comes back when it is due;
     - waiting: only seen, or answered right, in its own lesson. It is not
       "overdue": it enters when there is room.
   So a lesson never adds a debt. Words missed in the lesson are in review
   from the first moment.

   Room: every session length has a review time that grows with the load, up
   to a limit. Due words go first. New words take the free places, only while
   the average load of the next seven days stays under the limit.

   Order: words that fail often come first, then the most overdue in relation
   to their interval.

   Pure functions over state.srs. Nothing here deletes or changes a card.
   ========================================================================= */

import { isDue } from './srs.js';
import { todayKey } from './store.js';

const DAY = 864e5;
export const CARDS_PER_MINUTE = 4;
/* review minutes of a session of 15, 30 or 60 minutes, at most */
export const REVIEW_MINUTES = { 15: 8, 30: 14, 60: 20 };
/* new words a day, at most */
const MAX_NEW = { 15: 10, 30: 12, 60: 15 };

const at = (h) => new Date(h.at).getTime();
export function inReview(card) {
  const h = card.history || [];
  return !!card.on || (card.lapses || 0) > 0 || (h.length > 1 && at(h[h.length - 1]) - at(h[0]) > 20 * 36e5);
}

/* higher = sooner */
export function urgency(card, now = new Date()) {
  const late = Math.max(0, (now.getTime() - new Date(card.due).getTime()) / DAY);
  const recent = (card.history || []).slice(-6);
  const misses = recent.filter((x) => x.q < 3).length;
  return misses + Math.min(3, card.lapses || 0) * 0.5 + (2.5 - card.ef) + Math.min(3, late / Math.max(1, card.interval));
}

/* session length chosen by the learner (settings.sessionMinutes, optional) */
export const sessionOf = (state) => (REVIEW_MINUTES[state.settings.sessionMinutes] ? state.settings.sessionMinutes : 30);

/* → { cards, rest, due, waiting, fresh, later, minutes, load }
   cards: what to review now, in order; due: words in review that are due;
   waiting: words that haven't entered yet; fresh: how many of `cards` enter
   today; rest: everything else that could be reviewed now, for a learner who
   wants to go on; later: due words that this session leaves for another day;
   load: 'light' | 'steady' | 'full' */
export function reviewQueue(srs, sessionMinutes = 30, now = new Date(), has = () => true) {
  const size = REVIEW_MINUTES[sessionMinutes] ? sessionMinutes : 30;
  const most = REVIEW_MINUTES[size];
  const entries = Object.entries(srs).filter(([id]) => has(id));
  const active = entries.filter(([, c]) => inReview(c));
  const due = active.filter(([, c]) => isDue(c, now)).sort((a, b) => urgency(b[1], now) - urgency(a[1], now) || (a[1].due < b[1].due ? -1 : 1));
  /* the newest lesson first: its words are fresh and appear in the next texts;
     a word answered right today waits at least until tomorrow */
  const waiting = entries.filter(([, c]) => !inReview(c) && isDue(c, now)).sort((a, b) => (a[1].due < b[1].due ? 1 : a[1].due > b[1].due ? -1 : 0));
  const today = todayKey(now);
  const isToday = (iso) => !!iso && todayKey(new Date(iso)) === today;
  const doneToday = active.filter(([, c]) => { const h = c.history || []; return h.length && isToday(h[h.length - 1].at) && !isDue(c, now); }).length;
  const limit = most * CARDS_PER_MINUTE;
  const left = Math.max(0, limit - doneToday);
  const week = active.filter(([, c]) => new Date(c.due).getTime() <= now.getTime() + 7 * DAY).length / 7;
  const forecast = Math.max(week, due.length > limit ? limit : 0);
  const enteredToday = active.filter(([, c]) => isToday(c.on)).length;
  const room = Math.floor(limit - forecast);
  const fresh = Math.max(0, Math.min(MAX_NEW[size] - enteredToday, room, left - due.length, waiting.length));
  const cards = [...due.slice(0, left), ...waiting.slice(0, fresh)].map(([id]) => id);
  const rest = [...due.slice(left), ...waiting.slice(fresh)].map(([id]) => id);
  const load = due.length > limit ? 'full' : forecast > limit * 0.75 ? 'steady' : 'light';
  const minutes = cards.length ? Math.min(most, Math.ceil(cards.length / CARDS_PER_MINUTE)) : 0;
  return { cards, rest, due: due.length, waiting: waiting.length, fresh, later: Math.max(0, due.length - left), minutes, load };
}

/* marks a word as part of the review queue (called when it is first reviewed there) */
export const enter = (card, now = new Date()) => (card.on ? card : { ...card, on: now.toISOString() });
