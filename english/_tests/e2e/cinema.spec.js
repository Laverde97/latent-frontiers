/* Cinema English: scene list A1 → C1, the five phases of the pilot scene in
   script mode, «Repeat activity» with history, captions, progress in the
   v3 record (panel, «My progress», spaced repetition), English interface,
   accessibility and mobile layout. The HTML5 video player is checked with
   a TECHNICAL fixture generated inside the test (a WAV tone, no teaching
   content, never written to the site): there is no own or licensed scene
   video yet. Guest mode only, simulated data, no account. */
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { FAKE_TTS, trackErrors, openLab, readData, solveExercises, rateRubric, recordFor, setSiteLang, DRAFTS } from './helpers.js';
test.skip(!DRAFTS, 'uses draft content: run with EFL_PREVIEW_DRAFTS=1');

const SCENE = readData('cinema/scenes/restaurant-a1.json');
const INDEX = readData('cinema/index.json');
const LID = 'cinema:restaurant-a1';
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const BAD = /(^|[^\w-])(null|undefined|NaN)([^\w-]|$)/;
const rec = (page) => page.evaluate((l) => JSON.parse(JSON.stringify(window.__efl.store.state.lessons[l] || null)), LID);

async function axe(page) {
  const r = await new AxeBuilder({ page }).include('#efl-app').withTags(AXE_TAGS).analyze();
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' ')}`)).toEqual([]);
}

/* ---- technical video fixture -------------------------------------------- */
function wavTone(seconds = 52, rate = 8000) {
  const n = Math.round(seconds * rate);
  const buf = Buffer.alloc(44 + n);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(rate, 24); buf.writeUInt32LE(rate, 28); buf.writeUInt16LE(1, 32); buf.writeUInt16LE(8, 34);
  buf.write('data', 36); buf.writeUInt32LE(n, 40);
  for (let i = 0; i < n; i++) { buf[44 + i] = 128 + Math.round(20 * Math.sin((2 * Math.PI * 220 * i) / rate)); }
  return buf;
}
const WAV = wavTone();
const CLIP = wavTone(0.4);   /* a 0.4 s tone standing in for a recorded line */

/* serves an extra, available fixture scene that uses provider "self" (or
   another provider), only inside this browser context */
async function withFixtureScene(page, media, { serveMedia = true, mutate = null } = {}) {
  const fixture = { ...JSON.parse(JSON.stringify(SCENE)), id: 'fixture-self', title: 'Technical fixture (not content)', media };
  if (mutate) { mutate(fixture); }
  /* pre-recorded voice fixtures: files named *-ok.wav exist, others 404 */
  await page.route('**/data/cinema/audio/**', (route) => (/-ok\.wav$/.test(route.request().url())
    ? route.fulfill({ status: 200, contentType: 'audio/wav', body: CLIP, headers: { 'Accept-Ranges': 'bytes' } })
    : route.fulfill({ status: 404, body: 'not found' })));
  await page.route('**/data/cinema/index.json', (route) => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({ scenes: [...INDEX.scenes, { id: 'fixture-self', title: fixture.title, level: 'A1', topic: 'restaurant', minutes: 5, status: 'available' }] })
  }));
  await page.route('**/data/cinema/scenes/fixture-self.json', (route) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(fixture) }));
  /* byte ranges, like a static server: the browser can seek */
  await page.route('**/data/cinema/media/fixture.wav', (route) => {
    if (!serveMedia) { return route.fulfill({ status: 404, body: 'not found' }); }
    const m = /bytes=(\d+)-(\d*)/.exec(route.request().headers().range || '');
    if (!m) { return route.fulfill({ status: 200, contentType: 'audio/wav', body: WAV, headers: { 'Accept-Ranges': 'bytes' } }); }
    const start = Number(m[1]);
    const end = m[2] ? Math.min(Number(m[2]), WAV.length - 1) : WAV.length - 1;
    return route.fulfill({ status: 206, contentType: 'audio/wav', body: WAV.subarray(start, end + 1),
      headers: { 'Accept-Ranges': 'bytes', 'Content-Range': `bytes ${start}-${end}/${WAV.length}` } });
  });
}
const SELF_MEDIA = { provider: 'self', src: 'cinema/media/fixture.wav', allowsSegments: true, license: { type: 'test fixture', holder: 'Latent Frontiers tests', url: 'https://example.org/test-fixture', verifiedAt: '2026-11-23' } };

/* ------------------------------------------------------------------------- */

test('scene list: A1 → C1 levels, available scenes can be opened, planned scenes cannot; accent shown; nav entry; axe', async ({ page }) => {
  const errors = trackErrors(page);
  await page.addInitScript(FAKE_TTS);
  await openLab(page, '?view=cinema');
  await expect(page.locator('.efl-nav [data-view="cinema"]')).toHaveAttribute('aria-current', 'page');
  for (const lv of ['A1', 'A2', 'B1', 'B2', 'C1']) { await expect(page.locator(`section[data-level="${lv}"]`)).toHaveCount(1); }
  await expect(page.locator('[data-testid="cinema-media-note"]')).toContainText(/modo guion|script mode/);
  const available = INDEX.scenes.filter((s) => s.status === 'available');
  await expect(page.locator('.efl-scene-card:not(.is-planned)')).toHaveCount(available.length);
  await expect(page.locator('[data-testid="scene-university-a2"] button')).toHaveCount(0);
  await expect(page.locator('[data-testid="scene-university-a2"]')).toContainText(/Próximamente|Coming soon/);
  await expect(page.locator('[data-testid="accent-hotel-a2"]')).toContainText(/inglés estadounidense \(en-US\).*introduce el inglés británico \(en-GB\)|American English \(en-US\).*introduces British English \(en-GB\)/);
  await axe(page);
  await page.screenshot({ path: '_tests/results/cinema-list-es.png', fullPage: true });
  /* a planned scene opened by URL is refused, not half-rendered */
  await openLab(page, '?view=cinema&id=university-a2');
  await expect(page.locator('h2')).toHaveText(/todavía no está disponible|not available yet/);
  expect(errors).toEqual([]);
});

test('pilot scene in script mode: 5 phases, captions EN / EN+ES / off, progress v3, SRS, repeat with history, summary', async ({ page }) => {
  test.setTimeout(240000);
  const errors = trackErrors(page);
  await page.addInitScript(FAKE_TTS);
  await openLab(page, '?view=cinema&id=restaurant-a1');
  const stage = page.locator('.efl-stage');
  await expect(page.locator('[data-testid="scene-draft"]')).toBeVisible();
  await expect(page.locator('[data-testid="step-position"]')).toHaveText(/Paso 1 de 5|Step 1 of 5/);
  await expect(stage.locator('[data-testid="script-mode"]')).toBeVisible();
  await expect(stage.locator('.efl-scene__art img')).toHaveAttribute('alt', /restaurante|restaurant/);
  await expect(stage.locator('[data-testid="next-step"]')).toBeDisabled();

  /* 1. Watch: captions follow the line being spoken; mode changes apply */
  await stage.locator('[data-testid="player-play"]').click();
  const caps = stage.locator('[data-testid="captions"]');
  await expect(caps.locator('.efl-captions__en')).not.toHaveText('');
  await stage.locator('[data-testid="caption-mode"]').selectOption('en-es');
  await expect(caps).toHaveAttribute('data-mode', 'en-es');
  await expect(caps.locator('.efl-captions__es')).toBeVisible();
  /* the whole scene plays → «watched» is saved on its own */
  await expect(stage).toContainText(/Paso guardado en tu progreso|Step saved/, { timeout: 30000 });
  await expect(caps.locator('.efl-captions__en')).toHaveText(SCENE.cues[SCENE.cues.length - 1].text);
  await expect(caps.locator('.efl-captions__es')).toHaveText(SCENE.cues[SCENE.cues.length - 1].es);
  await page.screenshot({ path: '_tests/results/cinema-watch-es.png', fullPage: false });
  await stage.locator('[data-testid="caption-mode"]').selectOption('off');
  await expect(caps).toBeHidden();
  const spoken = await page.evaluate(() => window.__spoken.map((s) => s.text));
  expect(spoken).toEqual(SCENE.cues.map((c) => c.text));
  let r = await rec(page);
  expect(r.activities.watch.attempts).toBe(1);
  expect(await page.evaluate(() => window.__efl.store.state.evidence.length)).toBe(0);   /* watching is not graded */
  await stage.locator('[data-testid="next-step"]').click();

  /* 2. Understand */
  await expect(page.locator('[data-testid="step-position"]')).toHaveText(/Paso 2 de 5|Step 2 of 5/);
  await solveExercises(page, stage, SCENE.understand.exercises, 'cin-');
  await expect(stage.locator('[data-testid="attempt-compare"]')).toHaveAttribute('data-kind', 'first');
  await stage.locator('[data-testid="next-step"]').click();

  /* 3. Repeat (shadowing rubric) */
  await expect(stage.locator('.efl-repeat')).toHaveCount(SCENE.repeat.cues.length);
  await rateRubric(stage, 3);
  await stage.locator('[data-testid="next-step"]').click();

  /* 4. Speak: record, then self-assess */
  await expect(stage.locator('.efl-challenge__prompt')).toHaveText(SCENE.speak.challenge.prompt);
  await recordFor(page, stage);
  await rateRubric(stage, 4);
  await stage.locator('[data-testid="next-step"]').click();

  /* 5. Remember: expression cards + quick check → SRS */
  /* evaluated expressions + complementary ones («Also useful», no review card) */
  const extras = SCENE.expressions.filter((x) => !SCENE.remember.items.includes(x.id));
  await expect(stage.locator('.efl-expr')).toHaveCount(SCENE.remember.items.length + extras.length);
  await expect(stage.locator('[data-testid="also-useful"] .efl-expr')).toHaveCount(extras.length);
  await expect(stage.locator('[data-testid="also-useful"]')).toContainText('Here you are');
  await solveExercises(page, stage, SCENE.remember.exercises, 'cin-');
  await stage.locator('[data-testid="next-step"]').click();
  await expect(page.locator('[data-testid="scene-complete"]')).toBeVisible();
  await page.screenshot({ path: '_tests/results/cinema-summary-es.png', fullPage: false });

  r = await rec(page);
  expect(r.status).toBe('completed');
  expect(r.needsReview).toBe(false);
  expect(Object.keys(r.activities)).toEqual(expect.arrayContaining(['watch', 'understand', 'repeat', 'speak', 'remember', 'speak-rec']));
  const st = await page.evaluate(() => JSON.parse(JSON.stringify(window.__efl.store.state)));
  const ev = st.evidence.filter((e) => e.lessonId === LID);
  expect(ev.map((e) => `${e.activityId}:${e.skill}:${e.source}`).filter((x) => !x.startsWith('speak-rec'))).toEqual(
    ['understand:listening:auto', 'repeat:speaking:self', 'speak:speaking:self', 'remember:listening:auto']);
  const cards = Object.keys(st.srs).filter((k) => k.startsWith('cin:restaurant-a1:'));
  expect(cards.sort()).toEqual(SCENE.remember.items.map((x) => `cin:restaurant-a1:${x}`).sort());
  expect(st.version).toBe(3);

  /* «Repeat activity» on Understand: a 2nd attempt with dates; completed stays */
  const srsBefore = JSON.stringify(st.srs);
  await page.locator('.efl-stepper [data-step="understand"]').click();
  await expect(stage.locator('[data-testid="attempt-history"]')).toBeVisible();   /* earlier attempt shown; a fresh round is ready */
  await solveExercises(page, stage, SCENE.understand.exercises, 'cin-');
  await expect(stage.locator('[data-testid="attempt-compare"]')).toHaveAttribute('data-kind', 'equalBest');
  const hist = stage.locator('[data-testid="attempt-history"]').last();
  await expect(hist.locator('[data-testid="attempt-count"]')).toHaveText(/Intentos: 2|Attempts: 2/);
  r = await rec(page);
  expect(r.activities.understand.attempts).toBe(2);
  expect(r.activities.understand.history).toHaveLength(2);
  expect(r.status).toBe('completed');
  expect(JSON.stringify(await page.evaluate(() => window.__efl.store.state.srs))).toBe(srsBefore);

  /* «My progress» shows the scene; the dashboard counts its cards as due */
  await page.locator('.efl-nav [data-view="progress"]').click();
  const row = page.locator('[data-testid="cinema-history"] tbody tr');
  await expect(row).toHaveCount(1);
  await expect(row).toContainText('5 / 5');
  await expect(row).toContainText(SCENE.title);

  /* spaced repetition: the review shows exactly the cards the dashboard counts */
  await page.locator('.efl-nav [data-view="dashboard"]').click();
  const due = Number(await page.locator('.efl-card', { hasText: /Repasos|Reviews/ }).locator('.efl-big').textContent());
  expect(due).toBeGreaterThan(0);   /* new cards are due now; cards answered right today are not */
  await page.locator('.efl-nav [data-view="vocab"]').click();
  await expect(page.locator('[data-testid="srs-session"]')).toContainText(new RegExp(`(Tarjeta|Card) 1 (de|of) ${due}`));
  const browse = page.locator('.efl-vocab-grid .efl-vcard', { hasText: 'Can I have the check' }).filter({ hasText: /Cinema English/ });   /* a lesson also teaches the phrase */
  await expect(browse).toHaveCount(1);
  await expect(browse).toContainText(/Expresión de Cinema English|Cinema English expression/);
  expect(errors).toEqual([]);
});

test('resume and navigation: reopening continues at the next phase, «← Previous» works, the recommender offers the scene', async ({ page }) => {
  const errors = trackErrors(page);
  await page.addInitScript(FAKE_TTS);
  await openLab(page, '?view=cinema&id=restaurant-a1');
  const stage = page.locator('.efl-stage');
  await stage.locator('[data-testid="player-play"]').click();
  await expect(stage.locator('[data-testid="mark-watched"]')).toBeEnabled();
  await stage.locator('[data-testid="mark-watched"]').click();
  await expect(stage.locator('[data-testid="next-step"]')).toBeEnabled();
  await openLab(page, '?view=cinema&id=restaurant-a1');
  await expect(page.locator('[data-testid="step-position"]')).toHaveText(/Paso 2 de 5|Step 2 of 5/);
  await expect(page.locator('[data-testid="resume-notice"]')).toBeVisible();
  await stage.locator('[data-testid="prev-step"]').click();
  await expect(page.locator('[data-testid="step-position"]')).toHaveText(/Paso 1 de 5|Step 1 of 5/);
  await page.locator('.efl-nav [data-view="dashboard"]').click();
  const recBtn = page.locator('[data-testid="recs"] button', { hasText: SCENE.title });
  await expect(recBtn).toHaveCount(1);
  await recBtn.click();
  await expect(page.locator('h2')).toHaveText(SCENE.title);
  expect(errors).toEqual([]);
});

test('English interface: every phase translated (no missing keys), no "null"/"undefined", axe on every phase', async ({ page }) => {
  const errors = trackErrors(page);
  await setSiteLang(page, 'en');
  await page.addInitScript(FAKE_TTS);
  await openLab(page, '?view=cinema&id=restaurant-a1');
  await expect(page.locator('.efl-nav [data-view="cinema"]')).toHaveText('Cinema English');
  await expect(page.locator('[data-testid="step-position"]')).toHaveText('Step 1 of 5');
  for (const phase of ['watch', 'understand', 'repeat', 'speak', 'remember']) {
    await page.locator(`.efl-stepper [data-step="${phase}"]`).click();
    await expect(page.locator('.efl-stage h3').first()).toContainText(/Watch|Understand|Repeat|Speak|Remember/);
    const text = await page.locator('#efl-app').innerText();
    expect(text).not.toMatch(BAD);
    expect(await page.evaluate(() => [...window.__efl.missingKeys])).toEqual([]);
    await axe(page);
    if (phase === 'remember') { await page.screenshot({ path: '_tests/results/cinema-remember-en.png', fullPage: false }); }
  }
  expect(errors).toEqual([]);
});

test('Remember dictation r4: "thats" without the apostrophe is not accepted but explained (EN + ES); then "that\'s" is correct on the 2nd try', async ({ page }) => {
  const errors = trackErrors(page);
  await page.addInitScript(FAKE_TTS);
  await openLab(page, '?view=cinema&id=restaurant-a1');
  await page.locator('.efl-stepper [data-step="remember"]').click();
  const ex = page.locator('[data-ex="cin-r4"]');
  await expect(ex).toBeVisible();
  const input = ex.locator('input.efl-input');
  await input.fill('No thats all thank you');
  await ex.locator('.efl-check').click();
  const fb = ex.locator('.efl-feedback');
  await expect(fb.locator('.efl-warn')).toBeVisible();                          /* still wrong: try again */
  await expect(fb.locator('[data-testid="ex-near-miss"] [lang="en"]')).toHaveText(/apostrophe: that's = that is/);
  await expect(fb.locator('[data-testid="ex-near-miss"] [lang="es"]')).toContainText('apóstrofo');
  await expect(ex).not.toHaveClass(/is-correct|is-wrong/);
  await input.fill("No, that's all, thank you");
  await ex.locator('.efl-check').click();
  await expect(fb.locator('.efl-ok')).toHaveText(/segundo intento|second try/);
  await expect(ex).toHaveClass(/is-correct/);
  await expect(fb.locator('[data-testid="ex-near-miss"]')).toHaveCount(0);
  await axe(page);
  expect(errors).toEqual([]);
});

test('HTML5 video player (technical fixture): WebVTT tracks EN/ES, line navigation stops at the end of the line, speed, captions, transcript', async ({ page }) => {
  const errors = trackErrors(page);
  await page.addInitScript(FAKE_TTS);
  await withFixtureScene(page, SELF_MEDIA);
  await openLab(page, '?view=cinema&id=fixture-self');
  const stage = page.locator('.efl-stage');
  const video = stage.locator('[data-testid="scene-video"]');
  await expect(video).toHaveCount(1);
  await expect(stage.locator('[data-testid="media-license"]')).toContainText('Latent Frontiers tests');
  await expect.poll(() => video.evaluate((v) => v.readyState)).toBeGreaterThanOrEqual(1);
  /* two subtitle tracks generated from the cues, with every cue */
  const tracks = await video.evaluate((v) => [...v.textTracks].map((t) => ({ lang: t.language, kind: t.kind })));
  expect(tracks).toEqual([{ lang: 'en', kind: 'subtitles' }, { lang: 'es', kind: 'subtitles' }]);
  await expect.poll(() => video.evaluate((v) => (v.textTracks[0].cues ? v.textTracks[0].cues.length : 0))).toBe(SCENE.cues.length);
  const firstCue = await video.evaluate((v) => ({ id: v.textTracks[0].cues[0].id, start: v.textTracks[0].cues[0].startTime, end: v.textTracks[0].cues[0].endTime }));
  expect(firstCue).toEqual({ id: 'c1', start: SCENE.cues[0].start, end: SCENE.cues[0].end });

  /* play one line from the transcript: it starts at the cue and pauses at its end */
  await stage.locator('[data-testid="transcript-toggle"]').click();
  const c3 = SCENE.cues.find((c) => c.id === 'c3');
  await stage.locator('[data-testid="cue-c3"]').click();
  await expect(stage.locator('[data-testid="captions"] .efl-captions__en')).toHaveText(c3.text, { timeout: 2000 });   /* it seeks, it does not play from 0 */
  await expect.poll(() => video.evaluate((v) => v.paused), { timeout: 10000 }).toBe(true);
  const t3 = await video.evaluate((v) => v.currentTime);
  expect(t3).toBeGreaterThanOrEqual(c3.end - 0.05);
  expect(t3).toBeLessThan(c3.end + 0.5);
  await expect(stage.locator('.efl-transcript li').nth(2)).toHaveClass(/is-current/);

  /* next / previous line, repeat line */
  const c4 = SCENE.cues[3];
  await stage.locator('[data-testid="player-next"]').click();
  await expect(stage.locator('[data-testid="captions"] .efl-captions__en')).toHaveText(c4.text, { timeout: 2000 });
  await expect.poll(() => video.evaluate((v) => v.paused), { timeout: 10000 }).toBe(true);
  /* «previous» well into a line restarts it… */
  await stage.locator('[data-testid="player-prev"]').click();
  await expect.poll(() => video.evaluate((v) => v.currentTime), { timeout: 2000 }).toBeLessThan(c4.start + 0.6);
  await expect(stage.locator('[data-testid="captions"] .efl-captions__en')).toHaveText(c4.text);
  /* …and right at its start goes to the line before */
  await stage.locator('[data-testid="player-prev"]').click();
  await expect(stage.locator('[data-testid="captions"] .efl-captions__en')).toHaveText(c3.text, { timeout: 2000 });
  await stage.locator('[data-testid="player-repeat"]').click();
  await expect.poll(() => video.evaluate((v) => v.currentTime < 9.9 && v.currentTime >= 6.5)).toBe(true);

  /* speed and captions mode */
  await stage.locator('.efl-player__controls select').first().selectOption('0.8');
  expect(await video.evaluate((v) => v.playbackRate)).toBe(0.8);
  await stage.locator('[data-testid="caption-mode"]').selectOption('en-es');
  await expect(stage.locator('[data-testid="captions"] .efl-captions__es')).toHaveText(c3.es);
  await page.screenshot({ path: '_tests/results/cinema-video-fixture.png', fullPage: false });
  await stage.locator('[data-testid="caption-mode"]').selectOption('off');
  await expect(stage.locator('[data-testid="captions"]')).toBeHidden();
  /* play / pause (the repeated line has stopped by itself first) */
  await expect.poll(() => video.evaluate((v) => v.paused), { timeout: 10000 }).toBe(true);
  await stage.locator('[data-testid="player-play"]').click();
  await expect.poll(() => video.evaluate((v) => !v.paused)).toBe(true);
  await stage.locator('[data-testid="player-play"]').click();
  await expect.poll(() => video.evaluate((v) => v.paused)).toBe(true);
  await axe(page);
  expect(errors).toEqual([]);
});

test('video that cannot be loaded falls back to script mode and says so; YouTube/Vimeo are not loaded (no iframe)', async ({ page }) => {
  const errors = trackErrors(page);
  await page.addInitScript(FAKE_TTS);
  await withFixtureScene(page, SELF_MEDIA, { serveMedia: false });
  await openLab(page, '?view=cinema&id=fixture-self');
  const stage = page.locator('.efl-stage');
  await expect(stage.locator('[data-testid="video-error"]')).toBeVisible();
  await expect(stage.locator('[data-testid="script-mode"]')).toBeVisible();
  await stage.locator('[data-testid="player-play"]').click();
  await expect(stage.locator('[data-testid="captions"] .efl-captions__en')).not.toHaveText('');

  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await withFixtureScene(page, { provider: 'vimeo', videoId: 'abcDEF12345', allowsSegments: false, license: SELF_MEDIA.license });
  await openLab(page, '?view=cinema&id=fixture-self');
  await expect(stage.locator('[data-testid="provider-pending"]')).toBeVisible();
  await expect(page.locator('iframe')).toHaveCount(0);
  await expect(stage.locator('[data-testid="script-mode"]')).toBeVisible();
  /* the failed media request is the only expected console error */
  expect(errors.filter((e) => !/404|Failed to load resource/.test(e))).toEqual([]);
});

test('mobile: scene list and scene fit the screen (no horizontal scroll) @mobile', async ({ page }) => {
  await page.addInitScript(FAKE_TTS);
  for (const q of ['?view=cinema', '?view=cinema&id=restaurant-a1']) {
    await openLab(page, q);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(over).toBeLessThanOrEqual(0);
  }
  await page.screenshot({ path: '_tests/results/cinema-mobile.png', fullPage: false });
});

/* ---- several voices ------------------------------------------------------- */
const GUY = { name: 'Microsoft Guy Online (Natural) - English (United States)', lang: 'en-US', voiceURI: 'uri-guy', default: false, localService: false };
const JENNY = { name: 'Microsoft Jenny Online (Natural) - English (United States)', lang: 'en-US', voiceURI: 'uri-jenny', default: false, localService: false };
const PLAIN = { name: 'Test Voice', lang: 'en-US', voiceURI: 'test-en-us', default: true, localService: true };
const setVoices = (page, list) => page.addInitScript((l) => { window.__fakeVoices = l; }, list);
const collapse = (arr) => arr.filter((x, i) => i === 0 || JSON.stringify(x) !== JSON.stringify(arr[i - 1]));

/* records, as they happen, each subtitle (speaker + text) and each change
   of the highlighted speaker in the cast list */
const watchSpeakers = (page) => page.evaluate(() => {
  window.__capLog = [];
  window.__castLog = [];
  const caps = document.querySelector('[data-testid="captions"]');
  new MutationObserver(() => {
    const t = caps.querySelector('.efl-captions__en').textContent;
    if (t) { window.__capLog.push([caps.dataset.speaker, caps.querySelector('[data-testid="caption-speaker"]').textContent, t]); }
  }).observe(caps, { subtree: true, childList: true, characterData: true, attributes: true });
  const cast = document.querySelector('[data-testid="cast"]');
  new MutationObserver(() => {
    const cur = cast.querySelector('[aria-current="true"]');
    if (cur) { window.__castLog.push(cur.dataset.character); }
  }).observe(cast, { subtree: true, attributes: true, attributeFilter: ['aria-current'] });
});

test('several voices: waiter and customer keep their own voice, lines follow the dialogue order, switching voice never cancels, subtitles and highlight follow the speaker', async ({ page }) => {
  const errors = trackErrors(page);
  await setVoices(page, [PLAIN, JENNY, GUY]);
  await page.addInitScript(FAKE_TTS);
  await openLab(page, '?view=cinema&id=restaurant-a1');
  const stage = page.locator('.efl-stage');
  await expect(stage.locator('[data-testid="voice-Waiter"]')).toContainText('Microsoft Guy');
  await expect(stage.locator('[data-testid="voice-Laura"]')).toContainText('Microsoft Jenny');
  await expect(stage.locator('[data-testid="voice-Waiter"]')).toContainText(/deducido del nombre|inferred from the name/);
  await expect(stage.locator('[data-testid="voices-fallback"]')).toHaveCount(0);
  await expect(stage.locator('[data-testid="suggested-rate"]')).toContainText('0.8');
  await expect(stage.locator('.efl-player__controls select')).toHaveValue('0.8');
  await watchSpeakers(page);
  await page.evaluate(() => { window.__spoken = []; window.__cancels = 0; });

  await stage.locator('[data-testid="player-play"]').click();
  await expect(stage).toContainText(/Paso guardado en tu progreso|Step saved/, { timeout: 30000 });
  const spoken = await page.evaluate(() => window.__spoken);
  /* order of the dialogue, one voice per character, every line complete */
  expect(spoken.map((x) => x.text)).toEqual(SCENE.cues.map((c) => c.text));
  const voiceOf = { Waiter: 'uri-guy', Laura: 'uri-jenny' };
  expect(spoken.map((x) => x.voiceURI)).toEqual(SCENE.cues.map((c) => voiceOf[c.speaker]));
  expect(spoken.every((x) => x.rate === 0.8)).toBe(true);
  for (let i = 1; i < spoken.length; i++) {
    expect(spoken[i - 1].end).not.toBeNull();
    expect(spoken[i].start).toBeGreaterThanOrEqual(spoken[i - 1].end);   /* each line starts after the previous one ENDED */
  }
  expect(await page.evaluate(() => window.__cancels)).toBe(0);            /* no line was cut when the voice changed */
  /* subtitles: speaker + text for every intervention, in order */
  const caps = collapse(await page.evaluate(() => window.__capLog));
  expect(caps).toEqual(SCENE.cues.map((c) => [c.speaker, `${c.speaker}:`, c.text]));
  expect(collapse(await page.evaluate(() => window.__castLog))).toEqual(collapse(SCENE.cues.map((c) => c.speaker)));
  await expect(stage.locator('.efl-cast__item[data-character="Waiter"]')).toHaveAttribute('aria-current', 'true');  /* last line: waiter */
  await stage.locator('.efl-scene-player--script').screenshot({ path: '_tests/results/cinema-voices-es.png' });

  /* the same voices everywhere: a single line, the Repeat cards, after a reload */
  await page.evaluate(() => { window.__spoken = []; });
  await stage.locator('[data-testid="player-prev"]').click();   /* line 13, Laura */
  await expect.poll(() => page.evaluate(() => window.__spoken.length)).toBe(1);
  expect(await page.evaluate(() => window.__spoken[0])).toMatchObject({ text: SCENE.cues[12].text, voiceURI: 'uri-jenny' });
  await stage.locator('[data-testid="next-step"]').click();
  await page.locator('.efl-stepper [data-step="repeat"]').click();
  await page.evaluate(() => { window.__spoken = []; });
  const lauraCard = stage.locator('.efl-repeat', { hasText: SCENE.cues.find((c) => c.id === 'c5').text });
  await expect(lauraCard.locator('.efl-repeat__who')).toHaveText('Laura:');
  await lauraCard.locator('.efl-btn--audio').click();
  await expect.poll(() => page.evaluate(() => window.__spoken.length)).toBe(1);
  expect(await page.evaluate(() => window.__spoken[0].voiceURI)).toBe('uri-jenny');
  await openLab(page, '?view=cinema&id=restaurant-a1');
  await expect(page.locator('[data-testid="voice-Waiter"]').first()).toContainText('Microsoft Guy');
  expect(errors).toEqual([]);
});

test('a browser with one English voice: honest fallback (shared voice, different pitch), no voice-type claim, the scene still plays completely', async ({ page }) => {
  const errors = trackErrors(page);
  await setVoices(page, [PLAIN]);
  await page.addInitScript(FAKE_TTS);
  await openLab(page, '?view=cinema&id=restaurant-a1');
  const stage = page.locator('.efl-stage');
  await expect(stage.locator('[data-testid="voices-fallback"]')).toBeVisible();
  await expect(stage.locator('[data-testid="voice-Laura"]')).toContainText(/comparte voz|shares a voice/);
  await expect(stage.locator('[data-testid="voice-Waiter"]')).toContainText(/no indica el tipo|does not say what type/);
  await expect(stage.locator('[data-testid="cast"]')).not.toContainText(/deducido del nombre|inferred from the name/);
  await page.evaluate(() => { window.__spoken = []; window.__cancels = 0; });
  await stage.locator('[data-testid="player-play"]').click();
  await expect(stage).toContainText(/Paso guardado en tu progreso|Step saved/, { timeout: 30000 });
  const spoken = await page.evaluate(() => window.__spoken);
  expect(spoken.map((x) => x.text)).toEqual(SCENE.cues.map((c) => c.text));
  const pitchOf = Object.fromEntries(SCENE.cues.map((c, i) => [c.speaker, spoken[i].pitch]));
  expect(pitchOf.Waiter).not.toBe(pitchOf.Laura);
  SCENE.cues.forEach((c, i) => expect(spoken[i].pitch).toBe(pitchOf[c.speaker]));   /* consistent per character */
  expect(await page.evaluate(() => window.__cancels)).toBe(0);
  await axe(page);
  expect(errors).toEqual([]);
});

test('«one voice for everyone» (session only): the same voice for all lines, said in the interface, progress untouched', async ({ page }) => {
  await setVoices(page, [PLAIN, JENNY, GUY]);
  await page.addInitScript(FAKE_TTS);
  await openLab(page, '?view=cinema&id=restaurant-a1');
  const stage = page.locator('.efl-stage');
  const before = await page.evaluate(() => JSON.stringify(window.__efl.store.state.settings));
  await stage.locator('[data-testid="single-voice"]').check();
  await expect(stage.locator('[data-testid="voices-fallback"]')).toContainText(/una sola voz|one voice for everyone/);
  await page.evaluate(() => { window.__spoken = []; });
  await stage.locator('[data-testid="player-play"]').click();
  await expect(stage).toContainText(/Paso guardado en tu progreso|Step saved/, { timeout: 30000 });
  const uris = new Set(await page.evaluate(() => window.__spoken.map((x) => x.voiceURI)));
  expect(uris.size).toBe(1);
  expect(await page.evaluate(() => JSON.stringify(window.__efl.store.state.settings))).toBe(before);
  await stage.locator('[data-testid="single-voice"]').uncheck();
  await expect(stage.locator('[data-testid="voices-fallback"]')).toHaveCount(0);
});

test('pre-recorded voices (licensed, technical fixture): recorded and synthetic lines play in dialogue order; a missing recording falls back to the character voice and says so', async ({ page }) => {
  const errors = trackErrors(page);
  await setVoices(page, [PLAIN, JENNY, GUY]);
  await page.addInitScript(FAKE_TTS);
  await withFixtureScene(page, { provider: 'script' }, {
    mutate: (f) => {
      f.characters[0].recorded = { license: { type: 'test fixture', holder: 'Latent Frontiers tests', url: 'https://example.org/test-fixture', verifiedAt: '2026-11-23' } };
      f.cues[0].audio = 'cinema/audio/fixture/c1-ok.wav';
      f.cues[2].audio = 'cinema/audio/fixture/c3-ok.wav';
      f.cues[3].audio = 'cinema/audio/fixture/c4-missing.wav';
    }
  });
  await openLab(page, '?view=cinema&id=fixture-self');
  const stage = page.locator('.efl-stage');
  await watchSpeakers(page);
  await page.evaluate(() => { window.__spoken = []; window.__cancels = 0; });
  await stage.locator('[data-testid="player-play"]').click();
  await expect(stage).toContainText(/Paso guardado en tu progreso|Step saved/, { timeout: 30000 });
  /* c1 and c3 came from the recordings; c4 (missing file) was spoken by TTS with the waiter's voice */
  const spoken = await page.evaluate(() => window.__spoken);
  const recorded = new Set(['c1', 'c3']);
  expect(spoken.map((x) => x.text)).toEqual(SCENE.cues.filter((c) => !recorded.has(c.id)).map((c) => c.text));
  expect(spoken.find((x) => x.text === SCENE.cues[3].text).voiceURI).toBe('uri-guy');
  await expect(stage.locator('[data-testid="clip-fallback"]')).toBeVisible();
  /* the whole dialogue, recorded or not, was shown in order */
  expect(collapse(await page.evaluate(() => window.__capLog)).map((x) => x[2])).toEqual(SCENE.cues.map((c) => c.text));
  expect(errors.filter((e) => !/404|Failed to load resource/.test(e))).toEqual([]);
});

test('original recordings in Repeat and Remember (licensed, technical fixture): the recorded line plays instead of TTS; a missing one falls back to the character voice and says so', async ({ page }) => {
  const errors = trackErrors(page);
  await setVoices(page, [PLAIN, JENNY, GUY]);
  await page.addInitScript(FAKE_TTS);
  const lic = { type: 'test fixture', holder: 'Latent Frontiers tests', url: 'https://example.org/test-fixture', verifiedAt: '2026-11-24' };
  await withFixtureScene(page, { provider: 'script' }, {
    mutate: (f) => {
      f.characters.forEach((c) => { c.recorded = { license: lic }; });
      f.cues.find((c) => c.id === 'c2').audio = 'cinema/audio/fixture/c2-ok.wav';
      f.cues.find((c) => c.id === 'c5').audio = 'cinema/audio/fixture/c5-missing.wav';
      f.cues.find((c) => c.id === 'c10').audio = 'cinema/audio/fixture/c10-ok.wav';
    }
  });
  const clips = [];
  page.on('request', (r) => { const m = /cinema\/audio\/fixture\/(c\d+)-/.exec(r.url()); if (m) { clips.push(m[1]); } });
  await openLab(page, '?view=cinema&id=fixture-self');
  const stage = page.locator('.efl-stage');
  const c2 = SCENE.cues.find((c) => c.id === 'c2');
  const c5 = SCENE.cues.find((c) => c.id === 'c5');
  await page.locator('.efl-stepper [data-step="repeat"]').click();
  await page.evaluate(() => { window.__spoken = []; });
  /* c2: recorded → the clip plays, nothing is synthesised */
  const card2 = stage.locator('.efl-repeat').filter({ hasText: c2.text });
  const b2 = card2.locator('.efl-btn--audio').first();
  await b2.click();
  await expect.poll(() => clips.includes('c2')).toBe(true);
  await expect(b2).toHaveAttribute('aria-pressed', 'false');
  expect(await page.evaluate(() => window.__spoken.map((x) => x.text))).toEqual([]);
  await expect(card2.locator('[data-testid="clip-fallback-inline"]')).toHaveCount(0);
  /* c5: the file is missing → Laura's synthetic voice, and a notice */
  const card5 = stage.locator('.efl-repeat').filter({ hasText: c5.text });
  await card5.locator('.efl-btn--audio').first().click();
  await expect.poll(() => page.evaluate(() => window.__spoken.map((x) => [x.text, x.voiceURI]))).toEqual([[c5.text, 'uri-jenny']]);
  await expect(card5.locator('[data-testid="clip-fallback-inline"]')).toBeVisible();
  /* Remember: «Hear it in the scene» of "Here you are" plays the waiter's recorded c10 */
  await page.locator('.efl-stepper [data-step="remember"]').click();
  const also = stage.locator('[data-testid="also-useful"]');
  await also.getByRole('button', { name: /Escuchar en la escena|Hear it in the scene/ }).first().click();
  await expect.poll(() => clips.includes('c10')).toBe(true);
  expect(await page.evaluate(() => window.__spoken.map((x) => x.text))).toEqual([c5.text]);
  await axe(page);
  expect(errors.filter((e) => !/404|Failed to load resource/.test(e))).toEqual([]);
});

/* ---- airport-a1, hotel-a2, pharmacy-a2 (scripts, simulated voices) ------- */
const GB_F = { name: 'Google UK English Female', lang: 'en-GB', voiceURI: 'uri-gb-f', default: false, localService: false };
const GB_M = { name: 'Google UK English Male', lang: 'en-GB', voiceURI: 'uri-gb-m', default: false, localService: false };
const ALL_VOICES = [PLAIN, JENNY, GUY, GB_F, GB_M];
const NEW_SCENES = [
  { id: 'airport-a1', voices: { Agent: 'uri-jenny', Daniel: 'uri-guy', Announcer: 'test-en-us' }, rate: '0.8' },
  { id: 'hotel-a2', voices: { Emma: 'uri-gb-f', Mark: 'uri-guy' }, rate: '0.9', british: 'Emma' },
  { id: 'pharmacy-a2', voices: { Pharmacist: 'uri-guy', Sophie: 'uri-gb-f' }, rate: '0.9', british: 'Sophie' }
];

for (const def of NEW_SCENES) {
  test(`${def.id}: five phases in script mode; each character keeps a distinct voice (British character → en-GB voice), dialogue order, synced subtitles; progress v3 and review cards`, async ({ page }) => {
    const errors = trackErrors(page);
    const S = readData(`cinema/scenes/${def.id}.json`);
    await setVoices(page, ALL_VOICES);
    await page.addInitScript(FAKE_TTS);
    await openLab(page, `?view=cinema&id=${def.id}`);
    const stage = page.locator('.efl-stage');
    await expect(page.locator('h2')).toHaveText(S.title);
    await expect(page.locator('[data-testid="scene-accent"]')).toContainText(S.accent);
    if (S.accentNote) { await expect(page.locator('[data-testid="accent-note"]')).toContainText(S.accentNote.es); }
    await expect(page.locator('[data-testid="scene-draft"]')).toBeVisible();
    if (def.british) { await expect(stage.locator(`[data-testid="voice-${def.british}"]`)).toContainText('en-GB'); }
    await expect(stage.locator('.efl-player__controls select')).toHaveValue(def.rate);
    await axe(page);

    /* 1. Watch */
    await watchSpeakers(page);
    await page.evaluate(() => { window.__spoken = []; window.__cancels = 0; });
    await stage.locator('[data-testid="player-play"]').click();
    await expect(stage).toContainText(/Paso guardado en tu progreso|Step saved/, { timeout: 30000 });
    const spoken = await page.evaluate(() => window.__spoken);
    expect(spoken.map((x) => x.text)).toEqual(S.cues.map((c) => c.text));
    expect(spoken.map((x) => x.voiceURI)).toEqual(S.cues.map((c) => def.voices[c.speaker]));
    expect(new Set(Object.values(def.voices)).size).toBe(Object.keys(def.voices).length);   /* distinct voices */
    expect(await page.evaluate(() => window.__cancels)).toBe(0);
    expect(collapse(await page.evaluate(() => window.__capLog))).toEqual(S.cues.map((c) => [c.speaker, `${c.speaker}:`, c.text]));
    await stage.locator('.efl-scene-player--script').screenshot({ path: `_tests/results/cinema-${def.id}-watch.png` });
    await stage.locator('[data-testid="next-step"]').click();

    /* 2–5 */
    await solveExercises(page, stage, S.understand.exercises, 'cin-');
    await stage.locator('[data-testid="next-step"]').click();
    await expect(stage.locator('.efl-repeat')).toHaveCount(S.repeat.cues.length);
    await rateRubric(stage, 3);
    await stage.locator('[data-testid="next-step"]').click();
    await expect(stage.locator('.efl-challenge__prompt')).toHaveText(S.speak.challenge.prompt);
    await recordFor(page, stage);
    await rateRubric(stage, 4);
    await stage.locator('[data-testid="next-step"]').click();
    await expect(stage.locator('[data-testid="also-useful"] .efl-expr')).toHaveCount(S.expressions.length - S.remember.items.length);
    await page.screenshot({ path: `_tests/results/cinema-${def.id}-remember.png`, fullPage: false });
    await solveExercises(page, stage, S.remember.exercises, 'cin-');
    await stage.locator('[data-testid="next-step"]').click();
    await expect(page.locator('[data-testid="scene-complete"]')).toBeVisible();
    const st = await page.evaluate(() => JSON.parse(JSON.stringify(window.__efl.store.state)));
    expect(st.lessons[`cinema:${def.id}`].status).toBe('completed');
    expect(Object.keys(st.srs).filter((k) => k.startsWith(`cin:${def.id}:`)).sort()).toEqual(S.remember.items.map((x) => `cin:${def.id}:${x}`).sort());
    expect(st.version).toBe(3);
    expect(errors).toEqual([]);
  });
}

test('«practise with another accent» (session only): voices change, distinct voices kept, progress and assessment untouched, back to the original after a reload', async ({ page }) => {
  const errors = trackErrors(page);
  await setVoices(page, ALL_VOICES);
  await page.addInitScript(FAKE_TTS);
  await openLab(page, '?view=cinema&id=hotel-a2');
  const stage = page.locator('.efl-stage');
  await expect(stage.locator('[data-testid="voice-Mark"]')).toContainText('Microsoft Guy');
  const progress = () => page.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem(window.__efl.store.key));
    const mem = JSON.parse(JSON.stringify(window.__efl.store.state));
    delete raw.updatedAt; delete mem.updatedAt;
    return { raw: JSON.stringify(raw), mem: JSON.stringify(mem) };
  });
  await page.evaluate(() => window.__efl.store.flushed());
  const before = await progress();
  const sel = stage.locator('[data-testid="practice-accent"]');
  await expect(sel.locator('option')).toHaveText([/Original de la escena|Scene original/, /\(en-US\)/, /\(en-GB\)/]);
  await sel.selectOption('en-GB');
  await expect(stage.locator('[data-testid="voice-Mark"]')).toContainText('Google UK English Male');
  await expect(stage.locator('[data-testid="voice-Emma"]')).toContainText('Google UK English Female');
  await expect(stage.locator('[data-testid="practice-note"]')).toContainText(/no cambian|stay the same/);
  await page.evaluate(() => { window.__spoken = []; });
  await stage.locator('[data-testid="player-next"]').click();   /* line 2: Mark */
  await expect.poll(() => page.evaluate(() => window.__spoken.map((x) => x.voiceURI))).toEqual(['uri-gb-m']);
  await expect(stage.locator('.efl-player__status')).toHaveText(/Fin|End|termin|finish/i);   /* the line is over */
  await page.evaluate(() => window.__efl.store.flushed());     /* any pending write has landed */
  expect(await progress()).toEqual(before);                     /* one line is not «watched»; nothing saved by practising */
  await axe(page);
  await page.reload();
  await expect(page.locator('#efl-app')).toHaveAttribute('data-ready', 'true');
  await expect(page.locator('[data-testid="practice-accent"]')).toHaveValue('');
  await expect(page.locator('[data-testid="voice-Mark"]')).toContainText('Microsoft Guy');
  expect(errors).toEqual([]);
});

