/* Practice time counts only on study screens. Browsing the dashboard or
   «Mi progreso», or managing the account/settings, is not practice (during
   the real Chrome ↔ Edge validation, time spent looking at «Mi progreso»
   produced practice-minute writes). Guest mode. */
import { test, expect } from '@playwright/test';
import { FAKE_TTS, openLab } from './helpers.js';

const PAUSED = ['', '?view=progress', '?view=account', '?view=settings'];
const STUDY = ['?view=lesson&id=w01-l1', '?view=speaking', '?view=listening', '?view=vocab', '?view=readwrite', '?view=path', '?view=assess'];

test('the practice timer is paused on dashboard, progress, account and settings and runs on study screens', async ({ page }) => {
  await page.addInitScript(FAKE_TTS);
  const paused = () => page.evaluate(() => window.__efl.ctx.timer.paused);
  for (const v of PAUSED) { await openLab(page, v); expect(await paused(), v || 'dashboard').toBe(true); }
  for (const v of STUDY) { await openLab(page, v); expect(await paused(), v).toBe(false); }
});

test('activity on the dashboard and progress views adds no practice minutes (and so no sync writes)', async ({ page }) => {
  await page.addInitScript(FAKE_TTS);
  for (const v of ['', '?view=progress']) {
    await openLab(page, v);
    const timer = await page.evaluate(() => { const t = window.__efl.ctx.timer; t.mark(); t.step(); t.step(); return t.accumulated; });
    expect(timer, v || 'dashboard').toBe(0);
  }
  await openLab(page, '?view=lesson&id=w01-l1');
  const study = await page.evaluate(() => { const t = window.__efl.ctx.timer; t.mark(); t.step(); return t.accumulated; });
  expect(study).toBeGreaterThanOrEqual(5);
});
