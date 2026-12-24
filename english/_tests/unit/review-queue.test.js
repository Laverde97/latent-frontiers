import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newCard, review } from '../../app/core/srs.js';
import { reviewQueue, enter, inReview, sessionOf, REVIEW_MINUTES, CARDS_PER_MINUTE } from '../../app/core/review-queue.js';
import { createInitialState, validateState, STATE_VERSION } from '../../app/core/store.js';
import { dailyPlan } from '../../app/core/daily-plan.js';
import { mergeStates } from '../../app/core/sync.js';

const DAY = 864e5;
const NOW = new Date('2027-03-01T15:00:00Z');
const ago = (d) => new Date(NOW.getTime() - d * DAY);
const old = (over = {}) => ({ ef: 2.5, reps: 2, interval: 3, lapses: 0, due: ago(1).toISOString(), history: [{ at: ago(5).toISOString(), q: 4 }, { at: ago(4).toISOString(), q: 4 }], ...over });
const many = (n, f) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`w01-x${i}`, f(i)]));

test('a lesson adds no debt: new words wait, and enter a few a day', () => {
  const srs = many(60, () => newCard(ago(0.1)));
  for (const [m, n] of [[15, 10], [30, 12], [60, 15]]) {
    const q = reviewQueue(srs, m, NOW);
    assert.deepEqual([q.due, q.waiting, q.fresh, q.cards.length, q.rest.length], [0, 60, n, n, 60 - n]);
  }
});

test('a session never exceeds its time, and a full load lets no new word in', () => {
  const srs = { ...many(300, () => old()), 'w02-new': newCard(ago(0.1)) };
  for (const m of [15, 30, 60]) {
    const q = reviewQueue(srs, m, NOW);
    assert.equal(q.cards.length, REVIEW_MINUTES[m] * CARDS_PER_MINUTE);
    assert.equal(q.minutes, REVIEW_MINUTES[m]);
    assert.deepEqual([q.fresh, q.load], [0, 'full']);
    assert.equal(q.cards.length + q.rest.length, 301, 'nothing is hidden');
  }
});

test('words that fail often come first, then the most overdue for their interval', () => {
  const srs = { easy: old({ interval: 60, due: ago(2).toISOString() }), late: old({ interval: 3, due: ago(9).toISOString() }),
    hard: old({ lapses: 3, ef: 1.7, interval: 3, history: [1, 4, 1, 4, 1, 4].map((q, i) => ({ at: ago(20 - i).toISOString(), q })) }) };
  assert.deepEqual(reviewQueue(srs, 30, NOW).cards, ['hard', 'late', 'easy']);
});

test('a word answered right today waits until tomorrow; a missed one is in review at once', () => {
  const srs = { ok: review(newCard(NOW), 4, NOW), no: review(newCard(NOW), 1, NOW) };
  const later = new Date(NOW.getTime() + 11 * 6e4);
  assert.deepEqual(reviewQueue(srs, 30, later).cards, ['no']);
  assert.deepEqual(reviewQueue(srs, 30, new Date(NOW.getTime() + 1.1 * DAY)).cards, ['no', 'ok']);
});

test('the day has one quota: after the session nothing more is asked, and the rest stays optional', () => {
  let srs = many(100, () => old());
  const first = reviewQueue(srs, 15, NOW);
  srs = { ...srs };
  for (const id of first.cards) { srs[id] = enter(review(srs[id], 4, NOW), NOW); }
  const second = reviewQueue(srs, 15, new Date(NOW.getTime() + 36e5));
  assert.deepEqual([second.cards.length, second.rest.length], [0, 100 - first.cards.length]);
});

test('older progress stays valid: no card changes on reading, no new field is needed, the version is the same', () => {
  const s = createInitialState();
  s.srs = { a: old(), b: newCard(ago(3)) };
  const before = JSON.stringify(s.srs);
  assert.equal(sessionOf(s), 30);
  reviewQueue(s.srs, 30, NOW);
  assert.equal(JSON.stringify(s.srs), before);
  assert.equal(STATE_VERSION, 3);
  s.srs.a = enter(review(s.srs.a, 4, NOW), NOW);
  assert.equal(s.srs.a.history.length, 3, 'history kept');
  assert.deepEqual(validateState(s), []);
  const merged = mergeStates(s, { ...structuredClone(s), srs: { a: old() } });
  assert.equal(merged.srs.a.history.length, 3);
  assert.ok(inReview(merged.srs.a) && merged.srs.b);
});

test('intervals: a late success counts, a lapse keeps part of what was known, nothing goes past 180 days', () => {
  const onTime = review(old({ reps: 3, interval: 10, due: NOW.toISOString() }), 4, NOW);
  const late = review(old({ reps: 3, interval: 10, due: ago(10).toISOString() }), 4, NOW);
  assert.ok(late.interval > onTime.interval);
  const miss = review(old({ reps: 5, interval: 40 }), 1, NOW);
  assert.deepEqual([miss.interval, miss.keep, miss.reps], [0, 7, 0]);
  const back = review(miss, 4, new Date(NOW.getTime() + 6e5));
  assert.equal(back.interval, 7);
  assert.equal(review(old({ reps: 9, interval: 170 }), 5, NOW).interval, 180);
});

test('the plan gives more time to reviews when words pile up, and less to the lesson', () => {
  const data = { curriculum: { lessons: [{ id: 'w01-l1', title: 'L', week: 1, level: 'A1', order: 1, status: 'available', prerequisites: [] }] }, integratives: [], scenes: [] };
  for (const m of [15, 30, 60]) {
    const s = createInitialState();
    s.srs = many(3, () => old());
    const light = dailyPlan(s, data, m, NOW);
    s.srs = many(200, () => old());
    const full = dailyPlan(s, data, m, NOW);
    const mins = (p, k) => p.blocks.find((b) => b.kind === k).minutes;
    assert.ok(mins(full, 'reviews') > mins(light, 'reviews') && mins(full, 'lesson') < mins(light, 'lesson'));
    for (const p of [light, full]) { assert.equal(p.blocks.reduce((n, b) => n + b.minutes, 0), m); assert.ok(mins(p, 'lesson') >= 7); }
  }
});
