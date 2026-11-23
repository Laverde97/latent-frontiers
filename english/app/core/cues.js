/* =========================================================================
   cues.js — pure helpers for Cinema English scene cues (subtitles).

   A cue is { id, start, end, speaker, text, es? } with times in seconds.
   The same cues drive the script-mode player (TTS line by line), the
   HTML5 <video> player (WebVTT tracks generated from them) and the
   interactive transcript. No DOM here, so Node tests cover it.
   ========================================================================= */

/* {speaker, text, es} lines for SegmentPlayer / segmentPlayerUI */
export function cuesToLines(cues) {
  return cues.map((c) => ({ id: c.id, speaker: c.speaker, text: c.text, es: c.es }));
}

/* 75.5 -> "00:01:15.500" (WebVTT timestamps always carry hours here) */
export function vttTime(sec) {
  const ms = Math.max(0, Math.round(sec * 1000));
  const hh = Math.floor(ms / 3600000);
  const mm = Math.floor((ms % 3600000) / 60000);
  const ss = Math.floor((ms % 60000) / 1000);
  const mmm = ms % 1000;
  const p = (n, w = 2) => String(n).padStart(w, '0');
  return `${p(hh)}:${p(mm)}:${p(ss)}.${p(mmm, 3)}`;
}

/* WebVTT text must not contain "-->" nor blank lines inside a cue; "<" and
   "&" are escaped so a line is never read as markup. */
function vttText(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\s*\n\s*/g, ' ').trim();
}

/* lang: 'en' (text) or 'es' (translation; cues without one are skipped).
   speaker: prefix the speaker with a WebVTT voice span. */
export function cuesToVTT(cues, { lang = 'en', speaker = true } = {}) {
  const out = ['WEBVTT', ''];
  for (const c of cues) {
    const body = lang === 'es' ? c.es : c.text;
    if (!body) { continue; }
    out.push(c.id, `${vttTime(c.start)} --> ${vttTime(c.end)}`,
      speaker && c.speaker ? `<v ${vttText(c.speaker)}>${vttText(body)}` : vttText(body), '');
  }
  return out.join('\n');
}

/* Index of the cue active at time t (start <= t < end), or -1 between cues. */
export function cueAt(cues, t) {
  let lo = 0;
  let hi = cues.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (t < cues[mid].start) { hi = mid - 1; } else if (t >= cues[mid].end) { lo = mid + 1; } else { return mid; }
  }
  return -1;
}

/* Index of the cue at t, or of the last cue that started before t (useful
   for «previous line» while the video is in a gap between cues). */
export function cueAtOrBefore(cues, t) {
  let k = -1;
  for (let i = 0; i < cues.length; i++) { if (cues[i].start <= t) { k = i; } else { break; } }
  return k;
}

/* {start, end, cues} covering fromId..toId (inclusive, in cue order). */
export function segment(cues, fromId, toId = fromId) {
  const a = cues.findIndex((c) => c.id === fromId);
  const b = cues.findIndex((c) => c.id === toId);
  if (a < 0 || b < 0 || b < a) { return null; }
  const part = cues.slice(a, b + 1);
  return { start: part[0].start, end: part[part.length - 1].end, cues: part };
}

/* Structural problems in a cue list (used by validateScene). */
export function cueErrors(cues) {
  const errors = [];
  const ids = new Set();
  cues.forEach((c, i) => {
    const w = `cue ${c && c.id ? c.id : i}`;
    if (!c || typeof c.id !== 'string' || !c.id) { errors.push(`cue ${i}: missing id`); return; }
    if (ids.has(c.id)) { errors.push(`${w}: duplicate id`); }
    ids.add(c.id);
    if (!(typeof c.start === 'number' && typeof c.end === 'number' && Number.isFinite(c.start) && Number.isFinite(c.end))) { errors.push(`${w}: start/end must be numbers`); return; }
    if (c.start < 0 || c.end <= c.start) { errors.push(`${w}: needs 0 <= start < end`); }
    if (typeof c.text !== 'string' || !c.text.trim()) { errors.push(`${w}: missing text`); }
    if (typeof c.speaker !== 'string' || !c.speaker.trim()) { errors.push(`${w}: missing speaker`); }
    if (/-->/.test(c.text || '') || /-->/.test(c.es || '')) { errors.push(`${w}: text cannot contain "-->"`); }
    const prev = cues[i - 1];
    if (prev && typeof prev.end === 'number' && c.start < prev.end) { errors.push(`${w}: overlaps or is out of order with ${prev.id}`); }
  });
  return errors;
}
