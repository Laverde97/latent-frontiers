import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState, recordActivity } from '../../app/core/store.js';
import { dailyPlan, nextGoal, openMistakes, skillProgress } from '../../app/core/daily-plan.js';
import { isDemonstrated, nextLesson } from '../../app/core/recommender.js';
import { newCard } from '../../app/core/srs.js';
import { mergeStates } from '../../app/core/sync.js';

const p2 = (n) => String(n).padStart(2, '0');
const LEVEL = (w) => (w < 5 ? 'A1' : w < 9 ? 'A2' : w < 15 ? 'B1' : w < 21 ? 'B2' : 'C1');
const lessons = [];
const integratives = [];
for (let w = 1; w <= 26; w++) {
  for (let i = 1; i <= 5; i++) { lessons.push({ id: `w${p2(w)}-l${i}`, title: `L${w}.${i}`, week: w, level: LEVEL(w), order: i, status: 'available', prerequisites: i > 1 ? [`w${p2(w)}-l${i - 1}`] : (w > 1 ? [`w${p2(w - 1)}-l5`] : []) }); }
  integratives.push({ id: `w${p2(w)}-review`, title: `C${w}`, week: w, level: LEVEL(w), status: 'available' });
}
const DATA = { curriculum: { lessons }, integratives, scenes: [{ id: 'v9', title: 'V9', level: 'B1', week: 9, status: 'available' }] };
const complete = (s, id, extra = {}) => { s.lessons[id] = { status: 'completed', attempts: 1, activities: {}, autoMean: 0.9, needsReview: false, ...extra }; };

test('a new learner starts at A1, a chosen level starts at its first week, older documents without the setting still work', () => {
  const s = createInitialState();
  assert.equal(nextGoal(s, DATA.curriculum, integratives).meta.id, 'w01-l1');
  s.settings.startLevel = 'B1';
  assert.equal(nextGoal(s, DATA.curriculum, integratives).meta.id, 'w09-l1');
  assert.equal(nextLesson(s, DATA.curriculum).id, 'w09-l1');
});

test('after five lessons comes the challenge; a challenge passed first demonstrates the week without completing its lessons', () => {
  const s = createInitialState();
  for (let i = 1; i <= 5; i++) { complete(s, `w01-l${i}`); }
  assert.equal(nextGoal(s, DATA.curriculum, integratives).meta.id, 'w01-review');
  const d = createInitialState();
  complete(d, 'w01-review');
  assert.equal(isDemonstrated(d, 1), true);
  assert.equal(nextGoal(d, DATA.curriculum, integratives).meta.id, 'w02-l1');
  assert.equal(d.lessons['w01-l1'], undefined);
  complete(d, 'w01-review', { notAssessed: ['s2'] });
  assert.equal(isDemonstrated(d, 1), false, 'part of it could not be heard');
  complete(d, 'w01-review', { autoMean: 0.5 });
  assert.equal(isDemonstrated(d, 1), false);
});

test('15, 30 and 60 minutes follow the same path and always fill the time', () => {
  const s = createInitialState();
  s.settings.startLevel = 'B1';
  s.srs.x = { ...newCard(), due: '2020-01-01T00:00:00.000Z' };
  recordActivity(s, 'w09-l1', 's1', { score: 1, max: 3, source: 'auto', skill: null, detail: { wrong: ['v1', 'v2'] } });
  const kinds = (m) => dailyPlan(s, DATA, m).blocks.map((b) => b.kind);
  assert.deepEqual(kinds(15), ['reviews', 'lesson']);
  assert.deepEqual(kinds(30), ['reviews', 'mistakes', 'lesson']);
  assert.deepEqual(kinds(60), ['reviews', 'mistakes', 'lesson', 'video', 'speaking']);
  assert.equal(dailyPlan(s, DATA, 15).later.id, 'v9');
  for (const m of [15, 30, 60]) { assert.equal(dailyPlan(s, DATA, m).blocks.reduce((n, b) => n + b.minutes, 0), m); assert.equal(dailyPlan(createInitialState(), { ...DATA, scenes: [] }, 30).blocks.reduce((n, b) => n + b.minutes, 0), 30); }
});

test('mistakes: open until repaired on the first try; a new mistake reopens them; they survive a merge', () => {
  const s = createInitialState();
  recordActivity(s, 'w01-l1', 's3', { score: 0, max: 1, source: 'auto', skill: null, detail: { wrong: ['g1'] } }, new Date('2026-01-01'));
  assert.equal(openMistakes(s).length, 1);
  recordActivity(s, 'w01-l1', 'fix-s3-g1', { score: 0.5, max: 1, source: 'auto', skill: null }, new Date('2026-01-02'));
  assert.equal(openMistakes(s).length, 1, 'second try does not repair it');
  recordActivity(s, 'w01-l1', 'fix-s3-g1', { score: 1, max: 1, source: 'auto', skill: null }, new Date('2026-01-03'));
  assert.equal(openMistakes(s).length, 0);
  assert.equal(openMistakes(mergeStates(s, structuredClone(s))).length, 0);
  recordActivity(s, 'w01-l1', 's3', { score: 0, max: 1, source: 'auto', skill: null, detail: { wrong: ['g1'] } }, new Date('2026-01-04'));
  assert.equal(openMistakes(s).length, 1);
});

test('skill progress: first, latest and best; automatic and self-rated apart; missing evidence named', () => {
  const e = (at, score, source = 'auto', skill = 'listening') => ({ at, score, source, skill });
  const { rows, missing } = skillProgress([e('2026-01-02', 0.9), e('2026-01-01', 0.4), e('2026-01-03', 0.7), e('2026-01-03', 1, 'self'), e('2026-01-04', null)], ['speaking', 'listening']);
  assert.deepEqual(rows.map((r) => [r.source, r.first, r.latest, r.best]), [['auto', 0.4, 0.7, 0.9], ['self', 1, 1, 1]]);
  assert.deepEqual(missing, ['speaking']);
});
