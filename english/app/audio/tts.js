/* =========================================================================
   tts.js — text-to-speech through the browser's speechSynthesis.

   Audio in this release is SYNTHETIC: it comes from the voices installed
   in the learner's browser/OS. We list a voice's declared language tag
   (e.g. en-GB) exactly as the browser reports it and never claim an accent
   beyond that tag.
   ========================================================================= */

const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined;

export function ttsSupported() {
  return !!synth && typeof window.SpeechSynthesisUtterance === 'function';
}

let voicesPromise = null;
export function getEnglishVoices() {
  if (!ttsSupported()) { return Promise.resolve([]); }
  if (!voicesPromise) {
    voicesPromise = new Promise((resolve) => {
      const pick = () => synth.getVoices().filter((v) => /^en([-_]|$)/i.test(v.lang));
      const now = pick();
      if (now.length) { resolve(now); return; }
      let done = false;
      const finish = () => { if (!done) { done = true; resolve(pick()); } };
      synth.addEventListener && synth.addEventListener('voiceschanged', finish, { once: true });
      setTimeout(finish, 1500);
    });
  }
  return voicesPromise;
}

let preferredURI = null;
let defaultRate = 0.9;
export function configureTTS({ voiceURI, rate } = {}) {
  if (voiceURI !== undefined) { preferredURI = voiceURI; }
  if (rate) { defaultRate = rate; }
}

async function chooseVoice(langHint, voiceURI = null) {
  const voices = await getEnglishVoices();
  if (!voices.length) { return null; }
  /* a voice cast for a character (Cinema English) wins over the default */
  if (voiceURI) {
    const v = voices.find((x) => x.voiceURI === voiceURI);
    if (v) { return v; }
  }
  if (preferredURI) {
    const v = voices.find((x) => x.voiceURI === preferredURI);
    if (v) { return v; }
  }
  if (langHint) {
    const v = voices.find((x) => x.lang.replace('_', '-').toLowerCase() === langHint.toLowerCase());
    if (v) { return v; }
  }
  return voices.find((x) => /en-US/i.test(x.lang)) || voices[0];
}

/* Speak text; resolves when finished or cancelled. Hooks let the UI show
   which segment is playing and keep the practice timer active. */
export const ttsHooks = { onStart: null, onEnd: null };

/* voiceURI / pitch: optional, for a character's own voice; without them
   speak() behaves as before (preferred voice from Settings). */
/* Result: 'ended' | 'cancelled' | 'error' | 'no-start'.
   'no-start' = the browser accepted the sentence but never began to speak
   (a stalled audio device or a voice that does not answer). Without this
   watchdog that failure is completely silent. */
export const START_TIMEOUT_MS = 6000;
/* Chrome may drop an utterance nobody references before its events fire */
const live = new Set();

/* Some engines cut one long utterance short, so long texts are spoken in
   groups of whole sentences. */
export function speechChunks(text, max = 180) {
  const out = [];
  for (const s of String(text).match(/[^.!?]+[.!?]+["'’”)]*\s*|[^.!?]+$/g) || [String(text)]) {
    const last = out[out.length - 1];
    if (last !== undefined && (last + s).length <= max) { out[out.length - 1] = last + s; } else { out.push(s); }
  }
  return out.map((x) => x.trim()).filter(Boolean);
}

export async function speak(text, opts = {}) {
  let r = 'ended';
  for (const part of speechChunks(text)) {
    r = await speakPart(part, opts);
    if (r !== 'ended') { return r; }
  }
  return r;
}

async function speakPart(text, { rate, lang, voiceURI, pitch, startTimeout = START_TIMEOUT_MS } = {}) {
  if (!ttsSupported()) { throw new Error('tts-unsupported'); }
  const voice = await chooseVoice(lang, voiceURI);
  return new Promise((resolve) => {
    const u = new window.SpeechSynthesisUtterance(text);
    live.add(u);
    u.rate = rate || defaultRate;
    if (typeof pitch === 'number' && pitch > 0) { u.pitch = Math.min(2, pitch); }
    u.lang = voice ? voice.lang : (lang || 'en-US');
    if (voice) { u.voice = voice; }
    let settled = false;
    let watchdog = 0;
    const end = (reason) => {
      if (settled) { return; }
      settled = true;
      clearTimeout(watchdog);
      live.delete(u);
      if (ttsHooks.onEnd) { ttsHooks.onEnd(); }
      reportAudio(reason, 'speech');
      resolve(reason);
    };
    u.onstart = () => clearTimeout(watchdog);
    u.onboundary = () => clearTimeout(watchdog);
    u.onend = () => end('ended');
    /* 'canceled' is the spelling Chrome uses for a queued utterance */
    u.onerror = (e) => end(e && ['interrupted', 'canceled'].includes(e.error) ? 'cancelled' : 'error');
    if (ttsHooks.onStart) { ttsHooks.onStart(text); }
    /* a queue left paused by another page or an earlier error stays mute */
    if (synth.paused && synth.resume) { synth.resume(); }
    synth.speak(u);
    watchdog = setTimeout(() => { end('no-start'); synth.cancel(); }, startTimeout);
  });
}

export const isAudioFailure = (r) => r === 'error' || r === 'no-start';

/* Last known state of the audio, for the interface: listeners receive
   { ok, reason, kind }. A cancelled clip says nothing either way. */
const audioListeners = new Set();
export function onAudioResult(fn) { audioListeners.add(fn); return () => audioListeners.delete(fn); }
export function reportAudio(reason, kind) {
  if (reason === 'cancelled') { return; }
  const r = { ok: reason === 'ended', reason, kind };
  audioListeners.forEach((fn) => fn(r));
}

export function stopSpeaking() {
  if (ttsSupported()) { synth.cancel(); }
}

/* Pre-recorded line (own or licensed voice): resolves 'ended', 'cancelled'
   or 'error'. The returned handle can stop it. */
export function playClip(src, { rate = 1 } = {}) {
  const audio = new window.Audio();
  let settle;
  const done = new Promise((resolve) => { settle = resolve; });
  let settled = false;
  let watchdog = 0;
  const end = (r) => { if (!settled) { settled = true; clearTimeout(watchdog); if (ttsHooks.onEnd) { ttsHooks.onEnd(); } settle(r); } };
  audio.addEventListener('ended', () => end('ended'));
  /* play() may stay pending for ever on a stalled output device */
  audio.addEventListener('timeupdate', () => { if (audio.currentTime > 0) { clearTimeout(watchdog); } });
  watchdog = setTimeout(() => { audio.pause(); end('error'); }, START_TIMEOUT_MS);
  audio.addEventListener('error', () => end('error'));
  audio.preload = 'auto';
  audio.src = src;
  audio.playbackRate = rate;
  audio.defaultPlaybackRate = rate;
  if (ttsHooks.onStart) { ttsHooks.onStart(src); }
  audio.play().catch(() => end('error'));
  return { done, stop: () => { audio.pause(); end('cancelled'); } };
}

/* Sequential player for multi-line audio (dialogues). Pause is
   implemented as "stop after/at the current segment and resume from it",
   because native speechSynthesis.pause() is unreliable across browsers. */
/* A line may carry its character's voice: { voiceURI, pitch, lang } and
   an optional pre-recorded clip { audioSrc } (falls back to TTS with the
   same voice if the clip fails; onFallback(i) is called). Lines are chained
   on 'end': there is no cancel() between lines, so a change of voice never
   cuts the dialogue. */
export class SegmentPlayer {
  constructor(lines, { onSegment, onState, onFallback, onFail } = {}) {
    this.lines = lines;
    this.index = 0;
    this.playing = false;
    this.rate = defaultRate;
    this.onSegment = onSegment || (() => {});
    this.onState = onState || (() => {});
    this.onFallback = onFallback || (() => {});
    this.onFail = onFail || (() => {});
    this.runId = 0;
    this.clip = null;
  }

  async sayLine(ln, k) {
    if (ln.audioSrc) {
      this.clip = playClip(ln.audioSrc, { rate: this.rate });
      const r = await this.clip.done;
      this.clip = null;
      if (r !== 'error') { return r; }
      this.onFallback(k);
    }
    return speak(ln.text, { rate: this.rate, lang: ln.lang, voiceURI: ln.voiceURI, pitch: ln.pitch });
  }

  async playFrom(i = this.index, { single = false } = {}) {
    this.stop(false);
    const run = ++this.runId;
    this.playing = true;
    this.onState('playing');
    for (let k = i; k < this.lines.length; k++) {
      if (run !== this.runId) { return; }
      this.index = k;
      this.onSegment(k);
      const r = await this.sayLine(this.lines[k], k);
      if (run !== this.runId || r === 'cancelled') { return; }
      /* never run through the whole dialogue in silence and call it heard */
      if (isAudioFailure(r)) {
        this.playing = false;
        this.onState('failed');
        this.onFail(k, r);
        return;
      }
      if (single) { break; }
      await new Promise((res) => setTimeout(res, 350));
    }
    if (run === this.runId) {
      this.playing = false;
      /* one line on its own is not the whole recording */
      this.onState('ended', { whole: !single });
    }
  }

  play() { return this.playFrom(this.index >= this.lines.length - 1 && !this.playing ? 0 : this.index); }
  replaySegment() { return this.playFrom(this.index, { single: true }); }
  next() { this.index = Math.min(this.lines.length - 1, this.index + 1); return this.playFrom(this.index, { single: true }); }
  prev() { this.index = Math.max(0, this.index - 1); return this.playFrom(this.index, { single: true }); }
  restart() { this.index = 0; return this.playFrom(0); }

  stop(notify = true) {
    this.runId++;
    if (this.clip) { this.clip.stop(); this.clip = null; }
    /* only cancel when something is actually speaking */
    if (this.playing || (synth && (synth.speaking || synth.pending))) { stopSpeaking(); }
    this.playing = false;
    if (notify) { this.onState('paused'); }
  }
}

/* A voice for an accent tag (en-GB…), chosen from the voices the browser has
   already listed; with none for that accent, only the language is passed and
   the browser picks. The pronunciation is never guaranteed. */
export function voiceForAccent(accent) {
  if (!ttsSupported() || !accent) { return null; }
  const norm = (l) => String(l || '').replace('_', '-').toLowerCase();
  const v = window.speechSynthesis.getVoices().find((x) => norm(x.lang) === accent.toLowerCase());
  return v ? { voiceURI: v.voiceURI, lang: v.lang } : { lang: accent };
}
