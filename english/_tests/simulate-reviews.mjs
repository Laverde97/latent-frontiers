/* Simulates the 26 weeks of the course for several learner profiles, with the
   review system before and after the adaptive queue.
     node _tests/simulate-reviews.mjs [--json]
   The real functions of the app decide what is reviewed and when it returns.
   An independent memory model decides whether the learner remembers: the
   forgetting curve and stability formulas of FSRS-4, with its published default
   weights. The scheduler never sees that model. Words, lessons and minutes come
   from the course files. It is a model: it compares two systems, it doesn't
   predict a person. */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { newCard, review, isDue, qualityFromAttempt } from '../app/core/srs.js';
import { reviewQueue, enter, CARDS_PER_MINUTE, REVIEW_MINUTES } from '../app/core/review-queue.js';

const root = new URL('../', import.meta.url);
const DAY = 864e5;
const start = Date.UTC(2027, 0, 4, 15);
/* ---- the course ---- */
const course = [];
for (let w = 1; w <= 26; w += 1) {
  for (const l of ['l1', 'l2', 'l3', 'l4', 'l5', 'review']) {
    const f = `w${String(w).padStart(2, '0')}-${l}.json`;
    const p = ['_drafts/data/lessons/', 'data/lessons/'].map((d) => new URL(d + f, root)).find((x) => existsSync(x));
    const L = JSON.parse(readFileSync(p, 'utf8'));
    course.push({ week: w, minutes: L.minutes, words: L.vocabIds || [], tested: new Set(L.steps.flatMap((s) => (s.exercises || []).map((e) => e.vocab)).filter(Boolean)) });
  }
}
/* ---- the system before (app at commit 1c9383b): SM-2, oldest first, fixed minutes ---- */
const OLD_MIN = { 15: 4, 30: 5, 60: 7 };
function oldReview(card, q, now) {
  const c = { ...card, history: [...card.history] };
  if (q < 3) { c.reps = 0; c.interval = 0; c.lapses += 1; c.due = new Date(+now + 6e5).toISOString(); } else {
    c.reps += 1; c.interval = c.reps === 1 ? 1 : c.reps === 2 ? 3 : Math.round(c.interval * c.ef); c.due = new Date(+now + c.interval * DAY).toISOString();
  }
  c.ef = Math.round(Math.max(1.3, c.ef + 0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)) * 1000) / 1000;
  c.history.push({ at: now.toISOString(), q }); return c;
}
/* ---- the learner's memory (FSRS-4) ---- */
const W = [0.4, 0.6, 2.4, 5.8, 4.93, 0.94, 0.86, 0.01, 1.49, 0.14, 0.94, 2.18, 0.05, 0.34, 1.26, 0.29, 2.61];
const recall = (m, now) => (m ? 1 / (1 + (now - m.at) / DAY / (9 * m.s)) : 0);
function remember(m, now, ok, good) {
  const r = recall(m, now);
  m.s = ok ? m.s * (1 + Math.exp(W[8]) * (11 - m.d) * m.s ** -W[9] * (Math.exp(W[10] * (1 - r)) - 1) * (good ? 1 : W[15]) * m.gain)
    : Math.max(0.1, Math.min(m.s, W[11] * m.d ** -W[12] * ((m.s + 1) ** W[13] - 1) * Math.exp(W[14] * (1 - r))));
  m.at = now;
}
const rng = (seed) => () => { seed = (seed + 0x6D2B79F5) >>> 0; let x = Math.imul(seed ^ (seed >>> 15), seed | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };

export const PROFILES = [
  { id: 'Regular, 60 min', session: 60, days: 6 },
  { id: 'Regular, 30 min', session: 30, days: 6 },
  { id: 'Regular, 15 min', session: 15, days: 6 },
  { id: 'Forgets easily, 30 min', session: 30, days: 6, hard: 2, gain: 0.6, right: 0.65 },
  { id: 'Remembers well, 30 min', session: 30, days: 6, hard: -2, gain: 1.4, right: 0.92 },
  { id: 'Irregular (about 3 days a week), 30 min', session: 30, days: 6, attend: 0.5 },
  { id: 'Two-week break in week 11, 30 min', session: 30, days: 6, gap: [70, 84] },
  { id: 'Changes to the new system in week 15 with the old backlog, 30 min', session: 30, days: 6, switchAt: 98 },
  { id: 'Own pace, 60 min (22 for video and speaking)', session: 60, days: 6, own: true, other: 22 },
  { id: 'Own pace, 30 min', session: 30, days: 6, own: true },
  { id: 'Own pace, 15 min', session: 15, days: 6, own: true }
];

/* mode: 'before', 'time' (the old system with the review minutes of the new one) or 'after' */
function simulate(p, mode, seed) {
  let adaptive = mode === 'after' && !p.switchAt;
  const rnd = rng(seed); const srs = {}; const mem = {}; const due = []; const mins = []; let next = 0; let bank = 0; let reviews = 0; let peak = 0; let ok = 0; let asked = 0;
  const lesson = (now) => {
    const L = course[next]; next += 1;
    for (const id of L.words) {
      const d = Math.max(1, Math.min(10, 5 + (p.hard || 0) + (rnd() + rnd() + rnd() - 1.5) * 3));
      const tested = L.tested.has(id); const right = rnd() < (p.right || 0.8) - (d - 5) * 0.05;
      mem[id] = { s: tested ? (right ? W[2] : W[0]) : W[1], d, at: +now, gain: p.gain || 1 };
      srs[id] = newCard(now);
      if (tested) { srs[id] = (adaptive ? review : oldReview)(srs[id], qualityFromAttempt({ correct: right }), now); }
    }
  };
  const ask = (id, now) => {
    const good = rnd() < recall(mem[id], +now); const q = good ? (rnd() < 0.12 ? 3 : rnd() < 0.08 ? 5 : 4) : 1;
    remember(mem[id], +now, good, q > 3); reviews += 1; asked += 1; ok += good ? 1 : 0; return q;
  };
  for (let day = 0; day < 182; day += 1) {
    const now = new Date(start + day * DAY); const week = Math.floor(day / 7);
    const here = day % 7 < p.days && !(p.gap && day >= p.gap[0] && day < p.gap[1]) && !(p.attend && rnd() > p.attend);
    if (mode === 'after' && p.switchAt && day >= p.switchAt) { adaptive = true; }
    if (here) {
      let cards; let spent = 0;
      if (adaptive) {
        const Q = reviewQueue(srs, p.session, now); cards = Q.cards; due.push([week, Q.due]); peak = Math.max(peak, Q.due);
        const again = [];
        for (const id of cards) { const q = ask(id, now); srs[id] = enter(review(srs[id], q, now), now); spent += 1; if (q < 3) { again.push(id); } }
        for (const id of again) { const t = new Date(+now + 5e5); const q = ask(id, t); asked -= 1; ok -= q >= 3 ? 1 : 0; srs[id] = review(srs[id], q, t); spent += 1; }
      } else {
        const all = Object.keys(srs).filter((id) => isDue(srs[id], now)).sort((a, b) => (srs[a].due < srs[b].due ? -1 : 1));
        due.push([week, all.length]); peak = Math.max(peak, all.length);
        cards = all.slice(0, (mode === 'time' ? REVIEW_MINUTES[p.session] : OLD_MIN[p.session]) * CARDS_PER_MINUTE);
        for (const id of cards) { srs[id] = oldReview(srs[id], ask(id, now), now); spent += 1; }
      }
      mins.push(spent / CARDS_PER_MINUTE);
      if (p.own) { bank += p.session - (p.other || 0) - spent / CARDS_PER_MINUTE; while (next < course.length && bank >= course[next].minutes) { bank -= course[next].minutes; lesson(now); } }
    }
    /* course pace: six units a week, on the days that the learner studies */
    if (!p.own && (here || p.attend)) { const target = Math.min(course.length, p.gap && day >= p.gap[1] ? (week - 2) * 6 + (day % 7) + 1 : week * 6 + Math.min(6, (day % 7) + 1)); while (here && next < target) { lesson(now); } }
  }
  const end = start + 182 * DAY; const ids = Object.keys(mem);
  const known = (t) => ids.reduce((n, id) => n + recall(mem[id], t), 0);
  const avg = (w) => { const x = due.filter(([k]) => k === w - 1).map(([, n]) => n); return x.length ? x.reduce((a, b) => a + b, 0) / x.length : null; };
  return { w4: avg(4), w8: avg(8), w14: avg(14), w20: avg(20), w26: avg(26), peak, minutes: mins.reduce((a, b) => a + b, 0) / mins.length, met: ids.length, units: next, known: known(end), known30: known(end + 30 * DAY), success: ok / asked,
    waiting: adaptive ? reviewQueue(srs, p.session, new Date(end)).waiting : 0, hard: (() => { const h = ids.filter((id) => mem[id].d >= 6.5); return h.length ? h.reduce((n, id) => n + recall(mem[id], end), 0) / h.length : 0; })() };
}
const RUNS = 8;
const mean = (rows) => Object.fromEntries(Object.keys(rows[0]).map((k) => { const x = rows.map((r) => r[k]).filter((v) => v != null); return [k, x.length ? x.reduce((a, b) => a + b, 0) / x.length : null]; }));
export const run = () => PROFILES.map((p) => ({ profile: p.id, ...Object.fromEntries(['before', 'time', 'after'].map((m) => [m, mean(Array.from({ length: RUNS }, (_, i) => simulate(p, m, i + 1)))])) }));

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  const out = run();
  if (process.argv.includes('--json')) { console.log(JSON.stringify(out, null, 1)); } else {
    const r = (x, d = 0) => (x == null ? '–' : x.toFixed(d));
    for (const o of out) {
      console.log(`\n${o.profile}`);
      for (const k of ['before', 'time', 'after']) { const m = o[k]; console.log(`  ${k.padEnd(6)} due/day w4 ${r(m.w4)} w8 ${r(m.w8)} w14 ${r(m.w14)} w20 ${r(m.w20)} w26 ${r(m.w26)} | peak ${r(m.peak)} | ${r(m.minutes, 1)} min/day | right ${r(100 * m.success)}% | words met ${r(m.met)} remembered ${r(m.known)} (30 days later ${r(m.known30)}) | hard ${r(100 * m.hard)}% | waiting ${r(m.waiting)} | units ${r(m.units)}`); }
    }
  }
}
