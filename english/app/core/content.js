/* =========================================================================
   content.js — loading and validating educational content (JSON).

   validateLesson / validateCurriculum are pure and shared with the Node
   validator (english/_tests/validate-content.js), so the same rules run
   in CI and in the browser.
   ========================================================================= */

import { cueErrors } from './cues.js';
import { ACCENTS } from '../audio/voices.js';
import { answersMatch } from './scoring.js';

export const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1'];
export const STEP_TYPES = ['vocab', 'listening', 'grammar', 'pronunciation', 'speaking', 'interaction', 'reading', 'writing', 'retrieval'];
/* Every available lesson must contain these steps (lesson structure,
   master prompt §7). */
export const REQUIRED_STEPS = ['vocab', 'listening', 'grammar', 'pronunciation', 'speaking', 'interaction', 'reading', 'writing', 'retrieval'];
/* Structure 2 (approved 2026-12-23): one communication goal per lesson with
   vocabulary in context, a worked example with guided practice, listening
   OR reading, an oral transfer task and a retrieval check. The other step
   types are added where the goal needs them; weekCoverageErrors makes sure
   every WEEK still works on all nine. */
export const CORE_STEPS_V2 = ['vocab', 'grammar', 'speaking', 'retrieval'];
export const EXERCISE_TYPES = ['mcq', 'gap', 'dictation', 'minimalPair', 'order'];

/* Cinema English. "script" = script mode (browser TTS line by line, no
   video). Every other provider plays audiovisual material and therefore
   needs a complete, verified licence. Commercial films are never
   downloaded or cut: only own or properly licensed media. */
export const MEDIA_PROVIDERS = ['script', 'self', 'youtube-nocookie', 'vimeo', 'whole-video'];
/* "whole-video": a complete video on its publisher's own player or page,
   without cues of ours (see ui/components/whole-video.js). Official player
   addresses only. */
export const EMBED_HOSTS = {
  voa: /^https:\/\/learningenglish\.voanews\.com\/embed\/player\/0\/\d+\.html\?type=video$/,
  ted: /^https:\/\/embed\.ted\.com\/talks\/[a-z0-9_]+$/
};
export const EVIDENCE_METHODS = ['official-transcript', 'viewed'];
/* providers the player can actually play in this release */
export const PLAYABLE_PROVIDERS = ['script', 'self', 'youtube-nocookie', 'whole-video'];
/* standard YouTube licence: embedding through the official player only */
export const YOUTUBE_STANDARD = 'youtube-standard';
export const SCENE_REVIEW = ['draft', 'pending-human-review', 'reviewed'];
export const SCENE_STATUS = ['available', 'planned'];
export const SCENE_PHASES = ['watch', 'understand', 'repeat', 'speak', 'remember'];

const isStr = (x) => typeof x === 'string' && x.trim().length > 0;
const isBi = (x) => !!x && isStr(x.en) && isStr(x.es);

/* every week with its five lessons works on all nine step types and has
   listening in at least three lessons */
export function weekCoverageErrors(week, lessons) {
  const errors = [];
  const types = new Set(lessons.flatMap((l) => l.steps.map((s) => s.type)));
  for (const x of STEP_TYPES) { if (!types.has(x)) { errors.push(`week ${week}: no ${x} step in any lesson`); } }
  const listening = lessons.filter((l) => l.kind !== 'review' && l.steps.some((s) => s.type === 'listening')).length;
  if (listening < 3) { errors.push(`week ${week}: listening in ${listening} lessons (needs 3)`); }
  return errors;
}

export function validateExercise(ex, where, errors) {
  if (!isStr(ex.id)) { errors.push(`${where}: exercise without id`); }
  if (!EXERCISE_TYPES.includes(ex.type)) { errors.push(`${where}/${ex.id}: unknown exercise type ${ex.type}`); return; }
  if (!isStr(ex.prompt) && ex.type !== 'dictation' && ex.type !== 'minimalPair') { errors.push(`${where}/${ex.id}: missing prompt`); }
  if (ex.type === 'mcq') {
    if (!Array.isArray(ex.options) || ex.options.length < 2) { errors.push(`${where}/${ex.id}: mcq needs >= 2 options`); }
    if (!Number.isInteger(ex.answer) || ex.answer < 0 || ex.answer >= (ex.options || []).length) { errors.push(`${where}/${ex.id}: mcq answer index invalid`); }
    if (ex.options && new Set(ex.options).size !== ex.options.length) { errors.push(`${where}/${ex.id}: duplicate options`); }
  }
  if (ex.type === 'gap' || ex.type === 'dictation') {
    if (!Array.isArray(ex.accept) || !ex.accept.length || !ex.accept.every(isStr)) { errors.push(`${where}/${ex.id}: needs accept[]`); }
  }
  if (ex.type === 'dictation' && !isStr(ex.audio)) { errors.push(`${where}/${ex.id}: dictation needs audio text`); }
  /* nearMiss: known WRONG answers with a specific explanation */
  if (ex.nearMiss !== undefined) {
    if (ex.type !== 'gap' && ex.type !== 'dictation') { errors.push(`${where}/${ex.id}: nearMiss is only for gap/dictation`); }
    else if (!Array.isArray(ex.nearMiss) || !ex.nearMiss.length) { errors.push(`${where}/${ex.id}: nearMiss must be a non-empty list`); }
    else {
      for (const nm of ex.nearMiss) {
        if (!nm || !Array.isArray(nm.answers) || !nm.answers.length || !nm.answers.every(isStr)) { errors.push(`${where}/${ex.id}: nearMiss needs answers[]`); continue; }
        if (!nm.feedback || !isStr(nm.feedback.en)) { errors.push(`${where}/${ex.id}: nearMiss needs feedback.en`); }
        if (Array.isArray(ex.accept) && nm.answers.some((a) => answersMatch(a, ex.accept))) { errors.push(`${where}/${ex.id}: a nearMiss answer is also accepted (contradiction)`); }
      }
    }
  }
  if (ex.type === 'minimalPair') {
    if (!Array.isArray(ex.pair) || ex.pair.length !== 2) { errors.push(`${where}/${ex.id}: minimalPair needs pair[2]`); }
    if (!ex.pair || !ex.pair.includes(ex.say)) { errors.push(`${where}/${ex.id}: say must be one of pair`); }
  }
  if (ex.type === 'order') {
    if (!Array.isArray(ex.words) || ex.words.length < 2) { errors.push(`${where}/${ex.id}: order needs words[]`); }
    if (!Array.isArray(ex.accept) || !ex.accept.length) { errors.push(`${where}/${ex.id}: order needs accept[]`); }
  }
}

export function validateLesson(lesson, { vocabIds = null, dialogueIds = null } = {}) {
  const errors = [];
  const w = lesson && lesson.id ? lesson.id : '(lesson)';
  if (!lesson || typeof lesson !== 'object') { return ['lesson is not an object']; }
  if (!/^w\d{2}-(l[1-5]|review)$/.test(lesson.id || '')) { errors.push(`${w}: id must look like w01-l1 / w01-review`); }
  if (!isStr(lesson.title)) { errors.push(`${w}: missing title`); }
  if (!LEVELS.includes(lesson.level)) { errors.push(`${w}: invalid level`); }
  if (!Number.isInteger(lesson.week) || lesson.week < 1 || lesson.week > 26) { errors.push(`${w}: invalid week`); }
  if (!Array.isArray(lesson.objectives) || !lesson.objectives.length) { errors.push(`${w}: objectives required`); }
  if (!Array.isArray(lesson.prerequisites)) { errors.push(`${w}: prerequisites must be an array`); }
  if (!(lesson.minutes > 0)) { errors.push(`${w}: minutes required`); }
  if (!lesson.review || !isStr(lesson.review.status)) { errors.push(`${w}: review metadata required`); }
  if (!lesson.completion || !(lesson.completion.reviewThreshold > 0)) { errors.push(`${w}: completion criteria required`); }
  const steps = Array.isArray(lesson.steps) ? lesson.steps : [];
  const types = steps.map((s) => s.type);
  const v2 = lesson.structure === 2;
  if (v2 && !types.includes('listening') && !types.includes('reading')) { errors.push(`${w}: needs a listening or a reading step`); }
  if (v2 && lesson.kind !== 'review') {
    for (const s of steps.filter((x) => x.type === 'grammar')) {
      for (const ex of s.exercises || []) { if (!isBi(ex.explanation)) { errors.push(`${w}/${s.id}/${ex.id}: guided practice needs specific feedback {en, es}`); } }
    }
    for (const s of steps.filter((x) => x.type === 'speaking')) {
      if (!((s.challenge || {}).followUps || []).length) { errors.push(`${w}/${s.id}: needs follow-up questions for the unscripted attempt`); }
    }
  }
  const required = v2 && lesson.kind !== 'review' ? CORE_STEPS_V2 : lesson.kind === 'review' ? ['listening', 'speaking', 'interaction', 'reading', 'writing'] : REQUIRED_STEPS;
  for (const r of required) {
    if (!types.includes(r)) { errors.push(`${w}: missing step ${r}`); }
  }
  const stepIds = new Set();
  const exIds = new Set();
  for (const s of steps) {
    const where = `${w}/${s.id}`;
    if (!isStr(s.id)) { errors.push(`${w}: step without id`); }
    if (stepIds.has(s.id)) { errors.push(`${where}: duplicate step id`); }
    stepIds.add(s.id);
    if (!STEP_TYPES.includes(s.type)) { errors.push(`${where}: unknown step type ${s.type}`); continue; }
    if (!isStr(s.title)) { errors.push(`${where}: missing title`); }
    for (const ex of s.exercises || []) {
      if (exIds.has(ex.id)) { errors.push(`${where}/${ex.id}: duplicate exercise id`); }
      exIds.add(ex.id);
      validateExercise(ex, where, errors);
    }
    switch (s.type) {
      case 'vocab':
        if (!Array.isArray(s.items) || s.items.length < 4) { errors.push(`${where}: vocab needs >= 4 items`); }
        if (vocabIds) { (s.items || []).forEach((id) => { if (!vocabIds.has(id)) { errors.push(`${where}: unknown vocab id ${id}`); } }); }
        break;
      case 'listening':
        if (!Array.isArray(s.lines) || s.lines.length < 2) { errors.push(`${where}: listening needs >= 2 lines`); }
        (s.lines || []).forEach((ln, i) => { if (!isStr(ln.text) || !isStr(ln.speaker)) { errors.push(`${where}: line ${i} needs speaker & text`); } });
        if (!(s.exercises || []).length) { errors.push(`${where}: listening needs comprehension exercises`); }
        break;
      case 'grammar':
        if (!isStr(s.explanation && s.explanation.en)) { errors.push(`${where}: grammar needs explanation.en`); }
        if (!Array.isArray(s.examples) || s.examples.length < 2) { errors.push(`${where}: grammar needs >= 2 examples`); }
        if (!(s.exercises || []).length) { errors.push(`${where}: grammar needs practice`); }
        break;
      case 'pronunciation':
        if (!isStr(s.focus)) { errors.push(`${where}: pronunciation needs focus`); }
        if (!isStr(s.tip && s.tip.en)) { errors.push(`${where}: pronunciation needs tip.en`); }
        if (!(s.exercises || []).length && !(s.repeat || []).length) { errors.push(`${where}: pronunciation needs exercises or repeat[]`); }
        break;
      case 'speaking':
        if (!Array.isArray(s.repeat) || !s.repeat.length) { errors.push(`${where}: speaking needs repeat[] phrases`); }
        const secs = s.challenge && s.challenge.seconds;
        const secsOk = Array.isArray(secs) ? secs.length === 2 && secs[0] > 0 && secs[1] >= secs[0] : secs > 0;
        if (!s.challenge || !isStr(s.challenge.prompt) || !secsOk) { errors.push(`${where}: speaking needs challenge {prompt, seconds:[min,max]}`); }
        if (!Array.isArray(s.rubric) || s.rubric.length < 3) { errors.push(`${where}: speaking needs rubric (>=3 criteria)`); }
        break;
      case 'interaction':
        if (!isStr(s.dialogue)) { errors.push(`${where}: interaction needs dialogue id`); }
        if (dialogueIds && !dialogueIds.has(s.dialogue)) { errors.push(`${where}: unknown dialogue ${s.dialogue}`); }
        break;
      case 'reading':
        if (!isStr(s.text)) { errors.push(`${where}: reading needs text`); }
        if (!(s.exercises || []).length) { errors.push(`${where}: reading needs exercises`); }
        break;
      case 'writing':
        if (!isStr(s.prompt)) { errors.push(`${where}: writing needs prompt`); }
        if (!Array.isArray(s.checks) || !s.checks.length) { errors.push(`${where}: writing needs rule checks`); }
        if (!Array.isArray(s.rubric) || s.rubric.length < 3) { errors.push(`${where}: writing needs rubric`); }
        if (!isStr(s.model)) { errors.push(`${where}: writing needs a model answer`); }
        break;
      case 'retrieval':
        if ((s.exercises || []).length < 3) { errors.push(`${where}: retrieval needs >= 3 exercises`); }
        break;
      default:
    }
  }
  return errors;
}

export function validateCurriculum(cur, availableIds = null) {
  const errors = [];
  if (!cur || !Array.isArray(cur.weeks)) { return ['curriculum.weeks missing']; }
  if (cur.weeks.length !== 26) { errors.push(`expected 26 weeks, got ${cur.weeks.length}`); }
  const ids = new Set();
  let core = 0;
  cur.weeks.forEach((wk, i) => {
    if (wk.week !== i + 1) { errors.push(`week index mismatch at ${i + 1}`); }
    if (!LEVELS.includes(wk.level)) { errors.push(`week ${wk.week}: invalid level`); }
    if (!isStr(wk.title)) { errors.push(`week ${wk.week}: title`); }
    if (!Array.isArray(wk.lessons) || wk.lessons.length !== 5) { errors.push(`week ${wk.week}: needs 5 core lessons`); }
    (wk.lessons || []).forEach((l, j) => {
      core++;
      const expected = `w${String(wk.week).padStart(2, '0')}-l${j + 1}`;
      if (l.id !== expected) { errors.push(`week ${wk.week}: lesson ${j + 1} id should be ${expected}`); }
      if (ids.has(l.id)) { errors.push(`duplicate id ${l.id}`); }
      ids.add(l.id);
      if (!isStr(l.title)) { errors.push(`${l.id}: title`); }
      if (!['available', 'planned'].includes(l.status)) { errors.push(`${l.id}: status must be available|planned`); }
      if (availableIds && l.status === 'available' && !availableIds.has(l.id)) { errors.push(`${l.id}: marked available but no validated lesson file`); }
      if (availableIds && l.status !== 'available' && availableIds.has(l.id)) { errors.push(`${l.id}: lesson file exists but marked planned`); }
    });
    if (!wk.integrative || !isStr(wk.integrative.id)) { errors.push(`week ${wk.week}: integrative session missing`); }
  });
  if (core !== 130) { errors.push(`expected 130 core lessons, got ${core}`); }
  return errors;
}

/* ---- Cinema English scenes ------------------------------------------------ */
const isDate = (x) => isStr(x) && /^\d{4}-\d{2}-\d{2}/.test(x) && !Number.isNaN(Date.parse(x));
const isSafePath = (x) => isStr(x) && !/^[a-z]+:/i.test(x) && !x.startsWith('/') && !x.split('/').includes('..');

/* Licence rules shared by scene media and recorded voices.
   - Creative Commons (type "CC-…"): the licence asks for attribution, so
     license.attribution {title, author, source https, licenseUrl https} is
     required (changes: optional, e.g. "cut and subtitled").
   - No-derivatives (CC-…-ND) is refused: cutting lines and subtitling are
     adaptations. A notice of "educational use" is never a licence. */
const isHttps = (u) => typeof u === 'string' && /^https:\/\//.test(u);
function licenseRuleErrors(L, where, errors) {
  if (!L || typeof L.type !== 'string') { return; }
  const type = L.type.toUpperCase();
  if (!type.startsWith('CC-')) { return; }
  if (/(^|-)ND(-|$)/.test(type)) { errors.push(`${where}: ${L.type} does not allow adaptations (cutting, subtitles): not usable`); }
  const a = L.attribution;
  if (!a || !isStr(a.title) || !isStr(a.author) || !isHttps(a.source) || !isHttps(a.licenseUrl)) {
    errors.push(`${where}: ${L.type} needs attribution {title, author, source https, licenseUrl https}`);
  }
}

/* Rows for the licences and attributions page: every licensed scene video
   and recorded voice. Script-mode scenes with synthetic voices add none. */
export function collectAttributions(scenes) {
  const rows = [];
  for (const sc of scenes || []) {
    if (!sc) { continue; }
    const m = sc.media;
    if (m && !['script', 'whole-video'].includes(m.provider) && m.license) {
      rows.push({ scene: sc.id, title: sc.title, kind: 'video', ...pickLicense(m.license) });
    }
    for (const c of sc.characters || []) {
      if (c && c.recorded && c.recorded.license) {
        rows.push({ scene: sc.id, title: sc.title, kind: 'voice', character: c.name, ...pickLicense(c.recorded.license) });
      }
    }
  }
  return rows;
}
const pickLicense = (L) => ({ type: L.type, holder: L.holder, url: L.url, verifiedAt: L.verifiedAt, attribution: L.attribution || null });

/* A YouTube scene is embedded with the official IFrame player only. Its
   questions rest on a transcript the author verified by watching the video
   (the cues), never on the title or the description. */
function youtubeErrors(scene, w, errors) {
  const m = scene.media;
  if (m.url !== `https://www.youtube.com/watch?v=${m.videoId}`) { errors.push(`${w}: media.url must be https://www.youtube.com/watch?v=<videoId>`); }
  if (!m.channel || !isStr(m.channel.name) || !isHttps(m.channel.url)) { errors.push(`${w}: media.channel needs {name, url https}`); }
  if (!m.embeddable || !isDate(m.embeddable.checkedAt)) { errors.push(`${w}: media.embeddable.checkedAt (date the embedding was checked) required`); }
  const tr = m.transcript;
  if (!tr || tr.source !== 'author-verified' || !isStr(tr.verifiedBy) || !isDate(tr.verifiedAt)) {
    errors.push(`${w}: media.transcript {source: "author-verified", verifiedBy, verifiedAt} required: the cues must come from watching the video`);
  }
  if (m.clip !== undefined) {
    const cues = Array.isArray(scene.cues) ? scene.cues : [];
    const ok = m.clip && m.clip.start >= 0 && m.clip.end > m.clip.start && cues.every((c) => c && c.start >= m.clip.start && c.end <= m.clip.end);
    if (!ok) { errors.push(`${w}: media.clip {start, end} must contain every cue (times of the original video)`); }
  }
  if (typeof m.ownCaptions !== 'boolean') { errors.push(`${w}: media.ownCaptions must be true or false`); }
  if (m.ownCaptions === true && m.license && m.license.type === YOUTUBE_STANDARD) {
    errors.push(`${w}: ownCaptions needs an open licence or the holder's permission (standard YouTube licence: use the player's captions)`);
  }
  const exs = (scene.understand && scene.understand.exercises) || [];
  for (const e of exs) {
    if (e && e.kind !== 'gist' && !isStr(e.cue)) { errors.push(`${w}: ${e.id}: YouTube questions must point to the line (cue) that supports the answer`); }
  }
}

/* A whole-video activity: honest metadata, and an evidence reference for
   every question. No cues, no transcript text of the publisher. */
function wholeVideoErrors(scene, w, errors) {
  const m = scene.media;
  for (const k of ['videoTitle', 'publisher']) { if (!isStr(m[k])) { errors.push(`${w}: media.${k} required`); } }
  if (!isHttps(m.url)) { errors.push(`${w}: media.url must be the official https page`); }
  if (!isDate(m.checkedAt)) { errors.push(`${w}: media.checkedAt (date the page was checked) required`); }
  if (!m.evidence || !EVIDENCE_METHODS.includes(m.evidence.method) || !isHttps(m.evidence.url)) { errors.push(`${w}: media.evidence {method: ${EVIDENCE_METHODS.join('|')}, url} required`); }
  if (!m.playback || !['played', 'loaded', 'unverified'].includes(m.playback.status)) { errors.push(`${w}: media.playback.status must be played|loaded|unverified`); }
  if (!m.accentInfo || !isStr(m.accentInfo.basis)) { errors.push(`${w}: media.accentInfo {value, basis} required (value null when the source does not document it)`); }
  if (!isBi(m.rights)) { errors.push(`${w}: media.rights {en, es} required`); }
  if (m.embed === undefined) { errors.push(`${w}: media.embed must be an official player or null (link-out)`); }
  if (m.embed && m.embed.kind === 'youtube') {
    if (!/^[A-Za-z0-9_-]{11}$/.test(m.embed.videoId || '') || !m.channel || !isHttps(m.channel.url)) { errors.push(`${w}: a YouTube embed needs videoId and channel {name, url}`); }
  } else if (m.embed && !(EMBED_HOSTS[m.embed.kind] && EMBED_HOSTS[m.embed.kind].test(m.embed.src || ''))) { errors.push(`${w}: media.embed is not a known official player`); }
  if ((scene.cues || []).length) { errors.push(`${w}: a whole video has no cues (timings are not verified)`); }
  const exs = (scene.understand && scene.understand.exercises) || [];
  if (exs.length < 5 || exs.length > 8) { errors.push(`${w}/understand: needs 5 to 8 questions, has ${exs.length}`); }
  for (const e of exs) {
    if (!isBi(e.explanation)) { errors.push(`${w}: ${e.id}: explanation {en, es} required`); }
    if (!isBi(e.evidence)) { errors.push(`${w}: ${e.id}: evidence {en, es} required (where the video supports the answer)`); }
  }
  for (const k of ['gist', 'detail', 'vocab', 'inference']) { if (!exs.some((e) => e.kind === k)) { errors.push(`${w}/understand: no ${k} question`); } }
  if (!isBi(scene.repeat && scene.repeat.moment)) { errors.push(`${w}/repeat: moment {en, es} (a described scene cue) required`); }
}

export function validateScene(scene, { vocabIds = null } = {}) {
  const errors = [];
  if (!scene || typeof scene !== 'object') { return ['scene is not an object']; }
  const w = isStr(scene.id) ? `cinema/${scene.id}` : 'cinema/(scene)';
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(scene.id || '')) { errors.push(`${w}: id must be kebab-case (e.g. restaurant-a1)`); }
  if (!isStr(scene.title)) { errors.push(`${w}: missing title`); }
  if (!LEVELS.includes(scene.level)) { errors.push(`${w}: invalid level`); }
  if (!isStr(scene.topic)) { errors.push(`${w}: missing topic`); }
  if (!(scene.minutes > 0)) { errors.push(`${w}: minutes required`); }
  if (!['formal', 'informal', 'neutral'].includes(scene.register)) { errors.push(`${w}: register must be formal|informal|neutral`); }
  if (!scene.goal || !isStr(scene.goal.en)) { errors.push(`${w}: goal.en required`); }
  if (!scene.review || !SCENE_REVIEW.includes(scene.review.status)) { errors.push(`${w}: review.status must be ${SCENE_REVIEW.join('|')}`); }
  if (scene.review && scene.review.status === 'reviewed' && (!isStr(scene.review.reviewer) || !isDate(scene.review.date))) { errors.push(`${w}: a reviewed scene needs reviewer and date`); }

  /* main accent of the scene (A1–C1 progression: en-US in A1–A2, en-GB
     from B1). Optional for scenes written before the decision. */
  if (scene.accent !== undefined && !ACCENTS.includes(scene.accent)) { errors.push(`${w}: accent must be one of ${ACCENTS.join(', ')}`); }
  if (scene.accentNote !== undefined && (!scene.accentNote || !isStr(scene.accentNote.en) || !isStr(scene.accentNote.es))) { errors.push(`${w}: accentNote needs {en, es}`); }

  /* media + licence */
  const m = scene.media;
  if (!m || !MEDIA_PROVIDERS.includes(m.provider)) {
    errors.push(`${w}: media.provider must be one of ${MEDIA_PROVIDERS.join(', ')}`);
  } else if (m.provider === 'whole-video') {
    wholeVideoErrors(scene, w, errors);
  } else if (m.provider !== 'script') {
    const L = m.license;
    if (!L || !isStr(L.type) || !isStr(L.holder) || !isStr(L.url) || !isDate(L.verifiedAt)) {
      errors.push(`${w}: ${m.provider} media needs a complete license {type, holder, url, verifiedAt}`);
    }
    if (L && isStr(L.url) && !/^https:\/\//.test(L.url)) { errors.push(`${w}: license.url must be https`); }
    licenseRuleErrors(L, `${w}: media`, errors);
    if (typeof m.allowsSegments !== 'boolean') { errors.push(`${w}: media.allowsSegments must be true or false`); }
    if (m.provider === 'self' && !isSafePath(m.src)) { errors.push(`${w}: self media needs a relative src inside the site`); }
    if (m.provider !== 'self' && !/^[A-Za-z0-9_-]{6,20}$/.test(m.videoId || '')) { errors.push(`${w}: ${m.provider} needs a videoId`); }
    if (m.provider === 'youtube-nocookie') { youtubeErrors(scene, w, errors); }
  }
  if (m && m.captions !== undefined && !isSafePath(m.captions)) { errors.push(`${w}: media.captions must be a relative path`); }
  if (m && m.illustration !== undefined && !isSafePath(m.illustration)) { errors.push(`${w}: media.illustration must be a relative path`); }

  /* cues */
  const cues = Array.isArray(scene.cues) ? scene.cues : [];
  const whole = !!m && m.provider === 'whole-video';
  if (!whole && cues.length < 4) { errors.push(`${w}: needs >= 4 cues`); }
  if (!whole) { cueErrors(cues).forEach((e) => errors.push(`${w}: ${e}`)); }
  const cueIds = new Set(cues.map((c) => c && c.id));

  /* characters and their voices (synthetic by default; pre-recorded only
     with a complete, verified licence) */
  const chars = Array.isArray(scene.characters) ? scene.characters : [];
  const byName = new Map();
  chars.forEach((c, i) => {
    const cw = `${w}/character ${c && c.name ? c.name : i}`;
    if (!c || !isStr(c.name)) { errors.push(`${cw}: missing name`); return; }
    if (byName.has(c.name)) { errors.push(`${cw}: duplicate name`); }
    byName.set(c.name, c);
    if (!c.role || !isStr(c.role.en) || !isStr(c.role.es)) { errors.push(`${cw}: role {en, es} required`); }
    const v = c.voice || {};
    if (!['male', 'female', 'any'].includes(v.gender)) { errors.push(`${cw}: voice.gender must be male|female|any`); }
    if (!['adult', 'child'].includes(v.age)) { errors.push(`${cw}: voice.age must be adult|child`); }
    if (!ACCENTS.includes(v.accent)) { errors.push(`${cw}: voice.accent must be one of ${ACCENTS.join(', ')}`); }
    if (v.pitch !== undefined && !(typeof v.pitch === 'number' && v.pitch >= 0.5 && v.pitch <= 2)) { errors.push(`${cw}: voice.pitch must be within 0.5..2`); }
    if (c.recorded !== undefined) {
      const L = c.recorded && c.recorded.license;
      if (!L || !isStr(L.type) || !isStr(L.holder) || !isStr(L.url) || !/^https:\/\//.test(L.url) || !isDate(L.verifiedAt)) {
        errors.push(`${cw}: recorded voice needs a complete license {type, holder, url https, verifiedAt}`);
      }
      licenseRuleErrors(L, `${cw}: recorded voice`, errors);
    }
  });
  const speakers = new Set(cues.map((c) => c && c.speaker).filter(Boolean));
  if (speakers.size > 1 && chars.length < 2) { errors.push(`${w}: a dialogue with ${speakers.size} speakers needs characters[] (one per speaker)`); }
  if (chars.length) {
    for (const sp of speakers) { if (!byName.has(sp)) { errors.push(`${w}: speaker ${sp} is not in characters[]`); } }
  }
  cues.forEach((c) => {
    if (!c || c.audio === undefined) { return; }
    if (!isSafePath(c.audio)) { errors.push(`${w}: cue ${c.id}: audio must be a relative path inside the site`); return; }
    const ch = byName.get(c.speaker);
    if (!ch || !ch.recorded) { errors.push(`${w}: cue ${c.id}: pre-recorded audio needs its character (${c.speaker}) to declare a licensed recorded voice`); }
  });

  /* expressions (contextual vocabulary) */
  const exprs = Array.isArray(scene.expressions) ? scene.expressions : [];
  if (exprs.length < 3) { errors.push(`${w}: needs >= 3 expressions`); }
  const exprIds = new Set();
  exprs.forEach((x, i) => {
    const xw = `${w}/expr ${x && x.id ? x.id : i}`;
    if (!x || !/^[a-z0-9-]+$/.test(x.id || '')) { errors.push(`${xw}: id must be kebab-case`); return; }
    if (exprIds.has(x.id)) { errors.push(`${xw}: duplicate id`); }
    exprIds.add(x.id);
    if (!isStr(x.text)) { errors.push(`${xw}: missing text`); }
    if (!x.meaning || !isStr(x.meaning.en) || !isStr(x.meaning.es)) { errors.push(`${xw}: meaning {en, es} required`); }
    if (!['formal', 'informal', 'neutral'].includes(x.register)) { errors.push(`${xw}: register must be formal|informal|neutral`); }
    if (x.cue !== undefined && !cueIds.has(x.cue)) { errors.push(`${xw}: unknown cue ${x.cue}`); }
    if (x.cue && cueIds.has(x.cue)) {
      const c = cues.find((k) => k.id === x.cue);
      if (!c.text.toLowerCase().includes(String(x.text).toLowerCase())) { errors.push(`${xw}: text does not appear in cue ${x.cue}`); }
    }
  });
  for (const id of scene.vocab || []) {
    if (vocabIds && !vocabIds.has(id)) { errors.push(`${w}: unknown vocab id ${id}`); }
  }

  /* phases */
  const exIds = new Set();
  const checkSet = (list, where, min) => {
    if (!Array.isArray(list) || list.length < min) { errors.push(`${w}/${where}: needs >= ${min} exercises`); return; }
    list.forEach((ex) => {
      if (exIds.has(ex.id)) { errors.push(`${w}/${where}/${ex.id}: duplicate exercise id`); }
      exIds.add(ex.id);
      validateExercise(ex, `${w}/${where}`, errors);
      if (ex.cue !== undefined && !cueIds.has(ex.cue)) { errors.push(`${w}/${where}/${ex.id}: unknown cue ${ex.cue}`); }
    });
  };
  checkSet(scene.understand && scene.understand.exercises, 'understand', 3);
  const rep = scene.repeat && scene.repeat.cues;
  if (!whole && (!Array.isArray(rep) || !rep.length)) { errors.push(`${w}/repeat: needs cues[]`); }
  if (whole && !((scene.repeat && scene.repeat.lines) || []).every((l) => isStr(l.text) && isStr(l.es))) { errors.push(`${w}/repeat: lines need text and es`); }
  (rep || []).forEach((id) => { if (!cueIds.has(id)) { errors.push(`${w}/repeat: unknown cue ${id}`); } });
  const sp = scene.speak;
  const secs = sp && sp.challenge && sp.challenge.seconds;
  if (!sp || !sp.challenge || !isStr(sp.challenge.prompt) || !(Array.isArray(secs) && secs.length === 2 && secs[0] > 0 && secs[1] >= secs[0])) {
    errors.push(`${w}/speak: needs challenge {prompt, seconds:[min,max]}`);
  }
  if (sp && sp.challenge && (!isStr(sp.challenge.model) || sp.challenge.model.split(/\s+/).length < 10)) { errors.push(`${w}/speak: challenge needs a model answer`); }
  if (!sp || !Array.isArray(sp.rubric) || sp.rubric.length < 3) { errors.push(`${w}/speak: needs rubric (>= 3 criteria)`); }
  const rem = scene.remember;
  if (!rem || !Array.isArray(rem.items) || !rem.items.length) { errors.push(`${w}/remember: needs items[]`); }
  ((rem && rem.items) || []).forEach((id) => { if (!exprIds.has(id)) { errors.push(`${w}/remember: unknown expression ${id}`); } });
  checkSet(rem && rem.exercises, 'remember', 2);
  ((rem && rem.exercises) || []).forEach((ex) => { if (ex.expr !== undefined && !exprIds.has(ex.expr)) { errors.push(`${w}/remember/${ex.id}: unknown expression ${ex.expr}`); } });
  return errors;
}

/* index.json: [{ id, title, level, topic, minutes, status }] */
export function validateCinemaIndex(index, availableIds = null) {
  const errors = [];
  if (!index || !Array.isArray(index.scenes)) { return ['cinema index: scenes[] missing']; }
  const ids = new Set();
  index.scenes.forEach((s, i) => {
    const w = `cinema index/${s && s.id ? s.id : i}`;
    if (!s || !isStr(s.id)) { errors.push(`${w}: missing id`); return; }
    if (ids.has(s.id)) { errors.push(`${w}: duplicate id`); }
    ids.add(s.id);
    if (!isStr(s.title)) { errors.push(`${w}: missing title`); }
    if (!LEVELS.includes(s.level)) { errors.push(`${w}: invalid level`); }
    if (!isStr(s.topic)) { errors.push(`${w}: missing topic`); }
    if (!SCENE_STATUS.includes(s.status)) { errors.push(`${w}: status must be available|planned`); }
    if (availableIds && s.status === 'available' && !availableIds.has(s.id)) { errors.push(`${w}: marked available but no validated scene file`); }
    if (availableIds && s.status !== 'available' && availableIds.has(s.id)) { errors.push(`${w}: scene file exists but marked planned`); }
    if (s.accent !== undefined && !ACCENTS.includes(s.accent)) { errors.push(`${w}: accent must be one of ${ACCENTS.join(', ')}`); }
    if (s.introduces !== undefined && !ACCENTS.includes(s.introduces)) { errors.push(`${w}: introduces must be one of ${ACCENTS.join(', ')}`); }
    if (s.provider !== undefined && !MEDIA_PROVIDERS.includes(s.provider)) { errors.push(`${w}: provider must be one of ${MEDIA_PROVIDERS.join(', ')}`); }
  });
  return errors;
}

/* Activity ids of a scene in the learner's record (lessonId cinema:<id>). */
export const sceneLessonId = (id) => `cinema:${id}`;
export const sceneCardId = (sceneId, exprId) => `cin:${sceneId}:${exprId}`;

/* An expression as a vocabulary item (spaced repetition / vocab cards). */
export function expressionAsVocab(scene, x) {
  return {
    id: sceneCardId(scene.id, x.id),
    word: x.text,
    ipa: x.ipa || '',
    pos: x.register,
    es: x.meaning.es,
    meaning: x.meaning,
    example: x.example || (x.cue ? (scene.cues.find((c) => c.id === x.cue) || {}).text : '') || x.text,
    accept: x.accept || [],
    note: x.note,
    scene: scene.id
  };
}

/* Flatten weeks -> lessons with level/week, for lookups. */
export function flattenCurriculum(cur) {
  const lessons = [];
  for (const wk of cur.weeks) {
    wk.lessons.forEach((l, i) => {
      lessons.push({
        ...l,
        week: wk.week,
        level: wk.level,
        order: i + 1,
        prerequisites: l.prerequisites || (i > 0 ? [wk.lessons[i - 1].id] : (wk.week > 1 ? [`w${String(wk.week - 1).padStart(2, '0')}-l5`] : []))
      });
    });
  }
  return { ...cur, lessons };
}

/* ---- browser loading ------------------------------------------------------ */
const cache = new Map();

export async function loadJSON(path) {
  if (cache.has(path)) { return cache.get(path); }
  const p = fetch(new URL(`../../data/${path}`, import.meta.url), { cache: 'no-cache' }).then((r) => {
    if (!r.ok) { throw new Error(`HTTP ${r.status} loading ${path}`); }
    return r.json();
  });
  cache.set(path, p);
  try { return await p; } catch (e) { cache.delete(path); throw e; }
}
