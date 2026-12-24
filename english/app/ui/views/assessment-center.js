/* =========================================================================
   assessment-center.js — English Assessment Center (inside ?view=assess).

   Blocks: results panel · adaptive diagnostic A1–C1 · own exams per level ·
   free external tests (official links, voluntary self-reported result).
   Everything is INDICATIVE: no certification, no official level. Results
   are stored with recordAssessment under «center:…» keys only — lessons,
   evidence and the platform level are not touched. Speaking is recorded
   only on this device (optional) and self-rated: no speech recognition,
   nothing is sent to third parties.
   ========================================================================= */

import { h, add, clear, pick, pct, announce } from '../dom.js';
import { t } from '../../i18n.js';
import { exerciseSet } from '../components/exercises.js';
import { writingTask, speakingChallenge } from '../components/tasks.js';
import { syntheticNotice } from '../components/audio.js';
import { wholeVideoPlayer } from '../components/whole-video.js';
import { loadJSON } from '../../core/content.js';
import { recordAssessment, assessmentMean } from '../../core/store.js';
import { newId } from '../../core/writer.js';
import {
  CEFR, diagnosticBlock, diagnosticStep, diagnosticBySkill, pickForms, scoreExam,
  strengthsAndGaps, recommendations, withHistory, SCORING_LOCKED
} from '../../core/assessment.js';

export const DIAG_KEY = 'center:diag';
export const examKey = (id) => `center:exam:${id}@${SCORING_LOCKED}`;
/* attempts made with the previous scoring (second try worth 0.5) */
export const legacyExamKey = (id) => `center:exam:${id}`;
export const extKey = (id) => `center:ext:${id}`;
const day = (iso) => String(iso || '').slice(0, 10);
const skillName = (s) => t(`ac.skill.${s}`);

export async function renderCenter(ctx) {
  const [bank, examIndex, external] = await Promise.all([
    loadJSON('assessment/diagnostic-bank.json'), loadJSON('assessment/exams/index.json'), loadJSON('assessment/external.json')
  ]);
  const root = h('div', { class: 'efl-center', 'data-testid': 'assessment-center' });
  const panel = h('section', { class: 'efl-card efl-card--wide', 'aria-labelledby': 'ac-panel', 'data-testid': 'ac-panel' });
  const redrawPanel = () => { clear(panel); add(panel, ...resultsPanel(ctx, examIndex, external)); };
  redrawPanel();

  root.append(
    h('h3', { class: 'efl-h3', lang: 'en' }, 'English Assessment Center'),
    h('p', null, t('ac.intro')),
    h('p', { class: 'efl-notice', role: 'note', 'data-testid': 'ac-indicative' }, t('ac.indicative')),
    panel,
    diagnosticCard(ctx, bank, redrawPanel),
    examsCard(ctx, examIndex, redrawPanel),
    externalCard(ctx, external, redrawPanel));
  return root;
}

/* ---- results panel ---------------------------------------------------------- */
function resultsPanel(ctx, examIndex, external) {
  const st = ctx.store.state;
  const diag = st.assessments[DIAG_KEY];
  const out = [h('h4', { id: 'ac-panel' }, t('ac.panel'))];
  out.push(h('p', { 'data-testid': 'ac-estimate' }, diag
    ? [h('strong', null, t('ac.estimate', { level: t(`ac.label.${diag.label}`) })), ` · ${t(`ac.conf.${diag.confidence}`)} · ${day(diag.at)}`]
    : t('ac.noEstimate')));
  if (diag) { out.push(diagExplanation(ctx, diag, { open: false, testid: 'ac-explain-panel' })); }

  const rows = [];
  for (const e of examIndex.exams) {
    const a = st.assessments[examKey(e.id)];
    if (!a) { continue; }
    for (const [skill, entries] of Object.entries(a.bySkill || {})) {
      for (const x of entries) {
        const best = a.best && a.best.bySkill && (a.best.bySkill[skill] || []).find((y) => y.source === x.source && y.part === x.part);
        rows.push(h('tr', null, h('td', null, e.level), h('td', null, skillName(skill), x.part ? ` (${t(`ac.part.${x.part}`)})` : ''),
          h('td', null, x.ratio == null ? '—' : pct(x.ratio)), h('td', null, best && best.ratio != null ? pct(best.ratio) : '—'), h('td', null, t(`src.${x.source}`))));
      }
    }
  }
  if (rows.length) {
    out.push(h('table', { class: 'efl-table', 'data-testid': 'ac-skills' },
      h('caption', null, t('ac.skillsCaption')),
      h('thead', null, h('tr', null, ['ac.colLevel', 'ac.colSkill', 'ac.colLatest', 'ac.colBest', 'ac.colSource'].map((k) => h('th', { scope: 'col' }, t(k))))),
      h('tbody', null, rows)));
  }

  /* evolution: every attempt of every assessment, newest first */
  const hist = [];
  if (diag) { (diag.history || []).forEach((x) => hist.push({ at: x.at, what: t('ac.diagShort'), res: t(`ac.label.${x.label}`) })); }
  for (const e of examIndex.exams) {
    const a = st.assessments[examKey(e.id)];
    if (a) { (a.history || []).forEach((x) => hist.push({ at: x.at, what: t('ac.examShort', { level: e.level }), res: x.incomplete ? t('ac.incompleteShort') : (x.reached ? t('ac.reachedShort') : t('ac.notYetShort')) })); }
    const old = st.assessments[legacyExamKey(e.id)];
    if (old) { (old.history || []).forEach((x) => hist.push({ at: x.at, what: `${t('ac.examShort', { level: e.level })} (${t('ac.legacyMode')})`, res: x.reached ? t('ac.reachedShort') : t('ac.notYetShort') })); }
  }
  for (const x of external.tests) {
    const a = st.assessments[extKey(x.id)];
    if (a) { (a.history || []).forEach((y) => hist.push({ at: y.at, what: `${x.name} (${t('ac.declared')})`, res: [y.level, y.score].filter(Boolean).join(' · ') })); }
  }
  hist.sort((a, b) => String(b.at).localeCompare(String(a.at)));
  out.push(h('h5', null, t('ac.history')), hist.length
    ? h('ul', { class: 'efl-plain efl-small', 'data-testid': 'ac-history' }, hist.slice(0, 20).map((x) => h('li', null, `${day(x.at)} · ${x.what}: ${x.res}`)))
    : h('p', { class: 'efl-small efl-muted' }, t('ac.noHistory')));

  /* recommendations from the latest exam, else from the diagnostic */
  const lastExam = examIndex.exams.map((e) => ({ e, a: st.assessments[examKey(e.id)] })).filter((x) => x.a).sort((x, y) => String(y.a.at).localeCompare(String(x.a.at)))[0];
  const basis = lastExam ? lastExam.a : diag;
  if (basis) {
    const level = lastExam ? lastExam.e.level : (CEFR.includes(diag.level) ? diag.level : 'A1');
    const { strengths, gaps } = strengthsAndGaps(basis.bySkill);
    out.push(h('h5', null, t('ac.strengthsGaps')),
      h('p', { class: 'efl-small', 'data-testid': 'ac-strengths' }, t('ac.strengths'), ': ', strengths.length ? strengths.map(skillName).join(', ') : '—'),
      h('p', { class: 'efl-small', 'data-testid': 'ac-gaps' }, t('ac.gaps'), ': ', gaps.length ? gaps.map(skillName).join(', ') : '—'),
      recList(ctx, gaps, level),
      nextLevel(ctx, level));
  }
  out.push(h('p', { class: 'efl-small efl-muted' }, t('ac.sourcesNote')));
  return out;
}

function recList(ctx, gaps, level) {
  const completed = new Set(Object.entries(ctx.store.state.lessons).filter(([, l]) => l.status === 'completed').map(([id]) => id));
  const recs = recommendations(gaps, { level, lessons: ctx.data.curriculum.lessons, scenes: ctx.data.cinemaIndex.scenes, completed });
  if (!recs.length) { return null; }
  return h('ul', { class: 'efl-plain efl-small', 'data-testid': 'ac-recs' }, recs.map((r) => h('li', null, `${skillName(r.skill)} → `,
    h('button', { type: 'button', class: 'efl-linkbtn', onclick: () => (r.kind === 'scene' ? ctx.go('cinema', { id: r.id }) : ctx.go('lesson', { id: r.id })) },
      r.kind === 'scene' ? `Cinema English: ${r.title} (${r.level})` : `${t('ac.lesson')}: ${r.title}`))));
}

function nextLevel(ctx, level) {
  const nxt = CEFR[CEFR.indexOf(level) + 1];
  if (!nxt) { return null; }
  const scenes = ctx.data.cinemaIndex.scenes.filter((s) => s.level === nxt && s.status === 'available');
  return h('p', { class: 'efl-small', 'data-testid': 'ac-next' }, t('ac.nextLevel', { level: nxt }), ' ',
    scenes.length ? scenes.map((s) => h('button', { type: 'button', class: 'efl-linkbtn', onclick: () => ctx.go('cinema', { id: s.id }) }, s.title)) : t('ac.nextLevelSoon'));
}

/* ---- adaptive diagnostic -------------------------------------------------- */
function diagnosticCard(ctx, bank, onSaved) {
  const sec = h('section', { class: 'efl-card efl-card--wide', 'aria-labelledby': 'ac-diag', 'data-testid': 'ac-diagnostic' },
    h('h4', { id: 'ac-diag' }, t('ac.diagTitle')),
    h('p', { class: 'efl-small' }, t('ac.diagHow')));
  const slot = h('div');
  const start = h('button', { type: 'button', class: 'efl-btn efl-btn--primary', 'data-testid': 'ac-diag-start' }, ctx.store.state.assessments[DIAG_KEY] ? t('ac.diagRepeat') : t('ac.diagStart'));
  start.addEventListener('click', () => { start.hidden = true; runDiagnostic(ctx, bank, slot, () => { start.hidden = false; start.textContent = t('ac.diagRepeat'); onSaved(); }); });
  add(sec, start, slot);
  return sec;
}

function runDiagnostic(ctx, bank, slot, onDone) {
  const prev = ctx.store.state.assessments[DIAG_KEY];
  const attemptNo = prev ? (prev.attempts || 1) : 0;
  const attemptId = newId();
  const blocks = [];
  const answers = [];
  clear(slot);
  slot.append(syntheticNotice());
  const step = () => {
    const st = diagnosticStep(blocks, { passMin: bank.passMin, start: bank.start });
    if (st.done) { finish(st); return; }
    const items = diagnosticBlock(bank, st.next, attemptNo).map((x) => ({ ...x, id: `acd-${x.id}` }));
    const n = blocks.length + 1;
    const box = h('div', { class: 'efl-ac-block', 'data-testid': `ac-block-${n}`, 'data-level': st.next },
      h('h5', null, t('ac.block', { n, level: st.next })));
    box.append(exerciseSet(items, ctx, (r) => {
      const correct = r.results.filter((x) => x.score === 1).length;
      r.results.forEach((x) => { const it = items.find((i) => i.id === x.id); answers.push({ skill: it.skill, score: x.score, ...(x.skipped ? { skipped: true } : {}) }); });
      blocks.push({ level: st.next, correct, total: items.length - r.skipped, skipped: r.skipped });
      const nextBtn = h('button', { type: 'button', class: 'efl-btn efl-btn--primary', 'data-testid': 'ac-diag-next' }, t('ac.continue'));
      nextBtn.addEventListener('click', () => { box.remove(); step(); });
      box.append(nextBtn);
    }, { repeatable: false, locked: true }));
    slot.append(box);
  };
  const finish = (res) => {
    const at = new Date().toISOString();
    ctx.store.update((s) => {
      const p = s.assessments[DIAG_KEY];
      recordAssessment(s, DIAG_KEY, { at, basedOn: attemptId, bySkill: diagnosticBySkill(answers), level: res.level, label: res.label, confidence: res.confidence, path: res.path, ...(res.incomplete ? { incomplete: true } : {}),
        history: withHistory(p, { id: attemptId, at, label: res.label, confidence: res.confidence }) });
    });
    clear(slot);
    slot.append(h('div', { class: 'efl-callout', 'data-testid': 'ac-diag-result' },
      h('p', { class: 'efl-big' }, t('ac.estimate', { level: t(`ac.label.${res.label}`) })),
      h('p', null, t(`ac.conf.${res.confidence}`)),
      h('ul', { class: 'efl-small' }, res.path.map((p, i) => h('li', null, t('ac.pathLine', { n: i + 1, level: p.level, c: p.correct, total: p.total, r: p.pass ? t('ac.pass') : t('ac.fail') })))),
      res.incomplete ? h('p', { class: 'efl-warn', 'data-testid': 'ac-diag-incomplete' }, t('ac.diagIncomplete')) : null,
      h('p', { class: 'efl-small efl-warn' }, t('ac.diagLimits')),
      diagExplanation(ctx, { level: res.level, label: res.label, bySkill: diagnosticBySkill(answers) })));
    announce(t('ac.saved'));
    onDone();
  };
  step();
}

/* ---- own exams ------------------------------------------------------------ */
function examsCard(ctx, examIndex, onSaved) {
  const sec = h('section', { class: 'efl-card efl-card--wide', 'aria-labelledby': 'ac-exams', 'data-testid': 'ac-exams' },
    h('h4', { id: 'ac-exams' }, t('ac.examsTitle')), h('p', { class: 'efl-small' }, t('ac.examsHow')));
  const slot = h('div');
  const list = h('ul', { class: 'efl-plain efl-ac-exams' });
  const rows = () => examIndex.exams.map((e) => {
    const a = ctx.store.state.assessments[examKey(e.id)];
    const li = h('li', { 'data-testid': `ac-exam-${e.id}` }, h('strong', null, t('ac.examName', { level: e.level })), ' · ',
      e.status === 'available'
        ? [a ? t('ac.examLast', { d: day(a.at), r: a.incomplete ? t('ac.incompleteShort') : (a.reached ? t('ac.reachedShort') : t('ac.notYetShort')), n: a.attempts || 1 }) : t('ac.notTaken'), ' ',
          h('button', { type: 'button', class: 'efl-btn', 'data-testid': `ac-exam-start-${e.id}`, onclick: async () => { list.hidden = true; await runExam(ctx, e, slot, () => { clear(list); add(list, ...rows()); list.hidden = false; onSaved(); }); } },
            a ? t('ac.examRepeat') : t('ac.examStart')), ' ',
          a ? h('button', { type: 'button', class: 'efl-btn', 'data-testid': `ac-exam-practice-${e.id}`, onclick: async () => { list.hidden = true; await practiseExam(ctx, e, slot, () => { list.hidden = false; }); } }, t('ac.practice', { form: String(a.forms || 'A')[0] })) : null]
        : h('span', { class: 'efl-muted' }, t('status.planned')));
    return li;
  });
  add(list, ...rows());
  add(sec, list, slot);
  return sec;
}

async function runExam(ctx, meta, slot, onDone) {
  const exam = await loadJSON(`assessment/exams/${meta.id}.json`);
  /* forms keep rotating across both scoring modes */
  const attemptNo = [examKey(exam.id), legacyExamKey(exam.id)].map((k) => ctx.store.state.assessments[k]).reduce((n, a) => n + (a ? (a.attempts || 1) : 0), 0);
  const attemptId = newId();
  const forms = pickForms(exam, attemptNo);
  const results = {};
  const missed = new Set();   /* lessons that teach what was answered wrong */
  const noteMissed = (items, r) => (r.results || []).forEach((x) => {
    const it = items.find((i) => x.id.endsWith(`-${i.id}`));
    if (it && it.lesson && !x.correct && !x.skipped) { missed.add(it.lesson); }
  });
  const lang = ctx.lang();
  clear(slot);
  const finishBtn = h('button', { type: 'button', class: 'efl-btn efl-btn--primary', disabled: true, 'data-testid': 'ac-exam-finish' }, t('ac.examFinish'));
  const status = h('p', { class: 'efl-small', 'aria-live': 'polite', 'data-testid': 'ac-exam-status' });
  const check = () => {
    const done = Object.keys(results).length;
    status.textContent = t('ac.sectionsDone', { n: done, total: exam.sections.length });
    finishBtn.disabled = done < exam.sections.length;
  };
  add(slot, h('p', { class: 'efl-notice', role: 'note', 'data-testid': 'ac-scoring' }, t('ac.scoringLocked')), h('p', { class: 'efl-notice', role: 'note' }, t('ac.examNotice', { form: forms.map((f) => f.form.id).join('') })),
    exam.review && exam.review.status !== 'reviewed' ? h('p', { class: 'efl-notice', role: 'note', 'data-testid': 'ac-exam-draft' }, t('ac.draft')) : null);
  for (const { section: sec, form } of forms) {
    const box = h('section', { class: 'efl-ac-section', 'data-testid': `ac-sec-${sec.id}`, 'data-form': form.id, 'aria-labelledby': `ac-sec-h-${sec.id}` },
      h('h5', { id: `ac-sec-h-${sec.id}` }, pick(sec.title, lang)), h('p', { class: 'efl-small' }, pick(sec.intro, lang)));
    const pre = `ace-${exam.id}-${form.id}-`;
    if (sec.skill === 'reading') {
      const items = [];
      for (const p of form.passages) {
        box.append(passage(p));
        items.push(...p.items);
      }
      box.append(exerciseSet(items.map((x) => ({ ...x, id: pre + x.id })), ctx, (r) => { results[sec.id] = { score: r.score, max: r.max, skipped: r.skipped }; noteMissed(form.passages.flatMap((p) => p.items), r); check(); }, { repeatable: false, locked: true }));
    } else if (['listening', 'grammar', 'vocabulary'].includes(sec.skill)) {
      if (sec.skill === 'listening') { box.append(syntheticNotice()); }
      /* the audio items and the unseen video are answered separately and
         reported as one Listening result */
      const parts = {};
      const expected = form.video ? 2 : 1;
      const partDone = (k) => (r) => {
        parts[k] = r;
        noteMissed(k === 'video' ? form.video.items : form.items, r);
        const ps = Object.values(parts);
        if (ps.length < expected) { return; }
        results[sec.id] = { score: ps.reduce((n, p) => n + p.score, 0), max: ps.reduce((n, p) => n + p.max, 0), skipped: ps.reduce((n, p) => n + (p.skipped || 0), 0) };
        check();
      };
      box.append(exerciseSet(form.items.map((x) => ({ ...x, id: pre + x.id })), ctx, partDone('audio'), { repeatable: false, locked: true }));
      if (form.video) { box.append(examVideo(ctx, form.video, pre, partDone('video'))); }
    } else if (sec.skill === 'writing') {
      box.append(writingTask(form, ctx, (r) => { results[sec.id] = { checkScore: r.checkScore, checkMax: r.checkMax, rubric: { score: r.rubric.score, max: r.rubric.max } }; check(); }));
    } else if (sec.skill === 'speaking') {
      box.append(h('p', { class: 'efl-small efl-muted', 'data-testid': 'ac-privacy' }, t('ac.speakPrivacy')),
        speakingChallenge(form.challenge, form.rubric, ctx, (r) => { results[sec.id] = { rubric: { score: r.rubric.score, max: r.rubric.max }, recorded: r.recorded }; check(); }, { key: `assessment/${exam.id}/${form.id}/speaking` }));
    }
    slot.append(box);
  }
  check();
  finishBtn.addEventListener('click', () => {
    const sc = scoreExam(exam, results);
    const at = new Date().toISOString();
    const mean = assessmentMean({ bySkill: sc.bySkill });
    ctx.store.update((s) => {
      const p = s.assessments[examKey(exam.id)];
      recordAssessment(s, examKey(exam.id), { at, basedOn: attemptId, level: exam.level, bySkill: sc.bySkill, reached: sc.reached, scoring: SCORING_LOCKED, ...(sc.incomplete.length ? { incomplete: true } : {}), selfMean: sc.selfMean, forms: forms.map((f) => f.form.id).join(''),
        history: withHistory(p, { id: attemptId, at, reached: sc.reached, mean: sc.incomplete.length ? null : mean, ...(sc.incomplete.length ? { incomplete: true } : {}) }) });
    });
    clear(slot);
    const next = forms[0].section.forms[(forms[0].formIndex + 1) % forms[0].section.forms.length].id;
    slot.append(examResult(ctx, exam, sc, mean, { missed: [...missed].sort(), next }));
    announce(t('ac.saved'));
    onDone();
  });
  slot.append(status, finishBtn);
}

/* the unseen video of a form: questions are always visible, so a learner
   who must open the official page can come back to them */
function examVideo(ctx, video, pre, onDone) {
  const box = h('div', { 'data-testid': 'ac-exam-video' }, h('h6', null, t('ac.videoTitle')), h('p', { class: 'efl-small' }, t('ac.videoHow')));
  const slot = h('div');
  const player = wholeVideoPlayer({ ...video, title: video.media.videoTitle }, ctx, { exam: true });
  const cant = h('button', { type: 'button', class: 'efl-linkbtn efl-small', 'data-testid': 'ac-video-unavailable' }, t('ac.videoUnavailable'));
  cant.addEventListener('click', () => {
    clear(slot);
    cant.remove();
    slot.append(h('p', { class: 'efl-warn', role: 'status' }, t('ac.videoSkipped')));
    onDone({ score: 0, max: 0, skipped: video.items.length });
  });
  slot.append(exerciseSet(video.items.map((x) => ({ ...x, id: `${pre}v-${x.id}` })), ctx, (r) => { cant.remove(); onDone(r); }, { repeatable: false, locked: true }));
  add(box, player, cant, slot);
  return box;
}

const passage = (p) => h('blockquote', { class: 'efl-ac-text', lang: 'en' }, p.text.split('\n\n').map((x) => h('p', null, x)));

/* Practice with the form already taken: retries, explanations at once,
   nothing recorded. The other form stays unseen for the next attempt. */
async function practiseExam(ctx, meta, slot, onDone) {
  const exam = await loadJSON(`assessment/exams/${meta.id}.json`);
  const last = ctx.store.state.assessments[examKey(exam.id)];
  const formId = String((last && last.forms) || 'A')[0];
  const lang = ctx.lang();
  const none = () => {};
  clear(slot);
  add(slot, h('p', { class: 'efl-notice', role: 'note', 'data-testid': 'ac-practice-note' }, t('ac.practiceNote', { form: formId })));
  for (const sec of exam.sections) {
    const form = sec.forms.find((f) => f.id === formId) || sec.forms[0];
    const pre = `acp-${exam.id}-${form.id}-`;
    const box = h('section', { class: 'efl-ac-section', 'data-testid': `ac-prac-${sec.id}` }, h('h5', null, pick(sec.title, lang)));
    const set = (items, px = pre) => exerciseSet(items.map((x) => ({ ...x, id: px + x.id })), ctx, none);
    if (form.passages) { form.passages.forEach((p) => box.append(passage(p), set(p.items))); }
    if (form.items) { add(box, sec.skill === 'listening' ? syntheticNotice() : null, set(form.items)); }
    if (form.video) { box.append(wholeVideoPlayer({ ...form.video, title: form.video.media.videoTitle }, ctx), set(form.video.items, `${pre}v-`)); }
    if (sec.skill === 'writing') { box.append(writingTask(form, ctx, none)); }
    if (sec.skill === 'speaking') { box.append(speakingChallenge(form.challenge, form.rubric, ctx, none, { key: `assessment/${exam.id}/${form.id}/practice` })); }
    slot.append(box);
  }
  slot.append(h('button', { type: 'button', class: 'efl-btn', 'data-testid': 'ac-practice-close', onclick: () => { clear(slot); onDone(); } }, t('ac.practiceClose')));
}

/* the lessons that teach the questions answered wrong */
function missedLessons(ctx, ids) {
  const ls = ids.map((id) => ctx.data.curriculum.lessons.find((l) => l.id === id)).filter((l) => l && l.status === 'available');
  if (!ls.length) { return null; }
  return h('div', { 'data-testid': 'ac-missed' }, h('p', null, h('strong', null, t('ac.missed'))),
    h('ul', { class: 'efl-plain' }, ls.map((l) => h('li', null, h('button', { type: 'button', class: 'efl-linkbtn', onclick: () => ctx.go('lesson', { id: l.id }) }, `${l.level} · ${l.title}`)))));
}

function examResult(ctx, exam, sc, mean, { missed = [], next = 'B' } = {}) {
  const { strengths, gaps } = strengthsAndGaps(sc.bySkill);
  return h('div', { class: 'efl-callout', 'data-testid': 'ac-exam-result' },
    h('p', { class: 'efl-big', 'data-testid': 'ac-exam-decision' }, sc.incomplete.length ? t('ac.incomplete') : (sc.reached ? t('ac.reached', { level: exam.level }) : t('ac.notYet', { level: exam.level }))),
    sc.incomplete.length ? h('p', { class: 'efl-warn', 'data-testid': 'ac-exam-incomplete' }, t('ac.incompleteWhy', { list: sc.incomplete.map(skillName).join(', ') })) : null,
    h('p', { class: 'efl-small' }, t('ac.rule', { auto: pct(sc.rule.autoMin), self: ctx.lang() === 'es' ? String(sc.rule.selfMin).replace('.', ',') : sc.rule.selfMin })),
    sc.autoBelow.length ? h('p', { class: 'efl-small efl-warn' }, t('ac.below', { list: sc.autoBelow.map(skillName).join(', ') })) : null,
    h('table', { class: 'efl-table' },
      h('caption', null, t('ac.resultCaption')),
      h('thead', null, h('tr', null, ['ac.colSkill', 'ac.colLatest', 'ac.colSource'].map((k) => h('th', { scope: 'col' }, t(k))))),
      h('tbody', null, Object.entries(sc.bySkill).flatMap(([skill, es]) => es.map((x) => h('tr', null,
        h('td', null, skillName(skill), x.part ? ` (${t(`ac.part.${x.part}`)})` : ''), h('td', null, x.ratio == null ? '—' : `${pct(x.ratio)} (${x.score}/${x.max})`), h('td', null, t(`src.${x.source}`))))))),
    h('p', { class: 'efl-small' }, t('ac.strengths'), ': ', strengths.map(skillName).join(', ') || '—', ' · ', t('ac.gaps'), ': ', gaps.map(skillName).join(', ') || '—'),
    missedLessons(ctx, missed),
    recList(ctx, gaps, exam.level),
    h('p', { class: 'efl-small', 'data-testid': 'ac-next-form' }, t('ac.nextForm', { form: next })),
    h('p', { class: 'efl-small efl-warn' }, t('ac.examLimits')),
    explanation(ctx, {
      evaluated: Object.entries(sc.bySkill).map(([k, es]) => `${skillName(k)} (${[...new Set(es.map((x) => t(`src.${x.source}`)))].join(' + ')})`),
      notEvaluated: ['interaction', 'pronunciation', 'extended'],
      estimate: sc.reached ? t('ac.reached', { level: exam.level }) : t('ac.notYet', { level: exam.level }),
      limits: [t('ac.limitExamSelf'), t('ac.limitExamSize'), t('ac.limitNoPsycho')],
      gaps, level: exam.level
    }));
}

/* ---- external tests ---------------------------------------------------------- */
function externalCard(ctx, cat, onSaved) {
  const lang = ctx.lang();
  const sec = h('section', { class: 'efl-card efl-card--wide', 'aria-labelledby': 'ac-ext', 'data-testid': 'ac-external' },
    h('h4', { id: 'ac-ext' }, t('ac.extTitle')),
    h('p', { class: 'efl-small' }, t('ac.extHow', { d: cat.verifiedAt })));
  const sel = h('select', { id: 'ac-ext-level', class: 'efl-select', 'data-testid': 'ac-ext-level' },
    h('option', { value: '' }, t('ac.allLevels')), CEFR.map((l) => h('option', { value: l }, l)));
  const list = h('ul', { class: 'efl-plain efl-ac-ext' });
  const draw = () => {
    clear(list);
    for (const x of cat.tests.filter((y) => !sel.value || y.levels.includes(sel.value))) {
      const form = h('div');
      const a = ctx.store.state.assessments[extKey(x.id)];
      list.append(h('li', { class: 'efl-card', 'data-testid': `ac-ext-${x.id}` },
        h('p', null, h('strong', null, `${x.institution} · `, h('span', { lang: 'en' }, x.name))),
        h('dl', { class: 'efl-dl efl-small' },
          h('dt', null, t('ac.extLevels')), h('dd', null, `${x.levels.join(', ')} — ${pick(x.levelsNote, lang)}`),
          h('dt', null, t('ac.extSkills')), h('dd', null, x.skills.map(skillName).join(', ')),
          h('dt', null, t('ac.extDuration')), h('dd', null, pick(x.duration, lang)),
          h('dt', null, t('ac.extMode')), h('dd', null, pick(x.mode, lang)),
          h('dt', null, t('ac.extFree')), h('dd', { 'data-testid': `ac-ext-free-${x.id}` }, x.free ? t('ac.yes') : t('ac.no')),
          h('dt', null, t('ac.extRegistration')), h('dd', { 'data-testid': `ac-ext-reg-${x.id}` }, t(`ac.reg.${x.registration}`)),
          h('dt', null, t('ac.extCertificate')), h('dd', { 'data-testid': `ac-ext-cert-${x.id}` }, t(`ac.cert.${x.certificate}`)),
          h('dt', null, t('ac.extRestrictions')), h('dd', null, pick(x.restrictions, lang)),
          h('dt', null, t('ac.extResult')), h('dd', { 'data-testid': `ac-ext-result-${x.id}` }, t(`ac.result.${x.result}`), ' — ', pick(x.resultNote, lang)),
          h('dt', null, t('ac.extAccess')), h('dd', null, pick(x.access, lang))),
        h('div', { class: 'efl-row efl-row--wrap' },
          h('a', { class: 'efl-btn', href: x.url, target: '_blank', rel: 'noopener noreferrer', 'data-testid': `ac-ext-open-${x.id}` }, t('ac.extOpen'), h('span', { class: 'efl-sr' }, ` (${t('ac.newTab')})`), ' ↗'),
          h('button', { type: 'button', class: 'efl-btn efl-btn--ghost', 'data-testid': `ac-ext-report-${x.id}`, onclick: () => { clear(form); form.append(reportForm(ctx, x, () => { onSaved(); draw(); })); } }, t('ac.extReport'))),
        a ? h('p', { class: 'efl-small', 'data-testid': `ac-ext-declared-${x.id}` }, t('ac.extDeclared', { d: day(a.at), r: [a.declared.level, a.declared.score].filter(Boolean).join(' · ') })) : null,
        form));
    }
  };
  sel.addEventListener('change', draw);
  draw();
  add(sec, h('p', { class: 'efl-field-inline' }, h('label', { for: 'ac-ext-level' }, t('ac.filterLevel')), sel), list,
    h('p', { class: 'efl-small efl-muted' }, t('ac.extNoCopy')));
  return sec;
}

function reportForm(ctx, x, onSaved) {
  const id = `ac-rep-${x.id}`;
  const lvl = h('select', { id: `${id}-level`, class: 'efl-select', 'data-testid': 'ac-rep-level' }, h('option', { value: '' }, '—'), [...CEFR, 'C2'].map((l) => h('option', { value: l }, l)));
  const score = h('input', { id: `${id}-score`, type: 'text', class: 'efl-input', maxlength: '40', 'data-testid': 'ac-rep-score' });
  const date = h('input', { id: `${id}-date`, type: 'date', class: 'efl-input', value: new Date().toISOString().slice(0, 10), 'data-testid': 'ac-rep-date' });
  const msg = h('p', { class: 'efl-small', 'aria-live': 'polite' });
  const save = h('button', { type: 'button', class: 'efl-btn efl-btn--primary', 'data-testid': 'ac-rep-save' }, t('ac.save'));
  save.addEventListener('click', () => {
    if (!lvl.value && !score.value.trim()) { msg.textContent = t('ac.repEmpty'); return; }
    const at = `${date.value || new Date().toISOString().slice(0, 10)}T12:00:00.000Z`;
    const rid = newId();
    ctx.store.update((s) => {
      const p = s.assessments[extKey(x.id)];
      recordAssessment(s, extKey(x.id), { at, basedOn: rid, bySkill: {}, declared: { level: lvl.value || null, score: score.value.trim() || null, verified: false },
        history: withHistory(p, { id: rid, at, level: lvl.value || null, score: score.value.trim() || null }) });
    });
    announce(t('ac.saved'));
    onSaved();
  });
  return h('fieldset', { class: 'efl-ac-report', 'data-testid': 'ac-rep-form' }, h('legend', null, t('ac.extReport')),
    h('p', { class: 'efl-small efl-muted' }, t('ac.repNote')),
    h('p', null, h('label', { for: `${id}-level` }, t('ac.repLevel')), ' ', lvl),
    h('p', null, h('label', { for: `${id}-score` }, t('ac.repScore')), ' ', score),
    h('p', null, h('label', { for: `${id}-date` }, t('ac.repDate')), ' ', date), save, msg);
}

/* ---- «what this result means» ----------------------------------------------- */
function explanation(ctx, { evaluated, notEvaluated, estimate, limits, gaps, level }, { open = true, testid = 'ac-explain' } = {}) {
  const lv = CEFR.includes(level) ? level : 'A1';
  return h('details', { class: 'efl-ac-explain', 'data-testid': testid, open: open ? true : null },
    h('summary', null, t('ac.explainTitle')),
    h('dl', { class: 'efl-dl efl-small' },
      h('dt', null, t('ac.explainEvaluated')), h('dd', { 'data-testid': `${testid}-evaluated` }, evaluated.join(', ')),
      h('dt', null, t('ac.explainNotEvaluated')), h('dd', { 'data-testid': `${testid}-not` }, notEvaluated.map((k) => t(`ac.notEval.${k}`)).join(', ')),
      h('dt', null, t('ac.explainEstimate')), h('dd', null, estimate),
      h('dt', null, t('ac.explainLimits')), h('dd', null, h('ul', { class: 'efl-plain' }, limits.map((x) => h('li', null, x)))),
      h('dt', null, t('ac.explainLessons')), h('dd', { 'data-testid': `${testid}-lessons` }, gaps.length ? (recList(ctx, gaps, lv) || nextSteps(ctx, lv)) : nextSteps(ctx, lv))));
}

/* the next lesson not completed at that level and Cinema scenes of that level */
function nextSteps(ctx, level) {
  const done = new Set(Object.entries(ctx.store.state.lessons).filter(([, l]) => l.status === 'completed').map(([id]) => id));
  const lesson = ctx.data.curriculum.lessons.find((l) => l.level === level && l.status === 'available' && !done.has(l.id));
  const scenes = ctx.data.cinemaIndex.scenes.filter((x) => x.level === level && x.status === 'available').slice(0, 2);
  if (!lesson && !scenes.length) { return t('ac.noLessonsYet', { level }); }
  return h('ul', { class: 'efl-plain' },
    lesson ? h('li', null, h('button', { type: 'button', class: 'efl-linkbtn', onclick: () => ctx.go('lesson', { id: lesson.id }) }, `${t('ac.lesson')}: ${lesson.title}`)) : null,
    scenes.map((x) => h('li', null, h('button', { type: 'button', class: 'efl-linkbtn', onclick: () => ctx.go('cinema', { id: x.id }) }, `Cinema English: ${x.title}`))));
}

function diagExplanation(ctx, diag, opts = {}) {
  const { gaps } = strengthsAndGaps(diag.bySkill || {});
  return explanation(ctx, {
    evaluated: Object.keys(diag.bySkill || {}).map((k) => `${skillName(k)} (${t('src.auto')})`),
    notEvaluated: ['speaking', 'writing', 'interaction', 'pronunciation'],
    estimate: `${t('ac.estimate', { level: t(`ac.label.${diag.label}`) })} · ${diag.confidence ? t(`ac.conf.${diag.confidence}`) : ''}`,
    limits: [t('ac.limitDiagItems'), t('ac.limitDiagGuess'), t('ac.limitNoPsycho')],
    gaps, level: diag.level
  }, opts);
}
