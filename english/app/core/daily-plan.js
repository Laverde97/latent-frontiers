/* =========================================================================
   daily-plan.js — «What should I practise today?» in 15, 30 or 60 minutes.

   One path for every length; a longer session goes further along it:
     due review cards → recent mistakes → the next goal → real video →
     speaking without a script.
   Pure functions over the progress document; nothing here is stored except
   settings.startLevel and settings.sessionMinutes (both optional; a document
   without them starts at A1 with 30 minutes).
   The review block grows with the review load (review-queue.js) and the goal
   gives up that time, so new lessons slow down when words pile up.
   Every block says why it is there. No block awards a level.
   ========================================================================= */

import { reviewQueue } from './review-queue.js';
import { todayKey } from './store.js';
import { lessonStatus, startWeekOf, isDemonstrated } from './recommender.js';

export const SESSION_MINUTES = [15, 30, 60];
const BUDGET = {
  15: { mistakes: 0 },
  30: { mistakes: 5 },
  60: { mistakes: 6, video: 14, speaking: 8 }
};

/* Exercises missed (or solved only on the second try) and not repaired
   since. Newest first. → [{ lessonId, stepId, exId, at }] */
export function openMistakes(state, limit = Infinity) {
  const out = [];
  for (const [lessonId, l] of Object.entries(state.lessons)) {
    if (!/^w\d\d-/.test(lessonId)) { continue; }
    for (const [stepId, a] of Object.entries(l.activities || {})) {
      for (const exId of (a.detail && a.detail.wrong) || []) {
        const fix = l.activities[`fix-${stepId}-${exId}`];
        if (fix && fix.ratio === 1 && fix.lastAt >= a.lastAt) { continue; }
        out.push({ lessonId, stepId, exId, at: a.lastAt || '' });
      }
    }
  }
  return out.sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, limit);
}

/* The next goal on the path: a lesson in progress, the next lesson, or the
   weekly challenge once the five lessons are done. */
export function nextGoal(state, curriculum, integratives) {
  const from = startWeekOf(state);
  const weeks = [...new Set(curriculum.lessons.map((l) => l.week))].sort((a, b) => a - b);
  const done = (id) => state.lessons[id] && state.lessons[id].status === 'completed';
  for (const w of [...weeks.filter((x) => x >= from), ...weeks.filter((x) => x < from)]) {
    if (isDemonstrated(state, w)) { continue; }
    const lessons = curriculum.lessons.filter((l) => l.week === w && l.status === 'available');
    const next = lessons.find((l) => !done(l.id));
    if (next) { return { kind: 'lesson', meta: next, inProgress: lessonStatus(state, next) === 'in_progress' }; }
    const challenge = integratives.find((x) => x.week === w && x.status === 'available');
    if (lessons.length && challenge && !done(challenge.id)) { return { kind: 'challenge', meta: challenge, inProgress: !!state.lessons[challenge.id] }; }
  }
  return null;
}

const doneToday = (state, id, now) => {
  const l = state.lessons[id];
  return !!l && Object.values(l.activities || {}).some((a) => a.lastAt && todayKey(new Date(a.lastAt)) === todayKey(now));
};

export function dailyPlan(state, { curriculum, integratives = [], scenes = [] }, minutes = 30, now = new Date()) {
  const size = BUDGET[minutes] ? minutes : 30;
  const b = BUDGET[size];
  const blocks = [];
  const queue = reviewQueue(state.srs, size, now);
  const due = queue.cards.length;
  const mistakes = openMistakes(state);
  const goal = nextGoal(state, curriculum, integratives);
  if (due) { blocks.push({ kind: 'reviews', minutes: queue.minutes, params: { n: due }, view: 'vocab', load: queue.load }); }
  if (b.mistakes && mistakes.length) { blocks.push({ kind: 'mistakes', minutes: b.mistakes, params: { n: Math.min(8, mistakes.length) }, view: 'mistakes' }); }
  /* a short session with nothing due but fresh mistakes repairs them first */
  if (!b.mistakes && !due && mistakes.length) { blocks.push({ kind: 'mistakes', minutes: 4, params: { n: Math.min(8, mistakes.length) }, view: 'mistakes' }); }
  const week = goal ? goal.meta.week : null;
  const open = scenes.filter((s) => s.status === 'available' && !((state.lessons[`cinema:${s.id}`] || {}).status === 'completed'));
  const video = open.find((s) => s.week === week) || open.find((s) => s.week && goal && s.level === goal.meta.level) || open.find((s) => goal && s.level === goal.meta.level);
  const used = blocks.reduce((n, x) => n + x.minutes, 0) + (b.video && video ? b.video : 0) + (b.speaking || 0);
  if (goal) { blocks.push({ kind: goal.kind, minutes: size - used, params: { title: goal.meta.title, week }, view: 'lesson', id: goal.meta.id, inProgress: goal.inProgress, doneToday: doneToday(state, goal.meta.id, now) }); }
  if (b.video && video) { blocks.push({ kind: 'video', minutes: b.video, params: { title: video.title }, view: 'cinema', id: video.id, doneToday: doneToday(state, `cinema:${video.id}`, now) }); }
  if (b.speaking) { blocks.push({ kind: 'speaking', minutes: b.speaking, params: {}, view: 'speaking' }); }
  /* the video that a shorter session leaves for another day */
  const later = !b.video && video ? { title: video.title, id: video.id } : null;
  return { minutes, blocks, later, goal, queue };
}

/* first, latest and best result per skill, one row per kind of evidence:
   automatic and self-rated results are never put together */
export function skillProgress(evidence, skills) {
  const rows = [];
  for (const skill of skills) {
    for (const source of ['auto', 'self']) {
      const ev = evidence.filter((e) => e.skill === skill && e.source === source && e.score != null).sort((a, b) => (a.at < b.at ? -1 : 1));
      if (!ev.length) { continue; }
      rows.push({ skill, source, n: ev.length, first: ev[0].score, latest: ev[ev.length - 1].score, best: Math.max(...ev.map((e) => e.score)) });
    }
  }
  const missing = skills.filter((s) => !rows.some((r) => r.skill === s && r.n >= 2));
  return { rows, missing };
}
