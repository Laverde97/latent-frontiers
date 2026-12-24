/* LIVE check of real sources (uses the internet; never part of the normal
   suite). TED: opens the activity in the local preview, clicks «load», plays
   the official embedded player and measures whether time advances. VOA: its
   robots.txt keeps automated clients out of /embed/, so only the public
   lesson page is opened and its own player is used.
   A playing media element is a PLAYER EVENT: it does not prove that a person
   heard anything.
   Usage: LIVE_BASE=http://127.0.0.1:8766/latent-frontiers/ node _tests/live-video.mjs <scene id | exam:<level>:<form>>… */
import { chromium } from '@playwright/test';
import { readFileSync } from 'node:fs';

const BASE = process.env.LIVE_BASE || 'http://127.0.0.1:8766/latent-frontiers/';
const json = (p) => JSON.parse(readFileSync(new URL(`../_drafts/data/${p}.json`, import.meta.url), 'utf8'));
/* "exam:b1:A" = the assessment video of that form; its player is opened directly */
const scene = (id) => { const [k, x, f] = id.split(':'); if (k !== 'exam') { return json(`cinema/scenes/${id}`); } const X = json(`assessment/exams/${x}`); return { level: X.level, exam: true, media: X.sections.find((s) => s.id === 'listening').forms.find((y) => y.id === f).video.media }; };
const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM_PATH || undefined, args: ['--autoplay-policy=no-user-gesture-required'] });

const media = (frame) => frame.evaluate(() => { const v = [...document.querySelectorAll('video, audio')].sort((a, b) => b.readyState - a.readyState)[0]; return v ? { t: v.currentTime, ready: v.readyState, paused: v.paused, muted: v.muted, volume: v.volume, duration: Math.round(v.duration) || null, error: v.error ? v.error.code : null } : null; }).catch(() => null);
const best = async (page, host) => { for (const f of page.frames().filter((x) => x.url().includes(host))) { const m = await media(f); if (m) { return { f, m }; } } return null; };

async function check(id) {
  const S = scene(id);
  const ted = S.media.embed && S.media.embed.src.includes('embed.ted.com');
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
  page.setDefaultTimeout(15000);
  const out = { id, level: S.level, how: ted ? (S.exam ? 'official player opened directly' : 'embedded player in the app') : 'publisher page (link-out)' };
  try {
    if (ted && S.exam) { await page.goto(S.media.embed.src, { waitUntil: 'domcontentloaded' }); }
    else if (ted) {
      await page.goto(`${BASE}english/index.html?view=cinema&id=${id}`);
      await page.locator('#efl-app[data-ready="true"]').waitFor();
      await page.locator('[data-testid="wv-load"]').click();
    } else { const r = await page.goto(S.media.url, { waitUntil: 'domcontentloaded' }); out.http = r.status(); }
    const host = ted ? 'embed.ted.com' : 'voanews.com';
    await page.waitForTimeout(6000);
    for (const f of page.frames().filter((x) => x.url().includes(host))) {
      const b = f.locator('button[aria-label*="play" i], button[title*="play" i], .c-mmp__poster, .c-mmp__big_play_btn, .c-mmp__cp-btn--play, .vjs-big-play-button').first();
      if (await b.count()) { await b.click({ timeout: 4000 }).catch(() => {}); }
    }
    await page.waitForTimeout(5000);
    let a = await best(page, host);
    if (a && a.m.paused) { await a.f.evaluate(() => { const v = document.querySelector('video'); return v && v.play().catch(() => {}); }); await page.waitForTimeout(4000); a = await best(page, host); }
    await page.waitForTimeout(5000);
    const b = await best(page, host);
    Object.assign(out, a && b ? { advanced: Math.round((b.m.t - a.m.t) * 10) / 10, at: Math.round(b.m.t), duration: b.m.duration, muted: b.m.muted, volume: b.m.volume, error: b.m.error, played: b.m.t - a.m.t > 2 } : { played: false, note: 'no media element found' });
  } catch (e) { Object.assign(out, { played: false, note: e.message.split('\n')[0] }); }
  await page.context().close();
  return out;
}
const results = await Promise.all(process.argv.slice(2).map(check));
for (const r of results) { console.log(JSON.stringify(r)); }
await browser.close();
