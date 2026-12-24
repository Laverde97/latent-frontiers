#!/usr/bin/env node
/* Validates all English Fluency Lab content with the same rules the app
   uses (app/core/content.js) plus cross-file integrity checks:
     - curriculum: 26 weeks, 130 core lessons, unique stable ids
     - every lesson marked "available" has a file that passes validation
     - no lesson file exists for a lesson marked "planned"
     - vocabulary ids/dialogue ids referenced by lessons exist
     - dialogue graphs: every `next` exists, an end node is reachable,
       no dead ends
     - vocabulary: unique ids, IPA present, required fields
     - diagnostic: items valid, level tags present
     - Cinema English: every scene passes validateScene (licence, provider,
       cues, references), index ↔ files agree, media files exist, answer
       keys self-match
   Exit code 1 on any error. */

import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { validateLesson, validateCurriculum, validateScene, validateCinemaIndex, weekCoverageErrors, EXERCISE_TYPES } from '../app/core/content.js';
import { runWritingChecks, answersMatch } from '../app/core/scoring.js';
import { validateExam, validateDiagnosticBank, validateExternalCatalog, examVideoErrors } from '../app/core/assessment.js';
import { _DICT } from '../app/i18n.js';
import { MANIFESTS, mergedManifest } from '../_tools/drafts.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'data');
/* Drafts live in _drafts/data (never published) and are checked with the
   same rules, combined with the published content exactly as the local
   preview does. --published checks only what a production build contains. */
const drafts = join(root, '..', '_drafts', 'data');
const WITH_DRAFTS = !process.argv.includes('--published') && existsSync(drafts);
const pathOf = (p) => (WITH_DRAFTS && existsSync(join(drafts, p)) ? join(drafts, p) : join(root, p));
const manifests = Object.fromEntries(await Promise.all(MANIFESTS.map(async (m) => [m, WITH_DRAFTS ? await mergedManifest(m, root, drafts) : JSON.parse(readFileSync(join(root, m), 'utf8'))])));
const read = (p) => manifests[p] || JSON.parse(readFileSync(pathOf(p), 'utf8'));
const filesIn = (dir) => [...new Set([join(root, dir), ...(WITH_DRAFTS ? [join(drafts, dir)] : [])].flatMap((d) => (existsSync(d) ? readdirSync(d).filter((f) => f.endsWith('.json') && f !== 'index.json') : [])))].sort();
const errors = [];
const err = (m) => errors.push(m);

/* vocabulary */
const vocabFiles = filesIn('vocab');
for (const f of read('vocab/index.json').files) { if (!vocabFiles.includes(`${f}.json`)) { err(`vocab/index: ${f} has no file`); } }
const vocabIds = new Set();
for (const f of vocabFiles) {
  const v = read(`vocab/${f}`);
  for (const it of v.items) {
    if (vocabIds.has(it.id)) { err(`vocab: duplicate id ${it.id}`); }
    vocabIds.add(it.id);
    for (const k of ['word', 'ipa', 'pos', 'es', 'example']) {
      if (!it[k] || !String(it[k]).trim()) { err(`vocab ${it.id}: missing ${k}`); }
    }
    if (it.ipa && !/^\/.+\/( \(.+\))?$/.test(it.ipa)) { err(`vocab ${it.id}: IPA must be written between slashes`); }
  }
}

/* dialogues */
const dialogueIds = new Set();
for (const f of filesIn('dialogues')) {
  const d = read(`dialogues/${f}`);
  if (`${d.id}.json` !== f) { err(`dialogue ${f}: id/file mismatch`); }
  dialogueIds.add(d.id);
  if (!d.nodes[d.start]) { err(`dialogue ${d.id}: start node missing`); }
  let hasEnd = false;
  for (const [nid, n] of Object.entries(d.nodes)) {
    if (!n.say) { err(`dialogue ${d.id}/${nid}: missing say`); }
    if (n.end) { hasEnd = true; continue; }
    if (!Array.isArray(n.options) || !n.options.length) { err(`dialogue ${d.id}/${nid}: dead end (no options, not end)`); continue; }
    for (const o of n.options) {
      if (!d.nodes[o.next]) { err(`dialogue ${d.id}/${nid}: option points to missing node ${o.next}`); }
      if (!['good', 'ok', 'off'].includes(o.fit)) { err(`dialogue ${d.id}/${nid}: invalid fit`); }
      if (o.fit !== 'good' && !o.feedback) { err(`dialogue ${d.id}/${nid}: non-good option needs feedback`); }
    }
    if (!n.options.some((o) => o.fit === 'good')) { err(`dialogue ${d.id}/${nid}: no appropriate option`); }
  }
  if (!hasEnd) { err(`dialogue ${d.id}: no end node`); }
  /* end reachable through good options */
  const seen = new Set();
  const stack = [d.start];
  let reach = false;
  while (stack.length) {
    const id = stack.pop();
    if (seen.has(id)) { continue; }
    seen.add(id);
    const n = d.nodes[id];
    if (!n) { continue; }
    if (n.end) { reach = true; continue; }
    n.options.forEach((o) => stack.push(o.next));
  }
  if (!reach) { err(`dialogue ${d.id}: end not reachable`); }
}

/* lessons */
const lessonFiles = filesIn('lessons');
const byWeek = new Map();
const promptSeen = new Map();
const lessonIds = new Set();
let exerciseCount = 0;
for (const f of lessonFiles) {
  const L = read(`lessons/${f}`);
  if (`${L.id}.json` !== f) { err(`lesson ${f}: id/file mismatch`); }
  lessonIds.add(L.id);
  if (!byWeek.has(L.week)) { byWeek.set(L.week, []); }
  byWeek.get(L.week).push(L);
  /* no exercise is recycled from another lesson: same prompt and same key */
  if (L.structure === 2) {
    for (const s of L.steps) {
      for (const ex of s.exercises || []) {
        const k = [ex.type, ex.prompt || '', ex.audio || '', ex.options ? [...ex.options].sort().join('/') : (ex.accept || [ex.say])[0]].join('|').toLowerCase();
        if (promptSeen.has(k)) { err(`${L.id}/${s.id}/${ex.id}: same exercise as ${promptSeen.get(k)}`); } else { promptSeen.set(k, `${L.id}/${s.id}/${ex.id}`); }
        if (ex.type === 'mcq') {
          /* the key must not be guessable from its length alone */
          const len = ex.options.map((o) => o.length);
          const others = len.filter((_, i) => i !== ex.answer);
          if (len[ex.answer] > 25 && len[ex.answer] > 1.8 * Math.max(...others)) { err(`${L.id}/${s.id}/${ex.id}: the right option stands out by its length`); }
        }
      }
    }
  }
  validateLesson(L, { vocabIds, dialogueIds }).forEach(err);
  for (const id of L.vocabIds || []) { if (!vocabIds.has(id)) { err(`${L.id}: vocabIds has unknown ${id}`); } }
  for (const s of L.steps) {
    for (const ex of s.exercises || []) {
      exerciseCount++;
      if (ex.vocab && !vocabIds.has(ex.vocab)) { err(`${L.id}/${s.id}/${ex.id}: unknown vocab ${ex.vocab}`); }
      /* the first accepted answer must match itself after normalisation */
      if (ex.accept && !answersMatch(ex.accept[0], ex.accept)) { err(`${L.id}/${ex.id}: accept[0] does not self-match`); }
      /* order: the accepted sentence must be buildable from the words */
      if (ex.type === 'order' && !answersMatch(ex.words.join(' '), ex.accept)) {
        const sorted = (x) => x.toLowerCase().replace(/[^a-z' ]/g, '').split(' ').sort().join(' ');
        if (sorted(ex.words.join(' ')) !== sorted(ex.accept[0])) { err(`${L.id}/${ex.id}: order words don't build the answer`); }
      }
    }
    /* writing: the model answer must pass every automatic check */
    if (s.type === 'writing') {
      runWritingChecks(s.model, s.checks).filter((c) => !c.pass).forEach((c) => err(`${L.id}/${s.id}: model answer fails check ${c.id}`));
    }
    if (s.type === 'speaking') {
      const words = s.challenge.model ? s.challenge.model.split(/\s+/).length : 0;
      if (!s.challenge.model || words < 10) { err(`${L.id}/${s.id}: speaking challenge needs a model answer`); }
    }
  }
}

/* every finished week works on all nine step types */
for (const [w, ls] of byWeek) { if (ls.length === 6) { weekCoverageErrors(w, ls).forEach(err); } }

/* curriculum */
const cur = read('curriculum.json');
const available = new Set([...lessonIds].filter((id) => !id.endsWith('-review')));
validateCurriculum(cur, available).forEach(err);
for (const wk of cur.weeks) {
  const integ = wk.integrative;
  if (integ.status === 'available' && !lessonIds.has(integ.id)) { err(`${integ.id}: integrative marked available but missing`); }
  if (integ.status !== 'available' && lessonIds.has(integ.id)) { err(`${integ.id}: file exists but marked planned`); }
}
for (const id of cur.dialogues) { if (!dialogueIds.has(id)) { err(`curriculum.dialogues: unknown ${id}`); } }

/* diagnostic */
const diag = read('diagnostic.json');
for (const sec of diag.sections) {
  for (const it of sec.items) {
    if (!['A1', 'A2', 'B1'].includes(it.level)) { err(`diagnostic ${it.id}: level must be A1/A2/B1`); }
    if (!EXERCISE_TYPES.includes(it.type)) { err(`diagnostic ${it.id}: bad type`); }
  }
}
if (!existsSync(join(root, 'pronunciation.json'))) { err('pronunciation.json missing'); }

/* Cinema English */
const sceneFiles = filesIn('cinema/scenes');
const videoUrls = new Map();
const sceneIds = new Set();
let sceneExercises = 0;
for (const f of sceneFiles) {
  const S = read(`cinema/scenes/${f}`);
  if (`${S.id}.json` !== f) { err(`cinema ${f}: id/file mismatch`); }
  sceneIds.add(S.id);
  validateScene(S, { vocabIds }).forEach(err);
  const m = S.media || {};
  if (!_DICT.es[`cin.topic.${S.topic}`]) { err(`cinema/${S.id}: topic ${S.topic} has no translation`); }
  if (m.provider === 'whole-video') {
    if (videoUrls.has(m.url)) { err(`cinema/${S.id}: same video as ${videoUrls.get(m.url)}`); }
    videoUrls.set(m.url, S.id);
  }
  for (const k of ['illustration', 'src', 'captions', 'poster']) {
    if (m[k] && !existsSync(pathOf(m[k]))) { err(`cinema/${S.id}: media.${k} file not found (${m[k]})`); }
  }
  for (const c of S.cues || []) {
    if (c.audio && !existsSync(pathOf(c.audio))) { err(`cinema/${S.id}: cue ${c.id} audio file not found (${c.audio})`); }
  }
  for (const ex of [...((S.understand && S.understand.exercises) || []), ...((S.remember && S.remember.exercises) || [])]) {
    sceneExercises++;
    if (ex.accept && !answersMatch(ex.accept[0], ex.accept)) { err(`cinema/${S.id}/${ex.id}: accept[0] does not self-match`); }
    if (ex.type === 'order') {
      const sorted = (x) => x.toLowerCase().replace(/[^a-z' ]/g, '').split(' ').sort().join(' ');
      if (sorted(ex.words.join(' ')) !== sorted(ex.accept[0])) { err(`cinema/${S.id}/${ex.id}: order words don't build the answer`); }
    }
  }
  if (S.speak && S.speak.challenge && S.speak.challenge.model) {
    const words = S.speak.challenge.model.split(/\s+/).length;
    if (words < 10) { err(`cinema/${S.id}: speaking model answer too short`); }
  }
}
validateCinemaIndex(read('cinema/index.json'), sceneIds).forEach(err);

/* English Assessment Center: diagnostic bank, own exams, external catalogue */
validateDiagnosticBank(read('assessment/diagnostic-bank.json')).forEach(err);
validateExternalCatalog(read('assessment/external.json')).forEach(err);
const examIndex = read('assessment/exams/index.json');
let examCount = 0;
const exams = [];
for (const e of examIndex.exams) {
  const has = existsSync(pathOf(`assessment/exams/${e.id}.json`));
  if (e.status === 'available' && !has) { err(`exam ${e.id}: available but no file`); }
  if (e.status !== 'available' && has) { err(`exam ${e.id}: file exists but marked ${e.status}`); }
  if (has) {
    const X = read(`assessment/exams/${e.id}.json`);
    validateExam(X).forEach(err);
    if (X.level !== e.level) { err(`exam ${e.id}: level differs from the index`); }
    /* every writing model passes its own automatic checks */
    for (const f of X.sections.find((s) => s.skill === 'writing').forms) {
      runWritingChecks(f.model, f.checks).filter((c) => !c.pass).forEach((c) => err(`exam ${e.id}/writing/${f.id}: model fails check ${c.id}`));
    }
    exams.push(X);
    examCount += 1;
  }
}

examVideoErrors(exams, new Set(videoUrls.keys())).forEach(err);

const availableCount = cur.weeks.flatMap((w) => w.lessons).filter((l) => l.status === 'available').length;
if (errors.length) {
  console.error(`✗ ${errors.length} content error(s):`);
  errors.forEach((e) => console.error(`  - ${e}`));
  process.exit(1);
}
console.log(`✓ ${WITH_DRAFTS ? 'published content + drafts' : 'published content'} valid: ${videoUrls.size} real video activities, ${cur.weeks.length} weeks, 130 core lessons in manifest, ${availableCount} available + ${[...lessonIds].filter((i) => i.endsWith('-review')).length} integrative session(s), ${exerciseCount} auto-checked exercises, ${vocabIds.size} vocabulary items, ${dialogueIds.size} dialogues, ${sceneIds.size} Cinema English scene(s) with ${sceneExercises} exercises, ${examCount} own exam(s), ${read('assessment/diagnostic-bank.json').items.length} diagnostic items, ${read('assessment/external.json').tests.length} external tests.`);
