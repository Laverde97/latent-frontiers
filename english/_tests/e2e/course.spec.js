/* The whole course through the interface: every lesson, weekly challenge and
   real-video activity that the local preview offers is completed from its
   own data. Simulated speech and microphone; no publisher is contacted.
   EFL_COURSE=w02,w05 limits the run to some weeks. */
import { test, expect } from '@playwright/test';
import { readdirSync, existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { FAKE_TTS, NO_ASR, DRAFTS, COURSE_DIR, trackErrors, openLab, readData, completeLesson, solveExercises, rateRubric, recordFor, progress } from './helpers.js';

const only = (process.env.EFL_COURSE || '').split(',').filter(Boolean);
const dir = pathToFileURL(`${COURSE_DIR}/`);
const wanted = (week) => !only.length || only.includes(`w${String(week).padStart(2, '0')}`);
const lessons = DRAFTS && existsSync(new URL('lessons', dir)) ? readdirSync(new URL('lessons', dir)).map((f) => f.slice(0, -5)).filter((id) => wanted(Number(id.slice(1, 3)))).sort() : [];
const videos = DRAFTS && existsSync(new URL('cinema/index.json', dir)) ? readData('cinema/index.json').scenes.filter((s) => s.provider === 'whole-video' && wanted(s.week)) : [];

for (const id of lessons) {
  test(`lesson ${id} can be completed`, async ({ page }) => {
    const errors = trackErrors(page);
    await page.addInitScript(FAKE_TTS);
    await page.addInitScript(NO_ASR);
    await completeLesson(page, id);
    const st = await progress(page);
    expect(st.lessons[id].status).toBe('completed');
    expect(st.lessons[id].needsReview, 'every right answer reaches the threshold').toBeFalsy();
    expect(await page.evaluate(() => [...(window.__efl.missingKeys || [])])).toEqual([]);
    expect(errors).toEqual([]);
  });
}

for (const v of videos) {
  test(`video ${v.id}: consent first, five phases, progress and cards`, async ({ page }) => {
    const errors = trackErrors(page);
    const outside = [];
    await page.route((u) => u.hostname !== '127.0.0.1', (r) => { const u = r.request().url(); /* the site theme's own font is not a video publisher */ if (!/^https:\/\/fonts\./.test(u)) { outside.push(u); } return r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>player</title>' }); });
    await page.addInitScript(FAKE_TTS);
    await page.addInitScript(NO_ASR);
    const S = readData(`cinema/scenes/${v.id}.json`);
    await openLab(page, `?view=cinema&id=${v.id}`);
    const stage = page.locator('.efl-stage');
    await expect(stage.locator('.efl-whole-video')).toBeVisible();
    expect(outside, 'nothing requested before the click').toEqual([]);
    if (S.media.embed && S.media.embed.src) {
      await stage.locator('[data-testid="wv-load"]').click();
      await expect(stage.locator('[data-testid="wv-frame"]')).toHaveAttribute('src', S.media.embed.src);
    }
    await expect(stage.locator('[data-testid="wv-link"]').first()).toHaveAttribute('href', S.media.url);
    const next = () => stage.locator('[data-testid="next-step"]').first();
    const confirm = stage.locator('[data-testid="mark-watched"]');
    if (await confirm.count()) { await confirm.click(); }
    await next().click();
    await solveExercises(page, stage, S.understand.exercises, 'cin-');
    await next().click();
    await expect(stage.locator('[data-testid="wv-moment"]')).toBeVisible();
    await rateRubric(stage, 3);
    await next().click();
    const ch = stage.locator('.efl-challenge');
    await recordFor(page, ch, 700);
    await rateRubric(ch, 3);
    await next().click();
    await solveExercises(page, stage, S.remember.exercises, 'cin-');
    await next().click();
    const st = await progress(page);
    expect(st.lessons[`cinema:${v.id}`].status).toBe('completed');
    expect(Object.keys(st.srs).filter((k) => k.startsWith(`cin:${v.id}:`)).length).toBe(S.expressions.length);
    expect(await page.evaluate(() => [...(window.__efl.missingKeys || [])])).toEqual([]);
    expect(errors).toEqual([]);
  });
}
