/* Walks the first day, a return after a break and the exam entry of one
   learner per level, on desktop and phone, and measures each screen:
   horizontal overflow, small touch targets, text size, words per screen.
   Isolated profiles and simulated speech. Local preview with drafts:
   EFL_BASE=http://127.0.0.1:4291/latent-frontiers/ node _tests/journey.mjs [folder for screenshots] */
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { FAKE_TTS, readData } from './e2e/helpers.js';

const BASE = process.env.EFL_BASE || 'http://127.0.0.1:4291/latent-frontiers/';
const OUT = process.argv[2]; if (OUT) { mkdirSync(OUT, { recursive: true }); }
const FIRST = { A1: 'w01-l1', A2: 'w05-l1', B1: 'w09-l1', B2: 'w15-l1', C1: 'w21-l1' };
const SIZES = { desktop: { width: 1280, height: 900 }, phone: { width: 375, height: 812 } };
const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM_PATH || undefined });
const rows = [];
const measure = (page) => page.evaluate(() => {
  const app = document.querySelector('#efl-app'); const seen = (e) => { const r = e.getBoundingClientRect(); return r.width && r.height && getComputedStyle(e).visibility !== 'hidden'; };
  const targets = [...app.querySelectorAll('button, a, input, select, summary')].filter(seen);
  const text = [...app.querySelectorAll('p, li, span, button, label, td')].filter((e) => seen(e) && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()));
  return { overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    small: targets.filter((e) => { const r = e.getBoundingClientRect(); return (r.height < 24 || r.width < 24) && !e.closest('p, li') && e.type !== 'radio' && e.type !== 'checkbox'; }).map((e) => (e.textContent || e.type).trim().slice(0, 24)),
    minFont: Math.min(...text.map((e) => parseFloat(getComputedStyle(e).fontSize))), words: app.innerText.split(/\s+/).length, screens: +(document.documentElement.scrollHeight / innerHeight).toFixed(1) };
});
await Promise.all(Object.keys(FIRST).flatMap((level) => Object.keys(SIZES).map(async (size) => {
  const ctx = await browser.newContext({ viewport: SIZES[size], hasTouch: size === 'phone', isMobile: size === 'phone' });
  const page = await ctx.newPage(); page.setDefaultTimeout(15000); const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(FAKE_TTS);
  const open = async (q) => { await page.goto(`${BASE}english/index.html${q}`); await page.waitForSelector('#efl-app h2, #efl-app h1'); await page.waitForTimeout(500); };
  const shot = async (screen) => { rows.push({ level, size, screen, ...(await measure(page)) }); if (OUT) { await page.screenshot({ path: `${OUT}/${level}-${size}-${screen}.png`, fullPage: true }); } };
  await open(''); await page.locator('[data-testid="start-level"]').selectOption(level); await page.waitForTimeout(300); await shot('today');
  const L = readData(`lessons/${FIRST[level]}.json`);
  await open(`?view=lesson&id=${L.id}`); await shot('lesson');
  /* back after three weeks: 120 due cards and some mistakes */
  const step = L.steps.find((s) => (s.exercises || []).length);
  const words = readData(`vocab/${level.toLowerCase()}-${L.id.slice(0, 3)}.json`).items.map((x) => x.id);
  await page.evaluate(([id, sid, ex, ids]) => {
    const at = new Date(Date.now() - 21 * 864e5).toISOString();
    window.__efl.store.update((s) => { s.lessons[id] = { status: 'in_progress', startedAt: at, activities: { [sid]: { attempts: 1, best: 0.5, ratio: 0.5, score: 1, max: 2, source: 'auto', lastAt: at, detail: { wrong: ex } } } }; for (const w of ids) { s.srs[w] = { ef: 2.5, reps: 1, interval: 1, lapses: 0, due: at, history: [] }; } });
  }, [L.id, step.id, step.exercises.slice(0, 2).map((e) => e.id), words]);
  await open(''); await shot('return'); await open('?view=vocab'); await shot('review'); await open('?view=mistakes'); await shot('mistakes');
  await open('?view=assess'); await shot('assess'); await open('?view=progress'); await shot('progress'); await open('?view=cinema'); await shot('videos');
  if (errors.length) { rows.push({ level, size, screen: 'ERROR', overflow: errors.join('; ').slice(0, 200) }); }
  await ctx.close();
})));
await browser.close();
const bad = rows.filter((r) => r.screen === 'ERROR' || r.overflow > 0 || (r.small || []).length || r.minFont < 12);
console.log(`${rows.length} screens; with a problem: ${bad.length}`);
for (const r of bad) { console.log(`${r.level} ${r.size} ${r.screen}: overflow ${r.overflow}, font ${r.minFont}, small ${JSON.stringify([...new Set(r.small)])}`); }
console.table(Object.fromEntries([...new Set(rows.map((r) => r.screen))].filter((s) => s !== 'ERROR').map((s) => { const p = rows.filter((r) => r.screen === s && r.size === 'phone'); return [s, { 'words (phone, max)': Math.max(...p.map((r) => r.words)), 'phone heights (max)': Math.max(...p.map((r) => r.screens)) }]; })));
process.exit(bad.length ? 1 : 0);
