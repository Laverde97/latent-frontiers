/* =========================================================================
   whole-video.js — a complete video on its publisher's official player or
   page (media.provider "whole-video").

   For sources whose exact timings nobody has verified: there are no cues,
   no segment buttons and no transcript of ours. The learner watches the
   whole short video; questions refer to described moments.

   - Nothing is requested from the publisher until the learner presses the
     button; the choice lasts for the page session and is never stored.
   - media.embed null → link-out: the official page opens in a new tab and
     the questions stay here.
   - If it does not play, the learner says so. That is never an error.
   ========================================================================= */

import { h, add, clear } from '../dom.js';
import { t } from '../../i18n.js';
import { youtubePlayer } from './youtube.js';

/* official players only; checked again by the content validator */
export { EMBED_HOSTS } from '../../core/content.js';
const allowed = new Set();   /* publishers accepted in this session */

export function videoCredits(media) {
  return h('p', { class: 'efl-small', 'data-testid': 'wv-credits' },
    h('strong', { lang: 'en' }, media.videoTitle), ' · ', media.publisher, ' · ',
    h('a', { href: media.url, target: '_blank', rel: 'noopener noreferrer', 'data-testid': 'wv-link' }, t('wv.official'), h('span', { class: 'efl-sr' }, ` (${t('ac.newTab')})`), ' ↗'));
}

export function wholeVideoPlayer(scene, ctx, { onFirstPlay, onEnded, exam = false } = {}) {
  const m = scene.media;
  const wrap = h('div', { class: 'efl-scene-player efl-whole-video', 'data-provider': 'whole-video', 'data-mode': m.embed ? 'embed' : 'link' });
  const note = m.onScreenText ? h('p', { class: 'efl-small efl-muted', 'data-testid': 'wv-onscreen' }, m.onScreenText[ctx.lang()] || m.onScreenText.en) : null;
  add(wrap, h('p', { class: 'efl-small' }, h('span', { class: 'efl-badge', 'data-testid': 'wv-mode' }, t(m.embed ? 'wv.modeEmbed' : 'wv.modeLink')), ' · ', t(exam ? 'wv.firstExam' : 'wv.first')));

  if (m.embed && m.embed.kind === 'youtube') {
    const yt = youtubePlayer({ ...scene, cues: [], media: { ...m, videoId: m.embed.videoId, allowsSegments: false, ownCaptions: false, channel: m.channel } }, ctx, { onFirstPlay, onEnded, captions: false });
    add(wrap, yt, note);
    wrap.player = yt.player;
    return wrap;
  }
  const stage = h('div', { class: 'efl-yt__stage' });
  add(wrap, videoCredits(m), stage, note);
  const linkBtn = (primary) => {
    const a = h('a', { class: `efl-btn${primary ? ' efl-btn--primary' : ''}`, href: m.url, target: '_blank', rel: 'noopener noreferrer', 'data-testid': 'wv-open' }, t('wv.open', { publisher: m.publisher }), ' ↗');
    a.addEventListener('click', () => { if (onFirstPlay) { onFirstPlay(); } });
    return a;
  };
  if (!m.embed) {
    add(stage, h('div', { class: 'efl-notice', role: 'note' }, h('p', null, t('wv.linkHow')), linkBtn(true)));
    return wrap;
  }
  const load = () => {
    allowed.add(m.publisher);
    clear(stage);
    const frame = h('iframe', { src: m.embed.src, title: `${m.videoTitle} — ${m.publisher}`, allow: 'autoplay; fullscreen; encrypted-media; picture-in-picture', allowfullscreen: true, referrerpolicy: 'strict-origin-when-cross-origin', loading: 'eager', 'data-testid': 'wv-frame' });
    add(stage, h('div', { class: 'efl-video-frame' }, frame), h('p', { class: 'efl-small efl-muted' }, t('wv.trouble')), linkBtn(false));
    if (onFirstPlay) { onFirstPlay(); }
  };
  if (allowed.has(m.publisher)) { load(); } else {
    const b = h('button', { type: 'button', class: 'efl-btn efl-btn--primary', 'data-testid': 'wv-load' }, t('wv.load', { publisher: m.publisher }));
    b.addEventListener('click', load);
    add(stage, h('div', { class: 'efl-notice', role: 'note', 'data-testid': 'wv-consent' }, h('p', null, t('wv.privacy', { publisher: m.publisher })), b));
  }
  /* leaving the phase removes the frame, which stops the sound */
  wrap.player = { playCue: () => null, stop: () => { const f = stage.querySelector('iframe'); if (f && !wrap.isConnected) { f.remove(); } } };
  return wrap;
}
