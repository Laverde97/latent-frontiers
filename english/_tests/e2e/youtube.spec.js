/* Cinema English on YouTube: official IFrame player, click-to-load privacy,
   segment repetition through the API, captions on/off, not-embeddable
   fallback, five phases with progress v3.
   No request ever reaches YouTube or Google: the IFrame API is replaced by a
   simulated `YT` (same public surface: Player, seekTo, playVideo,
   pauseVideo, getCurrentTime, onReady / onStateChange / onError) and every
   other YouTube request (youtube, youtube-nocookie, ytimg, googlevideo,
   doubleclick) is aborted and makes the test fail.
   The scene is a technical fixture built from the restaurant script; it is
   not content and its videoId is fake. */
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { FAKE_TTS, trackErrors, openLab, readData, solveExercises, rateRubric, recordFor } from './helpers.js';

const BASE = readData('cinema/scenes/restaurant-a1.json');
const INDEX = readData('cinema/index.json');
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const ID = 'fixture-video';   /* no «youtube» in the id: the stored state must not mention YouTube */

const media = (videoId) => ({
  provider: 'youtube-nocookie', videoId, url: `https://www.youtube.com/watch?v=${videoId}`,
  videoTitle: 'Technical fixture video (not content)',
  channel: { name: 'Fixture Channel', url: 'https://www.youtube.com/@fixture-channel' },
  embeddable: { checkedAt: '2026-11-24' }, allowsSegments: true, ownCaptions: false,
  transcript: { source: 'author-verified', verifiedBy: 'tests', verifiedAt: '2026-11-24' },
  license: { type: 'youtube-standard', holder: 'Fixture Channel', url: `https://www.youtube.com/watch?v=${videoId}`, verifiedAt: '2026-11-24' }
});

/* the simulated IFrame API (runs in the page) */
const FAKE_YT = `
(() => {
  const S = { UNSTARTED: -1, ENDED: 0, PLAYING: 1, PAUSED: 2, BUFFERING: 3, CUED: 5 };
  window.__yt = { created: [], calls: [] };
  class Player {
    constructor(el, opts) {
      this.opts = opts; this.t = (opts.playerVars && opts.playerVars.start) || 0; this.state = S.UNSTARTED; this.rate = 1; this.timer = 0;
      const frame = document.createElement('div');
      frame.setAttribute('data-testid', 'yt-fake-iframe');
      frame.setAttribute('data-host', opts.host || '');
      frame.textContent = 'simulated YouTube player';
      frame.style.cssText = 'color:#fff;background:#111;';
      el.replaceWith(frame);
      this.frame = frame;
      window.__yt.created.push({ host: opts.host, videoId: opts.videoId, playerVars: opts.playerVars });
      window.__yt.player = this;
      setTimeout(() => {
        opts.events.onReady({ target: this });
        if (/^NOEMBED/.test(opts.videoId)) { opts.events.onError({ target: this, data: 150 }); }
      }, 30);
    }
    set(st) { this.state = st; this.opts.events.onStateChange({ target: this, data: st }); }
    playVideo() {
      window.__yt.calls.push(['playVideo', this.t]);
      if (this.state === S.PLAYING) { return; }
      const speed = window.__ytSpeed || 1;
      this.timer = setInterval(() => {
        this.t += 0.05 * this.rate * speed;
        if (this.t >= window.__ytDuration) { this.t = window.__ytDuration; clearInterval(this.timer); this.set(S.ENDED); }
      }, 50);
      this.set(S.PLAYING);
    }
    pauseVideo() { window.__yt.calls.push(['pauseVideo', this.t]); clearInterval(this.timer); if (this.state === S.PLAYING) { this.set(S.PAUSED); } }
    seekTo(s) { window.__yt.calls.push(['seekTo', s]); this.t = s; }
    getCurrentTime() { return this.t; }
    getPlayerState() { return this.state; }
    getAvailablePlaybackRates() { return [0.75, 1, 1.25]; }
    setPlaybackRate(r) { window.__yt.calls.push(['setPlaybackRate', r]); this.rate = r; }
    destroy() { window.__yt.calls.push(['destroy']); clearInterval(this.timer); this.frame.remove(); }
  }
  window.YT = { Player, PlayerState: S };
  if (typeof window.onYouTubeIframeAPIReady === 'function') { window.onYouTubeIframeAPIReady(); }
})();`;

async function withYouTubeScene(page, videoId = 'FIXTUREvid1') {
  const fixture = { ...JSON.parse(JSON.stringify(BASE)), id: ID, title: 'YouTube technical fixture (not content)', level: 'B1', accent: 'en-GB', media: media(videoId) };
  const net = { api: 0, blocked: [] };
  await page.route(/^https:\/\/([a-z0-9-]+\.)*(youtube|youtube-nocookie|ytimg|googlevideo|doubleclick)\.com\//, (route) => {
    const url = route.request().url();
    if (url === 'https://www.youtube.com/iframe_api') { net.api += 1; return route.fulfill({ contentType: 'text/javascript', body: FAKE_YT }); }
    net.blocked.push(url);
    return route.abort();
  });
  await page.route('**/data/cinema/index.json', (route) => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({ scenes: [...INDEX.scenes, { id: ID, title: fixture.title, level: 'B1', topic: 'restaurant', minutes: 5, status: 'available', accent: 'en-GB', provider: 'youtube-nocookie' }] })
  }));
  await page.route(`**/data/cinema/scenes/${ID}.json`, (route) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(fixture) }));
  await page.addInitScript((d) => { window.__ytDuration = d; }, BASE.cues[BASE.cues.length - 1].end + 0.5);
  await page.addInitScript(FAKE_TTS);
  return { fixture, net };
}

async function axe(page) {
  const r = await new AxeBuilder({ page }).include('#efl-app').withTags(AXE_TAGS).analyze();
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' ')}`)).toEqual([]);
}

test('YouTube: nothing is requested before the learner agrees; credits and terms visible; official player with the nocookie host and no autoplay', async ({ page }) => {
  const errors = trackErrors(page);
  const { net } = await withYouTubeScene(page);
  await openLab(page, '?view=cinema');
  await expect(page.locator(`[data-testid="provider-${ID}"]`)).toContainText(/YouTube/);
  await openLab(page, `?view=cinema&id=${ID}`);
  const stage = page.locator('.efl-stage');
  await expect(stage.locator('[data-testid="yt-title"]')).toHaveText('Technical fixture video (not content)');
  await expect(stage.locator('[data-testid="yt-channel"]')).toHaveAttribute('href', 'https://www.youtube.com/@fixture-channel');
  await expect(stage.locator('[data-testid="yt-link"]')).toHaveAttribute('href', 'https://www.youtube.com/watch?v=FIXTUREvid1');
  await expect(stage.locator('[data-testid="yt-terms"]')).toContainText(/Condiciones de servicio de YouTube|YouTube's Terms of Service/);
  await expect(stage.locator('[data-testid="yt-terms"]')).toContainText(/no sustituye su autorización|does not replace their permission/);
  await expect(stage.locator('[data-testid="yt-consent"]')).toContainText(/youtube-nocookie/);
  await expect(stage.locator('[data-testid="script-mode"]')).toHaveCount(0);
  await axe(page);
  expect(net.api).toBe(0);
  expect(await page.evaluate(() => typeof window.YT)).toBe('undefined');

  await stage.locator('[data-testid="yt-load"]').click();
  await expect(stage.locator('[data-testid="yt-fake-iframe"]')).toHaveAttribute('data-host', 'https://www.youtube-nocookie.com');
  await expect(stage.locator('[data-testid="video-status"]')).toHaveText(/Listo|Ready/);
  const created = await page.evaluate(() => window.__yt.created);
  expect(created).toHaveLength(1);
  expect(created[0]).toMatchObject({ videoId: 'FIXTUREvid1', playerVars: { autoplay: 0, playsinline: 1, rel: 0, cc_load_policy: 1, cc_lang_pref: 'en' } });
  expect(net.api).toBe(1);
  await axe(page);
  await page.screenshot({ path: '_tests/results/youtube-watch.png', fullPage: false });
  expect(net.blocked).toEqual([]);
  expect(errors).toEqual([]);
});

test('YouTube: line repetition seeks to the start and pauses at the end (official API only); captions on/off re-create the player', async ({ page }) => {
  const errors = trackErrors(page);
  const { net } = await withYouTubeScene(page);
  await openLab(page, `?view=cinema&id=${ID}`);
  const stage = page.locator('.efl-stage');
  await stage.locator('[data-testid="yt-load"]').click();
  await expect(stage.locator('[data-testid="video-status"]')).toHaveText(/Listo|Ready/);

  /* «repeat line» on the first line: seekTo(start) + play, pause at its end */
  const c1 = BASE.cues[0];
  await stage.locator('[data-testid="player-repeat"]').click();
  await expect.poll(() => page.evaluate(() => window.__yt.calls.filter((c) => c[0] === 'pauseVideo').length), { timeout: 15000 }).toBe(1);
  const calls = await page.evaluate(() => window.__yt.calls);
  expect(calls[0]).toEqual(['seekTo', c1.start]);
  expect(calls[1][0]).toBe('playVideo');
  const pausedAt = calls.find((c) => c[0] === 'pauseVideo')[1];
  expect(pausedAt).toBeGreaterThanOrEqual(c1.end);
  expect(pausedAt).toBeLessThan(c1.end + 0.5);
  /* «next» goes to the following line */
  await stage.locator('[data-testid="player-next"]').click();
  await expect.poll(() => page.evaluate(() => window.__yt.calls.filter((c) => c[0] === 'seekTo').map((c) => c[1]))).toEqual([c1.start, BASE.cues[1].start]);
  await expect(stage.locator('[data-testid="video-status"]')).toContainText(/2/);
  await page.evaluate(() => window.__yt.player.pauseVideo());
  /* speed: only the rates the video offers */
  expect(await stage.locator('.efl-player__controls select option[value="1.2"]').isDisabled()).toBe(true);

  /* captions off: a new player with cc_load_policy 0 */
  await stage.locator('[data-testid="yt-captions"]').click();
  await expect(stage.locator('[data-testid="yt-captions"]')).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(() => page.evaluate(() => window.__yt.created.map((c) => c.playerVars.cc_load_policy))).toEqual([1, 0]);
  expect(await page.evaluate(() => window.__yt.calls.some((c) => c[0] === 'destroy'))).toBe(true);
  await stage.locator('[data-testid="yt-captions"]').click();
  await expect.poll(() => page.evaluate(() => window.__yt.created.map((c) => c.playerVars.cc_load_policy))).toEqual([1, 0, 1]);
  expect(net.blocked).toEqual([]);
  expect(errors).toEqual([]);
});

test('YouTube: a video that cannot be embedded gives the official link and «come back to answer»; Watch is saved; never script mode', async ({ page }) => {
  const errors = trackErrors(page);
  const { net } = await withYouTubeScene(page, 'NOEMBED150x');
  await openLab(page, `?view=cinema&id=${ID}`);
  const stage = page.locator('.efl-stage');
  await stage.locator('[data-testid="yt-load"]').click();
  const fb = stage.locator('[data-testid="yt-fallback"]');
  await expect(fb).toContainText(/no permite ver este vídeo dentro de otras páginas|does not allow this video to be played on other websites/);
  await expect(fb).toContainText(/vuelve aquí para responder|come back here to answer/);
  const open = stage.locator('[data-testid="yt-open"]');
  await expect(open).toHaveAttribute('href', 'https://www.youtube.com/watch?v=NOEMBED150x');
  await expect(open).toHaveAttribute('target', '_blank');
  await expect(open).toHaveAttribute('rel', /noopener/);
  await expect(stage.locator('[data-testid="script-mode"]')).toHaveCount(0);
  await expect(stage.locator('[data-testid="yt-fake-iframe"]')).toHaveCount(0);
  await axe(page);
  /* the test does not open YouTube: the click is kept inside the page */
  await page.evaluate(() => document.addEventListener('click', (e) => { if (e.target.closest('[data-testid="yt-open"]')) { e.preventDefault(); } }, true));
  await expect(stage.locator('[data-testid="mark-watched"]')).toBeDisabled();
  await open.click();
  await stage.locator('[data-testid="mark-watched"]').click();
  await expect(stage.locator('[data-testid="next-step"]')).toBeEnabled();
  const rec = await page.evaluate((l) => JSON.parse(JSON.stringify(window.__efl.store.state.lessons[l])), `cinema:${ID}`);
  expect(rec.activities.watch.attempts).toBe(1);
  expect(net.blocked).toEqual([]);
  expect(errors).toEqual([]);
});

test('YouTube: five phases — clips that support each answer, original lines in Repeat, progress v3, attempts and review cards', async ({ page }) => {
  test.setTimeout(240000);
  const errors = trackErrors(page);
  const { fixture, net } = await withYouTubeScene(page);
  await page.addInitScript(() => { window.__ytSpeed = 25; });
  await openLab(page, `?view=cinema&id=${ID}`);
  const stage = page.locator('.efl-stage');

  /* 1. Watch: the whole video plays, Watch is saved on «ended» */
  await stage.locator('[data-testid="yt-load"]').click();
  await expect(stage.locator('[data-testid="video-status"]')).toHaveText(/Listo|Ready/);
  await stage.locator('[data-testid="player-play"]').click();
  await expect(stage).toContainText(/Paso guardado en tu progreso|Step saved/, { timeout: 30000 });
  await stage.locator('[data-testid="next-step"]').click();

  /* 2. Understand: consent is remembered for the session; each detail
        question has the clip that supports its answer */
  await expect(stage.locator('[data-testid="yt-consent"]')).toHaveCount(0);
  await expect(stage.locator('[data-testid="video-status"]')).toHaveText(/Listo|Ready/);
  const detail = fixture.understand.exercises.filter((e) => e.cue);
  await expect(stage.locator('[data-testid="yt-clips"] li')).toHaveCount(detail.length);
  const u2 = detail[0];
  const k = fixture.cues.findIndex((c) => c.id === u2.cue);
  await page.evaluate(() => { window.__ytSpeed = 1; window.__yt.calls = []; });
  await stage.locator(`[data-testid="clip-${u2.cue}"]`).click();
  await expect.poll(() => page.evaluate(() => window.__yt.calls.find((c) => c[0] === 'seekTo'))).toEqual(['seekTo', fixture.cues[k].start]);
  await page.evaluate(() => { window.__ytSpeed = 25; window.__yt.player.pauseVideo(); });
  await solveExercises(page, stage, fixture.understand.exercises, 'cin-');
  await stage.locator('[data-testid="next-step"]').click();

  /* 3. Repeat: each line can be watched in the original video */
  await expect(stage.locator('.efl-repeat')).toHaveCount(fixture.repeat.cues.length);
  await expect(stage.locator('.efl-yt__line [data-testid^="clip-"]')).toHaveCount(fixture.repeat.cues.length);
  await page.evaluate(() => { window.__yt.calls = []; });
  const r0 = fixture.repeat.cues[0];
  await stage.locator(`[data-testid="clip-${r0}"]`).click();
  await expect.poll(() => page.evaluate(() => window.__yt.calls.find((c) => c[0] === 'seekTo'))).toEqual(['seekTo', fixture.cues.find((c) => c.id === r0).start]);
  await rateRubric(stage, 3);
  await stage.locator('[data-testid="next-step"]').click();

  /* 4–5 */
  await recordFor(page, stage);
  await rateRubric(stage, 4);
  await stage.locator('[data-testid="next-step"]').click();
  await solveExercises(page, stage, fixture.remember.exercises, 'cin-');
  await stage.locator('[data-testid="next-step"]').click();
  await expect(page.locator('[data-testid="scene-complete"]')).toBeVisible();
  const st = await page.evaluate(() => JSON.parse(JSON.stringify(window.__efl.store.state)));
  expect(st.version).toBe(3);
  expect(st.lessons[`cinema:${ID}`].status).toBe('completed');
  expect(Object.values(st.lessons[`cinema:${ID}`].activities).every((a) => a.attempts >= 1)).toBe(true);
  expect(Object.keys(st.srs).filter((x) => x.startsWith(`cin:${ID}:`)).sort()).toEqual(fixture.remember.items.map((x) => `cin:${ID}:${x}`).sort());
  /* the consent is never stored */
  expect(JSON.stringify(st)).not.toMatch(/youtube/i);
  expect(net.blocked).toEqual([]);
  expect(errors).toEqual([]);
});

test('scene list filters by topic and accent (session only)', async ({ page }) => {
  const errors = trackErrors(page);
  await page.addInitScript(FAKE_TTS);
  await openLab(page, '?view=cinema');
  await page.locator('[data-testid="filter-accent"]').selectOption('en-US');
  const usIds = INDEX.scenes.filter((s) => s.accent === 'en-US').map((s) => s.id);
  await expect(page.locator('.efl-scene-card')).toHaveCount(usIds.length);
  await page.locator('[data-testid="filter-topic"]').selectOption('hotel');
  await expect(page.locator('.efl-scene-card')).toHaveCount(1);
  await expect(page.locator('[data-testid="scene-hotel-a2"]')).toBeVisible();
  await page.locator('[data-testid="filter-topic"]').selectOption('restaurant');
  await expect(page.locator('[data-testid="no-scenes"]')).toBeVisible();
  await axe(page);
  expect(errors).toEqual([]);
});

test('author timing tool (local only): parses the pasted transcript, flags doubtful lines, stamps times from the official player, copies a table', async ({ page }) => {
  const errors = trackErrors(page);
  const net = { api: 0, blocked: [] };
  await page.route(/^https:\/\/([a-z0-9-]+\.)*(youtube|youtube-nocookie|ytimg|googlevideo|doubleclick)\.com\//, (route) => {
    const url = route.request().url();
    if (url === 'https://www.youtube.com/iframe_api') { net.api += 1; return route.fulfill({ contentType: 'text/javascript', body: FAKE_YT }); }
    net.blocked.push(url);
    return route.abort();
  });
  await page.goto('english/_tools/yt-timing.html');
  /* technical text, same layout as a YouTube description transcript */
  await page.locator('[data-testid="src"]').fill('Intro text\n\nTRANSCRIPT\n\nAlice\nFirst technical line.\n\nBob   \nSecond line… err, with a pause.\n\nAlice: Third line.');
  await page.locator('[data-testid="parse"]').click();
  await expect(page.locator('#list li')).toHaveCount(3);
  await expect(page.locator('#list li.doubt')).toHaveCount(1);
  expect(net.api).toBe(0);
  await page.locator('[data-testid="load"]').click();
  await expect(page.locator('[data-testid="msg"]')).toHaveText('Vídeo listo.');
  const at = (s) => page.evaluate((x) => window.__yt.player.seekTo(x), s);
  await at(5);
  await page.locator('h1').click();
  await page.keyboard.press('Space');
  await at(9.3);
  await page.keyboard.press('Space');
  await at(12);
  await page.locator('[data-testid="endseg"]').click();
  await expect(page.locator('[data-testid="t-1"]')).toHaveText('0:05.0–0:09.2');
  await expect(page.locator('[data-testid="t-2"]')).toHaveText('0:09.3–0:12.0');
  await page.locator('[data-testid="copy"]').click();
  const out = await page.locator('[data-testid="out"]').inputValue();
  expect(out).toContain('Tramo: 0:05.0–0:12.0 (7.0 s)');
  expect(out).toContain('| 1 | 5.0 | 9.2 | Alice | First technical line. |  |');
  expect(out).toContain('| 2 | 9.3 | 12.0 | Bob | Second line… err, with a pause. | sí |');
  expect(out).not.toContain('Third line');
  expect(net.blocked).toEqual([]);
  expect(errors).toEqual([]);
});

test('author timing tool: mark only a stretch — start here, own play/pause (Space keeps marking), go to m:ss, a skipped line inside the stretch is kept with «?»', async ({ page }) => {
  const errors = trackErrors(page);
  await page.route(/^https:\/\/([a-z0-9-]+\.)*(youtube|youtube-nocookie|ytimg|googlevideo|doubleclick)\.com\//, (route) => (route.request().url() === 'https://www.youtube.com/iframe_api'
    ? route.fulfill({ contentType: 'text/javascript', body: FAKE_YT }) : route.abort()));
  await page.goto('english/_tools/yt-timing.html');
  await page.locator('[data-testid="src"]').fill('Alice\nLine one.\n\nBob\nLine two… err.\n\nAlice\nLine three.\n\nBob\nLine four.\n\nAlice\nLine five.');
  await page.locator('[data-testid="parse"]').click();
  await page.locator('[data-testid="load"]').click();
  await expect(page.locator('[data-testid="msg"]')).toHaveText('Vídeo listo.');
  /* go to m:ss */
  await page.locator('[data-testid="goto"]').fill('1:05');
  await page.locator('[data-testid="go"]').click();
  expect(await page.evaluate(() => window.__yt.player.getCurrentTime())).toBe(65);
  /* own play / pause; Space right after it marks (it does not pause the video) */
  await page.locator('[data-testid="here-2"]').click();
  await page.locator('[data-testid="playpause"]').click();
  await expect(page.locator('[data-testid="playpause"]')).toHaveText('⏸ Pausa');
  await page.locator('[data-testid="playpause"]').click();
  await page.evaluate(() => window.__yt.player.seekTo(70));
  await page.keyboard.press('Space');
  await expect(page.locator('[data-testid="t-2"]')).toHaveText(/^1:10\.0–/);
  /* skip line 3, mark line 4; Space with the focus on a just-clicked button still marks */
  await page.locator('[data-testid="here-4"]').click();
  await page.evaluate(() => window.__yt.player.seekTo(80));
  await page.locator('[data-testid="endseg"]').focus();
  await page.keyboard.press('Space');
  await page.evaluate(() => window.__yt.player.seekTo(84.5));
  await page.locator('[data-testid="endseg"]').click();
  await page.locator('[data-testid="copy"]').click();
  const out = await page.locator('[data-testid="out"]').inputValue();
  expect(out).toContain('Tramo: 1:10.0–1:24.5 (14.5 s)');
  expect(out).not.toContain('Line one.');
  expect(out).not.toContain('Line five.');
  expect(out).toContain('| 2 | 70.0 | ? | Bob | Line two… err. | sí |');
  expect(out).toContain('| 3 | ? | ? | Alice | Line three. | sí |');
  expect(out).toContain('| 4 | 80.0 | 84.5 | Bob | Line four. |  |');
  expect(errors).toEqual([]);
});
