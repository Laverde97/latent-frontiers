/* =========================================================================
   exercises.js — reusable, auto-checked exercises.

   Scoring rule (shown to learners in ASSESSMENT.md):
     correct on 1st attempt = 1 point, on 2nd attempt = 0.5, otherwise 0
     (after 2 wrong attempts the correct answer is shown with its
     explanation). Two-option items (minimal pairs) allow one attempt.
   Exam mode (locked): the learner chooses, confirms, and the answer is
   locked: 1 point or 0, no hints. Solutions appear once the part is
   complete.
   Unavailable audio: «I can't hear it» leaves the item NOT ASSESSED
   ({ skipped: true }). It leaves the maximum too, so it neither lowers nor
   raises the score; callers must treat the part as incomplete.
   Types: mcq, gap (typed), dictation (listen & type), minimalPair
   (listen & choose), order (build the sentence).
   ========================================================================= */

import { h, add, clear, announce, nextId, pick, pct } from '../dom.js';
import { t, getLang } from '../../i18n.js';
import { answersMatch, compareAttempt, nearMissFeedback } from '../../core/scoring.js';
import { listenButtons } from './audio.js';
import { speak, ttsSupported, voiceForAccent } from '../../audio/tts.js';

const MAX_ATTEMPTS = 2;

function feedbackBox() {
  return h('div', { class: 'efl-feedback', role: 'status', 'aria-live': 'polite' });
}

function explain(ex, ctx) {
  const parts = [];
  if (ex.explanation) { parts.push(h('p', { class: 'efl-small' }, pick(ex.explanation, 'en'))); }
  if (ex.explanation && ex.explanation.es && ctx.esOn()) { parts.push(h('p', { class: 'efl-es efl-small', lang: 'es' }, ex.explanation.es)); }
  return parts;
}

/* After a question is lost: the words of the recording or text that hold the
   answer, and the vocabulary card when nothing else explains it. */
function support(ex, ctx) {
  const parts = [];
  if (ex.quote) { parts.push(h('div', { class: 'efl-small', 'data-testid': 'ex-quote' }, h('strong', null, t('ex.quote')), ...ex.quote.map((q) => h('p', { lang: 'en' }, `“${q}”`)))); }
  const v = !ex.explanation && ex.vocab && ctx.data && ctx.data.vocab && ctx.data.vocab.get(ex.vocab);
  if (v) {
    parts.push(h('p', { class: 'efl-small', 'data-testid': 'ex-word' }, h('strong', { lang: 'en' }, v.word), ctx.esOn() ? h('span', { lang: 'es' }, ` = ${v.es}`) : null, '. ', h('span', { lang: 'en' }, v.example)));
    if (v.trap) { parts.push(h('p', { class: 'efl-small' }, pick(v.trap, ctx.lang ? ctx.lang() : 'en'))); }
  }
  return parts;
}

/* specific explanation for a known wrong answer (ex.nearMiss) */
function nearMissNote(feedback, ctx) {
  if (!feedback || !feedback.en) { return null; }
  return h('div', { class: 'efl-near-miss', 'data-testid': 'ex-near-miss' },
    h('p', { class: 'efl-small', lang: 'en' }, feedback.en),
    feedback.es && ctx.esOn() ? h('p', { class: 'efl-es efl-small', lang: 'es' }, feedback.es) : null);
}

/* Generic shell: renders an exercise, handles attempts, calls done(). */
/* round: 0 for the first presentation (same order as always), 1, 2… for
   each «Repeat activity», which reshuffles the options. */
export const needsAudio = (ex) => ex.type === 'dictation' || ex.type === 'minimalPair' || !!ex.audio;

export function renderExercise(ex, ctx, done, { round = 0, locked = false } = {}) {
  const seed = (base) => (round ? `${base}:${round}` : base);
  const box = h('fieldset', { class: 'efl-ex', 'data-ex': ex.id });
  const legendId = nextId('lg');
  box.append(h('legend', { id: legendId, class: 'efl-ex__prompt' }, ex.prompt ? h('span', { lang: 'en' }, ex.prompt) : t(`ex.prompt.${ex.type}`)));
  if (ex.promptEs && ctx.esOn()) { box.append(h('p', { class: 'efl-es efl-small', lang: 'es' }, ex.promptEs)); }
  const fb = feedbackBox();
  let attempts = 0;
  let finished = false;
  /* binary choices get one attempt, otherwise a second try is a free guess */
  const maxAttempts = locked || ex.type === 'minimalPair' || (ex.options && ex.options.length === 2) ? 1 : MAX_ATTEMPTS;

  let skipBtn = null;
  let reveal = null;   /* exam mode: feedback kept back until the part ends */
  const finish = (correct) => {
    finished = true;
    if (skipBtn) { skipBtn.remove(); }
    const score = correct ? (attempts === 1 ? 1 : 0.5) : 0;
    if (!locked) { box.classList.add(correct ? 'is-correct' : 'is-wrong'); }
    box.querySelectorAll('input, button.efl-opt, button.efl-chip, .efl-check').forEach((el) => { el.disabled = true; });
    done({ id: ex.id, correct, attempts, score });
  };

  /* returns true when finished */
  const judge = (correct, correctText, near = null) => {
    if (finished) { return; }
    attempts += 1;
    clear(fb);
    if (locked) {
      fb.append(h('p', { class: 'efl-small', 'data-testid': 'ex-locked' }, t('ex.locked')));
      reveal = () => {
        clear(fb);
        box.classList.add(correct ? 'is-correct' : 'is-wrong');
        add(fb, correct ? h('p', { class: 'efl-ok' }, '✓ ', t('ex.correct')) : h('p', { class: 'efl-bad' }, '✗ ', t('ex.answerWas'), ' ', h('strong', { lang: 'en' }, correctText)),
          correct ? null : nearMissNote(near, ctx), ...explain(ex, ctx), ...(correct ? [] : support(ex, ctx)));
      };
      finish(correct);
      return;
    }
    if (correct) {
      fb.append(h('p', { class: 'efl-ok' }, '✓ ', attempts === 1 ? t('ex.correct') : t('ex.correctSecond')), ...explain(ex, ctx));
      announce(t('ex.correct'));
      finish(true);
    } else if (attempts < maxAttempts) {
      add(fb, h('p', { class: 'efl-warn' }, '✗ ', t('ex.tryAgain')), nearMissNote(near, ctx), ex.hint ? h('p', { class: 'efl-small' }, t('ex.hint'), ' ', pick(ex.hint, 'en')) : null);
      announce(t('ex.tryAgain'));
    } else {
      add(fb, h('p', { class: 'efl-bad' }, '✗ ', t('ex.answerWas'), ' ', h('strong', { lang: 'en' }, correctText)), nearMissNote(near, ctx), ...explain(ex, ctx), ...support(ex, ctx));
      announce(`${t('ex.answerWas')} ${correctText}`);
      finish(false);
    }
  };

  /* exam mode: an option can be changed until it is confirmed */
  let confirmBtn = null;
  let pending = null;
  const choose = (b, commit) => {
    box.querySelectorAll('button.efl-opt').forEach((o) => { o.classList.toggle('is-chosen', o === b); o.setAttribute('aria-pressed', String(o === b)); });
    pending = commit;
    if (!confirmBtn) {
      confirmBtn = h('button', { type: 'button', class: 'efl-btn efl-check', 'data-testid': 'ex-confirm' }, t('ex.confirm'));
      confirmBtn.addEventListener('click', () => { pending(); confirmBtn.remove(); });
      box.insertBefore(confirmBtn, fb);
    }
  };

  switch (ex.type) {
    case 'mcq': {
      if (ex.audio) { box.append(h('div', { class: 'efl-ex__audio' }, listenButtons(ex.audio, ctx, { hideText: true, voice: ex.accent ? () => voiceForAccent(ex.accent) : null }))); }
      const opts = h('div', { class: 'efl-opts', role: 'group', 'aria-labelledby': legendId });
      /* options are shuffled (deterministically) so the key is never
         simply "the first one"; 2-option yes/no items keep their order */
      const order = ex.options.length > 2 ? shuffle(ex.options.map((o, i) => i), seed(`${ex.id}:${ex.prompt}`)) : ex.options.map((o, i) => i);
      let correctBtn = null;
      order.forEach((i) => {
        const b = h('button', { type: 'button', class: 'efl-opt', lang: 'en' }, ex.options[i]);
        if (i === ex.answer) { correctBtn = b; }
        b.addEventListener('click', () => {
          if (finished) { return; }
          if (locked) { choose(b, () => judge(i === ex.answer, ex.options[ex.answer])); return; }
          const ok = i === ex.answer;
          b.classList.add(ok ? 'is-correct' : 'is-wrong');
          if (!ok) { b.disabled = true; }
          judge(ok, ex.options[ex.answer]);
          if (finished) { correctBtn.classList.add('is-correct'); }
        });
        opts.append(b);
      });
      box.append(opts);
      break;
    }
    case 'gap':
    case 'dictation': {
      if (ex.type === 'dictation') {
        box.append(h('div', { class: 'efl-ex__audio' }, ttsSupported()
          ? listenButtons(ex.audio, ctx, { hideText: true, voice: ex.accent ? () => voiceForAccent(ex.accent) : null })
          : h('p', { class: 'efl-notice efl-notice--warn' }, t('ex.dictationNoTts'))));
      } else if (ex.audio) {
        box.append(h('div', { class: 'efl-ex__audio' }, listenButtons(ex.audio, ctx, { hideText: true, voice: ex.accent ? () => voiceForAccent(ex.accent) : null })));
      }
      const id = nextId('in');
      const input = h('input', { id, type: 'text', class: 'efl-input', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', lang: 'en', 'aria-describedby': legendId });
      const check = h('button', { type: 'button', class: 'efl-btn efl-check' }, t('ex.check'));
      const submit = () => {
        if (!input.value.trim()) { return; }
        const ok = answersMatch(input.value, ex.accept);
        judge(ok, ex.accept[0], ok ? null : nearMissFeedback(input.value, ex.nearMiss));
      };
      check.addEventListener('click', submit);
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); submit(); } });
      box.append(h('div', { class: 'efl-row' }, h('label', { for: id, class: 'efl-sr' }, t('ex.yourAnswer')), input, check));
      break;
    }
    case 'minimalPair': {
      const play = h('button', { type: 'button', class: 'efl-btn efl-btn--audio' }, '▶ ', t('ex.playWord'));
      play.addEventListener('click', async () => {
        ctx.timer.hold();
        try { await speak(ex.say, { rate: ctx.store.state.settings.rate }); } catch { /* reported by audioAlert */ } finally { ctx.timer.release(); }
      });
      box.append(ttsSupported() ? play : h('p', { class: 'efl-notice efl-notice--warn' }, t('ex.minimalNoTts')));
      const opts = h('div', { class: 'efl-opts', role: 'group', 'aria-labelledby': legendId });
      ex.pair.forEach((w) => {
        const b = h('button', { type: 'button', class: 'efl-opt', lang: 'en' }, w, ex.ipa && ex.ipa[w] ? h('span', { class: 'efl-ipa' }, ` ${ex.ipa[w]}`) : null);
        b.addEventListener('click', () => {
          if (finished) { return; }
          if (locked) { choose(b, () => judge(w === ex.say, ex.say)); return; }
          const ok = w === ex.say;
          b.classList.add(ok ? 'is-correct' : 'is-wrong');
          if (!ok) { b.disabled = true; }
          judge(ok, ex.say);
        });
        opts.append(b);
      });
      box.append(opts);
      break;
    }
    case 'order': {
      const chosen = [];
      const line = h('p', { class: 'efl-order__line', lang: 'en', 'aria-live': 'polite' });
      const bank = h('div', { class: 'efl-opts', role: 'group', 'aria-label': t('ex.wordBank') });
      const words = shuffle(ex.words.map((w, i) => ({ w, i })), seed(ex.id));
      /* a word-order task must never start solved */
      if (words.length > 2 && words.every((x, i) => x.i === i)) { words.push(words.shift()); }
      const redraw = () => { line.textContent = chosen.map((c) => c.w).join(' ') || '…'; };
      words.forEach((item) => {
        const b = h('button', { type: 'button', class: 'efl-chip', lang: 'en' }, item.w);
        b.addEventListener('click', () => { if (finished) { return; } chosen.push(item); b.disabled = true; redraw(); });
        item.btn = b;
        bank.append(b);
      });
      const reset = h('button', { type: 'button', class: 'efl-btn efl-btn--ghost efl-check' }, t('ex.reset'));
      reset.addEventListener('click', () => { chosen.length = 0; words.forEach((x) => { x.btn.disabled = false; }); redraw(); });
      const check = h('button', { type: 'button', class: 'efl-btn efl-check' }, t('ex.check'));
      check.addEventListener('click', () => {
        if (chosen.length !== ex.words.length) { clear(fb); fb.append(h('p', { class: 'efl-small' }, t('ex.useAllWords'))); return; }
        judge(answersMatch(chosen.map((c) => c.w).join(' '), ex.accept), ex.accept[0]);
        if (!finished) { reset.click(); }
      });
      redraw();
      box.append(line, bank, h('div', { class: 'efl-row' }, reset, check));
      break;
    }
    default:
      box.append(h('p', null, `Unknown exercise ${ex.type}`));
  }
  box.append(fb);
  if (needsAudio(ex)) {
    skipBtn = h('button', { type: 'button', class: 'efl-linkbtn efl-small', 'data-testid': 'ex-cant-hear' }, t('ex.cantHear'));
    skipBtn.addEventListener('click', () => {
      if (finished) { return; }
      finished = true;
      box.classList.add('is-skipped');
      box.querySelectorAll('input, button.efl-opt, button.efl-chip, .efl-check').forEach((el) => { el.disabled = true; });
      skipBtn.remove();
      clear(fb);
      fb.append(h('p', { class: 'efl-small', 'data-testid': 'ex-not-assessed' }, t('ex.notAssessed')));
      announce(t('ex.notAssessed'));
      done({ id: ex.id, correct: false, attempts: 0, score: 0, skipped: true });
    });
    box.append(skipBtn);
  }
  box.reveal = () => { if (reveal) { reveal(); reveal = null; } };
  return box;
}

/* Deterministic shuffle (seeded by id) so a page reload shows the same
   order and tests are reproducible; never the solution order for >2. */
export function shuffle(arr, seedStr) {
  /* FNV-1a, then mulberry32: similar seeds must give unrelated orders, and
     every order must be equally likely. No order is avoided: the course
     sources list the right option first, so excluding the original order
     would put it last half of the time. */
  let seed = 2166136261;
  for (const ch of String(seedStr)) { seed = Math.imul(seed ^ ch.codePointAt(0), 16777619) >>> 0; }
  const rnd = () => {
    seed = (seed + 0x6D2B79F5) >>> 0;
    let x = Math.imul(seed ^ (seed >>> 15), seed | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
  rnd();
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/* A list of exercises; onComplete({score, max, results}) once all done.
   opts:
     history()        → the activity entry it is saved to (attempts, best,
                        history…), read before and after each attempt
     shuffleQuestions  reorder the questions on repeats (only for sets with
                        no sequence: vocabulary, grammar, retrieval,
                        dictation, minimal pairs)
     repeatable        show «Repeat activity» once done (default true) */
export function exerciseSet(exercises, ctx, onComplete, { history = null, shuffleQuestions = false, repeatable = true, locked = false } = {}) {
  const wrap = h('div', { class: 'efl-exset' });
  const build = (round) => {
    clear(wrap);
    const results = new Map();
    const summary = h('div', { class: 'efl-exset__summary', 'aria-live': 'polite' });
    const list = shuffleQuestions && round > 0 ? shuffle(exercises, `set:${round}:${exercises.map((e) => e.id).join('|')}`) : exercises;
    list.forEach((ex, i) => {
      const el = renderExercise(ex, ctx, (r) => {
        results.set(ex.id, r);
        if (results.size === exercises.length) {
          const skipped = [...results.values()].filter((x) => x.skipped).length;
          const max = exercises.length - skipped;
          const score = [...results.values()].reduce((s, x) => s + x.score, 0);
          if (locked) { wrap.querySelectorAll('.efl-ex').forEach((b) => b.reveal && b.reveal()); }
          const prev = history ? snapshotEntry(history()) : null;
          onComplete({ score, max, skipped, total: exercises.length, results: [...results.values()] });
          clear(summary);
          const kind = compareAttempt(prev, max ? score / max : null);
          const wrong = list.map((x, k) => ({ x, k })).filter(({ x }) => results.get(x.id) && !results.get(x.id).correct && !results.get(x.id).skipped).map(({ k }) => String(k + 1));
          add(summary,
            h('p', { class: 'efl-score' }, max ? t('ex.setScore', { score, max }) : t('ex.setNone')),
            skipped ? h('p', { class: 'efl-warn efl-small', 'data-testid': 'set-skipped' }, t('ex.setSkipped', { n: skipped })) : null,
            history && max ? h('p', { class: kind === 'lower' ? 'efl-warn' : 'efl-ok', 'data-testid': 'attempt-compare', 'data-kind': kind }, t(`rep.cmp.${kind}`)) : null,
            wrong.length ? h('p', { class: 'efl-small' }, t('rep.toReview', { items: wrong.join(', ') })) : null,
            history ? attemptHistory(history(), ctx) : null,
            repeatable ? repeatButton(() => build(round + 1)) : null);
        }
      }, { round, locked });
      el.querySelector('legend').prepend(h('span', { class: 'efl-ex__num' }, `${i + 1}. `));
      wrap.append(el);
    });
    wrap.append(summary);
    if (round > 0) {
      announce(t('rep.newRound'));
      const first = wrap.querySelector('.efl-ex button:not([disabled]), .efl-ex input');
      if (first) { first.focus(); }
    }
  };
  build(0);
  return wrap;
}

/* How a set is stored. A set counts as evidence only if most of it could be
   assessed; otherwise it is kept as «pending», without a score, so one
   lucky answer out of six never reads as 100 %. */
export function setResult(r) {
  const skipped = r.skipped || 0;
  const total = r.total || r.max;
  /* missed, or solved only on the second try: «My mistakes» brings them back */
  const wrong = (r.results || []).filter((x) => !x.skipped && x.score < 1).map((x) => x.id);
  const w = wrong.length ? { wrong } : {};
  if (!skipped) { return { score: r.score, max: r.max, source: 'auto', ...(wrong.length ? { detail: w } : {}) }; }
  if (r.max * 2 < total || !r.max) { return { score: 0, max: 0, source: 'pending', detail: { skipped, total, ...w } }; }
  return { score: r.score, max: r.max, source: 'auto', detail: { skipped, total, ...w } };
}

function snapshotEntry(e) {
  return e ? { attempts: e.attempts, best: e.best, ratio: e.ratio } : null;
}

/* «Repeat activity» button (shared by exercise sets, rubrics, writing) */
export function repeatButton(onRepeat) {
  const b = h('button', { type: 'button', class: 'efl-btn efl-btn--repeat', 'data-testid': 'repeat-activity', 'aria-label': t('rep.repeatAria') }, '↻ ', t('rep.repeat'));
  b.addEventListener('click', onRepeat);
  return b;
}

/* Best · last · attempts, plus an expandable list of attempts with dates.
   Older (pre-history) attempts are counted, not invented. */
export function attemptHistory(entry, ctx) {
  if (!entry || !(entry.attempts > 0)) { return null; }
  const fmt = (r) => (r == null ? t('rep.noScore') : pct(r));
  const hist = (entry.history || []).slice().reverse();
  const older = Math.max(0, (entry.attempts || 0) - hist.length);
  const locale = ctx && ctx.lang ? (ctx.lang() === 'es' ? 'es' : 'en') : undefined;
  return h('div', { class: 'efl-attempts', 'data-testid': 'attempt-history' },
    h('p', { class: 'efl-small' },
      h('strong', null, t('rep.best')), ` ${fmt(entry.best)} · `,
      h('strong', null, t('rep.last')), ` ${fmt(entry.ratio)} · `,
      h('span', { 'data-testid': 'attempt-count' }, t('rep.attempts', { n: entry.attempts }))),
    hist.length || older ? h('details', { class: 'efl-attempts__more' },
      h('summary', null, t('rep.history')),
      hist.length ? h('table', { class: 'efl-table efl-table--compact' },
        h('caption', { class: 'efl-sr' }, t('rep.historyCaption')),
        h('thead', null, h('tr', null, h('th', { scope: 'col' }, '#'), h('th', { scope: 'col' }, t('rep.when')), h('th', { scope: 'col' }, t('rep.result')))),
        h('tbody', null, hist.map((x, i) => h('tr', null,
          h('td', null, String(entry.attempts - i)),
          h('td', null, new Date(x.at).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' })),
          h('td', null, fmt(x.ratio)))))) : null,
      older ? h('p', { class: 'efl-small efl-muted' }, t('rep.legacy', { n: older })) : null) : null);
}

export { getLang };
