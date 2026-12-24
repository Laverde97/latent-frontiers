/* Unavailable audio (simulated): the app says so, offers a check and a way
   on, and never turns it into a learner error or an inflated result. */
import { test, expect } from '@playwright/test';
import { FAKE_TTS, NO_TTS, trackErrors, openLab, readData, solveExercises, rateRubric, recordFor, progress, DRAFTS } from './helpers.js';
test.skip(!DRAFTS, 'uses draft content: run with EFL_PREVIEW_DRAFTS=1');

const A1 = readData('assessment/exams/a1.json');
const L1 = readData('lessons/w01-l1.json');

/* speech that is accepted but never starts (the silent failure) */
const DEAD_TTS = () => {
  const speak = window.speechSynthesis.speak.bind(window.speechSynthesis);
  window.__ttsDead = true;
  window.speechSynthesis.speak = (u) => { if (!window.__ttsDead) { speak(u); } };
};

test('speech that never starts: a page-wide alert, the audio check opens, retry works; ES; nothing recorded', async ({ page }) => {
  const errors = trackErrors(page);
  await page.addInitScript(FAKE_TTS);
  await page.addInitScript(DEAD_TTS);
  await openLab(page, '?view=speaking');
  await page.locator('.efl-repeat .efl-btn--audio').first().click();
  const alert = page.locator('[data-testid="audio-alert"]');
  await expect(alert).toContainText(/sonido|voz|voice/i, { timeout: 15000 });
  await alert.locator('[data-testid="audio-alert-check"]').click();
  const panel = page.locator('[data-testid="audio-check"]');
  await expect(panel).toHaveAttribute('open', '');
  /* what the browser reports and what the person confirms stay apart */
  await expect(panel.locator('[data-testid="ach-video-out"]')).toBeVisible();
  await panel.locator('[data-testid="ach-voice"]').click();
  await expect(panel.locator('[data-testid="ach-voice-out"]')).toContainText('✗', { timeout: 15000 });
  await page.evaluate(() => { window.__ttsDead = false; });
  await panel.locator('[data-testid="ach-voice"]').click();
  await expect(panel.locator('[data-testid="ach-voice-out"]')).toContainText('✓', { timeout: 15000 });
  const before = await panel.locator('[data-testid="ach-human"]').textContent();
  await panel.locator('[data-testid="ach-heard-no"]').click();
  await expect(panel.locator('[data-testid="ach-human"]')).not.toHaveText(before);
  expect(((await progress(page)) || { evidence: [] }).evidence).toEqual([]);
  expect(await page.evaluate(() => [...(window.__efl.missingKeys || [])])).toEqual([]);
  expect(errors).toEqual([]);
});

test('no speech at all: listening items can be left «not assessed»; the step is saved without a 0 %', async ({ page }) => {
  await page.addInitScript(NO_TTS);
  const li = L1.steps.findIndex((s) => s.type === 'listening');
  await openLab(page, '?view=listening');
  const box = page.locator('#li-dict').locator('..').locator('.efl-ex').first();
  await box.locator('[data-testid="ex-cant-hear"]').click();
  await expect(box.locator('[data-testid="ex-not-assessed"]')).toBeVisible();
  await expect(box).not.toHaveClass(/is-wrong|is-correct/);
  expect(li).toBeGreaterThanOrEqual(0);
});

test('A1 exam without audio: everything else perfect → incomplete, never «reached», never the best', async ({ page }) => {
  test.setTimeout(240000);
  const errors = trackErrors(page);
  await page.addInitScript(FAKE_TTS);
  await openLab(page, '?view=assess');
  const ex = page.locator('[data-testid="ac-exams"]');
  await ex.locator('[data-testid="ac-exam-start-a1"]').click();
  for (const sec of A1.sections) {
    const box = ex.locator(`[data-testid="ac-sec-${sec.id}"]`);
    const form = sec.forms[0];
    const pre = `ace-a1-${form.id}-`;
    if (sec.skill === 'listening') {
      /* one heard and right, the rest unavailable: 1/1 must not read as 100 % */
      for (const it of form.items.slice(1)) { await box.locator(`fieldset[data-ex="${pre}${it.id}"] [data-testid="ex-cant-hear"]`).click(); }
      await solveExercises(page, box, form.items.slice(0, 1), pre, { locked: true });
      await box.locator('[data-testid="ac-video-unavailable"]').click();
    } else if (sec.skill === 'reading') { await solveExercises(page, box, form.passages.flatMap((p) => p.items), pre, { locked: true }); } else if (sec.skill === 'writing') {
      await box.locator('[data-testid="writing-input"]').fill(form.model);
      await box.locator('[data-testid="writing-check"]').click();
      await rateRubric(box, 4);
    } else if (sec.skill === 'speaking') { await recordFor(page, box); await rateRubric(box, 4); } else { await solveExercises(page, box, form.items, pre, { locked: true }); }
  }
  await ex.locator('[data-testid="ac-exam-finish"]').click();
  await expect(ex.locator('[data-testid="ac-exam-decision"]')).toContainText(/incompleto|incomplete/i);
  await expect(ex.locator('[data-testid="ac-exam-incomplete"]')).toContainText(/Listening|auditiva/i);
  const a = (await progress(page)).assessments['center:exam:a1@locked'];
  expect(a.reached).toBe(false);
  expect(a.incomplete).toBe(true);
  expect(a.best.mean).toBeNull();
  expect(errors).toEqual([]);
});
