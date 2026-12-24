/* «Repeat activity»: unlimited practice, history, comparative feedback,
   clear step navigation, «Completed» kept, spaced repetition untouched on
   repeats, migration of existing (v2) progress. Guest mode, simulated. */
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { FAKE_TTS, trackErrors, openLab, readData, solveExercises, rateRubric } from './helpers.js';

const L1 = readData('lessons/w01-l1.json');
const VOCAB = L1.steps[0].exercises;
const READING = L1.steps.find((s) => s.type === 'reading').exercises;
const entry = (page, l, a) => page.evaluate(([l, a]) => { const x = window.__efl.store.state.lessons[l]; return x && x.activities[a] ? JSON.parse(JSON.stringify(x.activities[a])) : null; }, [l, a]);

test('vocabulary step at 100% can be repeated: 2 attempts with dates, best kept, «Completed» kept, cards not pushed forward, new order', async ({ page }) => {
  const errors = trackErrors(page);
  await page.addInitScript(FAKE_TTS);
  await openLab(page, '?view=lesson&id=w01-l1');
  const stage = page.locator('.efl-stage');
  await expect(page.locator('[data-testid="step-position"]')).toHaveText(/Paso 1 de 9|Step 1 of 9/);
  await solveExercises(page, stage, VOCAB);
  await expect(stage).toContainText(/Paso guardado en tu progreso|Step saved/);
  await expect(stage.locator('[data-testid="attempt-compare"]')).toHaveAttribute('data-kind', 'first');
  let e = await entry(page, 'w01-l1', 's1');
  expect(e.attempts).toBe(1);
  expect(e.best).toBe(1);

  /* a completed lesson stays completed when a step is repeated */
  await page.evaluate(() => window.__efl.store.update((s) => { s.lessons['w01-l1'].status = 'completed'; s.lessons['w01-l1'].completedAt = '2026-11-20T10:00:00.000Z'; }));
  const srsBefore = await page.evaluate(() => JSON.stringify(window.__efl.store.state.srs));
  const firstOrder = await stage.locator('.efl-ex').evaluateAll((els) => els.map((x) => x.dataset.ex).join(','));
  const firstOpts = await stage.locator('.efl-ex[data-ex="v1"] .efl-opt').allTextContents();

  await stage.locator('[data-testid="repeat-activity"]').click();
  await expect(stage.locator('[data-testid="repeat-activity"]')).toHaveCount(0);  /* fresh round */
  const secondOrder = await stage.locator('.efl-ex').evaluateAll((els) => els.map((x) => x.dataset.ex).join(','));
  const secondOpts = await stage.locator('.efl-ex[data-ex="v1"] .efl-opt').allTextContents();
  expect(secondOrder !== firstOrder || secondOpts.join() !== firstOpts.join()).toBe(true);
  await solveExercises(page, stage, VOCAB);
  await expect(stage.locator('[data-testid="attempt-compare"]')).toHaveAttribute('data-kind', 'equalBest');

  e = await entry(page, 'w01-l1', 's1');
  expect(e.attempts).toBe(2);
  expect(e.best).toBe(1);
  expect(e.history).toHaveLength(2);
  expect(await page.evaluate(() => window.__efl.store.state.lessons['w01-l1'].status)).toBe('completed');
  expect(await page.evaluate(() => JSON.stringify(window.__efl.store.state.srs))).toBe(srsBefore);   /* correct + not due: untouched */

  const hist = stage.locator('[data-testid="attempt-history"]').last();
  await expect(hist.locator('[data-testid="attempt-count"]')).toHaveText(/Intentos: 2|Attempts: 2/);
  await hist.locator('summary').click();
  await expect(hist.locator('tbody tr')).toHaveCount(2);
  const axe = await new AxeBuilder({ page }).include('#efl-app').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(axe.violations).toEqual([]);
  await page.screenshot({ path: '_tests/results/repeat-vocab-history.png', fullPage: false });
  expect(errors).toEqual([]);
});

test('clear navigation: reopening resumes at the pending step and says so, finished steps can be repeated, previous step button', async ({ page }) => {
  await page.addInitScript(FAKE_TTS);
  await openLab(page, '?view=lesson&id=w01-l1');
  await solveExercises(page, page.locator('.efl-stage'), VOCAB);
  await openLab(page, '?view=lesson&id=w01-l1');
  const notice = page.locator('[data-testid="resume-notice"]');
  await expect(notice).toContainText(/Continúas en el paso 2 \(Escucha\)|continuing at step 2 \(Listening\)/);
  await expect(page.locator('[data-testid="step-position"]')).toHaveText(/Paso 2 de 9|Step 2 of 9/);
  await expect(page.locator('[data-step="s1"] .efl-stepper__n')).toHaveText('✓ 1');
  await expect(page.locator('[data-step="s2"] .efl-stepper__n')).toHaveText('2');
  await page.screenshot({ path: '_tests/results/repeat-resume-notice.png', fullPage: false });
  const axe = await new AxeBuilder({ page }).include('#efl-app').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(axe.violations).toEqual([]);
  await notice.locator('[data-testid="resume-repeat-s1"]').click();
  await expect(page.locator('[data-testid="step-position"]')).toHaveText(/Paso 1 de 9|Step 1 of 9/);
  await expect(page.locator('.efl-stage')).toContainText(/Ya hiciste este paso|You already did this step/);
  await expect(page.locator('[data-testid="resume-notice"]')).toHaveCount(0);
  await page.locator('[data-testid="next-step"]').click();
  await page.locator('[data-testid="prev-step"]').click();
  await expect(page.locator('[data-testid="step-position"]')).toHaveText(/Paso 1 de 9|Step 1 of 9/);
});

test('studios: reading set and shadowing rubric can be repeated, each with its history', async ({ page }) => {
  await page.addInitScript(FAKE_TTS);
  await openLab(page, '?view=readwrite');
  const read = page.locator('#rw-read').locator('..');
  await solveExercises(page, read, READING, 'rw-');
  await read.locator('[data-testid="repeat-activity"]').click();
  await solveExercises(page, read, READING, 'rw-');
  await expect(read.locator('[data-testid="attempt-count"]').last()).toHaveText(/Intentos: 2|Attempts: 2/);
  expect((await entry(page, 'studio', 'reading-w01-l1')).attempts).toBe(2);

  await openLab(page, '?view=speaking');
  const sh = page.locator('#sp-shadow').locator('..');
  await rateRubric(sh, 2);
  await sh.locator('[data-testid="repeat-activity"]').click();
  await rateRubric(sh, 4);
  await expect(sh.locator('[data-testid="attempt-count"]').last()).toHaveText(/Intentos: 2|Attempts: 2/);
  const e = await entry(page, 'studio', 'shadow-w01-l1');
  expect(e.attempts).toBe(2);
  expect(e.best).toBe(1);
  await page.screenshot({ path: '_tests/results/repeat-shadowing-rubric.png', fullPage: false });
});

test('existing v2 progress opens intact: counts kept as earlier attempts, nothing invented, saved as v3', async ({ page }) => {
  const v2 = {
    version: 2, createdAt: '2026-11-20T10:00:00.000Z', updatedAt: '2026-11-21T15:20:00.000Z',
    settings: { esSupport: true, studyMode: 'standard', rate: 0.9, voiceURI: null, micConsent: false, saveRecordings: false },
    lessons: {
      'w01-l1': { status: 'in_progress', startedAt: '2026-11-20T17:00:00.000Z', completedAt: null, attempts: 1, cursor: 2, activities: {
        s1: { done: true, score: 4.5, max: 5, ratio: 0.9, source: 'auto', skill: null, attempts: 1, best: 0.9, lastAt: '2026-11-20T17:14:04.352Z' },
        s2: { done: true, score: 3, max: 5, ratio: 0.6, source: 'auto', skill: 'listening', attempts: 1, best: 0.6, lastAt: '2026-11-21T15:19:52.530Z' } } },
      studio: { status: 'in_progress', startedAt: '2026-11-21T09:00:00.000Z', completedAt: null, attempts: 1, activities: {
        'rec-w01-l1-3': { done: true, score: 0, max: 0, ratio: null, source: 'practice', skill: null, attempts: 4, best: null, lastAt: '2026-11-21T09:34:00.000Z' } } }
    },
    evidence: [{ skill: 'listening', source: 'auto', score: 0.6, lessonId: 'w01-l1', activityId: 's2', at: '2026-11-21T15:19:52.530Z' }],
    practice: { '2026-11-21': 7.25 }, srs: {}, diagnostic: null, assessments: {}, badges: {}, events: []
  };
  await page.addInitScript((json) => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('efl-progress', json); sessionStorage.setItem('seeded', '1'); } }, JSON.stringify(v2));
  await page.addInitScript(FAKE_TTS);
  await openLab(page, '?view=lesson&id=w01-l1');
  await expect(page.locator('[data-testid="resume-notice"]')).toContainText(/paso 3|step 3/);
  await page.locator('[data-step="s1"]').click();
  const hist = page.locator('.efl-stage [data-testid="attempt-history"]');
  await expect(hist.locator('[data-testid="attempt-count"]')).toHaveText(/Intentos: 1|Attempts: 1/);
  await hist.locator('summary').click();
  await expect(hist).toContainText(/Intentos anteriores sin detalle: 1|Earlier attempts without detail: 1/);
  await page.screenshot({ path: '_tests/results/repeat-migrated-history.png', fullPage: false });
  const saved = await page.evaluate(async () => { await window.__efl.store.flushed(); return JSON.parse(localStorage.getItem('efl-progress')); });
  expect(saved.version).toBe(3);
  expect(saved.lessons.studio.activities['rec-w01-l1-3']).toMatchObject({ attempts: 4, counts: { legacy: 4 }, history: [] });
  expect(saved.lessons['w01-l1'].activities.s1).toMatchObject({ attempts: 1, best: 0.9, counts: { legacy: 1 }, lastAt: '2026-11-20T17:14:04.352Z' });
  expect(saved.evidence).toHaveLength(1);
  expect(saved.practice).toEqual({ '2026-11-21': 7.25 });
});

test('English interface: repeat button, history and step position are translated', async ({ page }) => {
  await page.addInitScript(() => { try { localStorage.setItem('lf-site-lang', 'en'); } catch (e) { /* */ } });
  await page.addInitScript(FAKE_TTS);
  await openLab(page, '?view=lesson&id=w01-l1');
  const stage = page.locator('.efl-stage');
  await expect(page.locator('[data-testid="step-position"]')).toHaveText('Step 1 of 9');
  await solveExercises(page, stage, VOCAB);
  await expect(stage.locator('[data-testid="repeat-activity"]')).toContainText('Repeat activity');
  await expect(stage.locator('[data-testid="attempt-count"]').last()).toHaveText('Attempts: 1');
  await page.screenshot({ path: '_tests/results/repeat-vocab-en.png', fullPage: false });
});
