/* REAL YouTube check (opt-in): YT_LIVE=1 npx playwright test youtube-live.spec.js
   Loads the official IFrame API and the chosen pilot video
   (BBC Learning English, «Working with someone new? – 36», i5KWMkGsPOk)
   in a real Chromium. Skipped by default: it needs the network and talks to
   YouTube. The scene is a technical fixture: its lines are placeholders with
   times only, NOT the transcript (that comes from the author). */
import { test, expect } from '@playwright/test';
import { FAKE_TTS, trackErrors, openLab, readData } from './helpers.js';

test.skip(!process.env.YT_LIVE, 'real YouTube check: run with YT_LIVE=1');

const BASE = readData('cinema/scenes/restaurant-a1.json');
const INDEX = readData('cinema/index.json');
const ID = 'live-check';
const VID = 'i5KWMkGsPOk';

test('real YouTube: consent gate, official player (nocookie), real playback, line repetition pauses at the end, captions on/off', async ({ page }) => {
  test.setTimeout(120000);
  const errors = trackErrors(page);
  const fixture = JSON.parse(JSON.stringify(BASE));
  Object.assign(fixture, { id: ID, title: 'Live technical check (not content)', level: 'B1', accent: 'en-GB' });
  /* placeholder lines: 4 s each from 0:10, only to drive the controls */
  fixture.cues = fixture.cues.map((c, i) => ({ ...c, start: 10 + i * 4, end: 13.5 + i * 4, text: `[placeholder line ${i + 1}]`, es: '' }));
  fixture.media = {
    provider: 'youtube-nocookie', videoId: VID, url: `https://www.youtube.com/watch?v=${VID}`,
    videoTitle: 'Working with someone new? – 36 – English at Work',
    channel: { name: 'BBC Learning English', url: 'https://www.youtube.com/@bbclearningenglish' },
    embeddable: { checkedAt: '2026-11-24' }, allowsSegments: true, ownCaptions: false,
    transcript: { source: 'author-verified', verifiedBy: 'live check (placeholder)', verifiedAt: '2026-11-24' },
    license: { type: 'youtube-standard', holder: 'BBC Learning English', url: `https://www.youtube.com/watch?v=${VID}`, verifiedAt: '2026-11-24' }
  };
  await page.route('**/data/cinema/index.json', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ scenes: [...INDEX.scenes, { id: ID, title: fixture.title, level: 'B1', topic: 'work', minutes: 5, status: 'available', accent: 'en-GB', provider: 'youtube-nocookie' }] }) }));
  await page.route(`**/data/cinema/scenes/${ID}.json`, (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(fixture) }));
  await page.addInitScript(FAKE_TTS);
  const hosts = [];
  page.on('request', (r) => { const u = new URL(r.url()); if (!/127\.0\.0\.1|localhost|fonts\.g/.test(u.host)) { hosts.push(u.host); } });

  await openLab(page, `?view=cinema&id=${ID}`);
  const stage = page.locator('.efl-stage');
  await expect(stage.locator('[data-testid="yt-consent"]')).toBeVisible();
  await page.waitForLoadState('networkidle');   /* nothing may reach YouTube before consent */
  expect(hosts).toEqual([]);

  await stage.locator('[data-testid="yt-load"]').click();
  const frame = stage.locator('iframe');
  await expect(frame).toHaveCount(1, { timeout: 30000 });
  const src1 = await frame.getAttribute('src');
  expect(src1).toMatch(new RegExp(`^https://www\\.youtube-nocookie\\.com/embed/${VID}\\?`));
  expect(src1).toMatch(/cc_load_policy=1/);
  expect(src1).not.toMatch(/autoplay=1/);
  await expect(stage.locator('[data-testid="video-status"]')).toHaveText(/Listo|Ready/, { timeout: 30000 });

  /* line repetition: real playback starts, then pauses at the end of the line */
  const play = stage.locator('[data-testid="player-play"]');
  await stage.locator('[data-testid="player-repeat"]').click();
  await expect(play).toHaveAttribute('aria-pressed', 'true', { timeout: 30000 });
  const startedAt = Date.now();
  await expect(play).toHaveAttribute('aria-pressed', 'false', { timeout: 30000 });
  const playedMs = Date.now() - startedAt;
  await expect(stage.locator('[data-testid="video-status"]')).toContainText('1');
  await page.screenshot({ path: '_tests/results/youtube-live-watch.png' });

  /* captions off: the player is re-created with cc_load_policy=0 */
  await stage.locator('[data-testid="yt-captions"]').click();
  await expect.poll(async () => (await stage.locator('iframe').getAttribute('src')) || '', { timeout: 30000 }).toMatch(/cc_load_policy=0/);
  await expect(stage.locator('[data-testid="video-status"]')).toHaveText(/Listo|Ready/, { timeout: 30000 });

  console.log(JSON.stringify({ src1, playedMs, hosts: [...new Set(hosts)].sort(), errors }));
});

test('real YouTube: the author timing tool loads the chosen video, stamps a time and plays a line', async ({ page }) => {
  test.setTimeout(120000);
  const errors = trackErrors(page);
  const missing = [];
  page.on('response', (r) => { if (r.status() >= 400) { missing.push(`${r.status()} ${r.url()}`); } });
  await page.goto('english/_tools/yt-timing.html');
  await page.locator('[data-testid="src"]').fill('A\nTechnical line one.\n\nB\nTechnical line two.');
  await page.locator('[data-testid="parse"]').click();
  await page.locator('[data-testid="load"]').click();
  await expect(page.locator('[data-testid="msg"]')).toHaveText('Vídeo listo.', { timeout: 30000 });
  await expect(page.locator('iframe')).toHaveAttribute('src', /^https:\/\/www\.youtube-nocookie\.com\/embed\/i5KWMkGsPOk\?/);
  /* paused: Space records nothing */
  await page.locator('h1').click();
  await page.keyboard.press('Space');
  await expect(page.locator('[data-testid="msg"]')).toContainText('en pausa');
  await expect(page.locator('[data-testid="t-1"]')).toHaveText('—–—');
  /* playing (own button, focus stays on the page): two presses = two increasing real times, one line each */
  await page.locator('[data-testid="playpause"]').click();
  await expect(page.locator('[data-testid="playpause"]')).toHaveText('⏸ Pausa', { timeout: 30000 });
  const secs = async () => { const m = /^(\d+):([\d.]+)$/.exec(await page.locator('[data-testid="now"]').textContent()); return m ? Number(m[1]) * 60 + Number(m[2]) : 0; };
  await expect.poll(secs, { timeout: 30000 }).toBeGreaterThan(0.5);
  await page.keyboard.press('Space');
  const first = await secs();
  await expect.poll(secs, { timeout: 30000 }).toBeGreaterThan(first + 1);
  await page.keyboard.press('Space');
  const t1 = await page.locator('[data-testid="t-1"]').textContent();
  const t2 = await page.locator('[data-testid="t-2"]').textContent();
  const start = (x) => { const m = /^(\d+):([\d.]+)–/.exec(x); return Number(m[1]) * 60 + Number(m[2]); };
  expect(start(t2)).toBeGreaterThan(start(t1));
  await page.locator('[data-testid="playpause"]').click();
  await expect(page.locator('[data-testid="playpause"]')).toHaveText('▶ Reproducir', { timeout: 30000 });
  await page.locator('[data-testid="goto"]').fill('1:00');
  await page.locator('[data-testid="go"]').click();
  await expect.poll(async () => page.locator('[data-testid="now"]').textContent(), { timeout: 30000 }).toMatch(/^1:0/);
  console.log(JSON.stringify({ t1, t2 }));
  await page.screenshot({ path: '_tests/results/youtube-live-timing-tool.png' });
  console.log(JSON.stringify({ missing, errors }));
  /* nothing of ours may be missing (404s inside YouTube's own frame are not ours) */
  expect(missing.filter((m) => /127\.0\.0\.1|localhost/.test(m))).toEqual([]);
});

test('real YouTube: pilot review screen — load, «Ir cerca», mark a start and an end with the real player', async ({ page }) => {
  test.setTimeout(120000);
  const errors = trackErrors(page);
  await page.goto('english/_tools/pilot-review.html?pilot=work-new-colleague-b1');
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true');
  await page.locator('[data-testid="load"]').click();
  await expect(page.locator('[data-testid="msg"]')).toHaveText('Vídeo listo.', { timeout: 30000 });
  await expect(page.locator('iframe')).toHaveAttribute('src', /^https:\/\/www\.youtube-nocookie\.com\/embed\/i5KWMkGsPOk\?/);
  await page.locator('[data-testid="near-c5"]').click();
  await expect.poll(async () => page.locator('[data-testid="now"]').textContent(), { timeout: 30000 }).toMatch(/^0:2\d/);
  await page.locator('[data-testid="playpause"]').click();
  await expect(page.locator('[data-testid="playpause"]')).toHaveText('⏸ Pausa', { timeout: 30000 });
  await page.locator('[data-testid="start-c5"]').click();
  const secs = async () => { const m = /^(\d+):([\d.]+)$/.exec(await page.locator('[data-testid="now"]').textContent()); return Number(m[1]) * 60 + Number(m[2]); };
  const s0 = await secs();
  await expect.poll(secs, { timeout: 30000 }).toBeGreaterThan(s0 + 1);
  await page.locator('[data-testid="end-c5"]').click();
  await page.locator('[data-testid="playpause"]').click();
  const times = await page.locator('[data-testid="times-c5"]').textContent();
  expect(times).toMatch(/^0:\d\d\.\d–0:\d\d\.\d$/);
  await page.screenshot({ path: '_tests/results/youtube-live-pilot-review.png' });
  /* leave no trace of this check in the author's draft */
  await page.evaluate(() => localStorage.clear());
  console.log(JSON.stringify({ times, errors }));
});
