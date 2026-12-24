/* =========================================================================
   main.js — English Fluency Lab bootstrap.

   Wires the store, content, practice timer, i18n and a small query-string
   router (?view=lesson&id=w01-l1). Query strings are used instead of
   "#/routes" so Quarto's own anchor handling is never confused.
   ========================================================================= */

import { h, clear, setLiveRegion, announce } from './ui/dom.js';
import { t, getLang, onLangChange, missingKeys } from './i18n.js';
import { Store, addPracticeMinutes, safeLocalStorage } from './core/store.js';
import { mergeStates } from './core/sync.js';
import { ProfileRegistry, profileStorageKey } from './core/profiles.js';
import { AuthService } from './account/auth.js';
import { AccountController } from './account/controller.js';
import { ACCOUNT_CONFIG } from './config.js';
import { renderAccount } from './ui/views/account.js';
import { loadJSON, flattenCurriculum, expressionAsVocab } from './core/content.js';
import { PracticeTimer, studyDays } from './core/time.js';
import { configureTTS, ttsHooks } from './audio/tts.js';
import { renderDashboard, renderPath, renderProgress } from './ui/views/overview.js';
import { renderLesson } from './ui/views/lesson.js';
import { renderSpeaking, renderListening, renderVocab, renderReadWrite } from './ui/views/studios.js';
import { renderAssess } from './ui/views/assess.js';
import { renderCinema } from './ui/views/cinema.js';
import { renderSettings } from './ui/views/settings.js';
import { renderMistakes } from './ui/views/mistakes.js';
import { audioAlert } from './ui/components/audio-check.js';

const VIEWS = {
  dashboard: renderDashboard,
  path: renderPath,
  lesson: renderLesson,
  speaking: renderSpeaking,
  listening: renderListening,
  vocab: renderVocab,
  mistakes: renderMistakes,
  readwrite: renderReadWrite,
  cinema: renderCinema,
  assess: renderAssess,
  progress: renderProgress,
  settings: renderSettings,
  account: renderAccount
};
const REPORT_URL = 'https://github.com/Laverde97/latent-frontiers/issues/new?title=English%20Fluency%20Lab%3A%20';
const NAV = ['dashboard', 'path', 'cinema', 'speaking', 'listening', 'vocab', 'readwrite', 'assess', 'progress', 'settings'];

async function loadData() {
  const [rawCur, vocabIndex, tipsFile, cinemaIndex] = await Promise.all([
    loadJSON('curriculum.json'), loadJSON('vocab/index.json'), loadJSON('pronunciation.json'), loadJSON('cinema/index.json')
  ]);
  const curriculum = flattenCurriculum(rawCur);
  const integratives = rawCur.weeks.map((w) => ({ ...w.integrative, week: w.week, level: w.level, order: 6 }));
  /* vocabulary files are named <level>-wNN: each week loads when a lesson or
     a review card needs it (card ids from week 2 on start with «wNN-») */
  const vocab = new Map();
  const vocabWeeks = new Map(vocabIndex.files.map((f) => [Number(f.slice(-2)), f]));
  const loadVocabWeek = async (n) => {
    const f = vocabWeeks.get(n);
    if (f) { (await loadJSON(`vocab/${f}.json`)).items.forEach((v) => { if (!vocab.has(v.id)) { vocab.set(v.id, v); } }); }
  };
  await loadVocabWeek(1);
  const lessonCache = new Map();
  const getLesson = async (id) => {
    if (lessonCache.has(id)) { return lessonCache.get(id); }
    const meta = curriculum.lessons.find((l) => l.id === id) || integratives.find((l) => l.id === id);
    const L = await loadJSON(`lessons/${id}.json`);
    await loadVocabWeek(L.week);
    const full = { ...L, order: meta ? meta.order : 0 };
    lessonCache.set(id, full);
    return full;
  };
  /* Cinema English: scenes load on demand; their expressions join the
     vocabulary map (as «cin:<scene>:<expression>») so spaced repetition
     shows exactly the cards it counts */
  const getScene = (id) => loadJSON(`cinema/scenes/${id}.json`);
  const registerSceneVocab = (scene) => {
    for (const x of scene.expressions) { const v = expressionAsVocab(scene, x); vocab.set(v.id, v); }
  };
  const loadSceneVocab = async (srs) => {
    const ids = new Set(Object.keys(srs).filter((k) => k.startsWith('cin:')).map((k) => k.split(':')[1]));
    const weeks = new Set(Object.keys(srs).map((k) => /^w(\d{2})-/.exec(k)).filter(Boolean).map((m) => Number(m[1])));
    await Promise.all([...weeks].map((n) => loadVocabWeek(n).catch(() => null)));
    const known = new Set(cinemaIndex.scenes.filter((s) => s.status === 'available').map((s) => s.id));
    const scenes = await Promise.all([...ids].filter((id) => known.has(id)).map((id) => getScene(id).catch(() => null)));
    scenes.filter(Boolean).forEach(registerSceneVocab);
  };
  return {
    cinemaIndex,
    getScene,
    registerSceneVocab,
    loadSceneVocab,
    curriculum,
    integratives,
    vocab,
    tips: tipsFile.wordTips,
    pronunciationNotes: tipsFile.notes,
    lessonCache,
    getLesson,
    getDialogue: (id) => loadJSON(`dialogues/${id}.json`),
    /* dialogue ids carry their week: d-wNN-… */
    dialoguesFor: (level) => Promise.all(rawCur.dialogues.filter((id) => { const w = rawCur.weeks[Number(id.slice(3, 5)) - 1]; return w && w.level === level; }).map((id) => loadJSON(`dialogues/${id}.json`))),
    getDiagnostic: () => loadJSON('diagnostic.json'),
    /* one level at a time: the whole course would be several megabytes */
    availableLessons: (level) => Promise.all([...curriculum.lessons, ...integratives].filter((l) => l.status === 'available' && l.level === level).sort((a, b) => a.week - b.week || a.order - b.order).map((l) => getLesson(l.id))),
    levelsAvailable: () => ['A1', 'A2', 'B1', 'B2', 'C1'].filter((lv) => curriculum.lessons.some((l) => l.level === lv && l.status === 'available'))
  };
}

function readRoute() {
  const p = new URLSearchParams(window.location.search);
  const view = VIEWS[p.get('view')] ? p.get('view') : 'dashboard';
  return { view, params: { id: p.get('id') || undefined } };
}

async function boot(container) {
  /* local profile (guest mode): each profile has its own storage key */
  const ls = safeLocalStorage();
  const profiles = new ProfileRegistry(ls.storage);
  /* several tabs of the same profile cooperate: every write is read →
     merge → write under a Web Lock, and other tabs' writes are merged in */
  const store = new Store(ls.storage, profileStorageKey(profiles.activeId()), {
    merge: mergeStates,
    locks: (typeof navigator !== 'undefined' && navigator.locks) || null
  });
  if (ls.persistent) { store.listenToOtherTabs(window); }
  store.persistent = ls.persistent;
  configureTTS({ voiceURI: store.state.settings.voiceURI, rate: store.state.settings.rate });

  const live = h('div', { class: 'efl-sr', 'aria-live': 'polite', role: 'status' });
  setLiveRegion(live);
  const notices = h('div', { class: 'efl-notices' });
  /* on every screen until people have reviewed the course */
  const beta = h('p', { class: 'efl-beta', role: 'note', 'data-testid': 'beta-notice' });
  const drawBeta = () => {
    clear(beta);
    beta.append(h('strong', null, t('beta.name')), ` · ${t('beta.text')} `, h('a', { href: REPORT_URL, target: '_blank', rel: 'noopener' }, t('beta.report')));
  };
  const nav = h('nav', { class: 'efl-nav', 'aria-label': 'English Fluency Lab' });
  const main = h('div', { class: 'efl-main', 'data-testid': 'efl-view' });
  clear(container);
  drawBeta();
  container.append(nav, beta, notices, main, live);
  main.append(h('p', null, t('loading')));

  let data;
  try {
    data = await loadData();
  } catch (e) {
    clear(main);
    main.append(h('p', { class: 'efl-bad', role: 'alert' }, t('loadError', { msg: e.message })));
    return;
  }

  /* screens where the learner browses or manages, not studies: time there
     is not practice (dashboard, progress, account, settings) */
  const NON_STUDY_VIEWS = new Set(['dashboard', 'progress', 'account', 'settings']);
  const timer = new PracticeTimer((minutes) => {
    store.update((s) => {
      addPracticeMinutes(s, minutes);
      if (studyDays(s.practice) >= 7) { s.badges.days7 = s.badges.days7 || new Date().toISOString(); }
    });
  });
  ttsHooks.onStart = () => timer.hold();
  ttsHooks.onEnd = () => timer.release();
  let unloading = false;
  window.addEventListener('pagehide', () => { unloading = true; timer.flush(); store.flushNow(); });
  window.addEventListener('beforeunload', () => { unloading = true; });

  let route = readRoute();
  let renderToken = 0;
  let firstRender = true;

  const auth = new AuthService(ACCOUNT_CONFIG);
  const reloadApp = () => { timer.flush(); window.location.reload(); };
  const account = new AccountController({
    auth, registry: profiles, store, storage: ls.storage, termsVersion: ACCOUNT_CONFIG.termsVersion,
    onChange: (a) => {
      if (a.phase === 'reload') { reloadApp(); return; }
      drawNav();
      if (route.view === 'account') { render(false); }
    }
  });

  const ctx = {
    store,
    profiles,
    auth,
    account,
    profileId: profiles.activeId(),
    reloadApp,
    switchProfile(id) { profiles.setActive(id); reloadApp(); },
    data,
    timer,
    lang: getLang,
    esOn: () => !!store.state.settings.esSupport,
    focusOnRender: false,
    go(view, params = {}) {
      const q = new URLSearchParams();
      if (view !== 'dashboard') { q.set('view', view); }
      if (params.id) { q.set('id', params.id); }
      const url = `${window.location.pathname}${q.toString() ? `?${q}` : ''}`;
      window.history.pushState({}, '', url);
      route = { view, params };
      render(true);
    }
  };

  notices.after(audioAlert(ctx));

  const drawNav = () => {
    clear(nav);
    nav.append(h('ul', { class: 'efl-nav__list' }, NAV.map((v) => {
      const href = v === 'dashboard' ? window.location.pathname : `?view=${v}`;
      const a = h('a', { href, class: 'efl-nav__link', 'aria-current': route.view === v || (v === 'path' && route.view === 'lesson') ? 'page' : null, 'data-view': v }, t(`nav.${v}`));
      a.addEventListener('click', (e) => { e.preventDefault(); ctx.go(v); });
      return h('li', null, a);
    })));
    const esToggle = h('button', { type: 'button', class: 'efl-btn efl-btn--ghost efl-nav__es', 'aria-pressed': String(ctx.esOn()), 'data-testid': 'es-toggle' },
      ctx.esOn() ? t('nav.esOn') : t('nav.esOff'));
    esToggle.addEventListener('click', () => { store.update((s) => { s.settings.esSupport = !s.settings.esSupport; }); render(false); });
    const prof = profiles.active();
    const syncLabel = prof.account ? ` · ${t(`sync.${account.status}`)}` : ` · ${t('acc.guest')}`;
    const who = h('button', { type: 'button', class: 'efl-btn efl-btn--ghost efl-nav__profile', 'data-testid': 'profile-chip', 'aria-label': `${t('acc.title')}: ${prof.name}${syncLabel}` },
      '👤 ', prof.name, h('span', { class: 'efl-small efl-muted' }, syncLabel));
    who.addEventListener('click', () => ctx.go('account'));
    nav.append(h('div', { class: 'efl-nav__tools' }, who, esToggle));
    /* phones scroll the menu sideways: keep the current section in view */
    const list = nav.firstElementChild;
    const on = list.querySelector('[aria-current]');
    if (on) { const a = on.getBoundingClientRect(); const b = list.getBoundingClientRect(); list.scrollLeft += a.left - b.left - (b.width - a.width) / 2; }
  };

  const drawNotices = () => {
    clear(notices);
    if (store.notice === 'corrupt') { notices.append(h('p', { class: 'efl-notice efl-notice--warn', role: 'alert' }, t('notice.corrupt'))); }
    if (store.notice === 'migrated') { notices.append(h('p', { class: 'efl-notice' }, t('notice.migrated'))); }
    if (!store.persistent) { notices.append(h('p', { class: 'efl-notice efl-notice--warn' }, t('set.notPersistent'))); }
    if (store.saveError) { notices.append(h('p', { class: 'efl-notice efl-notice--warn', role: 'alert' }, t('notice.saveError'))); }
  };

  async function render(moveFocus) {
    const token = ++renderToken;
    timer.flush();
    /* the page header would fill the screen before every activity (index.qmd sets it before the first paint) */
    document.documentElement.classList.toggle('efl-inside', route.view !== 'dashboard');
    timer.setPaused(NON_STUDY_VIEWS.has(route.view));
    drawNav();
    drawNotices();
    drawBeta();
    ctx.focusOnRender = moveFocus;
    let el;
    try {
      el = await VIEWS[route.view](ctx, route.params);
    } catch (e) {
      /* a navigation that interrupts a pending fetch is not an error */
      if (unloading) { return; }
      el = h('p', { class: 'efl-bad', role: 'alert' }, t('loadError', { msg: e.message }));
      console.error(e);
    }
    if (token !== renderToken) { return; }
    clear(main);
    main.append(el);
    if (moveFocus && !firstRender) {
      const hd = main.querySelector('h2');
      if (hd) { hd.focus(); }
      container.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }
    firstRender = false;
    const label = route.view === 'account' ? t('acc.title') : t(`nav.${route.view === 'lesson' ? 'path' : route.view}`);
    document.title = `${label} · English Fluency Lab · Latent Frontiers`;
    announce(label);
  }

  window.addEventListener('popstate', () => { route = readRoute(); render(true); });
  onLangChange(() => render(false));
  store.subscribe(() => { if (store.saveError) { drawNotices(); } });
  window.__efl = { store, ctx, missingKeys };
  /* optional personal account: only when configured (config.js) */
  if (auth.configured) {
    try {
      await auth.init();
      auth.onChange((u) => account.handleUser(u));
      await account.handleUser(auth.user);
    } catch (e) {
      console.warn('accounts unavailable:', e.message);
    }
  }
  await render(false);
  container.setAttribute('data-ready', 'true');
}

const container = document.getElementById('efl-app');
if (container) { boot(container); }
