/* =========================================================================
   assessment.js — English Assessment Center (pure logic, no DOM).

   - Adaptive diagnostic A1–C1: blocks of items at one level; a block is
     passed with >= passMin correct (first try). Start at B1; a pass moves
     one level up, a fail one level down; it stops as soon as a level is
     passed and the next one failed (or at the ends of the scale). The
     result is the highest level passed: an ESTIMATE, never a certificate.
   - Own exams per level: every section has equivalent forms; each attempt
     rotates the form. Objective sections are scored automatically
     (source auto); writing keeps its automatic checks and its self-rated
     rubric apart; speaking is self-rated. The «reached (indicative)»
     decision is transparent and shown with its rule.
   - Results go to state.assessments (recordAssessment) only: lessons,
     evidence and the platform level are NOT touched.
   - Scoring modes. Attempts up to 2026-12 allowed a second try worth 0.5
     (SCORING_LEGACY). Since then each answer is locked once confirmed, 1 or
     0 (SCORING_LOCKED). The two are stored under different keys and never
     compared: old results stay exactly as they were.
   - Unavailable audio or video: the item is not assessed and the attempt is
     INCOMPLETE. An incomplete attempt never reaches a level and never
     becomes the best result.
   - Validators for the bank, the exams and the external catalogue.
   ========================================================================= */

import { LEVELS, validateExercise } from './content.js';

export const CEFR = ['A1', 'A2', 'B1', 'B2', 'C1'];
export const EXAM_SKILLS = ['reading', 'listening', 'grammar', 'vocabulary', 'writing', 'speaking'];
export const DIAG_SKILLS = ['grammar', 'vocabulary', 'reading', 'listening'];
export const SCORING_LEGACY = 'two-tries';
export const SCORING_LOCKED = 'locked';
const AUTO_SECTIONS = ['reading', 'listening', 'grammar', 'vocabulary'];
const RESULT_KINDS = ['indicative', 'free-certificate', 'paid-certificate'];
export const REGISTRATION = ['none', 'optional', 'free-account', 'app', 'not-stated'];
export const CERTIFICATE = ['none', 'free', 'paid'];
const OFFICIAL_HOSTS = /^https:\/\/(www\.)?(cambridgeenglish\.org|writeandimprove\.com|learnenglish\.britishcouncil\.org|englishscore\.com|efset\.org)\//;

const isStr = (x) => typeof x === 'string' && x.trim().length > 0;
const isBi = (x) => !!x && isStr(x.en) && isStr(x.es);
const isDate = (x) => isStr(x) && /^\d{4}-\d{2}-\d{2}/.test(x) && !Number.isNaN(Date.parse(x));

/* ---- adaptive diagnostic --------------------------------------------------- */

/* bank.items: {id, level, set, skill, ...exercise}. A block = the items of
   one level from the chosen set (set rotates with the attempt number). */
export function diagnosticBlock(bank, level, attemptNo = 0) {
  const sets = [...new Set(bank.items.map((i) => i.set))].sort();
  const set = sets[attemptNo % sets.length];
  return bank.items.filter((i) => i.level === level && i.set === set);
}

/* blocks: [{level, correct, total}] in the order they were taken.
   Returns {done, next, level, label, confidence, path}. */
export function diagnosticStep(blocks, { passMin = 3, start = 'B1' } = {}) {
  const passed = (b) => b.correct >= Math.min(passMin, b.total);
  const path = blocks.map((b) => ({ level: b.level, pass: passed(b), correct: b.correct, total: b.total }));
  if (!blocks.length) { return { done: false, next: start, path }; }
  const res = new Map(path.map((p) => [p.level, p.pass]));
  const highestPass = CEFR.filter((l) => res.get(l) === true).pop() || null;
  const last = path[path.length - 1];
  const idx = CEFR.indexOf(last.level);
  const finish = (level) => {
    const label = level === null ? 'pre-A1' : (level === 'C1' ? 'C1+' : level);
    /* confidence: medium only when the boundary is clear-cut (a full pass
       below a clear fail); with this test length it is never «high» */
    const below = level ? path.find((p) => p.level === level) : null;
    const above = path.find((p) => p.level === CEFR[CEFR.indexOf(level || 'A1') + (level ? 1 : 0)]);
    /* a block with an unheard item was judged on fewer questions, all of
       which had to be right: say so and never call it more than low */
    const incomplete = blocks.some((b) => b.skipped > 0);
    const clear = !incomplete && (!below || below.correct === below.total) && (!above || above.correct <= 1);
    return { done: true, next: null, level, label, confidence: clear && path.length >= 2 ? 'medium' : 'low', path, ...(incomplete ? { incomplete: true } : {}) };
  };
  if (last.pass) {
    if (idx === CEFR.length - 1) { return finish('C1'); }
    const up = CEFR[idx + 1];
    if (res.get(up) === false) { return finish(last.level); }
    return { done: false, next: up, path };
  }
  if (idx === 0) { return finish(null); }
  const down = CEFR[idx - 1];
  if (res.get(down) === true) { return finish(down); }
  if (res.has(down)) { return finish(highestPass); }
  return { done: false, next: down, path };
}

/* per-skill share across the diagnostic (indicative detail only) */
export function diagnosticBySkill(answers) {
  const out = {};
  for (const a of answers) {
    if (a.skipped) { continue; }
    const s = (out[a.skill] = out[a.skill] || { points: 0, n: 0 });
    s.points += a.score;
    s.n += 1;
  }
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, [{ ratio: v.points / v.n, source: 'auto', n: v.n }]]));
}

/* ---- own exams ------------------------------------------------------------- */

export function pickForms(exam, attemptNo = 0) {
  return exam.sections.map((sec) => ({ section: sec, form: sec.forms[attemptNo % sec.forms.length], formIndex: attemptNo % sec.forms.length }));
}

/* results: {reading: {score, max}, …, writing: {checkScore, checkMax, rubric: {score, max}},
   speaking: {rubric: {score, max}}} -> per-skill entries, sources apart */
export function scoreExam(exam, results) {
  const rule = exam.passRule || { autoMin: 0.6, selfMin: 2.5 };
  const bySkill = {};
  const missing = [];
  const incomplete = [];
  for (const sec of exam.sections) {
    const r = results[sec.id];
    if (!r) { missing.push(sec.id); continue; }
    if (AUTO_SECTIONS.includes(sec.skill)) {
      if (r.skipped) { incomplete.push(sec.skill); }
      bySkill[sec.skill] = [{ ratio: r.max ? r.score / r.max : null, source: 'auto', score: r.score, max: r.max, ...(r.skipped ? { skipped: r.skipped } : {}) }];
    } else if (sec.skill === 'writing') {
      bySkill.writing = [
        { ratio: r.checkMax ? r.checkScore / r.checkMax : null, source: 'auto', score: r.checkScore, max: r.checkMax, part: 'checks' },
        { ratio: r.rubric.max ? r.rubric.score / r.rubric.max : null, source: 'self', score: r.rubric.score, max: r.rubric.max, part: 'rubric' }
      ];
    } else if (sec.skill === 'speaking') {
      bySkill.speaking = [{ ratio: r.rubric.max ? r.rubric.score / r.rubric.max : null, source: 'self', score: r.rubric.score, max: r.rubric.max, recorded: !!r.recorded }];
    }
  }
  const autos = AUTO_SECTIONS.filter((s) => bySkill[s]).map((s) => ({ skill: s, ratio: bySkill[s][0].ratio }));
  const selfs = ['writing', 'speaking'].map((s) => (bySkill[s] || []).find((x) => x.source === 'self')).filter(Boolean);
  /* self-rated mean on the 1–4 scale */
  const selfMean = selfs.length ? selfs.reduce((t, x) => t + (x.ratio * 4), 0) / selfs.length : null;
  const autoBelow = autos.filter((a) => a.ratio != null && a.ratio < rule.autoMin).map((a) => a.skill);
  const reached = !missing.length && !incomplete.length && !autoBelow.length && selfMean != null && selfMean >= rule.selfMin;
  return { bySkill, autoBelow, selfMean, reached, missing, incomplete, rule };
}

/* strengths >= 0.8, gaps < 0.6 (on the ratio of each skill's main entry) */
export function strengthsAndGaps(bySkill) {
  const strengths = [];
  const gaps = [];
  for (const [skill, entries] of Object.entries(bySkill || {})) {
    const rs = entries.map((e) => e.ratio).filter((x) => typeof x === 'number');
    if (!rs.length) { continue; }
    const r = Math.min(...rs);
    if (r >= 0.8) { strengths.push(skill); } else if (r < 0.6) { gaps.push(skill); }
  }
  return { strengths, gaps };
}

/* what to do next: the next lesson not completed at that level (each lesson
   practises every skill) and Cinema scenes at that level or the one below
   for listening / speaking gaps */
export function recommendations(gaps, { level, lessons = [], scenes = [], completed = new Set() }) {
  const out = [];
  if (!gaps.length) { return out; }
  const lv = CEFR.indexOf(level);
  const lesson = lessons.find((l) => l.level === level && l.status === 'available' && !completed.has(l.id));
  const cinemaLevels = new Set([level, CEFR[lv - 1]].filter(Boolean));
  const sceneList = scenes.filter((s) => s.status === 'available' && cinemaLevels.has(s.level));
  for (const skill of gaps) {
    if (['listening', 'speaking'].includes(skill)) {
      for (const s of sceneList.slice(0, 2)) { out.push({ skill, kind: 'scene', id: s.id, title: s.title, level: s.level }); }
    }
    if (lesson) { out.push({ skill, kind: 'lesson', id: lesson.id, title: lesson.title, level }); }
  }
  return out;
}

/* attempt history kept inside the assessment snapshot (max 50, newest last) */
export function withHistory(prev, entry, max = 50) {
  const h = [...((prev && prev.history) || []), entry];
  return h.slice(-max);
}

/* ---- validators ------------------------------------------------------------ */

export function validateDiagnosticBank(bank) {
  const errors = [];
  if (!bank || !Array.isArray(bank.items)) { return ['diagnostic bank: items[] missing']; }
  const ids = new Set();
  for (const it of bank.items) {
    const w = `diagnostic/${it && it.id}`;
    if (!it || !isStr(it.id)) { errors.push('diagnostic: item without id'); continue; }
    if (ids.has(it.id)) { errors.push(`${w}: duplicate id`); }
    ids.add(it.id);
    if (!CEFR.includes(it.level)) { errors.push(`${w}: level must be A1–C1`); }
    if (!DIAG_SKILLS.includes(it.skill)) { errors.push(`${w}: skill must be ${DIAG_SKILLS.join('|')}`); }
    if (!isStr(it.set)) { errors.push(`${w}: set required`); }
    if (!isBi(it.descriptor)) { errors.push(`${w}: descriptor {en, es} required (CEFR can-do it targets)`); }
    if (it.skill === 'listening' && !isStr(it.audio)) { errors.push(`${w}: listening needs an audio script`); }
    if (it.accent !== undefined && !/^en-(US|GB|AU|CA|IE|IN|NZ|ZA)$/.test(it.accent)) { errors.push(`${w}: invalid accent`); }
    validateExercise(it, 'diagnostic', errors);
  }
  /* every level x set: one item per skill (equivalent blocks) */
  const sets = [...new Set(bank.items.map((i) => i.set))];
  for (const lv of CEFR) {
    for (const set of sets) {
      const block = bank.items.filter((i) => i.level === lv && i.set === set);
      const skills = block.map((i) => i.skill).sort().join(',');
      if (skills !== [...DIAG_SKILLS].sort().join(',')) { errors.push(`diagnostic: level ${lv} set ${set} needs exactly one item per skill (${DIAG_SKILLS.join(', ')})`); }
    }
  }
  return errors;
}

/* Every video used in an exam: unseen means it appears once, in one form,
   and never in practice. */
export function examVideoErrors(exams, practiceUrls) {
  const errors = [];
  const seen = new Map();
  for (const x of exams) {
    for (const sec of x.sections) {
      for (const f of sec.forms) {
        if (!f.video) { continue; }
        const w = `exam/${x.id}/${sec.id}/${f.id}`;
        const u = f.video.media && f.video.media.url;
        if (!isStr(u)) { errors.push(`${w}: video.media.url required`); continue; }
        if (practiceUrls.has(u)) { errors.push(`${w}: ${u} is also used in practice (it must be unseen)`); }
        if (seen.has(u)) { errors.push(`${w}: ${u} is also used in ${seen.get(u)}`); }
        seen.set(u, w);
      }
    }
  }
  return errors;
}

export function validateExam(exam) {
  const errors = [];
  const w = `exam/${exam && exam.id}`;
  if (!exam || !isStr(exam.id)) { return ['exam: id missing']; }
  if (!LEVELS.includes(exam.level)) { errors.push(`${w}: invalid level`); }
  if (!isStr(exam.title)) { errors.push(`${w}: title required`); }
  if (exam.review && !['draft', 'pending-human-review', 'reviewed'].includes(exam.review.status)) { errors.push(`${w}: review.status draft|pending-human-review|reviewed`); }
  const skills = (exam.sections || []).map((s) => s.skill);
  for (const s of EXAM_SKILLS) { if (!skills.includes(s)) { errors.push(`${w}: missing section ${s}`); } }
  for (const sec of exam.sections || []) {
    const sw = `${w}/${sec.id}`;
    if (!EXAM_SKILLS.includes(sec.skill)) { errors.push(`${sw}: unknown skill`); }
    if (!Array.isArray(sec.forms) || sec.forms.length < 2) { errors.push(`${sw}: needs >= 2 equivalent forms (repeat with different questions)`); continue; }
    if (!isBi(sec.title)) { errors.push(`${sw}: title {en, es}`); }
    const sizes = new Set();
    for (const f of sec.forms) {
      const fw = `${sw}/${f.id}`;
      if (AUTO_SECTIONS.includes(sec.skill)) {
        const items = (f.passages || []).flatMap((p) => p.items).concat(f.items || [], (f.video && f.video.items) || []);
        if (!items.length) { errors.push(`${fw}: no items`); }
        sizes.add(items.length);
        items.forEach((it) => validateExercise(it, fw, errors));
        if (sec.skill === 'listening' && !(f.items || []).every((i) => isStr(i.audio) || i.type === 'dictation')) { errors.push(`${fw}: every listening item needs an audio script`); }
        if (sec.skill === 'reading' && !(f.passages || []).every((p) => isStr(p.text))) { errors.push(`${fw}: reading passages need text`); }
      } else if (sec.skill === 'writing') {
        if (!isStr(f.prompt) || !Array.isArray(f.checks) || !f.checks.length || !Array.isArray(f.rubric) || f.rubric.length < 3 || !isStr(f.model)) { errors.push(`${fw}: writing needs prompt, checks, model and a rubric (>= 3 criteria)`); }
      } else if (sec.skill === 'speaking') {
        if (!f.challenge || !isStr(f.challenge.prompt) || !Array.isArray(f.rubric) || f.rubric.length < 3) { errors.push(`${fw}: speaking needs challenge.prompt and a rubric (>= 3 criteria)`); }
      }
    }
    if (sizes.size > 1) { errors.push(`${sw}: forms must have the same number of items (equivalent)`); }
  }
  return errors;
}

export function validateExternalCatalog(cat) {
  const errors = [];
  if (!cat || !Array.isArray(cat.tests) || !isDate(cat.verifiedAt)) { return ['external: tests[] and verifiedAt required']; }
  for (const x of cat.tests) {
    const w = `external/${x && x.id}`;
    if (!x || !isStr(x.id) || !isStr(x.institution) || !isStr(x.name)) { errors.push(`${w}: id, institution, name`); continue; }
    if (!OFFICIAL_HOSTS.test(x.url || '')) { errors.push(`${w}: url must be https on an official domain`); }
    if (!OFFICIAL_HOSTS.test(x.source || '')) { errors.push(`${w}: source must be an official page`); }
    if (!Array.isArray(x.levels) || !x.levels.length || !x.levels.every((l) => CEFR.includes(l))) { errors.push(`${w}: levels within A1–C1`); }
    if (!Array.isArray(x.skills) || !x.skills.length) { errors.push(`${w}: skills`); }
    for (const k of ['duration', 'mode', 'resultNote', 'access', 'levelsNote']) { if (!isBi(x[k])) { errors.push(`${w}: ${k} {en, es}`); } }
    if (typeof x.free !== 'boolean') { errors.push(`${w}: free true|false`); }
    if (!RESULT_KINDS.includes(x.result)) { errors.push(`${w}: result ${RESULT_KINDS.join('|')}`); }
    /* explicit, verified access facts (or «not-stated») */
    if (!REGISTRATION.includes(x.registration)) { errors.push(`${w}: registration ${REGISTRATION.join('|')}`); }
    if (!CERTIFICATE.includes(x.certificate)) { errors.push(`${w}: certificate ${CERTIFICATE.join('|')}`); }
    if (!isBi(x.restrictions)) { errors.push(`${w}: restrictions {en, es}`); }
    if ((x.certificate === 'paid') !== (x.result === 'paid-certificate')) { errors.push(`${w}: certificate and result disagree about cost`); }
  }
  return errors;
}
