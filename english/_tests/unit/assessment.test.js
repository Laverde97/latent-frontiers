/* English Assessment Center: adaptive diagnostic, own exams, external
   catalogue, history merge. Pure logic; no DOM. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CEFR, diagnosticBlock, diagnosticStep, diagnosticBySkill, pickForms, scoreExam, strengthsAndGaps,
  recommendations, withHistory, validateDiagnosticBank, validateExam, validateExternalCatalog, examVideoErrors
} from '../../app/core/assessment.js';
import { createInitialState, recordAssessment } from '../../app/core/store.js';
import { mergeStates } from '../../app/core/sync.js';
import { runWritingChecks } from '../../app/core/scoring.js';

const dataDir = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'data');
/* unreviewed scenes and exams live in _drafts/data and are never published */
const read = (p) => JSON.parse(readFileSync([join(dataDir, '..', '_drafts', 'data', p), join(dataDir, p)].find((f) => existsSync(f) && !p.endsWith('index.json')) || join(dataDir, p), 'utf8'));
const BANK = read('assessment/diagnostic-bank.json');
const A1 = read('assessment/exams/a1.json');
const EXT = read('assessment/external.json');

/* simulate a learner whose true level is `level`: passes every block up to it */
function run(level, { perfect = 4, fail = 1 } = {}) {
  const blocks = [];
  for (let i = 0; i < 10; i++) {
    const st = diagnosticStep(blocks, { passMin: BANK.passMin, start: BANK.start });
    if (st.done) { return st; }
    const ok = level !== null && CEFR.indexOf(st.next) <= CEFR.indexOf(level);
    blocks.push({ level: st.next, correct: ok ? perfect : fail, total: 4 });
  }
  throw new Error('did not stop');
}

test('adaptive diagnostic: starts at B1, moves one level per block and stops at the boundary', () => {
  assert.equal(diagnosticStep([], { start: 'B1' }).next, 'B1');
  assert.equal(run('C1').label, 'C1+');
  assert.deepEqual(run('C1').path.map((p) => p.level), ['B1', 'B2', 'C1']);
  assert.equal(run('B2').label, 'B2');
  assert.equal(run('B1').label, 'B1');
  assert.deepEqual(run('B1').path.map((p) => p.level), ['B1', 'B2']);
  assert.equal(run('A2').label, 'A2');
  assert.deepEqual(run('A2').path.map((p) => p.level), ['B1', 'A2']);
  assert.equal(run('A1').label, 'A1');
  assert.equal(run(null).label, 'pre-A1');
  assert.deepEqual(run(null).path.map((p) => p.level), ['B1', 'A2', 'A1']);
  for (const lv of [null, ...CEFR]) { assert.ok(run(lv).path.length <= 3, 'at most three blocks'); }
});

test('adaptive diagnostic: 3 of 4 on the first try passes a block; confidence is never «high»', () => {
  const pass3 = diagnosticStep([{ level: 'B1', correct: 3, total: 4 }]);
  assert.equal(pass3.next, 'B2');
  const fail2 = diagnosticStep([{ level: 'B1', correct: 2, total: 4 }]);
  assert.equal(fail2.next, 'A2');
  assert.equal(run('B1').confidence, 'medium');
  assert.equal(run('B1', { perfect: 3, fail: 2 }).confidence, 'low');
  for (const lv of [null, ...CEFR]) { assert.ok(['low', 'medium'].includes(run(lv).confidence)); }
});

test('diagnostic bank: valid, one item per skill in every level and set; repeats use the other set (no repeated items)', () => {
  assert.deepEqual(validateDiagnosticBank(BANK), []);
  for (const lv of CEFR) {
    const a = diagnosticBlock(BANK, lv, 0).map((i) => i.id);
    const b = diagnosticBlock(BANK, lv, 1).map((i) => i.id);
    assert.equal(a.length, 4);
    assert.equal(b.length, 4);
    assert.equal(a.filter((x) => b.includes(x)).length, 0, `${lv}: second attempt has different items`);
  }
  /* listening from B1 prefers British English; A1–A2 American English */
  for (const it of BANK.items.filter((i) => i.skill === 'listening')) {
    assert.equal(it.accent, ['A1', 'A2'].includes(it.level) ? 'en-US' : 'en-GB', it.id);
  }
  const bad = { ...BANK, items: BANK.items.filter((i) => i.id !== 'b1a-l') };
  assert.ok(validateDiagnosticBank(bad).some((e) => /one item per skill/.test(e)));
});

test('diagnostic by skill: shares per skill, source auto', () => {
  const by = diagnosticBySkill([{ skill: 'grammar', score: 1 }, { skill: 'grammar', score: 0 }, { skill: 'listening', score: 0.5 }]);
  assert.deepEqual(by.grammar, [{ ratio: 0.5, source: 'auto', n: 2 }]);
  assert.equal(by.listening[0].ratio, 0.5);
});

test('A1 exam: valid; six skills; two equivalent forms per section rotated by attempt', () => {
  assert.deepEqual(validateExam(A1), []);
  assert.deepEqual(A1.sections.map((s) => s.skill).sort(), ['grammar', 'listening', 'reading', 'speaking', 'vocabulary', 'writing']);
  assert.deepEqual(pickForms(A1, 0).map((f) => f.form.id), ['A', 'A', 'A', 'A', 'A', 'A']);
  assert.deepEqual(pickForms(A1, 1).map((f) => f.form.id), ['B', 'B', 'B', 'B', 'B', 'B']);
  assert.deepEqual(pickForms(A1, 2).map((f) => f.form.id), ['A', 'A', 'A', 'A', 'A', 'A']);
  for (const f of A1.sections.find((s) => s.skill === 'writing').forms) {
    assert.ok(runWritingChecks(f.model, f.checks).every((c) => c.pass), `writing model ${f.id} passes its own checks`);
  }
  assert.ok(A1.sections.find((s) => s.skill === 'listening').forms.every((f) => f.items.every((i) => i.accent === 'en-US')), 'A1 listening: American English');
  const broken = JSON.parse(JSON.stringify(A1));
  broken.sections[0].forms.pop();
  assert.ok(validateExam(broken).some((e) => /equivalent forms/.test(e)));
});

const RES = (o = {}) => ({
  reading: { score: 6, max: 6 }, listening: { score: 5, max: 6 }, grammar: { score: 4, max: 6 }, vocabulary: { score: 6, max: 6 },
  writing: { checkScore: 5, checkMax: 5, rubric: { score: 12, max: 16 } }, speaking: { rubric: { score: 12, max: 16 }, recorded: true }, ...o
});

test('scoreExam: sources never merged; the transparent rule decides «reached (indicative)»', () => {
  const ok = scoreExam(A1, RES());
  assert.equal(ok.reached, true);
  assert.equal(ok.selfMean, 3);
  assert.deepEqual(ok.bySkill.writing.map((x) => [x.part, x.source]), [['checks', 'auto'], ['rubric', 'self']]);
  assert.equal(ok.bySkill.speaking[0].source, 'self');
  assert.equal(ok.bySkill.reading[0].source, 'auto');
  const weakGrammar = scoreExam(A1, RES({ grammar: { score: 3, max: 6 } }));
  assert.equal(weakGrammar.reached, false);
  assert.deepEqual(weakGrammar.autoBelow, ['grammar']);
  const lowSelf = scoreExam(A1, RES({ speaking: { rubric: { score: 6, max: 16 } }, writing: { checkScore: 5, checkMax: 5, rubric: { score: 8, max: 16 } } }));
  assert.equal(lowSelf.reached, false);
  const missing = scoreExam(A1, { reading: { score: 6, max: 6 } });
  assert.equal(missing.reached, false);
  assert.equal(missing.missing.length, 5);
});

test('unavailable audio: not assessed is never an error, never inflates, and the exam stays incomplete', () => {
  /* 3 heard and right, 3 not heard: 100 % of what was heard is not «reached» */
  const some = scoreExam(A1, RES({ listening: { score: 3, max: 3, skipped: 3 } }));
  assert.equal(some.reached, false);
  assert.deepEqual(some.incomplete, ['listening']);
  assert.deepEqual(some.autoBelow, [], 'not reported as a weak skill');
  const none = scoreExam(A1, RES({ listening: { score: 0, max: 0, skipped: 6 } }));
  assert.equal(none.bySkill.listening[0].ratio, null, 'no 0 %');
  assert.deepEqual(none.autoBelow, []);
  /* wrong answers among the heard ones still count */
  assert.deepEqual(scoreExam(A1, RES({ listening: { score: 1, max: 4, skipped: 2 } })).autoBelow, ['listening']);
});

test('diagnostic with an unheard item: every other answer must be right, low confidence, marked incomplete', () => {
  const step = (blocks) => diagnosticStep(blocks, { passMin: BANK.passMin, start: BANK.start });
  assert.equal(step([{ level: 'B1', correct: 3, total: 3, skipped: 1 }]).next, 'B2');
  assert.equal(step([{ level: 'B1', correct: 2, total: 3, skipped: 1 }]).next, 'A2');
  const end = step([{ level: 'B1', correct: 4, total: 4 }, { level: 'B2', correct: 1, total: 3, skipped: 1 }]);
  assert.equal(end.done, true);
  assert.equal(end.confidence, 'low');
  assert.equal(end.incomplete, true);
  assert.equal(diagnosticBySkill([{ skill: 'listening', score: 0, skipped: true }]).listening, undefined);
});

test('exam videos are unseen: never in practice, never in the other form', () => {
  const x = (id, a, b) => ({ id, sections: [{ id: 'listening', forms: [{ id: 'A', video: { media: { url: a } } }, { id: 'B', video: { media: { url: b } } }] }] });
  assert.deepEqual(examVideoErrors([x('a2', 'https://e.org/1', 'https://e.org/2')], new Set(['https://e.org/3'])), []);
  assert.ok(examVideoErrors([x('a2', 'https://e.org/1', 'https://e.org/1')], new Set())[0].includes('also used in'));
  assert.ok(examVideoErrors([x('a2', 'https://e.org/1', 'https://e.org/2')], new Set(['https://e.org/2']))[0].includes('practice'));
});

test('strengths, gaps and recommendations (lessons of the level, Cinema for listening/speaking)', () => {
  const { strengths, gaps } = strengthsAndGaps(scoreExam(A1, RES({ listening: { score: 2, max: 6 }, grammar: { score: 3, max: 6 } })).bySkill);
  assert.ok(strengths.includes('reading') && strengths.includes('vocabulary'));
  assert.deepEqual(gaps.sort(), ['grammar', 'listening']);
  const lessons = [{ id: 'w01-l1', title: 'L1', level: 'A1', status: 'available' }, { id: 'w01-l2', title: 'L2', level: 'A1', status: 'available' }];
  const scenes = [{ id: 'restaurant-a1', title: 'R', level: 'A1', status: 'available' }, { id: 'x-b1', title: 'X', level: 'B1', status: 'available' }];
  const recs = recommendations(['listening', 'grammar'], { level: 'A1', lessons, scenes, completed: new Set(['w01-l1']) });
  assert.ok(recs.some((r) => r.skill === 'listening' && r.kind === 'scene' && r.id === 'restaurant-a1'));
  assert.ok(recs.some((r) => r.skill === 'grammar' && r.kind === 'lesson' && r.id === 'w01-l2'), 'next lesson not completed');
  assert.ok(!recs.some((r) => r.id === 'x-b1'));
  assert.deepEqual(recommendations([], { level: 'A1', lessons, scenes }), []);
});

test('external catalogue: official https domains, verified date, explicit result kind; EnglishScore marked as paid certificate', () => {
  assert.deepEqual(validateExternalCatalog(EXT), []);
  const insts = new Set(EXT.tests.map((x) => x.institution));
  for (const i of ['Cambridge English', 'British Council', 'EF SET']) { assert.ok(insts.has(i), i); }
  assert.equal(EXT.tests.find((x) => x.id === 'bc-englishscore').result, 'paid-certificate');
  for (const lv of CEFR) { assert.ok(EXT.tests.some((x) => x.levels.includes(lv)), `something for ${lv}`); }
  const bad = { ...EXT, tests: [{ ...EXT.tests[0], url: 'https://example.com/fake-test' }] };
  assert.ok(validateExternalCatalog(bad).some((e) => /official domain/.test(e)));
});

test('results live in state.assessments only (lessons and evidence untouched); history survives a merge between devices', () => {
  const a = createInitialState();
  const before = JSON.stringify({ lessons: a.lessons, evidence: a.evidence });
  recordAssessment(a, 'center:exam:a1', { at: '2026-11-24T10:00:00.000Z', basedOn: 'x1', bySkill: scoreExam(A1, RES()).bySkill, history: withHistory(null, { id: 'x1', at: '2026-11-24T10:00:00.000Z' }) });
  assert.equal(JSON.stringify({ lessons: a.lessons, evidence: a.evidence }), before);
  const b = JSON.parse(JSON.stringify(a));
  recordAssessment(a, 'center:exam:a1', { at: '2026-11-25T10:00:00.000Z', basedOn: 'x2', bySkill: {}, history: withHistory(a.assessments['center:exam:a1'], { id: 'x2', at: '2026-11-25T10:00:00.000Z' }) });
  recordAssessment(b, 'center:exam:a1', { at: '2026-11-26T10:00:00.000Z', basedOn: 'x3', bySkill: {}, history: withHistory(b.assessments['center:exam:a1'], { id: 'x3', at: '2026-11-26T10:00:00.000Z' }) });
  const m = mergeStates(a, b);
  assert.deepEqual(m.assessments['center:exam:a1'].history.map((x) => x.id), ['x1', 'x2', 'x3']);
  assert.deepEqual(mergeStates(m, m).assessments['center:exam:a1'].history.map((x) => x.id), ['x1', 'x2', 'x3']);
  assert.equal(withHistory({ history: Array.from({ length: 60 }, (_, i) => ({ id: String(i) })) }, { id: 'new' }).length, 50);
});

test('external catalogue: explicit registration, certificate and verified restrictions for every test', () => {
  const by = Object.fromEntries(EXT.tests.map((x) => [x.id, x]));
  assert.equal(by['cambridge-general'].registration, 'none');
  assert.equal(by['bc-learnenglish-level-test'].registration, 'free-account');
  assert.equal(by['bc-englishscore'].registration, 'app');
  assert.equal(by['bc-englishscore'].certificate, 'paid');
  assert.equal(by['efset-50'].certificate, 'free');
  assert.ok(EXT.tests.every((x) => x.free === true && x.restrictions.es && x.restrictions.en));
  const bad = { ...EXT, tests: [{ ...by['bc-englishscore'], certificate: 'free' }] };
  assert.ok(validateExternalCatalog(bad).some((e) => /disagree about cost/.test(e)));
});

test('pedagogical review corrections: no ambiguous distractors left', () => {
  const opts = (id) => BANK.items.find((i) => i.id === id).options;
  assert.ok(!opts('b2a-g').includes('already started'), 'past simple is also acceptable there');
  assert.ok(!opts('a2a-v').includes('make a'), '«make lunch» is also correct');
  assert.ok(!A1.sections.find((s) => s.id === 'grammar').forms.some((f) => f.items.some((i) => (i.options || []).includes('the a'))));
});

test('«she live»: both A1 forms explain the missing third-person -s without changing the score', () => {
  const g = A1.sections.find((s) => s.id === 'grammar');
  for (const [form, id, wrong, right] of [['A', 'ga3', 'live', 'lives'], ['B', 'gb3', 'play', 'plays']]) {
    const it = g.forms.find((f) => f.id === form).items.find((i) => i.id === id);
    assert.deepEqual(it.accept, [right], 'only the correct form is accepted');
    assert.ok(it.nearMiss.some((nm) => nm.answers.includes(wrong) && nm.feedback.es && nm.feedback.en.includes(right)));
    assert.ok(it.explanation.en.includes('-s') && it.explanation.es);
  }
  /* thresholds stay experimental and unchanged */
  assert.deepEqual(A1.passRule, { autoMin: 0.6, selfMin: 2.5 });
});
