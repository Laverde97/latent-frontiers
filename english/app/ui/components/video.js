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
     youtube-nocookie  official YouTube IFrame player, loaded only after
                       the learner agrees (youtube.js). Never script mode.
     vimeo             accepted by the schema, NOT played in this release
                       (no third-party iframe is loaded): the scene falls
                       back to script mode and says so.
   Captions mode (en | en-es | off) is shared by both players and kept for
   the page session only (it is not progress, so it is never stored).
   ========================================================================= */

import { h, add, clear, nextId, pick } from '../dom.js';
import { t } from '../../i18n.js';
import { wholeVideoPlayer } from './whole-video.js';
import { segmentPlayerUI, speedSelect, syntheticNotice } from './audio.js';
import { cuesToLines, cuesToVTT, cueAt, cueAtOrBefore } from '../../core/cues.js';
import { PLAYABLE_PROVIDERS } from '../../core/content.js';
import { getEnglishVoices, ttsSupported } from '../../audio/tts.js';
import { castVoices, LEVEL_RATE, ACCENTS } from '../../audio/voices.js';
import { youtubePlayer } from './youtube.js';

export const CAPTION_MODES = ['en', 'en-es', 'off'];
let captionMode = 'en';
export const getCaptionMode = () => captionMode;
export function setCaptionMode(m) { if (CAPTION_MODES.includes(m)) { captionMode = m; } }

export const dataURL = (path) => new URL(`../../../data/${path}`, import.meta.url).href;

/* ---- voice casting (one cast per scene, kept for the page session) -------
   The cast is computed once from the browser's English voices and reused
   by every phase, so each character keeps the same voice throughout. The
   «one voice for everyone» choice is session-only: it is not progress. */
let singleVoiceSession = false;
/* «Practise with another accent»: session-only, per scene. Only the voices
   change; exercises, scores and progress are exactly the same. */
const practiceAccents = new Map();
const castStates = new Map();

export function characterIndex(scene, name) {
  const chars = scene.characters || [];
  const i = chars.findIndex((c) => c.name === name);
  if (i >= 0) { return i; }
  const order = [...new Set(scene.cues.map((c) => c.speaker))];
  return chars.length + Math.max(0, order.indexOf(name));
}

function sceneCharacters(scene) {
  if (scene.characters && scene.characters.length) { return scene.characters; }
  /* older/simple scenes: one neutral entry per speaker */
  return [...new Set(scene.cues.map((c) => c.speaker))].map((name) => ({ name, voice: { gender: 'any', age: 'adult', accent: 'en-US' } }));
}

export async function sceneCast(scene, ctx) {
  let st = castStates.get(scene.id);
  if (!st) {
    st = { listeners: new Set(), quality: 'none', voiceCount: 0, cast: new Map(), single: singleVoiceSession };
    st.voiceFor = (name) => {
      const e = st.cast.get(name);
      return e ? { voiceURI: e.voiceURI, pitch: e.pitch, lang: e.lang } : null;
    };
    st.voiceForCue = (cueId) => {
      const c = scene.cues.find((x) => x.id === cueId);
      return c ? st.voiceFor(c.speaker) : null;
    };
    st.recompute = async () => {
      const voices = ttsSupported() ? await getEnglishVoices() : [];
      const plain = voices.map((v) => ({ name: v.name, lang: v.lang, voiceURI: v.voiceURI }));
      const practice = practiceAccents.get(scene.id) || null;
      const r = castVoices(sceneCharacters(scene), plain, {
        singleVoice: singleVoiceSession, preferredURI: ctx.store.state.settings.voiceURI || null,
        sceneAccent: scene.accent || null, practiceAccent: practice
      });
      /* accents the learner can practise with: those with at least one voice */
      const tags = new Set(plain.map((v) => String(v.lang || '').replace('_', '-').toLowerCase()));
      Object.assign(st, r, { single: singleVoiceSession, practice, accents: ACCENTS.filter((a) => tags.has(a.toLowerCase())) });
      st.listeners.forEach((fn) => fn(st));
    };
    castStates.set(scene.id, st);
    await st.recompute();
  } else if (st.single !== singleVoiceSession || st.practice !== (practiceAccents.get(scene.id) || null)) {
    await st.recompute();
  }
  return st;
}

export function setPracticeAccent(sceneId, accent) {
  if (accent) { practiceAccents.set(sceneId, accent); } else { practiceAccents.delete(sceneId); }
  const st = castStates.get(sceneId);
  return st ? st.recompute() : Promise.resolve();
}

/* "inglés británico (en-GB)" / "British English (en-GB)" */
export const accentName = (a) => `${t(`cin.accent.${a}`)} (${a})`;

export function setSingleVoice(on) {
  singleVoiceSession = !!on;
  castStates.forEach((st) => { st.recompute(); });
}

/* Cast list: who is who, the voice each one uses (and how sure we are of
   its type), and who is speaking now. Not colour alone: initial + name. */
function castPanel(scene, ctx, castState, { mode = 'tts' } = {}) {
  const lang = ctx.lang();
  const es = ctx.esOn();
  const chars = sceneCharacters(scene);
  const list = h('ul', { class: 'efl-cast', 'aria-label': t('cin.castTitle'), 'data-testid': 'cast' });
  const items = new Map();
  const notice = h('div', { 'data-testid': 'cast-notice-slot' });
  const draw = () => {
    clear(list);
    clear(notice);
    chars.forEach((c) => {
      const k = characterIndex(scene, c.name);
      const e = castState && castState.cast.get(c.name);
      let voiceText = null;
      if (mode === 'video') { voiceText = t('cin.voiceInVideo'); } else if (e && e.voiceURI) {
        const notes = [];
        if (e.approx === 'child-pitch') { notes.push(t('cin.voiceChildApprox')); } else if (e.approx === 'shared-pitch') { notes.push(t('cin.voiceSharedPitch')); }
        if (c.voice && c.voice.gender !== 'any' && !(castState && castState.single)) { notes.push(e.genderMatch === 'name' ? t('cin.voiceTypeByName') : t('cin.voiceTypeUnknown')); }
        if (e.accent && !e.accentMatch) { notes.push(t('cin.voiceAccentMissing', { accent: accentName(e.accent) })); }
        voiceText = `${t('cin.voice')}: ${e.label}${notes.length ? ` — ${notes.join(' · ')}` : ''}`;
      }
      const li = h('li', { class: `efl-cast__item efl-spk-${k % 6}`, 'data-character': c.name },
        h('span', { class: 'efl-cast__badge', 'aria-hidden': 'true' }, c.name.slice(0, 1).toUpperCase()),
        h('span', { class: 'efl-cast__body' },
          h('span', null, h('strong', { lang: 'en' }, c.name), h('span', { class: 'efl-cast__now efl-small' })),
          c.role ? h('span', { class: 'efl-small' }, ` — ${pick(c.role, lang)}`) : null,
          c.role && es && lang !== 'es' && c.role.es ? h('span', { class: 'efl-es', lang: 'es' }, c.role.es) : null,
          voiceText ? h('span', { class: 'efl-small efl-muted efl-cast__voice', 'data-testid': `voice-${c.name}` }, voiceText) : null));
      items.set(c.name, li);
      list.append(li);
    });
    if (mode === 'tts' && castState && castState.quality !== 'distinct' && castState.quality !== 'none' && chars.length > 1) {
      notice.append(h('p', { class: 'efl-notice efl-notice--warn', role: 'note', 'data-testid': 'voices-fallback' },
        castState.single ? t('cin.voicesSingleChosen') : t('cin.voicesFallback', { n: castState.voiceCount })));
    }
    if (mode === 'tts' && castState && castState.practice) {
      notice.append(h('p', { class: 'efl-notice', role: 'note', 'data-testid': 'practice-note' },
        t('cin.practiceNote', { accent: accentName(castState.practice) })));
    }
    if (current) { mark(current); }
  };
  let current = null;
  const mark = (name) => {
    current = name;
    items.forEach((li, n) => {
      const on = n === name;
      li.classList.toggle('is-speaking', on);
      if (on) { li.setAttribute('aria-current', 'true'); } else { li.removeAttribute('aria-current'); }
      li.querySelector('.efl-cast__now').textContent = on ? ` ${t('cin.speakingNow')}` : '';
    });
  };
  draw();
  if (castState) { castState.listeners.add(draw); }
  const singleId = nextId('one');
  const single = mode === 'tts' && chars.length > 1 && ttsSupported()
    ? h('p', { class: 'efl-small' },
      h('input', { type: 'checkbox', id: singleId, 'data-testid': 'single-voice', checked: !!(castState && castState.single) }),
      h('label', { for: singleId }, ` ${t('cin.singleVoice')}`))
    : null;
  if (single) { single.querySelector('input').addEventListener('change', (ev) => setSingleVoice(ev.target.checked)); }
  /* «Practise with another accent» (session only; never progress) */
  let practice = null;
  if (mode === 'tts' && castState && ttsSupported() && castState.accents && castState.accents.length) {
    const pid = nextId('acc');
    const original = scene.accent || (chars[0] && chars[0].voice && chars[0].voice.accent) || 'en-US';
    const sel = h('select', { id: pid, class: 'efl-select', 'data-testid': 'practice-accent' },
      h('option', { value: '', selected: !castState.practice }, t('cin.practiceOriginal', { accent: accentName(original) })),
      castState.accents.map((a) => h('option', { value: a, selected: castState.practice === a }, accentName(a))));
    sel.addEventListener('change', () => { setPracticeAccent(scene.id, sel.value || null); });
    practice = h('p', { class: 'efl-small efl-field-inline' }, h('label', { for: pid }, `${t('cin.practiceAccent')} `), sel);
  }
  const el = h('section', { class: 'efl-cast-wrap', 'aria-label': t('cin.castTitle') },
    h('h4', { class: 'efl-h4' }, t('cin.castTitle')), list, notice, single, practice,
    mode === 'tts' ? h('p', { class: 'efl-small efl-muted' }, t('cin.voicesHonest')) : null);
  el.mark = mark;
  el.release = () => { if (castState) { castState.listeners.delete(draw); } };
  return el;
}

/* subtitle line under the picture (both players) */
function captionStrip(scene) {
  const who = h('span', { class: 'efl-captions__who', lang: 'en', 'data-testid': 'caption-speaker' });
  const en = h('span', { class: 'efl-captions__en', lang: 'en' });
  const es = h('span', { class: 'efl-captions__es', lang: 'es' });
  const el = h('div', { class: 'efl-captions', 'data-testid': 'captions' }, who, en, es);
  let last = null;
  el.show = (cue) => {
    last = cue;
    el.hidden = captionMode === 'off';
    el.dataset.mode = captionMode;
    who.textContent = cue ? `${cue.speaker}:` : '';
    who.className = `efl-captions__who${cue && scene ? ` efl-spk-${characterIndex(scene, cue.speaker) % 6}` : ''}`;
    el.dataset.speaker = cue ? cue.speaker : '';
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
/* opts.cast: the scene's voice cast (sceneCast), used by script mode */
export function scenePlayer(scene, ctx, opts = {}) {
  const provider = scene.media && scene.media.provider;
  if (provider === 'self') { return videoPlayer(scene, ctx, opts); }
  if (provider === 'whole-video') { return wholeVideoPlayer(scene, ctx, opts); }
  if (provider === 'youtube-nocookie') { return youtubePlayer(scene, ctx, { ...opts, captionStrip }); }
  const wrap = h('div', { class: 'efl-scene-player' });
  if (!PLAYABLE_PROVIDERS.includes(provider)) {
    wrap.append(h('p', { class: 'efl-notice efl-notice--warn', role: 'note', 'data-testid': 'provider-pending' }, t('cin.providerPending', { provider: String(provider) })));
  }
  wrap.append(scriptPlayer(scene, ctx, opts));
  wrap.player = wrap.lastChild.player;
  return wrap;
}

/* ---- script mode (TTS, one voice per character) ---------------------------- */
export function scriptPlayer(scene, ctx, { onFirstPlay, onEnded, cast = null } = {}) {
  const cues = scene.cues;
  const strip = captionStrip(scene);
  const panel = castPanel(scene, ctx, cast, { mode: 'tts' });
  const fallbackNote = h('div', { 'aria-live': 'polite' });
  let warnedClip = false;
  const linesFor = () => cuesToLines(cues).map((ln, i) => {
    const v = cast ? cast.voiceFor(ln.speaker) : null;
    return { ...ln, ...(v || {}), audioSrc: cues[i].audio ? dataURL(cues[i].audio) : undefined };
  });
  const suggested = LEVEL_RATE[scene.level] || 1;
  const seg = segmentPlayerUI(linesFor(), ctx, {
    transcript: false,
    rate: suggested,
    onFirstPlay,
    onSegment: (i) => { strip.show(cues[i]); panel.mark(cues[i].speaker); },
    onState: (s, info) => { if (s === 'ended' && info.whole && onEnded) { onEnded(); } },
    onFallback: () => {
      if (warnedClip) { return; }
      warnedClip = true;
      fallbackNote.append(h('p', { class: 'efl-notice efl-notice--warn', role: 'note', 'data-testid': 'clip-fallback' }, t('cin.clipFallback')));
    }
  });
  /* a new cast (e.g. «one voice for everyone») applies from the next line on */
  const onCast = () => { if (seg.player) { seg.player.lines = linesFor(); } };
  if (cast) { cast.listeners.add(onCast); }
  const wrap = h('div', { class: 'efl-scene-player efl-scene-player--script', 'data-provider': 'script', 'data-cast-quality': cast ? cast.quality : 'none' });
  add(wrap,
    h('p', { class: 'efl-notice', role: 'note', 'data-testid': 'script-mode' }, t('cin.scriptMode')),
    syntheticNotice(),
    illustration(scene, ctx.lang()),
    panel,
    strip,
    h('div', { class: 'efl-row efl-row--wrap' }, captionSelect(() => strip.refresh()),
      h('span', { class: 'efl-small efl-muted', 'data-testid': 'suggested-rate' }, t('cin.suggestedRate', { level: scene.level, rate: suggested }))),
    seg,
    fallbackNote);
  wrap.player = {
    playCue: (i) => { if (seg.player) { seg.player.playFrom(i, { single: true }); } },
    stop: () => { if (seg.player && seg.player.playing) { seg.player.stop(); } }
  };
  /* stop listening to cast changes when the view is replaced */
  const obs = new MutationObserver(() => {
    if (wrap.dataset.mounted && !wrap.isConnected) { obs.disconnect(); if (cast) { cast.listeners.delete(onCast); } panel.release(); }
    if (wrap.isConnected) { wrap.dataset.mounted = 'true'; }
  });
  obs.observe(document.body, { childList: true, subtree: true });
  return wrap;
}

/* ---- HTML5 video (own or licensed media) ------------------------------- */
export function videoPlayer(scene, ctx, { onFirstPlay, onEnded, cast = null } = {}) {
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

  const strip = captionStrip(scene);
  const panel = castPanel(scene, ctx, null, { mode: 'video' });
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
    if (k >= 0) { setIndex(k); panel.mark(cues[k].speaker); }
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
    const fallback = scriptPlayer(scene, ctx, { onFirstPlay, onEnded, cast });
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
    panel,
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
