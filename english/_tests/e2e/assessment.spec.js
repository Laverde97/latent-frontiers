/* English Assessment Center (?view=assess): adaptive diagnostic, A1 exam,
   results panel, external catalogue. Simulated TTS and microphone. */
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { FAKE_TTS, trackErrors, openLab, readData, solveExercises, rateRubric, recordFor, setSiteLang, DRAFTS } from './helpers.js';

test.skip(!DRAFTS, 'the exams are drafts: run with EFL_PREVIEW_DRAFTS=1');
const BANK = readData('assessment/diagnostic-bank.json');
const A1 = readData('assessment/exams/a1.json');
const EXT = readData('assessment/external.json');
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const CEFR = ['A1', 'A2', 'B1', 'B2', 'C1'];

async function axe(page) {
  const r = await new AxeBuilder({ page }).include('#efl-app').withTags(AXE_TAGS).analyze();
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' ')}`)).toEqual([]);
}
const state = (page) => page.evaluate(() => JSON.parse(JSON.stringify(window.__efl.store.state)));

/* answer a block: right up to `level`, wrong above it (two wrong options) */
async function answerBlock(page, scope, set, trueLevel) {
  const box = scope.locator('[data-testid^="ac-block-"]').last();
  const level = await box.getAttribute('data-level');
  const items = BANK.items.filter((i) => i.level === level && i.set === set);
  const right = trueLevel && CEFR.indexOf(level) <= CEFR.indexOf(trueLevel);
  if (right) {
    await solveExercises(page, box, items, 'acd-', { locked: true });
  } else {
    for (const it of items) {
      const f = box.locator(`fieldset[data-ex="acd-${it.id}"]`);
      await f.locator('button.efl-opt', { hasText: it.options[(it.answer + 1) % it.options.length] }).first().click();
      await f.locator('[data-testid="ex-confirm"]').click();
      await expect(f.locator('button.efl-opt:not([disabled])')).toHaveCount(0);
    }
  }
  await box.locator('[data-testid="ac-diag-next"]').click();
  return level;
}

async function runDiag(page, trueLevel, set = 'a') {
  const sec = page.locator('[data-testid="ac-diagnostic"]');
  await sec.locator('[data-testid="ac-diag-start"]').click();
  const path = [];
  for (let i = 0; i < 4; i++) {
    if (await sec.locator('[data-testid="ac-diag-result"]').count()) { break; }
    path.push(await answerBlock(page, sec, set, trueLevel));
  }
  await expect(sec.locator('[data-testid="ac-diag-result"]')).toBeVisible();
  return path;
}

test('Assessment Center: indicative notice, panel, diagnostic, exams, external catalogue with official links; ES and EN; axe', async ({ page }) => {
  const errors = trackErrors(page);
  await page.addInitScript(FAKE_TTS);
  await openLab(page, '?view=assess');
  const c = page.locator('[data-testid="assessment-center"]');
  await expect(c).toContainText('English Assessment Center');
  await expect(c.locator('[data-testid="ac-indicative"]')).toContainText(/orientativos|indicative/);
  await expect(c.locator('[data-testid="ac-estimate"]')).toContainText(/Todavía no|No estimate/);
  await expect(c.locator('[data-testid="ac-exam-a1"] button')).toHaveCount(1);
  for (const lv of ['a2', 'b1', 'b2', 'c1']) { await expect(c.locator(`[data-testid="ac-exam-start-${lv}"]`)).toHaveCount(1); }
  await expect(c.locator('[data-testid^="ac-ext-open-"]')).toHaveCount(EXT.tests.length);
  for (const x of EXT.tests) {
    const a = c.locator(`[data-testid="ac-ext-open-${x.id}"]`);
    await expect(a).toHaveAttribute('href', x.url);
    await expect(a).toHaveAttribute('target', '_blank');
    await expect(a).toHaveAttribute('rel', /noopener/);
  }
  await expect(c.locator('[data-testid="ac-ext-result-bc-englishscore"]')).toContainText(/certificado de pago|paid certificate/);
  await expect(c.locator('[data-testid="ac-ext-cert-bc-englishscore"]')).toContainText(/Certificado de pago|Paid certificate/);
  await expect(c.locator('[data-testid="ac-ext-reg-bc-learnenglish-level-test"]')).toContainText(/cuenta gratuita|Free account/);
  await expect(c.locator('[data-testid="ac-ext-reg-cambridge-general"]')).toContainText(/No requiere registro|No registration/);
  for (const x of EXT.tests) { await expect(c.locator(`[data-testid="ac-ext-free-${x.id}"]`)).toHaveText(/Sí|Yes/); }
  await c.locator('[data-testid="ac-ext-level"]').selectOption('C1');
  await expect(c.locator('[data-testid^="ac-ext-open-"]')).toHaveCount(EXT.tests.filter((x) => x.levels.includes('C1')).length);
  /* the existing placement diagnostic and weekly assessments are still there */
  await expect(page.locator('[data-testid="diag-start"]')).toBeVisible();
  await axe(page);
  await page.screenshot({ path: '_tests/results/assessment-center-es.png', fullPage: true });
  expect(errors).toEqual([]);
});

test('Assessment Center in English: no missing texts; axe', async ({ page }) => {
  const errors = trackErrors(page);
  await setSiteLang(page, 'en');
  await page.addInitScript(FAKE_TTS);
  await openLab(page, '?view=assess');
  await expect(page.locator('[data-testid="assessment-center"]')).toContainText('Free tests from recognised institutions');
  expect(await page.evaluate(() => [...(window.__efl.missingKeys || [])])).toEqual([]);
  await axe(page);
  expect(errors).toEqual([]);
});

test('adaptive diagnostic: a strong learner goes B1 → B2 → C1 («C1 or above»); a learner at A2 stops at A2; the retake uses other questions; lessons untouched', async ({ page }) => {
  test.setTimeout(240000);
  const errors = trackErrors(page);
  await page.addInitScript(FAKE_TTS);
  await openLab(page, '?view=assess');
  const before = await state(page);
  expect(await runDiag(page, 'C1')).toEqual(['B1', 'B2', 'C1']);
  await expect(page.locator('[data-testid="ac-diag-result"]')).toContainText(/C1 o superior|C1 or above/);
  /* what was and was not assessed, limits, what to practise */
  const ex = page.locator('[data-testid="ac-diag-result"] [data-testid="ac-explain"]');
  await expect(ex.locator('[data-testid="ac-explain-evaluated"]')).not.toContainText('Speaking');
  await expect(ex.locator('[data-testid="ac-explain-not"]')).toContainText(/expresión oral|speaking/);
  await expect(ex).toContainText(/no demuestra el dominio global|does not prove overall mastery/);
  await expect(ex).toContainText(/1 de cada 9|1 time in 9/);
  await expect(page.locator('[data-testid="ac-explain-panel"]')).toHaveCount(1);
  await expect(page.locator('[data-testid="ac-estimate"]')).toContainText(/C1 o superior|C1 or above/);
  await page.screenshot({ path: '_tests/results/assessment-diagnostic-result.png' });

  /* second attempt: set b, a learner at A2 */
  expect(await runDiag(page, 'A2', 'b')).toEqual(['B1', 'A2']);
  await expect(page.locator('[data-testid="ac-estimate"]')).toContainText(/A2/);
  const st = await state(page);
  const d = st.assessments['center:diag'];
  expect(d.attempts).toBe(2);
  expect(d.history.map((x) => x.label)).toEqual(['C1+', 'A2']);
  expect(d.first.at < d.at).toBe(true);
  await expect(page.locator('[data-testid="ac-history"] li')).toHaveCount(2);
  /* the platform progress is not changed by assessments */
  expect(st.lessons).toEqual(before.lessons);
  expect(st.evidence).toEqual(before.evidence);
  expect(st.version).toBe(3);
  expect(errors).toEqual([]);
});

async function takeExam(page, formId, { rubric = 3 } = {}) {
  const ex = page.locator('[data-testid="ac-exams"]');
  await ex.locator('[data-testid="ac-exam-start-a1"]').click();
  await expect(ex.locator('[data-testid="ac-exam-draft"]')).toBeVisible();
  for (const sec of A1.sections) {
    const box = ex.locator(`[data-testid="ac-sec-${sec.id}"]`);
    await expect(box).toHaveAttribute('data-form', formId);
    const form = sec.forms.find((f) => f.id === formId);
    const pre = `ace-a1-${formId}-`;
    if (sec.skill === 'reading') { await solveExercises(page, box, form.passages.flatMap((p) => p.items), pre, { locked: true }); }
    else if (['listening', 'grammar', 'vocabulary'].includes(sec.skill)) { await solveExercises(page, box, form.items, pre, { locked: true }); if (form.video) { await solveExercises(page, box.locator('[data-testid="ac-exam-video"]'), form.video.items, `${pre}v-`, { locked: true }); } }
    else if (sec.skill === 'writing') {
      await box.locator('[data-testid="writing-input"]').fill(form.model);
      await box.locator('[data-testid="writing-check"]').click();
      await rateRubric(box, rubric);
    } else if (sec.skill === 'speaking') {
      await expect(box.locator('[data-testid="ac-privacy"]')).toContainText(/se envía audio a terceros|no audio is sent to third parties/);
      await recordFor(page, box);
      await rateRubric(box, rubric);
    }
  }
  await expect(ex.locator('[data-testid="ac-exam-status"]')).toContainText('6');
  await ex.locator('[data-testid="ac-exam-finish"]').click();
  await expect(ex.locator('[data-testid="ac-exam-result"]')).toBeVisible();
}

test('A1 exam: six parts, automatic and self-rated scores apart, transparent decision, panel and history; the retake uses form B; lessons untouched', async ({ page }) => {
  test.setTimeout(300000);
  const errors = trackErrors(page);
  await page.addInitScript(FAKE_TTS);
  await openLab(page, '?view=assess');
  const before = await state(page);
  await takeExam(page, 'A');
  const res = page.locator('[data-testid="ac-exam-result"]');
  await expect(res.locator('[data-testid="ac-exam-decision"]')).toContainText(/A1 alcanzado \(orientativo\)|A1 reached \(indicative\)/);
  await expect(res).toContainText(/autoevaluada|self-assessed|self/i);
  await expect(res).toContainText(/no es una certificación|not a certificate/);
  await expect(res.locator('[data-testid="ac-explain-evaluated"]')).toContainText(/Writing \(automática \+ autoevaluada\)|Writing \(automatic \+ self/);
  await expect(res.locator('[data-testid="ac-explain-not"]')).toContainText(/interacción|interaction/);
  await expect(res.locator('[data-testid="ac-explain-lessons"]')).toContainText(/Lección|Lesson|Cinema English/);
  await res.screenshot({ path: '_tests/results/assessment-a1-result.png' });
  await expect(page.locator('[data-testid="ac-skills"] tbody tr')).toHaveCount(7);   /* 6 skills, writing in two parts */
  let st = await state(page);
  const a = st.assessments['center:exam:a1@locked'];
  expect(a.reached).toBe(true);
  expect(a.forms).toBe('AAAAAA');
  expect(a.bySkill.writing.map((x) => x.source)).toEqual(['auto', 'self']);
  expect(st.lessons).toEqual(before.lessons);
  expect(st.evidence).toEqual(before.evidence);

  /* retake with low self-ratings: other questions, «not reached», gaps and recommendations */
  await takeExam(page, 'B', { rubric: 1 });
  await expect(page.locator('[data-testid="ac-exam-decision"]')).toContainText(/todavía no alcanzado|not reached yet/);
  st = await state(page);
  expect(st.assessments['center:exam:a1@locked'].forms).toBe('BBBBBB');
  expect(st.assessments['center:exam:a1@locked'].attempts).toBe(2);
  expect(st.assessments['center:exam:a1@locked'].best.at).toBe(a.at);
  await expect(page.locator('[data-testid="ac-gaps"]')).toContainText(/Writing|Speaking/);
  await expect(page.locator('[data-testid="ac-recs"]').first()).toContainText(/Cinema English|Lección|Lesson/);
  await expect(page.locator('[data-testid="ac-history"] li')).toHaveCount(2);
  await axe(page);
  expect(errors).toEqual([]);
});

test('external tests: the official site opens in a new tab; a self-reported result is saved as «not verified» and appears in the history', async ({ page }) => {
  const errors = trackErrors(page);
  await page.addInitScript(FAKE_TTS);
  await openLab(page, '?view=assess');
  const card = page.locator('[data-testid="ac-ext-efset-50"]');
  await card.locator('[data-testid="ac-ext-report-efset-50"]').click();
  await card.locator('[data-testid="ac-rep-save"]').click();
  await expect(card.locator('[data-testid="ac-rep-form"]')).toContainText(/al menos el nivel|at least the level/);
  await card.locator('[data-testid="ac-rep-level"]').selectOption('B1');
  await card.locator('[data-testid="ac-rep-score"]').fill('52/100');
  await card.locator('[data-testid="ac-rep-date"]').fill('2026-11-20');
  await card.locator('[data-testid="ac-rep-save"]').click();
  await expect(page.locator('[data-testid="ac-ext-declared-efset-50"]')).toContainText(/B1 · 52\/100/);
  await expect(page.locator('[data-testid="ac-ext-declared-efset-50"]')).toContainText(/no verificado|not verified/);
  await expect(page.locator('[data-testid="ac-history"]')).toContainText(/declarado por ti, no verificado|self-reported, not verified/);
  const st = await state(page);
  expect(st.assessments['center:ext:efset-50'].declared).toEqual({ level: 'B1', score: '52/100', verified: false });
  expect(errors).toEqual([]);
});

test('A1 grammar, exam mode: «she live» is locked without a hint; the third-person -s explanation appears when the part ends', async ({ page }) => {
  await page.addInitScript(FAKE_TTS);
  await openLab(page, '?view=assess');
  const ex = page.locator('[data-testid="ac-exams"]');
  await ex.locator('[data-testid="ac-exam-start-a1"]').click();
  const box = ex.locator('[data-testid="ac-sec-grammar"] fieldset[data-ex="ace-a1-A-ga3"]');
  await box.locator('input.efl-input').fill('live');
  await box.locator('button.efl-check').click();
  await expect(box.locator('input.efl-input')).toBeDisabled();
  await expect(box.locator('[data-testid="ex-near-miss"]')).toHaveCount(0);
  await expect(box).not.toHaveClass(/is-wrong/);
  const items = A1.sections.find((x) => x.id === 'grammar').forms[0].items;
  await solveExercises(page, ex.locator('[data-testid="ac-sec-grammar"]'), items.filter((x) => x.id !== 'ga3'), 'ace-a1-A-', { locked: true });
  await expect(box).toHaveClass(/is-wrong/);
  await expect(box.locator('[data-testid="ex-near-miss"]')).toContainText(/she lives/);
});
