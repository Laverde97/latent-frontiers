/* Activity repetition across TABS and BROWSERS (state v3), simulated
   profiles only. Two pages of the same context share localStorage and the
   real Web Locks of the browser; two contexts are two browsers. The
   simulated backend (PGlite + RLS, simulated auth) stands for Supabase. */
import { test, expect } from '@playwright/test';
import { FAKE_TTS, trackErrors, openLab } from './helpers.js';
import { createFakeServer, attach, CODE } from './fake-supabase.js';

const EMAIL = 'tabs@example.test';

async function signIn(page) {
  await openLab(page, '?view=account');
  const p = page.locator('[data-testid="account-panel"]');
  await p.locator('[data-testid="signin-email"]').fill(EMAIL);
  await p.locator('[data-testid="signin-adult"]').check();
  await p.locator('[data-testid="signin-terms"]').check();
  await p.locator('[data-testid="signin-send"]').click();
  await p.locator('[data-testid="signin-code"]').fill(CODE);
  await p.locator('[data-testid="signin-verify"]').click();
  await expect(p.locator('[data-testid="sync-status"]')).toContainText(/sincronizado|synced/);
}

/* record n attempts through the app's own store, yielding between them */
const attempts = (page, n, tag, { yieldEvery = 1 } = {}) => page.evaluate(async ([n, tag, yieldEvery]) => {
  const { recordActivity } = await import(new URL('app/core/store.js', document.baseURI).href);
  for (let i = 0; i < n; i++) {
    window.__efl.store.update((s) => { recordActivity(s, 'w01-l1', 's1', { score: 1, max: 1, source: 'auto', skill: 'reading', detail: { tag } }); });
    if (yieldEvery && i % yieldEvery === 0) { await new Promise((r) => setTimeout(r, 0)); }
  }
  await window.__efl.store.flushed();
}, [n, tag, yieldEvery]);

const memTotal = (page) => page.evaluate(() => { const a = window.__efl.store.state.lessons['w01-l1']; return a && a.activities.s1 ? a.activities.s1.attempts : 0; });
const storedTotal = (page) => page.evaluate(() => {
  const raw = localStorage.getItem(window.__efl.store.key);                /* the active profile's document */
  const s = raw ? JSON.parse(raw) : null;
  const a = s && s.lessons['w01-l1'] && s.lessons['w01-l1'].activities.s1;
  return a ? { attempts: a.attempts, history: a.history.length, ids: new Set(a.history.map((x) => x.id)).size, evidence: s.evidence.length } : { attempts: 0, history: 0, ids: 0, evidence: s ? s.evidence.length : 0 };
});
const writerOf = (page) => page.evaluate(async () => (await import(new URL('app/core/writer.js', document.baseURI).href)).WRITER_ID);
const serverAttempts = async (server) => {
  const r = await server.db.query("select s.rev, s.state #> '{lessons,w01-l1,activities,s1}' as a from efl_learner_state s join auth.users u on u.id = s.user_id where u.email = $1", [EMAIL]);
  return r.rows[0] ? { rev: Number(r.rows[0].rev), attempts: r.rows[0].a ? r.rows[0].a.attempts : 0, history: r.rows[0].a ? r.rows[0].a.history.length : 0 } : null;
};

test('duplicated tab: distinct writers; offline attempts in both tabs reach the server exactly once; reload continues the count; no idle writes', async ({ browser }) => {
  const server = await createFakeServer();
  const context = await browser.newContext();
  await context.addInitScript(FAKE_TTS);
  await attach(context, server);
  const t1 = await context.newPage();
  const errors = trackErrors(t1);
  await signIn(t1);
  await attempts(t1, 1, 'before-duplicate');
  await expect.poll(async () => (await serverAttempts(server)).attempts, { timeout: 15000 }).toBe(1);

  /* «Duplicate tab»: same localStorage (shared) AND an exact copy of sessionStorage */
  const session = await t1.evaluate(() => JSON.stringify(Object.fromEntries(Object.entries(sessionStorage))));
  const t2 = await context.newPage();
  errors.push(...trackErrors(t2));
  await t2.addInitScript((json) => { for (const [k, v] of Object.entries(JSON.parse(json))) { sessionStorage.setItem(k, v); } }, session);
  await openLab(t2, '?view=account');
  expect(await t2.evaluate((json) => Object.entries(JSON.parse(json)).every(([k, v]) => sessionStorage.getItem(k) === v), session)).toBe(true);
  const [w1, w2] = [await writerOf(t1), await writerOf(t2)];
  expect(w1).not.toBe(w2);
  expect(w1).toMatch(/^[0-9a-f-]{36}$/);

  /* offline: tab 1 makes 2 attempts, tab 2 makes 1, interleaved */
  server.offline = true;
  await attempts(t1, 1, 'off-1');
  await attempts(t2, 1, 'off-2');
  await attempts(t1, 1, 'off-1b');
  await expect.poll(() => storedTotal(t1)).toMatchObject({ attempts: 4, history: 4, ids: 4 });
  expect((await serverAttempts(server)).attempts).toBe(1);

  /* back online: both tabs sync; the server and both tabs agree on 4 */
  server.offline = false;
  await t1.evaluate(() => window.__efl.ctx.account.syncNow());
  await t2.evaluate(() => window.__efl.ctx.account.syncNow());
  await expect.poll(async () => (await serverAttempts(server)).attempts, { timeout: 15000 }).toBe(4);
  await expect.poll(() => memTotal(t1)).toBe(4);
  await expect.poll(() => memTotal(t2)).toBe(4);
  expect((await serverAttempts(server)).history).toBe(4);

  /* reload tab 2 (new writer) and one more attempt → 5 everywhere */
  await t2.reload();
  await expect(t2.locator('#efl-app')).toHaveAttribute('data-ready', 'true');
  expect(await writerOf(t2)).not.toBe(w2);
  await attempts(t2, 1, 'after-reload');
  await expect.poll(async () => (await serverAttempts(server)).attempts, { timeout: 15000 }).toBe(5);
  await expect.poll(() => memTotal(t1)).toBe(5);

  /* idle: no more writes */
  const rev = (await serverAttempts(server)).rev;
  await t1.waitForTimeout(4000);
  expect((await serverAttempts(server)).rev).toBe(rev);
  expect(errors).toEqual([]);
  await context.close();
});

test('two browsers repeat the same activity (Chrome ×2, Edge ×1): both end with +3 attempts, the same history and fingerprint', async ({ browser }) => {
  const server = await createFakeServer();
  const mk = async () => { const c = await browser.newContext(); await c.addInitScript(FAKE_TTS); await attach(c, server); const p = await c.newPage(); await signIn(p); return { c, p }; };
  const chrome = await mk();
  await attempts(chrome.p, 1, 'base');
  await expect.poll(async () => (await serverAttempts(server)).attempts, { timeout: 15000 }).toBe(1);
  const edge = await mk();
  await expect.poll(() => memTotal(edge.p), { timeout: 15000 }).toBe(1);
  await attempts(chrome.p, 2, 'chrome');
  await attempts(edge.p, 1, 'edge');
  for (const b of [chrome, edge, chrome]) { await b.p.evaluate(() => window.__efl.ctx.account.syncNow()); }
  await expect.poll(async () => (await serverAttempts(server)).attempts, { timeout: 15000 }).toBe(4);
  await expect.poll(() => memTotal(edge.p)).toBe(4);
  await expect.poll(() => memTotal(chrome.p)).toBe(4);
  const fp = (p) => p.evaluate(async () => {
    const { canonicalJSON } = await import(new URL('app/core/sync.js', document.baseURI).href);
    const a = window.__efl.store.state.lessons['w01-l1'].activities.s1;
    return canonicalJSON({ counts: a.counts, history: a.history, best: a.best });
  });
  expect(await fp(chrome.p)).toBe(await fp(edge.p));
  await chrome.c.close(); await edge.c.close();
});

/* real concurrency: both tabs fire at the same time, same activity */
async function concurrentRounds(page1, page2, rounds, perTab) {
  const totals = [];
  for (let r = 1; r <= rounds; r++) {
    await Promise.all([attempts(page1, perTab, `a${r}`, { yieldEvery: 3 }), attempts(page2, perTab, `b${r}`, { yieldEvery: 5 })]);
    await page1.waitForTimeout(150);                                       /* let storage events land */
    totals.push({ stored: (await storedTotal(page1)).attempts, mem1: await memTotal(page1), mem2: await memTotal(page2) });
  }
  return totals;
}

async function twoGuestTabs(browser, initScript) {
  const context = await browser.newContext();
  await context.addInitScript(FAKE_TTS);
  if (initScript) { await context.addInitScript(initScript); }
  const p1 = await context.newPage(); const p2 = await context.newPage();
  await openLab(p1, '?view=progress'); await openLab(p2, '?view=progress');
  return { context, p1, p2 };
}

test('real concurrency (Web Locks): two tabs × 100 simultaneous attempts × 5 rounds — nothing lost, history without duplicates', async ({ browser }) => {
  const { context, p1, p2 } = await twoGuestTabs(browser);
  expect(await p1.evaluate(() => !!navigator.locks)).toBe(true);
  const totals = await concurrentRounds(p1, p2, 5, 100);
  totals.forEach((x, i) => { expect(x).toEqual({ stored: 200 * (i + 1), mem1: 200 * (i + 1), mem2: 200 * (i + 1) }); });
  const s = await storedTotal(p1);
  expect(s).toEqual({ attempts: 1000, history: 50, ids: 50, evidence: 1000 });
  /* after reloading both, still exact */
  for (const p of [p1, p2]) { await p.reload(); await expect(p.locator('#efl-app')).toHaveAttribute('data-ready', 'true'); }
  expect(await memTotal(p1)).toBe(1000);
  expect(await memTotal(p2)).toBe(1000);
  await context.close();
});

test('real concurrency without Web Locks (older browsers): read → merge → write plus storage events still converge (measured)', async ({ browser }) => {
  const { context, p1, p2 } = await twoGuestTabs(browser, () => { Object.defineProperty(Navigator.prototype, 'locks', { get() { return undefined; }, configurable: true }); });
  expect(await p1.evaluate(() => navigator.locks === undefined)).toBe(true);
  const totals = await concurrentRounds(p1, p2, 3, 100);
  test.info().annotations.push({ type: 'measured-no-locks', description: JSON.stringify(totals) });
  totals.forEach((x, i) => { expect(x.stored).toBe(200 * (i + 1)); });
  await context.close();
});

test('negative control: the old overwrite behaviour (no merge) DOES lose attempts under the same load', async ({ browser }) => {
  const { context, p1, p2 } = await twoGuestTabs(browser);
  for (const p of [p1, p2]) { await p.evaluate(() => { const st = window.__efl.store; st.merge = null; }); }
  const totals = await concurrentRounds(p1, p2, 3, 100);
  test.info().annotations.push({ type: 'measured-old-behaviour', description: JSON.stringify(totals) });
  expect(totals[totals.length - 1].stored).toBeLessThan(600);
  await context.close();
});

test('interruptions: closing after the write lands loses nothing; closing immediately is measured; a tab closed while offline keeps its attempts for the next sync', async ({ browser }) => {
  const server = await createFakeServer();
  const context = await browser.newContext();
  await context.addInitScript(FAKE_TTS);
  await attach(context, server);
  const a = await context.newPage();
  await signIn(a);
  const keeper = await context.newPage();
  await openLab(keeper, '?view=progress');

  /* 1. close right after the write completed.
     Another tab reads its own per-process copy of localStorage, which
     Chromium updates asynchronously (the 'storage' event arrives a few ms
     later), so `keeper` is checked once it has caught up — a lost write
     never converges and still fails. A page opened afterwards reads the
     browser's stored value: the ground truth. (Diagnosis 2026-11-24:
     keeper read 0 at +8 ms, its storage event arrived at +8 ms, 3 at
     +114 ms, fresh page 3.) */
  await attempts(a, 3, 'flushed');
  await a.close({ runBeforeUnload: false });
  await expect.poll(async () => (await storedTotal(keeper)).attempts).toBe(3);
  const fresh = await context.newPage();
  await openLab(fresh, '?view=progress');
  expect((await storedTotal(fresh)).attempts).toBe(3);
  await fresh.close();

  /* 2. close IMMEDIATELY after recording (no await): measured, reported */
  const b = await context.newPage();
  await openLab(b, '?view=account');
  await b.evaluate(async () => {
    const { recordActivity } = await import(new URL('app/core/store.js', document.baseURI).href);
    for (let i = 0; i < 5; i++) { window.__efl.store.update((s) => { recordActivity(s, 'w01-l1', 's1', { score: 1, max: 1, source: 'auto', skill: 'reading' }); }); }
  });
  await b.close({ runBeforeUnload: false });

  /* 3. offline: attempts saved locally, tab closed during the failed sync;
        reopening syncs them. `c` opens after `b` closed, so it loads the
        browser's stored value: that is what the abrupt close kept. */
  server.offline = true;
  const c = await context.newPage();
  await openLab(c, '?view=account');
  const afterAbrupt = (await storedTotal(c)).attempts;
  test.info().annotations.push({ type: 'abrupt-close', description: `5 attempts recorded, ${afterAbrupt - 3} persisted after an immediate close` });
  expect(afterAbrupt - 3).toBeGreaterThanOrEqual(0);
  await attempts(c, 2, 'offline-closed');
  await c.close({ runBeforeUnload: false });
  const local = afterAbrupt + 2;
  await expect.poll(async () => (await storedTotal(keeper)).attempts).toBe(local);
  server.offline = false;
  const d = await context.newPage();
  await openLab(d, '?view=account');
  await d.evaluate(() => window.__efl.ctx.account.syncNow());
  await expect.poll(async () => (await serverAttempts(server)).attempts, { timeout: 15000 }).toBe(local);
  await context.close();
});
