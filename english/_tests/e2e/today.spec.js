/* «What should I practise today?»: session lengths, start level, mistakes
   brought back, a week demonstrated by its challenge, and the new screens
   on a phone and for assistive technology. Local preview, simulated data. */
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { FAKE_TTS, NO_ASR, DRAFTS, trackErrors, openLab, readData, solveExercise, setSiteLang, completeLesson, progress } from './helpers.js';

test.skip(!DRAFTS, 'uses draft content: run with EFL_PREVIEW_DRAFTS=1');
const AXE = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const FIRST = { A1: 'w01-l1', A2: 'w05-l1', B1: 'w09-l1', B2: 'w15-l1', C1: 'w21-l1' };
const VIDEO = { A1: '', A2: '', B1: '', B2: '', C1: '' };
const scenes = DRAFTS ? readData('cinema/index.json').scenes.filter((s) => s.provider === 'whole-video') : [];
for (const lv of Object.keys(VIDEO)) { VIDEO[lv] = (scenes.find((s) => s.level === lv) || {}).id; }

async function axe(page) {
  const r = await new AxeBuilder({ page }).include('#efl-app').withTags(AXE).analyze();
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' ')}`)).toEqual([]);
}
const fits = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test('Today: the first screen; 15, 30 and 60 minutes; every start level opens its first lesson and is remembered', async ({ page }) => {
  const errors = trackErrors(page);
  await page.addInitScript(FAKE_TTS);
  await openLab(page);
  const list = page.locator('.efl-today__list li');
  const minutes = async () => (await list.locator('> .efl-muted').allTextContents()).reduce((n, x) => n + Number((/\d+/.exec(x) || [0])[0]), 0);
  await expect(page.locator('#today-h')).toHaveText(/practico hoy|practise today/);
  for (const m of [15, 30, 60]) {
    await page.locator(`[data-testid="today-${m}"]`).click();
    await expect(page.locator(`[data-testid="today-${m}"]`)).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator(`[data-testid="today-${m}"]`)).toBeFocused();
    expect(await minutes()).toBe(m);
  }
  await expect(page.locator('.efl-today__list [data-block="video"]')).toHaveCount(1);
  for (const [level, id] of Object.entries(FIRST)) {
    await openLab(page);
    await page.locator('[data-testid="start-level"]').selectOption(level);
    await expect(page.locator('[data-testid="start-level"]')).toHaveValue(level);
    await openLab(page);                                                    /* still there after a reload */
    await expect(page.locator('[data-testid="start-level"]')).toHaveValue(level);
    await page.locator('[data-testid="today-start"]').click();
    await expect(page).toHaveURL(new RegExp(`id=${id}`));
  }
  expect((await progress(page)).version).toBe(3);
  expect(errors).toEqual([]);
});

test('my mistakes: a missed answer comes back, a right one repairs it, and the lesson result stays', async ({ page }) => {
  const errors = trackErrors(page);
  await page.addInitScript(FAKE_TTS);
  await openLab(page, '?view=mistakes');
  await expect(page.locator('[data-testid="mis-none"]')).toBeVisible();
  const L = readData('lessons/w05-l1.json');
  const step = L.steps.find((s) => (s.exercises || []).some((e) => e.type === 'mcq'));
  const ex = step.exercises.find((e) => e.type === 'mcq');
  await page.evaluate(([lid, sid, eid]) => {
    const at = new Date().toISOString();
    window.__efl.store.update((s) => { s.lessons[lid] = { status: 'in_progress', startedAt: at, activities: { [sid]: { attempts: 1, best: 0.5, ratio: 0.5, score: 1, max: 2, source: 'auto', lastAt: at, detail: { wrong: [eid] } } } }; });
  }, [L.id, step.id, ex.id]);
  await openLab(page);
  await page.locator('.efl-today__list [data-block="mistakes"] button').click();
  await expect(page.locator('[data-testid="mis-left"]')).toContainText('1');
  await axe(page);
  await solveExercise(page, page.locator('[data-testid="mistakes"]'), { ...ex, id: `mis-${L.id}-${step.id}-${ex.id}` });
  await page.locator('[data-testid="mis-more"]').click();
  await expect(page.locator('[data-testid="mis-none"]')).toBeVisible();
  const st = await progress(page);
  expect(st.lessons[L.id].activities[step.id].ratio).toBe(0.5);
  expect(st.lessons[L.id].status).toBe('in_progress');
  expect(errors).toEqual([]);
});

test('a challenge passed first demonstrates its week; the lessons are not marked as completed', async ({ page }) => {
  await page.addInitScript(FAKE_TTS);
  await page.addInitScript(NO_ASR);
  await completeLesson(page, 'w05-review');
  await openLab(page, '?view=path');
  await page.evaluate(() => document.querySelectorAll('details.efl-week').forEach((d) => { d.open = true; }));
  await expect(page.locator('[data-testid="demonstrated-5"]')).toBeVisible();
  const st = await progress(page);
  expect(Object.keys(st.lessons).filter((x) => /^w05-l/.test(x))).toEqual([]);
  await openLab(page);
  await page.locator('[data-testid="start-level"]').selectOption('A2');
  await page.locator('[data-testid="today-start"]').click();
  await expect(page).toHaveURL(/id=w06-l1/);
});

for (const lang of ['es', 'en']) {
  test(`accessibility and texts (${lang}): Today, path, real video, one lesson per level`, async ({ page }) => {
    const errors = trackErrors(page);
    await setSiteLang(page, lang);
    await page.addInitScript(FAKE_TTS);
    for (const q of ['', '?view=path', '?view=cinema', `?view=cinema&id=${VIDEO.C1}`, ...Object.values(FIRST).map((id) => `?view=lesson&id=${id}`)]) {
      await openLab(page, q);
      await axe(page);
      expect(await page.evaluate(() => [...(window.__efl.missingKeys || [])]), q).toEqual([]);
    }
    expect(errors).toEqual([]);
  });
}

test('@mobile every level on a phone: Today, first lesson step by step, real video and exam fit the screen', async ({ page }) => {
  await page.addInitScript(FAKE_TTS);
  await openLab(page);
  expect(await fits(page)).toBeLessThanOrEqual(0);
  for (const level of Object.keys(FIRST)) {
    const L = readData(`lessons/${FIRST[level]}.json`);
    for (let i = 0; i < L.steps.length; i++) {
      await openLab(page, `?view=lesson&id=${L.id}&step=${i + 1}`);
      expect(await fits(page), `${L.id} step ${i + 1}`).toBeLessThanOrEqual(0);
      expect(await page.locator('#efl-app').innerText(), `${L.id} step ${i + 1}`).not.toMatch(/\bundefined\b|\bNaN\b|\[object |(^|\n)null(\n|$)/);
    }
    await openLab(page, `?view=cinema&id=${VIDEO[level]}`);
    expect(await fits(page), VIDEO[level]).toBeLessThanOrEqual(0);
    await openLab(page, '?view=assess');
    await page.locator(`[data-testid="ac-exam-start-${level.toLowerCase()}"]`).click();
    expect(await fits(page), `${level} exam`).toBeLessThanOrEqual(0);
  }
});

test('keyboard only: choose 15 minutes, start, and answer the first question of a new lesson', async ({ page }) => {
  await page.addInitScript(FAKE_TTS);
  await openLab(page);
  await page.locator('[data-testid="today-15"]').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-testid="today-15"]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('[data-testid="today-start"]').focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/id=w01-l1/);
  await expect(page.locator('.efl-main h2').first()).toBeFocused();
  await openLab(page, '?view=lesson&id=w21-l1');
  const opt = page.locator('fieldset.efl-ex button.efl-opt').first();
  await opt.focus();
  expect(await opt.evaluate((el) => { const s = getComputedStyle(el); return s.outlineStyle !== 'none' || s.boxShadow !== 'none'; })).toBe(true);
  await page.keyboard.press('Enter');
  await expect(page.locator('fieldset.efl-ex').filter({ has: page.locator('button.efl-opt[disabled], .is-wrong, .is-correct') }).first()).toBeVisible();
});

test('a long review goes on in parts; the word list opens 24 at a time and its filter searches the whole level', async ({ page }) => {
  await page.addInitScript(FAKE_TTS);
  await openLab(page);
  await page.locator('[data-testid="start-level"]').selectOption('B1');
  await page.locator('[data-testid="today-15"]').click();
  const ids = [9, 10].flatMap((w) => readData(`vocab/b1-w${String(w).padStart(2, '0')}.json`).items.map((x) => x.id)).slice(0, 35);
  await page.evaluate((list) => { const at = new Date(Date.now() - 864e5).toISOString(); window.__efl.store.update((s) => { for (const id of list) { s.srs[id] = { ef: 2.5, reps: 1, interval: 1, lapses: 0, due: at, on: at, history: [{ at, q: 4 }] }; } }); }, ids);
  await openLab(page, '?view=vocab');
  const sess = page.locator('[data-testid="srs-session"]');
  for (let i = 0; i < 32; i += 1) {
    const show = sess.locator('[data-testid="srs-show"]');
    if (await show.count()) { await show.click(); await sess.locator('[data-testid="srs-good"]').click(); continue; }
    const before = await page.evaluate(() => window.__spoken.length);
    await sess.locator('button.efl-btn--audio').first().click();
    await page.waitForFunction((n) => window.__spoken.length > n, before);
    await sess.locator('input').fill(await page.evaluate(() => window.__spoken[window.__spoken.length - 1].text));
    await sess.locator('button.efl-check').click();
    await sess.locator('[data-testid="srs-next"]').click();
  }
  await expect(sess.locator('[data-testid="srs-more"]')).toContainText('3');
  await sess.locator('[data-testid="srs-more"]').click();
  await expect(sess).toContainText(/1 (de|of) 3/);
  const cards = page.locator('.efl-vocab-grid .efl-vcard');
  await expect(cards).toHaveCount(24);
  await page.locator('[data-testid="vocab-more"]').click();
  await expect(cards).toHaveCount(48);
  await page.locator('input[type="search"].efl-input').fill('zzzz');
  await expect(cards).toHaveCount(0);
  await expect(page.locator('[data-testid="vocab-more"]')).toBeHidden();
});
