/* Own exams of every level, both forms, with the unseen video, the lessons
   linked to wrong answers, practice mode and an unavailable video.
   Runs with EFL_PREVIEW_DRAFTS=1 (new exams are drafts). Simulated speech. */
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { existsSync } from 'node:fs';
import { openLab, progress as state, solveExercise, solveExercises, rateRubric, recordFor, readData, trackErrors, FAKE_TTS, DRAFTS, COURSE_DIR } from './helpers.js';

const IDS = (process.env.EFL_EXAMS || 'a1,a2,b1,b2,c1').split(',').filter((id) => existsSync(`${COURSE_DIR}/assessment/exams/${id}.json`));
test.skip(!DRAFTS, 'new exams are drafts');

async function axe(page) {
  const r = await new AxeBuilder({ page }).include('#efl-app').withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(r.violations.map((v) => `${v.id}: ${v.nodes[0].target}`)).toEqual([]);
}
async function openCenter(page) {
  await page.addInitScript(FAKE_TTS);
  await openLab(page, '?view=assess');
}

async function take(page, X, formId, { wrong = null, noVideo = false } = {}) {
  const ex = page.locator('[data-testid="ac-exams"]');
  await ex.locator(`[data-testid="ac-exam-start-${X.id}"]`).click();
  const pre = `ace-${X.id}-${formId}-`;
  for (const sec of X.sections) {
    const box = ex.locator(`[data-testid="ac-sec-${sec.id}"]`);
    await expect(box).toHaveAttribute('data-form', formId);
    const form = sec.forms.find((f) => f.id === formId);
    if (sec.skill === 'writing') {
      await box.locator('[data-testid="writing-input"]').fill(form.model);
      await box.locator('[data-testid="writing-check"]').click();
      await rateRubric(box, 3);
    } else if (sec.skill === 'speaking') {
      await recordFor(page, box, 300);
      await rateRubric(box, 3);
    } else {
      const items = form.passages ? form.passages.flatMap((p) => p.items) : form.items;
      if (wrong === sec.id) {
        const first = box.locator(`fieldset[data-ex="${pre}${items[0].id}"]`);
        await first.locator('.efl-opt', { hasText: items[0].options[(items[0].answer + 1) % 3] }).first().click();
        await first.locator('[data-testid="ex-confirm"]').click();
        for (const it of items.slice(1)) { await solveExercise(page, box, { ...it, id: pre + it.id }, { locked: true }); }
        await expect(first).toHaveClass(/is-wrong/);
      } else { await solveExercises(page, box, items, pre, { locked: true }); }
      if (form.video) {
        const v = box.locator('[data-testid="ac-exam-video"]');
        if (noVideo) { await v.locator('[data-testid="ac-video-unavailable"]').click(); } else { await solveExercises(page, v, form.video.items, `${pre}v-`, { locked: true }); }
      }
    }
  }
  await ex.locator('[data-testid="ac-exam-finish"]').click();
  await expect(ex.locator('[data-testid="ac-exam-result"]')).toBeVisible();
}

for (const id of DRAFTS ? IDS : []) {
  const X = readData(`assessment/exams/${id}.json`);
  test(`${X.level} exam: form A, practice of form A, then form B with a wrong answer; no external request`, async ({ page }) => {
    test.setTimeout(70000); page.setDefaultTimeout(6000);
    const errors = trackErrors(page);
    const outside = [];
    page.on('request', (r) => { if (!/^(http:\/\/127|data:|blob:|https:\/\/fonts\.)/.test(r.url())) { outside.push(r.url()); } });
    await openCenter(page);
    await take(page, X, 'A');
    await expect(page.locator('[data-testid="ac-exam-decision"]')).toContainText(new RegExp(`${X.level} (alcanzado|reached)`));
    await expect(page.locator('[data-testid="ac-next-form"]')).toContainText('B');
    const saved = (await state(page)).assessments[`center:exam:${id}@locked`];
    expect(saved.reached).toBe(true);
    await page.locator(`[data-testid="ac-exam-practice-${id}"]`).click();
    const g = X.sections.find((s) => s.id === 'grammar').forms[0];
    await solveExercises(page, page.locator('[data-testid="ac-prac-grammar"]'), g.items, `acp-${id}-A-`);
    await expect(page.locator('[data-testid="ac-prac-grammar"] [data-testid="repeat-activity"]')).toBeVisible();
    expect((await state(page)).assessments[`center:exam:${id}@locked`]).toEqual(saved);
    await page.locator('[data-testid="ac-practice-close"]').click();
    await take(page, X, 'B', { wrong: 'reading' });
    if (id !== 'a1') { await expect(page.locator('[data-testid="ac-missed"] button')).toHaveCount(1); }
    await axe(page);
    expect(outside).toEqual([]);
    expect(errors).toEqual([]);
  });
}

test('exam without its video: incomplete, never reached, never the best', async ({ page }) => {
  test.setTimeout(70000); page.setDefaultTimeout(6000);
  await openCenter(page);
  const X = readData(`assessment/exams/${IDS[IDS.length - 1]}.json`);
  await take(page, X, 'A', { noVideo: true });
  await expect(page.locator('[data-testid="ac-exam-incomplete"]')).toBeVisible();
  const a = (await state(page)).assessments[`center:exam:${X.id}@locked`];
  expect(a.reached).toBe(false);
  expect(a.incomplete).toBe(true);
});
