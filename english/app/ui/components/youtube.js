/* =========================================================================
   youtube.js — Cinema English scenes on YouTube (media.provider
   "youtube-nocookie"), played ONLY through the official IFrame Player API.

   - Privacy: nothing from YouTube (script, iframe, thumbnail) is requested
     until the learner presses «Load the YouTube video». The consent lasts
     for the page session only: it is not progress and is never stored.
     The player uses the privacy-enhanced host (youtube-nocookie.com).
   - The player is never covered or altered. Our controls sit outside it and
     only call the official API: play / pause, seekTo + pause at the end of a
     line (segment repetition without downloading or cutting anything),
     playback rate when the video offers it.
   - Captions «on / off» re-create the player with the official
     cc_load_policy parameter; the player's own CC button keeps working.
     Our own caption strip is used only when media.ownCaptions is true
     (open licence or the holder's permission).
   - If the video cannot be embedded (errors 100/101/150) or the API does
     not load, the learner gets the official link to watch it on YouTube and
     comes back to answer. Never script mode: a synthetic voice would
     re-perform someone else's dialogue.
   ========================================================================= */

import { h, add, clear } from '../dom.js';
import { t } from '../../i18n.js';
import { speedSelect } from './audio.js';
import { cueAt, cueAtOrBefore } from '../../core/cues.js';

export const YT_API = 'https://www.youtube.com/iframe_api';
export const YT_HOST = 'https://www.youtube-nocookie.com';
const API_TIMEOUT_MS = 15000;
const NOT_EMBEDDABLE = [100, 101, 150];

/* session-only choices (never stored) */
let consent = false;
let captionsOn = true;
export const ytConsentGiven = () => consent;

let apiPromise = null;
/* Loads the official IFrame API once; rejects if it cannot be loaded. */
export function loadYouTubeAPI() {
  if (window.YT && window.YT.Player) { return Promise.resolve(window.YT); }
  if (apiPromise) { return apiPromise; }
  apiPromise = new Promise((resolve, reject) => {
    const prev = window.onYouTubeIframeAPIReady;
    const timer = setTimeout(() => fail(new Error('timeout')), API_TIMEOUT_MS);
    function fail(err) { clearTimeout(timer); apiPromise = null; reject(err); }
    window.onYouTubeIframeAPIReady = () => {
      clearTimeout(timer);
      if (typeof prev === 'function') { prev(); }
      resolve(window.YT);
    };
    const s = document.createElement('script');
    s.src = YT_API;
    s.async = true;
    s.onerror = () => fail(new Error('load'));
    document.head.append(s);
  });
  return apiPromise;
}

const mmss = (sec) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
export const cueRange = (c) => `${mmss(c.start)}–${mmss(c.end)}`;

/* title, channel, original link and terms: shown before and after loading */
export function youtubeCredits(scene) {
  const m = scene.media;
  return h('div', { class: 'efl-yt__credits', 'data-testid': 'yt-credits' },
    h('p', { class: 'efl-small' },
      h('strong', { lang: 'en', 'data-testid': 'yt-title' }, m.videoTitle || scene.title), ' · ',
      h('a', { href: m.channel.url, target: '_blank', rel: 'noopener noreferrer', 'data-testid': 'yt-channel' }, m.channel.name), ' · ',
      h('a', { href: m.url, target: '_blank', rel: 'noopener noreferrer', 'data-testid': 'yt-link' }, t('cin.yt.original'))),
    h('p', { class: 'efl-small efl-muted', 'data-testid': 'yt-terms' }, t('cin.yt.terms', { channel: m.channel.name }),
      m.license && m.license.type !== 'youtube-standard' ? ` ${t('cin.license', { holder: m.license.holder, type: m.license.type })}` : ''));
}

/* opts: onFirstPlay, onEnded, captionStrip (factory, only with ownCaptions) */
export function youtubePlayer(scene, ctx, { onFirstPlay, onEnded, captionStrip = null, captions = null } = {}) {
  /* a whole video starts without captions: first viewing without help */
  if (captions !== null) { captionsOn = captions; }
  const m = scene.media;
  const cues = scene.cues;
  const segments = m.allowsSegments !== false;
  const wrap = h('div', { class: 'efl-scene-player efl-scene-player--youtube', 'data-provider': 'youtube-nocookie' });
  const stage = h('div', { class: 'efl-yt__stage' });
  const status = h('span', { class: 'efl-player__status', 'aria-live': 'polite', 'data-testid': 'video-status' });
  const strip = m.ownCaptions && captionStrip ? captionStrip(scene) : null;
  let yt = null;          /* YT.Player */
  let ready = false;
  let played = false;
  let stopAt = null;
  let poll = 0;
  let pending = null;     /* line requested before the player was ready */
  let failed = false;
  let holding = false;   /* practice timer held while the video plays */
  const hold = (on) => { if (on !== holding) { holding = on; if (on) { ctx.timer.hold(); } else { ctx.timer.release(); } } };

  const first = () => { if (!played) { played = true; if (onFirstPlay) { onFirstPlay(); } } };
  const stopPoll = () => { clearInterval(poll); poll = 0; hold(false); };
  const onTick = () => {
    if (!yt || !ready) { return; }
    const tm = yt.getCurrentTime();
    const k = cueAt(cues, tm);
    if (k >= 0) { status.textContent = t('audio.segment', { n: k + 1, total: cues.length }); }
    if (strip) { strip.show(k >= 0 ? cues[k] : null); }
    if (stopAt != null && tm >= stopAt) { stopAt = null; yt.pauseVideo(); }
  };

  /* the video cannot be shown here: official link, come back to answer */
  const fallback = (reason) => {
    if (failed) { return; }
    failed = true;
    stopPoll();
    try { if (yt) { yt.destroy(); } } catch { /* already gone */ }
    yt = null;
    ready = false;
    clear(stage);
    const link = h('a', { class: 'efl-btn efl-btn--primary', href: m.url, target: '_blank', rel: 'noopener noreferrer', 'data-testid': 'yt-open' }, t('cin.yt.open'));
    /* opening it on YouTube counts as starting to watch: «I watched it» is enabled */
    link.addEventListener('click', first);
    add(stage, h('div', { class: 'efl-notice efl-notice--warn', role: 'alert', 'data-testid': 'yt-fallback' },
      h('p', null, t(reason === 'embed' ? 'cin.yt.notEmbeddable' : 'cin.yt.notLoaded')),
      h('p', null, t('cin.yt.comeBack')), link));
    controls.hidden = true;
  };

  const create = async (startAt = 0) => {
    let YT;
    try { YT = await loadYouTubeAPI(); } catch { fallback('load'); return; }
    if (failed) { return; }
    clear(stage);
    const mount = h('div', { 'data-testid': 'yt-mount' });
    stage.append(h('div', { class: 'efl-video-frame efl-yt__frame' }, mount));
    ready = false;
    yt = new YT.Player(mount, {
      host: YT_HOST,
      videoId: m.videoId,
      width: '640',
      height: '360',
      playerVars: {
        playsinline: 1, rel: 0, autoplay: 0,
        cc_load_policy: captionsOn ? 1 : 0, cc_lang_pref: 'en',
        /* media.clip: the stretch of a longer video the activity uses
           (official start / end parameters; the video itself is untouched) */
        start: Math.floor(Math.max(startAt, m.clip ? m.clip.start : 0)),
        ...(m.clip ? { end: Math.ceil(m.clip.end) } : {}),
        origin: window.location.origin
      },
      events: {
        onReady: () => {
          ready = true;
          status.textContent = t('audio.ready');
          fillRates();
          if (pending != null) { const k = pending; pending = null; playSegment(k); }
        },
        onStateChange: (e) => {
          const S = YT.PlayerState || { ENDED: 0, PLAYING: 1, PAUSED: 2 };
          if (e.data === S.PLAYING) {
            first();
            hold(true);
            playBtn.textContent = `⏸ ${t('audio.pause')}`;
            playBtn.setAttribute('aria-pressed', 'true');
            if (!poll) { poll = setInterval(onTick, 100); }
          } else {
            playBtn.textContent = `▶ ${t('audio.play')}`;
            playBtn.setAttribute('aria-pressed', 'false');
            stopPoll();
            if (e.data === S.ENDED) { stopAt = null; status.textContent = t('audio.ended'); if (onEnded) { onEnded(); } }
          }
        },
        onError: (e) => { fallback(NOT_EMBEDDABLE.includes(e.data) ? 'embed' : 'load'); }
      }
    });
  };

  const load = () => { consent = true; controls.hidden = false; create(0); };

  const playSegment = (i) => {
    const k = Math.max(0, Math.min(cues.length - 1, i));
    if (!yt || !ready) { pending = consent ? k : null; return; }
    first();
    stopAt = cues[k].end;
    yt.seekTo(cues[k].start, true);
    yt.playVideo();
    status.textContent = t('audio.segment', { n: k + 1, total: cues.length });
  };
  const current = () => { const k = yt && ready ? cueAtOrBefore(cues, yt.getCurrentTime() + 0.05) : 0; return k < 0 ? 0 : k; };

  const playBtn = h('button', { type: 'button', class: 'efl-btn efl-btn--primary', 'data-testid': 'player-play', 'aria-pressed': 'false' }, '▶ ', t('audio.play'));
  playBtn.addEventListener('click', () => {
    if (!yt || !ready) { return; }
    stopAt = null;
    if (yt.getPlayerState() === 1) { yt.pauseVideo(); } else { first(); yt.playVideo(); }
  });
  const btn = (label, aria, fn, testid) => {
    const b = h('button', { type: 'button', class: 'efl-btn efl-btn--ghost', 'aria-label': aria, 'data-testid': testid }, label);
    b.addEventListener('click', fn);
    return b;
  };
  const speed = speedSelect(1, (r) => { if (yt && ready) { yt.setPlaybackRate(r); } });
  const rateSel = speed.querySelector('select');
  /* only the rates the video offers */
  const fillRates = () => {
    const avail = (yt.getAvailablePlaybackRates && yt.getAvailablePlaybackRates()) || [1];
    for (const o of [...rateSel.options]) { o.disabled = !avail.includes(Number(o.value)); }
    rateSel.value = '1';
  };
  const ccBtn = h('button', { type: 'button', class: 'efl-btn efl-btn--ghost', 'data-testid': 'yt-captions', 'aria-pressed': String(captionsOn) });
  const drawCc = () => { ccBtn.textContent = captionsOn ? t('cin.yt.captionsOn') : t('cin.yt.captionsOff'); ccBtn.setAttribute('aria-pressed', String(captionsOn)); };
  drawCc();
  ccBtn.addEventListener('click', () => {
    captionsOn = !captionsOn;
    drawCc();
    if (yt && ready) {
      const at = yt.getCurrentTime();
      stopPoll();
      yt.destroy();
      yt = null;
      create(at);
    }
  });
  const controls = h('div', { class: 'efl-player__controls', role: 'group', 'aria-label': t('cin.videoControls') },
    playBtn,
    segments ? btn('⏮', t('audio.prev'), () => playSegment(current() - 1), 'player-prev') : null,
    segments ? btn('🔁', t('audio.repeatSegment'), () => playSegment(current()), 'player-repeat') : null,
    segments ? btn('⏭', t('audio.next'), () => playSegment(current() + 1), 'player-next') : null,
    speed, ccBtn, status);

  if (consent) {
    create(0);
  } else {
    controls.hidden = true;
    const loadBtn = h('button', { type: 'button', class: 'efl-btn efl-btn--primary', 'data-testid': 'yt-load' }, t('cin.yt.load'));
    loadBtn.addEventListener('click', load);
    stage.append(h('div', { class: 'efl-yt__consent efl-notice', role: 'note', 'data-testid': 'yt-consent' },
      h('p', null, t('cin.yt.privacy')), loadBtn));
  }

  add(wrap, youtubeCredits(scene),
    segments ? null : h('p', { class: 'efl-notice', role: 'note' }, t('cin.noSegments')),
    stage, strip, controls);
  wrap.player = {
    playCue: (i) => (segments ? playSegment(i) : null),
    stop: () => { stopAt = null; if (yt && ready) { yt.pauseVideo(); } },
    get ready() { return ready; }
  };
  /* destroy the player when the view is replaced */
  const obs = new MutationObserver(() => {
    if (!wrap.isConnected && wrap.dataset.mounted) {
      obs.disconnect();
      stopPoll();
      try { if (yt) { yt.destroy(); } } catch { /* already gone */ }
      yt = null;
    }
    if (wrap.isConnected) { wrap.dataset.mounted = 'true'; }
  });
  obs.observe(document.body, { childList: true, subtree: true });
  return wrap;
}

/* «Watch the clip (mm:ss–mm:ss)»: plays the line that supports an answer */
export function clipButton(scene, cueId, player, label) {
  const k = scene.cues.findIndex((c) => c.id === cueId);
  if (k < 0) { return null; }
  const b = h('button', { type: 'button', class: 'efl-btn efl-btn--ghost efl-btn--small', 'data-testid': `clip-${cueId}` },
    '▶ ', label, ` (${cueRange(scene.cues[k])})`);
  b.addEventListener('click', () => { if (player && player.player) { player.player.playCue(k); } });
  return b;
}
