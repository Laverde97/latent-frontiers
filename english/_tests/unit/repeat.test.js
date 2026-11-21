/* Activity repetition (state v3): migration of existing progress, exact
   per-writer attempt counters, attempt history, merges between devices and
   between tabs, weekly assessments, skill indicators and spaced repetition.
   Pure / in-memory only: no account, no network. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  STATE_VERSION, HISTORY_MAX, Store, memoryStorage, migrate, importState, validateState, recordActivity,
  recordAssessment, createInitialState, sumCounts, canonicalJSON
} from '../../app/core/store.js';
import { mergeStates, SyncEngine } from '../../app/core/sync.js';
import { skillSummary, compareAttempt } from '../../app/core/scoring.js';
import { newCard, review, reviewOnRepeat } from '../../app/core/srs.js';
import { shuffle } from '../../app/ui/components/exercises.js';

const appDir = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'app');
const clone = (x) => JSON.parse(JSON.stringify(x));
const T = (m) => new Date(Date.UTC(2026, 10, 21, 10, m, 0));
const act = (s, l, a) => s.lessons[l].activities[a];

/* a v2 document shaped like a real learner's (same structure as the
   progress validated in Chrome/Edge: vocabulary 1 try 90%, listening 1 try
   60%, a studio recording with 4 tries, evidence and cards) */
function v2Fixture() {
  return {
    version: 2,
    createdAt: '2026-11-20T10:00:00.000Z',
    updatedAt: '2026-11-21T15:20:00.000Z',
    settings: { esSupport: true, studyMode: 'standard', rate: 0.9, voiceURI: null, micConsent: true, saveRecordings: false },
    lessons: {
      'w01-l1': {
        status: 'in_progress', startedAt: '2026-11-20T17:00:00.000Z', completedAt: null, attempts: 1, cursor: 2,
        activities: {
          s1: { done: true, score: 4.5, max: 5, ratio: 0.9, source: 'auto', skill: null, attempts: 1, best: 0.9, lastAt: '2026-11-20T17:14:04.352Z' },
          s2: { done: true, score: 3, max: 5, ratio: 0.6, source: 'auto', skill: 'listening', attempts: 1, best: 0.6, lastAt: '2026-11-21T15:19:52.530Z' }
        }
      },
      studio: {
        status: 'in_progress', startedAt: '2026-11-21T09:00:00.000Z', completedAt: null, attempts: 1,
        activities: {
          'rec-w01-l1-3': { done: true, score: 0, max: 0, ratio: null, source: 'practice', skill: null, attempts: 4, best: null, lastAt: '2026-11-21T09:34:00.000Z', detail: { seconds: 2.1 } },
          'repeat-w01-l1-3': { done: true, score: 3, max: 3, ratio: 1, source: 'asr', skill: 'speaking', attempts: 1, best: 1, lastAt: '2026-11-21T09:34:45.000Z' }
        }
      }
    },
    evidence: [
      { skill: 'speaking', source: 'asr', score: 1, lessonId: 'studio', activityId: 'repeat-w01-l1-3', at: '2026-11-21T09:34:45.000Z' },
      { skill: 'listening', source: 'auto', score: 0.6, lessonId: 'w01-l1', activityId: 's2', at: '2026-11-21T15:19:52.530Z' }
    ],
    practice: { '2026-11-20': 30, '2026-11-21': 7.25 },
    srs: { hello: newCard(new Date('2026-11-20T00:00:00Z')) },
    diagnostic: null,
    assessments: { week1: { at: '2026-11-20T18:00:00.000Z', lessonId: 'w01-review', bySkill: { listening: [{ ratio: 0.8, source: 'auto', step: 's1' }] } } },
    badges: {},
    events: []
  };
}

/* ---- migration v2 → v3 ---------------------------------------------------- */
test('v2 → v3 keeps every existing count, best and date; legacy counter = attempts; nothing invented', () => {
  const v2 = v2Fixture();
  const v3 = migrate(clone(v2));
  assert.equal(v3.version, 3);
  assert.equal(STATE_VERSION, 3);
  assert.deepEqual(validateState(v3), []);
  for (const [lid, l] of Object.entries(v2.lessons)) {
    for (const [aid, a] of Object.entries(l.activities)) {
      const b = act(v3, lid, aid);
      assert.equal(b.attempts, a.attempts, `${lid}/${aid} attempts`);
      assert.deepEqual(b.counts, { legacy: a.attempts });
      assert.deepEqual(b.history, []);                                   /* no fabricated history */
      assert.equal(b.best, a.best);
      assert.equal(b.lastAt, a.lastAt);
      assert.equal(b.ratio, a.ratio);
    }
  }
  assert.deepEqual(v3.evidence, v2.evidence);
  assert.deepEqual(v3.practice, v2.practice);
  assert.deepEqual(v3.srs, v2.srs);
  assert.equal(v3.lessons['w01-l1'].cursor, 2);
  /* weekly assessment: its result becomes the official first attempt */
  assert.equal(v3.assessments.week1.first.mean, 0.8);
  assert.equal(v3.assessments.week1.best.mean, 0.8);
  assert.deepEqual(v3.assessments.week1.counts, { legacy: 1 });
});

test('migration is idempotent, imports accept v2 files, and two independently migrated copies merge without changing any total', () => {
  const once = migrate(clone(v2Fixture()));
  assert.equal(canonicalJSON(migrate(clone(once))), canonicalJSON(once));
  const imp = importState(JSON.stringify({ app: 'english-fluency-lab', state: v2Fixture() }));
  assert.equal(imp.ok, true);
  assert.equal(act(imp.state, 'studio', 'rec-w01-l1-3').attempts, 4);
  const chrome = migrate(clone(v2Fixture()));
  const edge = migrate(clone(v2Fixture()));
  const m = mergeStates(chrome, edge);
  for (const [lid, aid, n] of [['w01-l1', 's1', 1], ['w01-l1', 's2', 1], ['studio', 'rec-w01-l1-3', 4], ['studio', 'repeat-w01-l1-3', 1]]) {
    assert.equal(act(m, lid, aid).attempts, n);
  }
  assert.equal(m.evidence.length, 2);
});

test('a newer state version is refused, so an older client can never merge or overwrite it', async () => {
  assert.throws(() => migrate({ version: STATE_VERSION + 1 }), /Unsupported future version/);
  /* the sync engine reads and merges before writing: once a newer client
     has written (the server revision moved past the one this client knows)
     it must merge, and with a future-version remote it stops before saving */
  let saved = 0;
  const store = new Store(memoryStorage(), 'k');
  const engine = new SyncEngine({
    backend: { load: async () => ({ state: { version: STATE_VERSION + 1, lessons: {} }, rev: 7 }), save: async () => { saved++; return { status: 'ok', rev: 8 }; } },
    store, readMeta: () => ({ rev: 6, dirty: true }), writeMeta: () => {}
  });
  await assert.rejects(engine.sync());
  assert.equal(saved, 0);
});

/* ---- attempts, counters and history -------------------------------------- */
test('each attempt is added (never replaced): history with unique ids, best kept, last result updated', () => {
  const s = createInitialState();
  recordActivity(s, 'L', 'a', { score: 5, max: 5, source: 'auto', skill: 'listening' }, T(1), 'W');
  recordActivity(s, 'L', 'a', { score: 2, max: 5, source: 'auto', skill: 'listening' }, T(2), 'W');
  const a = act(s, 'L', 'a');
  assert.equal(a.attempts, 2);
  assert.equal(a.best, 1);                                                  /* 100% stays the best */
  assert.equal(a.ratio, 0.4);                                               /* last result */
  assert.equal(a.lastAt, T(2).toISOString());
  assert.equal(a.history.length, 2);
  assert.notEqual(a.history[0].id, a.history[1].id);
  assert.deepEqual(a.history.map((x) => x.ratio), [1, 0.4]);
  /* every attempt has its own evidence, linked by attempt id */
  assert.deepEqual(s.evidence.map((e) => e.aid), a.history.map((x) => x.id));
});

test('offline on two devices: 2 + 1 repeats from a legacy 3 give exactly 6, in any merge order and when merged again', () => {
  const base = migrate(clone(v2Fixture()));
  base.lessons.studio.activities['rec-w01-l1-3'].counts = { legacy: 3 };
  base.lessons.studio.activities['rec-w01-l1-3'].attempts = 3;
  const A = clone(base);
  const B = clone(base);
  recordActivity(A, 'studio', 'rec-w01-l1-3', { score: 0, max: 0, source: 'practice', skill: null }, T(10), 'tab-A');
  recordActivity(A, 'studio', 'rec-w01-l1-3', { score: 0, max: 0, source: 'practice', skill: null }, T(11), 'tab-A');
  recordActivity(B, 'studio', 'rec-w01-l1-3', { score: 0, max: 0, source: 'practice', skill: null }, T(12), 'tab-B');
  const ab = mergeStates(A, B);
  const ba = mergeStates(B, A);
  for (const m of [ab, ba, mergeStates(ab, B), mergeStates(ab, A), mergeStates(ab, ab)]) {
    const a = act(m, 'studio', 'rec-w01-l1-3');
    assert.equal(a.attempts, 6);
    assert.deepEqual(a.counts, { legacy: 3, 'tab-A': 2, 'tab-B': 1 });
    assert.equal(a.history.length, 3);
    assert.equal(new Set(a.history.map((x) => x.id)).size, 3);
  }
  assert.equal(canonicalJSON(act(ab, 'studio', 'rec-w01-l1-3')), canonicalJSON(act(ba, 'studio', 'rec-w01-l1-3')));
});

test('more than 50 attempts: the total stays exact (120) while the visible history keeps the newest 50', () => {
  const copies = { A: createInitialState(), B: createInitialState(), C: createInitialState() };
  let m = 0;
  for (let i = 0; i < 40; i++) {
    for (const w of ['A', 'B', 'C']) { recordActivity(copies[w], 'L', 'x', { score: i % 2, max: 1, source: 'auto', skill: null }, new Date(Date.UTC(2026, 10, 21, 0, 0, m++)), w); }
    if (i % 7 === 0) {                                                     /* occasional syncs in between */
      const all = mergeStates(mergeStates(copies.A, copies.B), copies.C);
      copies.A = mergeStates(copies.A, all);
    }
  }
  const final = mergeStates(mergeStates(copies.A, copies.B), copies.C);
  const a = act(final, 'L', 'x');
  assert.equal(a.attempts, 120);
  assert.equal(sumCounts(a.counts), 120);
  assert.equal(a.history.length, HISTORY_MAX);
  assert.equal(a.history[a.history.length - 1].at, new Date(Date.UTC(2026, 10, 21, 0, 0, m - 1)).toISOString());
  assert.equal(act(mergeStates(final, final), 'L', 'x').attempts, 120);
});

test('reload: a new writer continues the total; merging with the copy saved before the reload still gives the exact total', () => {
  const s = createInitialState();
  recordActivity(s, 'L', 'a', { score: 1, max: 1, source: 'auto', skill: null }, T(1), 'load-1');
  recordActivity(s, 'L', 'a', { score: 1, max: 1, source: 'auto', skill: null }, T(2), 'load-1');
  const beforeReload = clone(s);
  const reloaded = migrate(clone(s));
  recordActivity(reloaded, 'L', 'a', { score: 0, max: 1, source: 'auto', skill: null }, T(3), 'load-2');
  assert.equal(act(reloaded, 'L', 'a').attempts, 3);
  assert.equal(act(mergeStates(reloaded, beforeReload), 'L', 'a').attempts, 3);
  assert.equal(act(mergeStates(beforeReload, reloaded), 'L', 'a').attempts, 3);
});

test('duplicated tabs never share a writer id (fresh full UUID per page load, nothing from sessionStorage)', async () => {
  const a = await import('../../app/core/writer.js?tab=1');
  const b = await import('../../app/core/writer.js?tab=2');
  assert.notEqual(a.WRITER_ID, b.WRITER_ID);
  for (const id of [a.WRITER_ID, b.WRITER_ID]) { assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/); }
  assert.doesNotMatch(readFileSync(join(appDir, 'core', 'writer.js'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''), /sessionStorage|localStorage/);
});

test('evidence of two attempts in the same millisecond is kept (keyed by attempt id)', () => {
  const s = createInitialState();
  recordActivity(s, 'L', 'a', { score: 1, max: 1, source: 'auto', skill: 'reading' }, T(1), 'W');
  recordActivity(s, 'L', 'a', { score: 0, max: 1, source: 'auto', skill: 'reading' }, T(1), 'W');
  assert.equal(mergeStates(s, s).evidence.length, 2);
  assert.equal(mergeStates(clone(s), s).evidence.length, 2);
});

/* ---- tabs of the same profile ---------------------------------------------- */
function tabs(locks = null) {
  const storage = memoryStorage();
  const listeners = [];
  const mk = () => {
    const target = { addEventListener: (ev, fn) => listeners.push({ store: null, fn }), removeEventListener() {} };
    const st = new Store(storage, 'efl-progress', { merge: mergeStates, locks });
    st.listenToOtherTabs(target);
    listeners[listeners.length - 1].store = st;
    return st;
  };
  /* deliver a 'storage' event to every tab except the writer */
  const broadcast = (from, key = 'efl-progress') => { for (const l of listeners) { if (l.store !== from) { l.fn({ key }); } } };
  return { storage, mk, broadcast };
}
const rec = (st, w, m) => st.update((s) => { recordActivity(s, 'L', 'a', { score: 1, max: 1, source: 'auto', skill: 'reading' }, T(m), w); });
const stored = (storage) => JSON.parse(storage.getItem('efl-progress'));

test('two tabs writing interleaved WITHOUT storage events do not overwrite each other (read → merge → write)', () => {
  const { storage, mk } = tabs();
  const A = mk(); const B = mk();
  for (let i = 0; i < 10; i++) { rec(A, 'A', i); rec(B, 'B', i); }
  const a = stored(storage).lessons.L.activities.a;
  assert.equal(a.attempts, 20);
  assert.deepEqual(a.counts, { A: 10, B: 10 });
  assert.equal(stored(storage).evidence.length, 20);
});

test('storage events bring the other tab’s attempts into memory; a tab holding more writes it back', () => {
  const { storage, mk, broadcast } = tabs();
  const A = mk(); const B = mk();
  rec(A, 'A', 1); broadcast(A);
  assert.equal(act(B.state, 'L', 'a').attempts, 1);                        /* B sees A's attempt */
  /* stale overwrite (as a lagging per-process cache could cause): the
     stored copy loses A's attempt; A's storage event handler repairs it */
  const lossy = stored(storage); lossy.lessons.L.activities.a.counts = { B: 0 }; lossy.lessons.L.activities.a.attempts = 0; lossy.lessons.L.activities.a.history = [];
  storage.setItem('efl-progress', JSON.stringify(lossy));
  broadcast(B);
  assert.equal(stored(storage).lessons.L.activities.a.attempts, 1);
});

test('reset / import in one tab is adopted by the others and not resurrected by their old data', () => {
  const { storage, mk, broadcast } = tabs();
  const A = mk(); const B = mk();
  rec(A, 'A', 1); broadcast(A);
  B.reset(); broadcast(B, 'efl-epoch:efl-progress'); broadcast(B);
  assert.equal(Object.keys(A.state.lessons).length, 0);
  rec(A, 'A', 2);
  assert.equal(stored(storage).lessons.L.activities.a.attempts, 1);       /* only the new attempt */
});

test('settings: the newest change wins across tabs (a tab that did not touch them adopts the other’s)', () => {
  const { storage, mk, broadcast } = tabs();
  const A = mk(); const B = mk();
  A.update((s) => { s.settings.esSupport = false; }); broadcast(A);
  rec(B, 'B', 1);
  assert.equal(stored(storage).settings.esSupport, false);
});

/* exclusive locks (fake LockManager with the same semantics as navigator.locks) */
function fakeLocks() {
  const chains = new Map();
  let held = 0; let maxHeld = 0;
  return {
    stats: () => ({ maxHeld }),
    request(name, opts, cb) {
      const prev = chains.get(name) || Promise.resolve();
      const run = prev.then(async () => { held++; maxHeld = Math.max(maxHeld, held); try { return await cb(); } finally { held--; } });
      chains.set(name, run.catch(() => {}));
      return run;
    }
  };
}

test('with locks: bursts from two tabs are all saved, writes are coalesced and never overlap', async () => {
  const locks = fakeLocks();
  const { storage, mk } = tabs(locks);
  const A = mk(); const B = mk();
  let writes = 0;
  const orig = storage.setItem; storage.setItem = (k, v) => { if (k === 'efl-progress') { writes++; } return orig(k, v); };
  for (let i = 0; i < 100; i++) { rec(A, 'A', i % 60); rec(B, 'B', i % 60); }
  await Promise.all([A.flushed(), B.flushed()]);
  const a = stored(storage).lessons.L.activities.a;
  assert.equal(a.attempts, 200);
  assert.equal(stored(storage).evidence.length, 200);
  assert.ok(writes < 20, `coalesced: ${writes} writes for 200 attempts`);
  assert.equal(locks.stats().maxHeld, 1);
});

test('without locks (older browsers) the same read → merge → write path is used synchronously', () => {
  const { storage, mk } = tabs(null);
  const A = mk();
  rec(A, 'A', 1);
  assert.equal(stored(storage).lessons.L.activities.a.attempts, 1);       /* written immediately */
});

/* ---- assessments, indicators, spaced repetition, feedback, shuffling ----- */
test('weekly assessment: first attempt is official, latest and best are kept, re-opening the summary adds nothing', () => {
  const s = createInitialState();
  const snap = (mean, at, basedOn) => ({ at, lessonId: 'w01-review', basedOn, bySkill: { listening: [{ ratio: mean, source: 'auto', step: 's1' }] } });
  recordAssessment(s, 'week1', snap(0.6, '2026-11-21T10:00:00.000Z', 'b1'), 'W');
  recordAssessment(s, 'week1', snap(0.6, '2026-11-21T10:05:00.000Z', 'b1'), 'W');   /* same results: no new attempt */
  assert.equal(s.assessments.week1.attempts, 1);
  recordAssessment(s, 'week1', snap(0.9, '2026-11-21T11:00:00.000Z', 'b2'), 'W');
  recordAssessment(s, 'week1', snap(0.7, '2026-11-21T12:00:00.000Z', 'b3'), 'W');
  const a = s.assessments.week1;
  assert.equal(a.attempts, 3);
  assert.equal(a.first.mean, 0.6);
  assert.equal(a.first.at, '2026-11-21T10:00:00.000Z');
  assert.equal(a.best.mean, 0.9);
  assert.equal(a.bySkill.listening[0].ratio, 0.7);                           /* latest */
  /* another device with an older first attempt: the earliest stays official */
  const other = createInitialState();
  recordAssessment(other, 'week1', snap(0.5, '2026-11-20T09:00:00.000Z', 'x'), 'V');
  const m = mergeStates(s, other).assessments.week1;
  assert.equal(m.first.mean, 0.5);
  assert.equal(m.best.mean, 0.9);
  assert.equal(m.attempts, 4);
});

test('skill indicators count each activity once (its latest attempt): ten 100% repeats do not inflate a skill', () => {
  const s = createInitialState();
  for (let i = 0; i < 10; i++) { recordActivity(s, 'L', 'easy', { score: 1, max: 1, source: 'auto', skill: 'reading' }, T(i), 'W'); }
  recordActivity(s, 'L', 'hard', { score: 0, max: 1, source: 'auto', skill: 'reading' }, T(20), 'W');
  const r = skillSummary(s.evidence).reading;
  assert.equal(r.auto.n, 2);
  assert.equal(r.auto.mean, 0.5);
  assert.equal(s.evidence.length, 11);                                     /* the full log is kept */
});

test('spaced repetition on a repeat: a correct card that is not due is left alone; wrong or due cards are reviewed', () => {
  const now = new Date('2026-11-21T12:00:00Z');
  const fresh = review(newCard(new Date('2026-11-21T11:00:00Z')), 4, new Date('2026-11-21T11:00:00Z'));   /* due tomorrow */
  assert.equal(reviewOnRepeat(fresh, true, now), false);
  assert.equal(reviewOnRepeat(fresh, false, now), true);
  assert.equal(reviewOnRepeat({ ...fresh, due: '2026-11-21T11:59:00Z' }, true, now), true);
  assert.equal(reviewOnRepeat(undefined, true, now), true);
});

test('comparative feedback covers every case', () => {
  assert.equal(compareAttempt(null, 0.5), 'first');
  assert.equal(compareAttempt({ attempts: 2, best: 0.8, ratio: 0.6 }, 1), 'newBest');
  assert.equal(compareAttempt({ attempts: 2, best: 0.8, ratio: 0.6 }, 0.8), 'equalBest');
  assert.equal(compareAttempt({ attempts: 2, best: 0.8, ratio: 0.4 }, 0.6), 'improved');
  assert.equal(compareAttempt({ attempts: 2, best: 0.8, ratio: 0.6 }, 0.4), 'lower');
  assert.equal(compareAttempt({ attempts: 2, best: 0.8, ratio: 0.6 }, 0.6), 'same');
  assert.equal(compareAttempt({ attempts: 1, best: null, ratio: null }, null), 'noScore');
});

test('options order: round 0 is unchanged from before, a repeat round changes it', () => {
  const idx = [0, 1, 2, 3];
  const seed = 'v1:How are you?';
  assert.deepEqual(shuffle(idx, seed), shuffle(idx, seed));                /* stable */
  const rounds = [1, 2, 3].map((r) => shuffle(idx, `${seed}:${r}`).join(''));
  assert.ok(rounds.some((o) => o !== shuffle(idx, seed).join('')), 'a repeat reorders the options');
});
