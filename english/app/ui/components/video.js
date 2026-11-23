/* =========================================================================
   video.js — Cinema English scene player.

   One entry point, scenePlayer(scene, ctx), dispatches on media.provider:
     script            script mode: browser TTS line by line (SegmentPlayer)
                       plus the scene illustration. Declared as such.
     self              HTML5 <video> with WebVTT subtitle tracks generated
                       from the scene cues (or the scene's own .vtt file),
                       pause, speed, previous / next / repeat line and an
                       interactive transcript. Only own or licensed media:
                       the validator requires a complete, verified licence.
     youtube-nocookie  accepted by the schema, NOT played in this release
     vimeo             (no third-party iframe is loaded): the scene falls
                       back to script mode and says so.
   Captions mode (en | en-es | off) is shared by both players and kept for
   the page session only (it is not progress, so it is never stored).
   ========================================================================= */

import { h, add, clear, nextId, pick } from '../dom.js';
import { t } from '../../i18n.js';
import { segmentPlayerUI, speedSelect, syntheticNotice } from './audio.js';
import { cuesToLines, cuesToVTT, cueAt, cueAtOrBefore } from '../../core/cues.js';
import { PLAYABLE_PROVIDERS } from '../../core/content.js';

export const CAPTION_MODES = ['en', 'en-es', 'off'];
let captionMode = 'en';
export const getCaptionMode = () => captionMode;
export function setCaptionMode(m) { if (CAPTION_MODES.includes(m)) { captionMode = m; } }

export const dataURL = (path) => new URL(`../../../data/${path}`, import.meta.url).href;

/* subtitle line under the picture (both players) */
function captionStrip() {
  const en = h('span', { class: 'efl-captions__en', lang: 'en' });
  const es = h('span', { class: 'efl-captions__es', lang: 'es' });
  const el = h('div', { class: 'efl-captions', 'data-testid': 'captions', 'aria-hidden': 'false' }, en, es);
  let last = null;
  el.show = (cue) => {
    last = cue;
    el.hidden = captionMode === 'off';
    el.dataset.mode = captionMode;
    en.textContent = cue ? cue.text : '';
    es.textContent = cue && captionMode === 'en-es' && cue.es ? cue.es : '';
    es.hidden = captionMode !== 'en-es';
  };
  el.refresh = () => el.show(last);
  el.show(null);
  return el;
}

function captionSelect(onChange) {
  const id = nextId('cap');
  const sel = h('select', { id, class: 'efl-select', 'data-testid': 'caption-mode' },
    CAPTION_MODES.map((m) => h('option', { value: m, selected: m === captionMode }, t(`cin.cap.${m}`))));
  sel.addEventListener('change', () => { setCaptionMode(sel.value); onChange(sel.value); });
  return h('span', { class: 'efl-field-inline' }, h('label', { for: id }, t('cin.captions')), sel);
}

function illustration(scene, lang) {
  const m = scene.media || {};
  if (!m.illustration) { return null; }
  return h('figure', { class: 'efl-scene__art' },
    h('img', { src: dataURL(m.illustration), alt: m.illustrationAlt ? pick(m.illustrationAlt, lang) : '', width: '640', height: '300', loading: 'lazy' }));
}

/* ---- dispatcher --------------------------------------------------------- */
export function scenePlayer(scene, ctx, opts = {}) {
  const provider = scene.media && scene.media.provider;
  if (provider === 'self') { return videoPlayer(scene, ctx, opts); }
  const wrap = h('div', { class: 'efl-scene-player' });
  if (!PLAYABLE_PROVIDERS.includes(provider)) {
    wrap.append(h('p', { class: 'efl-notice efl-notice--warn', role: 'note', 'data-testid': 'provider-pending' }, t('cin.providerPending', { provider: String(provider) })));
  }
  wrap.append(scriptPlayer(scene, ctx, opts));
  wrap.player = wrap.lastChild.player;
  return wrap;
}

/* ---- script mode (TTS) -------------------------------------------------- */
export function scriptPlayer(scene, ctx, { onFirstPlay, onEnded } = {}) {
  const cues = scene.cues;
  const strip = captionStrip();
  const seg = segmentPlayerUI(cuesToLines(cues), ctx, {
    transcript: false,
    onFirstPlay,
    onSegment: (i) => strip.show(cues[i]),
    onState: (s) => { if (s === 'ended' && onEnded) { onEnded(); } }
  });
  const wrap = h('div', { class: 'efl-scene-player efl-scene-player--script', 'data-provider': 'script' });
  add(wrap,
    h('p', { class: 'efl-notice', role: 'note', 'data-testid': 'script-mode' }, t('cin.scriptMode')),
    syntheticNotice(),
    illustration(scene, ctx.lang()),
    strip,
    h('div', { class: 'efl-row efl-row--wrap' }, captionSelect(() => strip.refresh())),
    seg);
  wrap.player = {
    playCue: (i) => { if (seg.player) { seg.player.playFrom(i, { single: true }); } },
    stop: () => { if (seg.player && seg.player.playing) { seg.player.stop(); } }
  };
  return wrap;
}

/* ---- HTML5 video (own or licensed media) ------------------------------- */
export function videoPlayer(scene, ctx, { onFirstPlay, onEnded } = {}) {
  const cues = scene.cues;
  const m = scene.media;
  const segments = m.allowsSegments !== false;
  const wrap = h('div', { class: 'efl-scene-player efl-scene-player--video', 'data-provider': 'self' });
  const blobs = [];
  const vtt = (lang) => {
    const u = URL.createObjectURL(new Blob([cuesToVTT(cues, { lang })], { type: 'text/vtt' }));
    blobs.push(u);
    return u;
  };
  const hasEs = cues.some((c) => c.es);
  const video = h('video', { class: 'efl-video', preload: 'metadata', playsinline: true, 'data-testid': 'scene-video', 'aria-label': t('cin.videoLabel', { title: scene.title }) },
    h('track', { kind: 'subtitles', srclang: 'en', label: 'English', src: m.captions ? dataURL(m.captions) : vtt('en'), default: true }),
    hasEs ? h('track', { kind: 'subtitles', srclang: 'es', label: 'Español', src: vtt('es') }) : null);
  if (m.poster) { video.poster = dataURL(m.poster); }
  video.src = dataURL(m.src);

  /* our caption strip replaces the native rendering, except in fullscreen */
  const syncTracks = () => {
    const fs = document.fullscreenElement === video;
    for (const tr of video.textTracks) {
      const on = fs && captionMode !== 'off' && (tr.language === 'en' || (tr.language === 'es' && captionMode === 'en-es'));
      tr.mode = on ? 'showing' : 'hidden';
    }
  };
  video.addEventListener('loadedmetadata', syncTracks);
  document.addEventListener('fullscreenchange', syncTracks);

  const strip = captionStrip();
  const status = h('span', { class: 'efl-player__status', 'aria-live': 'polite', 'data-testid': 'video-status' }, t('audio.ready'));
  let index = 0;
  let stopAt = null;   /* end time of the single line being played */
  let played = false;
  let raf = 0;
  const first = () => { if (!played) { played = true; if (onFirstPlay) { onFirstPlay(); } } };

  const setIndex = (i) => {
    if (i === index && list.querySelector('.is-current')) { return; }
    index = i;
    list.querySelectorAll('li').forEach((li, k) => li.classList.toggle('is-current', k === i));
    status.textContent = t('audio.segment', { n: i + 1, total: cues.length });
  };
  const onTime = () => {
    const tm = video.currentTime;
    const k = cueAt(cues, tm);
    strip.show(k >= 0 ? cues[k] : null);
    if (k >= 0) { setIndex(k); }
    if (stopAt != null && tm >= stopAt) { stopAt = null; video.pause(); }
  };
  const tick = () => { onTime(); if (!video.paused) { raf = requestAnimationFrame(tick); } };
  video.addEventListener('timeupdate', onTime);
  video.addEventListener('seeked', onTime);
  video.addEventListener('play', () => {
    playBtn.textContent = `⏸ ${t('audio.pause')}`;
    playBtn.setAttribute('aria-pressed', 'true');
    ctx.timer.hold();
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(tick);
  });
  video.addEventListener('pause', () => {
    playBtn.textContent = `▶ ${t('audio.play')}`;
    playBtn.setAttribute('aria-pressed', 'false');
    ctx.timer.release();
    cancelAnimationFrame(raf);
    if (!video.ended) { status.textContent = t('audio.paused'); }
  });
  video.addEventListener('ended', () => {
    stopAt = null;
    status.textContent = t('audio.ended');
    if (onEnded) { onEnded(); }
  });
  video.addEventListener('ratechange', () => { if (rateSel) { rateSel.value = String(video.playbackRate); } });

  /* the media file could not be loaded: say so and fall back to script mode */
  video.addEventListener('error', () => {
    if (wrap.dataset.failed) { return; }
    wrap.dataset.failed = 'true';
    const fallback = scriptPlayer(scene, ctx, { onFirstPlay, onEnded });
    clear(wrap);
    wrap.append(h('p', { class: 'efl-notice efl-notice--warn', role: 'alert', 'data-testid': 'video-error' }, t('cin.videoError')), fallback);
    wrap.player = fallback.player;
  });

  const playSegment = async (i, { single = true } = {}) => {
    first();
    const k = Math.max(0, Math.min(cues.length - 1, i));
    setIndex(k);
    stopAt = single ? cues[k].end : null;
    video.currentTime = cues[k].start;
    try { await video.play(); } catch { /* autoplay refused: the learner presses play */ }
  };
  const playBtn = h('button', { type: 'button', class: 'efl-btn efl-btn--primary', 'data-testid': 'player-play', 'aria-pressed': 'false' }, '▶ ', t('audio.play'));
  playBtn.addEventListener('click', async () => {
    if (!video.paused) { video.pause(); return; }
    first();
    stopAt = null;
    if (video.ended) { video.currentTime = 0; }
    try { await video.play(); } catch { /* ignored: see above */ }
  });
  const btn = (label, aria, fn, testid) => {
    const b = h('button', { type: 'button', class: 'efl-btn efl-btn--ghost', 'aria-label': aria, 'data-testid': testid }, label);
    b.addEventListener('click', fn);
    return b;
  };
  const current = () => { const k = cueAtOrBefore(cues, video.currentTime + 0.05); return k < 0 ? 0 : k; };
  const speed = speedSelect(1, (r) => { video.playbackRate = r; });
  const rateSel = speed.querySelector('select');
  rateSel.value = '1';
  const controls = h('div', { class: 'efl-player__controls', role: 'group', 'aria-label': t('cin.videoControls') },
    playBtn,
    /* «previous» restarts the current line when it is well under way */
    segments ? btn('⏮', t('audio.prev'), () => playSegment(current() - (video.currentTime - cues[current()].start > 0.6 ? 0 : 1)), 'player-prev') : null,
    segments ? btn('🔁', t('audio.repeatSegment'), () => playSegment(index), 'player-repeat') : null,
    segments ? btn('⏭', t('audio.next'), () => playSegment(current() + 1), 'player-next') : null,
    btn('↺', t('audio.restart'), () => { stopAt = null; video.currentTime = 0; first(); video.play().catch(() => {}); }, 'player-restart'),
    speed,
    captionSelect(() => { strip.refresh(); syncTracks(); }),
    status);

  const list = h('ol', { class: 'efl-transcript', 'data-testid': 'video-transcript' }, cues.map((c, i) => h('li', null,
    segments ? h('button', { type: 'button', class: 'efl-linkbtn', 'aria-label': `${t('audio.playLine')} ${i + 1}`, 'data-testid': `cue-${c.id}`, onclick: () => playSegment(i) }, '▶') : null,
    h('strong', null, `${c.speaker}: `),
    h('span', { lang: 'en' }, c.text),
    ctx.esOn() && c.es ? h('span', { class: 'efl-es', lang: 'es' }, c.es) : null)));
  const tid = nextId('vtr');
  list.id = tid;
  const toggle = h('button', { type: 'button', class: 'efl-btn efl-btn--ghost', 'aria-controls': tid, 'data-testid': 'transcript-toggle' });
  const setT = (on) => {
    list.hidden = !on;
    toggle.setAttribute('aria-expanded', String(on));
    toggle.textContent = on ? t('audio.hideTranscript') : t('audio.showTranscript');
  };
  toggle.addEventListener('click', () => setT(list.hidden));
  setT(false);

  add(wrap,
    m.license ? h('p', { class: 'efl-small efl-muted', 'data-testid': 'media-license' }, t('cin.license', { holder: m.license.holder, type: m.license.type })) : null,
    segments ? null : h('p', { class: 'efl-notice', role: 'note' }, t('cin.noSegments')),
    h('div', { class: 'efl-video-frame' }, video),
    strip, controls, toggle, list);
  wrap.player = {
    playCue: (i) => (segments ? playSegment(i) : null),
    stop: () => { if (!video.paused) { video.pause(); } },
    video
  };
  /* release the generated subtitle files when the view is replaced */
  const obs = new MutationObserver(() => {
    if (!wrap.isConnected && wrap.dataset.mounted) {
      obs.disconnect();
      document.removeEventListener('fullscreenchange', syncTracks);
      if (!video.paused) { video.pause(); }
      blobs.forEach((u) => URL.revokeObjectURL(u));
    }
    if (wrap.isConnected) { wrap.dataset.mounted = 'true'; }
  });
  obs.observe(document.body, { childList: true, subtree: true });
  return wrap;
}
