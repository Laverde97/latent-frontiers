/* =========================================================================
   audio-check.js — «Test audio»: four independent checks, each started by
   the learner, plus the question only a person can answer («Did you hear
   it?»). Three kinds of result are never mixed:
     - what the browser reports (the clock advanced, the voice finished);
     - what the learner confirms having heard;
     - what was not tested.
   The confirmation lasts for the page session: it is not progress.
   Nothing is requested from YouTube until its own button is pressed.
   ========================================================================= */

import { h, add, clear, announce } from '../dom.js';
import { t } from '../../i18n.js';
import { speak, ttsSupported, getEnglishVoices, onAudioResult } from '../../audio/tts.js';
import { loadYouTubeAPI, YT_HOST } from './youtube.js';

const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
export const heard = { value: null };   /* null | true | false, this session */

/* half a second of 440 Hz as a WAV file: a normal media element, no network */
export function testWav(seconds = 1, hz = 440) {
  const rate = 8000;
  const n = Math.round(rate * seconds);
  const buf = new ArrayBuffer(44 + n * 2);
  const v = new DataView(buf);
  const str = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); str(8, 'WAVEfmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  str(36, 'data'); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) {
    const fade = Math.min(1, i / 400, (n - i) / 400);
    v.setInt16(44 + i * 2, Math.sin((i / rate) * 2 * Math.PI * hz) * 9000 * fade, true);
  }
  return new Blob([buf], { type: 'audio/wav' });
}

export async function toneCheck() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) { return { ok: false, reason: 'unsupported' }; }
  const ac = new AC();
  try {
    await Promise.race([ac.resume(), wait(1500)]);
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    gain.gain.value = 0.15;
    osc.connect(gain).connect(ac.destination);
    osc.start();
    const from = ac.currentTime;
    await wait(1000);
    const advanced = ac.currentTime - from;
    osc.stop();
    if (ac.state !== 'running') { return { ok: false, reason: 'blocked' }; }
    return advanced > 0.2 ? { ok: true } : { ok: false, reason: 'stalled' };
  } finally { ac.close().catch(() => {}); }
}

export async function mediaCheck() {
  const url = URL.createObjectURL(testWav());
  const audio = new window.Audio(url);
  try {
    const started = await Promise.race([audio.play().then(() => 'ok', (e) => (e.name === 'NotAllowedError' ? 'blocked' : 'media')), wait(4000).then(() => 'stalled')]);
    if (started !== 'ok') { return { ok: false, reason: started }; }
    await wait(700);
    if (audio.muted || audio.volume === 0) { return { ok: false, reason: 'muted' }; }
    return audio.currentTime > 0 ? { ok: true } : { ok: false, reason: 'stalled' };
  } finally { audio.pause(); URL.revokeObjectURL(url); }
}

export async function voiceCheck() {
  if (!ttsSupported()) { return { ok: false, reason: 'unsupported' }; }
  const voices = await getEnglishVoices();
  if (!voices.length) { return { ok: false, reason: 'no-voice' }; }
  const r = await speak('Hello! This is a sound test.', { rate: 1 });
  return r === 'ended' ? { ok: true } : { ok: false, reason: r === 'no-start' ? 'voice-no-start' : 'voice-error' };
}

/* what the pattern of results points to; never a verdict on the computer */
export function interpret(res) {
  const done = ['tone', 'media', 'voice'].filter((k) => res[k]);
  if (done.length < 3) { return null; }
  if (res.tone.ok && res.media.ok && res.voice.ok) { return 'all-ok'; }
  if (!res.tone.ok && !res.media.ok) { return 'no-output'; }
  if (res.tone.ok && res.media.ok && !res.voice.ok) { return 'voice-only'; }
  return 'mixed';
}

export function audioCheck(ctx, { open = false } = {}) {
  const res = {};
  const box = h('details', { class: 'efl-card efl-card--wide efl-audio-check', 'data-testid': 'audio-check', open: open ? true : null },
    h('summary', null, h('strong', null, t('ach.title'))), h('p', { class: 'efl-small' }, t('ach.intro')));
  const verdict = h('div', { 'aria-live': 'polite', 'data-testid': 'ach-verdict' });
  const human = h('div', { class: 'efl-row efl-row--wrap', role: 'group', 'aria-label': t('ach.heardQ'), hidden: true });
  const humanOut = h('p', { class: 'efl-small', 'aria-live': 'polite', 'data-testid': 'ach-human' }, t('ach.human.none'));

  const row = (key, run) => {
    const out = h('span', { class: 'efl-small', 'aria-live': 'polite', 'data-testid': `ach-${key}-out` }, t('ach.untested'));
    const btn = h('button', { type: 'button', class: 'efl-btn', 'data-testid': `ach-${key}` }, '▶ ', t(`ach.${key}`));
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      out.textContent = t('ach.running');
      let r;
      try { r = await run(); } catch (e) { r = { ok: false, reason: 'media' }; }
      res[key] = r;
      btn.disabled = false;
      clear(out);
      add(out, r.ok ? `✓ ${t('ach.browserOk')}` : `✗ ${t(`ach.why.${r.reason}`)}`);
      out.className = r.ok ? 'efl-small efl-ok' : 'efl-small efl-warn';
      human.hidden = false;
      const v = interpret(res);
      clear(verdict);
      if (v) { add(verdict, h('p', { class: 'efl-notice', 'data-verdict': v }, t(`ach.verdict.${v}`))); }
    });
    return h('li', null, btn, ' ', out);
  };
  const say = (v) => {
    heard.value = v;
    humanOut.textContent = t(v ? 'ach.human.yes' : 'ach.human.no');
    announce(humanOut.textContent);
  };
  add(human, h('span', null, t('ach.heardQ')),
    h('button', { type: 'button', class: 'efl-btn', 'data-testid': 'ach-heard-yes', onclick: () => say(true) }, t('ach.heardYes')),
    h('button', { type: 'button', class: 'efl-btn', 'data-testid': 'ach-heard-no', onclick: () => say(false) }, t('ach.heardNo')));
  add(box, h('ol', { class: 'efl-plain efl-audio-check__list' }, row('tone', toneCheck), row('media', mediaCheck), row('voice', voiceCheck), youtubeRow(res)),
    verdict, human, humanOut,
    h('details', null, h('summary', null, t('ach.stepsTitle')), h('ol', { class: 'efl-small' }, [1, 2, 3, 4, 5].map((n) => h('li', null, t(`ach.step${n}`))))));
  return box;
}

/* the official player: loaded only when this button is pressed. The video is
   the one Google uses in its own embedded-player examples (Google for
   Developers); it is a playback check, not course material. */
const YT_TEST = { id: 'M7lc1UVf-VE', url: 'https://www.youtube.com/watch?v=M7lc1UVf-VE' };
function youtubeRow(res) {
  const out = h('span', { class: 'efl-small', 'aria-live': 'polite', 'data-testid': 'ach-video-out' }, t('ach.untested'));
  const stage = h('div');
  const btn = h('button', { type: 'button', class: 'efl-btn', 'data-testid': 'ach-video' }, '▶ ', t('ach.video'));
  const fail = (reason) => { res.video = { ok: false, reason }; out.className = 'efl-small efl-warn'; out.textContent = `✗ ${t(`ach.why.${reason}`)}`; btn.disabled = false; };
  btn.addEventListener('click', async () => {
    btn.disabled = true;
    out.textContent = t('ach.running');
    clear(stage);
    const mount = h('div');
    stage.append(h('div', { class: 'efl-video-frame' }, mount));
    let YT;
    try { YT = await loadYouTubeAPI(); } catch { clear(stage); fail('video-load'); return; }
    const player = new YT.Player(mount, {
      host: YT_HOST, videoId: YT_TEST.id, width: '480', height: '270', playerVars: { playsinline: 1, rel: 0, origin: window.location.origin },
      events: {
        onReady: () => { out.textContent = t('ach.videoPress'); btn.disabled = false; },
        onError: () => fail('video-embed'),
        onStateChange: async (e) => {
          if (e.data !== 1) { return; }
          const from = player.getCurrentTime();
          await wait(1500);
          if (!stage.isConnected) { return; }
          if (player.isMuted() || player.getVolume() === 0) { fail('muted'); return; }
          if (player.getCurrentTime() <= from) { fail('stalled'); return; }
          res.video = { ok: true };
          out.className = 'efl-small efl-ok';
          out.textContent = `✓ ${t('ach.browserOk')}`;
        }
      }
    });
  });
  return h('li', null, btn, ' ', out, ' ',
    h('a', { href: YT_TEST.url, target: '_blank', rel: 'noopener noreferrer', class: 'efl-small' }, t('ach.videoLink'), h('span', { class: 'efl-sr' }, ` (${t('ac.newTab')})`), ' ↗'), stage);
}

/* One discreet, page-wide alert when a sound fails anywhere in the app */
export function audioAlert(ctx) {
  const slot = h('div', { role: 'alert', 'data-testid': 'audio-alert' });
  onAudioResult((r) => {
    clear(slot);
    if (r.ok) { return; }
    const close = h('button', { type: 'button', class: 'efl-btn efl-btn--ghost', onclick: () => clear(slot) }, t('ach.close'));
    const go = h('button', { type: 'button', class: 'efl-btn', 'data-testid': 'audio-alert-check', onclick: () => { clear(slot); ctx.go('settings', { id: 'audio' }); } }, t('ach.open'));
    slot.append(h('div', { class: 'efl-notice efl-notice--warn' }, h('p', null, h('strong', null, t('ach.alertTitle')), ' ', t(r.reason === 'no-start' ? 'ach.why.voice-no-start' : 'ach.why.voice-error')),
      h('p', { class: 'efl-small' }, t('ach.alertSafe')), h('div', { class: 'efl-row' }, go, close)));
  });
  return slot;
}
