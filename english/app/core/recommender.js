/* =========================================================================
   recommender.js — transparent rule-based recommendations.

   Rules, in priority order (each recommendation carries its reason):
     R1 rest       today's goal already met -> suggest rest / light review
     R2 continue   a lesson is in progress
     R3 reviews    vocabulary cards are due (spaced repetition)
     R4 repair     an auto-scored activity in a completed lesson < 70 %
     R5 weak-skill the weakest skill (auto evidence) is < 70 % -> its lab
     R6 next       the next available lesson whose prerequisites are done
     R7 speaking   no speaking evidence in the last 2 days -> Speaking Studio
     R8 scene      Cinema English: an available scene not started yet, once
                   the first lesson is completed (optional { scenes })
   A Cinema English scene in progress is also offered by R2.
   ========================================================================= */

import { reviewQueue, sessionOf } from './review-queue.js';
import { skillSummary } from './scoring.js';
import { todayKey } from './store.js';
import { STUDY_MODES } from './time.js';

/* first week of each level; settings.startLevel is the learner's choice */
export const LEVEL_FIRST_WEEK = { A1: 1, A2: 5, B1: 9, B2: 15, C1: 21 };
export const startWeekOf = (state) => LEVEL_FIRST_WEEK[state.settings.startLevel] || 1;
const pad = (n) => String(n).padStart(2, '0');

/* A weekly challenge passed with everything assessed shows that the week is
   known. Its lessons stay as they are: demonstrated is not «completed». */
export function isDemonstrated(state, week) {
  const r = state.lessons[`w${pad(week)}-review`];
  return !!r && r.status === 'completed' && !r.needsReview && r.autoMean != null && r.autoMean >= 0.7 && !(r.notAssessed || []).length;
}

export function lessonStatus(state, lessonMeta) {
  if (lessonMeta.status !== 'available') { return 'planned'; }
  const rec = state.lessons[lessonMeta.id];
  if (rec && rec.status === 'completed') { return rec.needsReview ? 'review' : 'completed'; }
  if (rec && rec.status === 'in_progress') { return 'in_progress'; }
  const prereqsDone = (lessonMeta.prerequisites || []).every(
    (p) => (state.lessons[p] && state.lessons[p].status === 'completed')
      || Number(p.slice(1, 3)) < startWeekOf(state) || isDemonstrated(state, Number(p.slice(1, 3)))
  );
  return prereqsDone ? 'available' : 'locked';
}

export function nextLesson(state, curriculum) {
  const from = startWeekOf(state);
  const open = curriculum.lessons.filter((l) => {
    const st = lessonStatus(state, l);
    return (st === 'available' || st === 'in_progress') && !isDemonstrated(state, l.week);
  });
  return open.find((l) => l.week >= from) || open[0] || null;
}

const SKILL_VIEW = { speaking: 'speaking', listening: 'listening', reading: 'readwrite', writing: 'readwrite' };

const sceneRec = (state, id) => state.lessons[`cinema:${id}`];

export function recommend(state, curriculum, now = new Date(), { scenes = null } = {}) {
  const recs = [];
  const mode = STUDY_MODES[state.settings.studyMode] || STUDY_MODES.standard;
  const today = state.practice[todayKey(now)] || 0;
  const due = reviewQueue(state.srs, sessionOf(state), now).cards.length;

  if (today >= mode.dailyMinutes) {
    recs.push({ rule: 'R1', key: 'rec.rest', params: { minutes: Math.round(today) }, view: due ? 'vocab' : null });
  }

  const inProgress = curriculum.lessons.find((l) => lessonStatus(state, l) === 'in_progress');
  if (inProgress) {
    recs.push({ rule: 'R2', key: 'rec.continue', params: { title: inProgress.title }, view: 'lesson', id: inProgress.id });
  }
  const available = (scenes || []).filter((s) => s.status === 'available');
  const sceneInProgress = available.find((s) => sceneRec(state, s.id) && sceneRec(state, s.id).status === 'in_progress'
    && Object.keys(sceneRec(state, s.id).activities || {}).length > 0);
  if (sceneInProgress) {
    recs.push({ rule: 'R2', key: 'rec.continueScene', params: { title: sceneInProgress.title }, view: 'cinema', id: sceneInProgress.id });
  }

  if (due > 0) {
    recs.push({ rule: 'R3', key: 'rec.reviews', params: { n: due }, view: 'vocab' });
  }

  for (const l of curriculum.lessons) {
    const rec = state.lessons[l.id];
    if (rec && rec.status === 'completed' && rec.weakActivities && rec.weakActivities.length) {
      recs.push({ rule: 'R4', key: 'rec.repair', params: { title: l.title }, view: 'lesson', id: l.id });
      break;
    }
  }

  const summary = skillSummary(state.evidence);
  const weak = Object.entries(summary)
    .filter(([, s]) => s.auto && s.auto.n >= 2 && s.auto.mean < 0.7)
    .sort((a, b) => a[1].auto.mean - b[1].auto.mean)[0];
  if (weak) {
    recs.push({ rule: 'R5', key: 'rec.weakSkill', params: { skill: weak[0], pct: Math.round(weak[1].auto.mean * 100) }, view: SKILL_VIEW[weak[0]] });
  }

  const next = nextLesson(state, curriculum);
  if (next && (!inProgress || next.id !== inProgress.id)) {
    recs.push({ rule: 'R6', key: 'rec.next', params: { title: next.title }, view: 'lesson', id: next.id });
  }

  const twoDaysAgo = now.getTime() - 2 * 24 * 3600 * 1000;
  const recentSpeaking = state.evidence.some((e) => e.skill === 'speaking' && new Date(e.at).getTime() >= twoDaysAgo);
  if (!recentSpeaking) {
    recs.push({ rule: 'R7', key: state.evidence.some((e) => e.skill === 'speaking') ? 'rec.speaking' : 'rec.speakingFirst', params: {}, view: 'speaking' });
  }

  const anyCompleted = curriculum.lessons.some((l) => state.lessons[l.id] && state.lessons[l.id].status === 'completed');
  const newScene = available.find((s) => !sceneRec(state, s.id));
  if (anyCompleted && newScene && !sceneInProgress) {
    recs.push({ rule: 'R8', key: 'rec.scene', params: { title: newScene.title }, view: 'cinema', id: newScene.id });
  }

  return recs;
}
