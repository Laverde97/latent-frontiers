/* =========================================================================
   cinema.js — Cinema English: learn through short scenes.

   ?view=cinema           scene list, A1 → C1 (planned scenes are shown as
                          such, never as available)
   ?view=cinema&id=<id>   one scene in five phases:
                          Watch → Understand → Repeat → Speak → Remember

   Progress uses the same v3 record as lessons: lessonId «cinema:<id>»,
   one activity per phase (attempt history, «Repeat activity»), evidence
   listening/auto and speaking/self|asr, and the scene's expressions enter
   spaced repetition as «cin:<id>:<expression>» cards.
   ========================================================================= */

import { h, add, clear, announce, pick, pct } from '../dom.js';
import { t } from '../../i18n.js';
import { listenButtons, repeatCard } from '../components/audio.js';
import { exerciseSet, attemptHistory, setResult } from '../components/exercises.js';
import { rubricForm, speakingChallenge, SHADOW_RUBRIC } from '../components/tasks.js';
import { scenePlayer, sceneCast, dataURL, accentName } from '../components/video.js';
import { clipButton } from '../components/youtube.js';
import { recordActivity, completeLesson, ensureLesson } from '../../core/store.js';
import { newCard, review, qualityFromAttempt, reviewOnRepeat } from '../../core/srs.js';
import { LEVELS, SCENE_PHASES, sceneLessonId, sceneCardId } from '../../core/content.js';
import { sourceLabel } from './lesson.js';

/* evidence skill per phase (watch is not graded) */
const PHASE_SKILL = { watch: null, understand: 'listening', repeat: 'speaking', speak: 'speaking', remember: 'listening' };
const REVIEW_THRESHOLD = 0.7;

export function sceneProgress(state, sceneId) {
  const rec = state.lessons[sceneLessonId(sceneId)];
  const done = rec ? SCENE_PHASES.filter((p) => rec.activities[p]).length : 0;
  return { rec, done, total: SCENE_PHASES.length, status: rec ? (rec.status === 'completed' ? (rec.needsReview ? 'review' : 'completed') : 'in_progress') : 'new' };
}

export async function renderCinema(ctx, params) {
  if (params && params.id) { return renderScene(ctx, params.id); }
  return renderSceneList(ctx);
}

/* ---- scene list ----------------------------------------------------------- */
/* list filters (topic, accent): page session only, never stored */
const listFilter = { topic: '', accent: '' };

function filterSelect(key, values, label, render) {
  const id = `cin-filter-${key}`;
  const sel = h('select', { id, class: 'efl-select', 'data-testid': `filter-${key}` },
    h('option', { value: '' }, t('cin.filterAll')),
    values.map((v) => h('option', { value: v, selected: listFilter[key] === v }, key === 'accent' ? accentName(v) : t(`cin.topic.${v}`))));
  sel.addEventListener('change', () => { listFilter[key] = sel.value; render(); });
  return h('span', { class: 'efl-field-inline' }, h('label', { for: id }, label), sel);
}

function renderSceneList(ctx) {
  const st = ctx.store.state;
  const all = ctx.data.cinemaIndex.scenes;
  const root = h('div', { class: 'efl-cinema' });
  const levels = h('div', { 'data-testid': 'scene-levels' });
  const topics = [...new Set(all.map((s) => s.topic))].sort();
  const accents = [...new Set(all.map((s) => s.accent).filter(Boolean))].sort();
  root.append(h('h2', { class: 'efl-h2', tabindex: '-1' }, t('nav.cinema')),
    h('p', { class: 'efl-lead', lang: 'en' }, t('cin.tagline')),
    h('p', null, t('cin.intro')),
    h('p', { class: 'efl-small efl-muted' }, t('cin.flow')),
    h('p', { class: 'efl-notice', role: 'note', 'data-testid': 'cinema-media-note' }, t('cin.mediaNote')),
    h('div', { class: 'efl-row efl-row--wrap', role: 'group', 'aria-label': t('cin.filters') },
      filterSelect('topic', topics, t('cin.filterTopic'), () => drawLevels()),
      filterSelect('accent', accents, t('cin.accent'), () => drawLevels())),
    levels);
  const drawLevels = () => {
  clear(levels);
  const scenes = all.filter((s) => (!listFilter.topic || s.topic === listFilter.topic) && (!listFilter.accent || s.accent === listFilter.accent));
  if (!scenes.length) { levels.append(h('p', { 'data-testid': 'no-scenes' }, t('cin.noScenes'))); }
  for (const level of LEVELS) {
    const list = scenes.filter((s) => s.level === level);
    if (!list.length) { continue; }
    const id = `cin-lv-${level}`;
    levels.append(h('section', { class: 'efl-card efl-card--wide', 'aria-labelledby': id, 'data-level': level },
      h('h3', { class: 'efl-h3', id }, t('cin.level', { level })),
      h('ul', { class: 'efl-scenes' }, list.map((s) => {
        const available = s.status === 'available';
        const p = sceneProgress(st, s.id);
        return h('li', { class: `efl-scene-card${available ? '' : ' is-planned'}`, 'data-testid': `scene-${s.id}` },
          h('p', { class: 'efl-scene-card__title', lang: 'en' }, s.title),
          h('p', { class: 'efl-small efl-muted' }, `${s.level} · ${t(`cin.topic.${s.topic}`)} · ${t('lesson.minutes', { n: s.minutes })}`),
          s.provider === 'whole-video' ? h('p', { class: 'efl-small', 'data-testid': `provider-${s.id}` }, `${t('wv.badge')} · ${t(s.embedded ? 'wv.modeEmbed' : 'wv.modeLink')}${s.week ? ` · ${t('lesson.week', { n: s.week })}` : ''}`) : null,
          s.provider === 'youtube-nocookie' ? h('p', { class: 'efl-small', 'data-testid': `provider-${s.id}` }, t('cin.yt.badge')) : null,
          s.accent ? h('p', { class: 'efl-small', 'data-testid': `accent-${s.id}` }, t('cin.accentLabel', { accent: accentName(s.accent) }),
            s.introduces ? ` · ${t('cin.accentIntro', { accent: accentName(s.introduces) })}` : '') : null,
          available
            ? h('p', { class: 'efl-small' }, p.status === 'new' ? t('cin.notStarted') : `${t(`status.${p.status}`)} · ${t('cin.phasesDone', { n: p.done, total: p.total })}`)
            : h('p', { class: 'efl-small efl-muted' }, t('cin.planned')),
          available ? h('button', { type: 'button', class: 'efl-btn efl-btn--primary', 'data-testid': `open-${s.id}`, onclick: () => ctx.go('cinema', { id: s.id }) },
            p.status === 'new' ? t('cin.start') : (p.status === 'in_progress' ? t('dash.continue') : t('cin.again'))) : null);
      }))));
  }
  };
  drawLevels();
  return root;
}

/* ---- one scene ------------------------------------------------------------- */
async function renderScene(ctx, id) {
  const root = h('div', { class: 'efl-cinema efl-scene' });
  const meta = ctx.data.cinemaIndex.scenes.find((s) => s.id === id);
  if (!meta || meta.status !== 'available') {
    root.append(h('h2', { class: 'efl-h2', tabindex: '-1' }, t('cin.notAvailable')), h('p', null, t('cin.notAvailableBody')),
      h('button', { type: 'button', class: 'efl-btn', onclick: () => ctx.go('cinema') }, t('cin.backToList')));
    return root;
  }
  const scene = await ctx.data.getScene(id);
  ctx.data.registerSceneVocab(scene);
  /* one voice per character, the same in every phase */
  const cast = await sceneCast(scene, ctx);
  const lessonId = sceneLessonId(scene.id);
  const lang = ctx.lang();
  const es = ctx.esOn();
  ctx.store.update((s) => { ensureLesson(s, lessonId); });
  const rec = () => ctx.store.state.lessons[lessonId];

  add(root,
    h('p', { class: 'efl-eyebrow' }, `Cinema English · ${scene.level} · ${t(`cin.topic.${scene.topic}`)}`),
    h('h2', { class: 'efl-h2', tabindex: '-1', lang: 'en' }, scene.title),
    h('div', { class: 'efl-lesson__meta' },
      h('div', null, h('h3', { class: 'efl-h4' }, t('cin.goal')),
        h('p', { lang: 'en' }, pick(scene.goal, 'en')), es && scene.goal.es ? h('p', { class: 'efl-es', lang: 'es' }, scene.goal.es) : null),
      h('dl', { class: 'efl-dl' },
        h('dt', null, t('lesson.level')), h('dd', null, scene.level),
        h('dt', null, t('lesson.duration')), h('dd', null, t('lesson.minutes', { n: scene.minutes })),
        h('dt', null, t('cin.register')), h('dd', null, t(`cin.reg.${scene.register}`)),
        scene.accent ? h('dt', null, t('cin.accent')) : null, scene.accent ? h('dd', { 'data-testid': 'scene-accent' }, accentName(scene.accent)) : null)),
    scene.accentNote ? h('p', { class: 'efl-notice', role: 'note', 'data-testid': 'accent-note' }, pick(scene.accentNote, lang),
      es && lang !== 'es' ? h('span', { class: 'efl-es', lang: 'es' }, ` ${scene.accentNote.es}`) : null) : null,
    scene.review && scene.review.status !== 'reviewed' ? h('p', { class: 'efl-notice', role: 'note', 'data-testid': 'scene-draft' }, t('cin.draft')) : null);

  const stepper = h('ol', { class: 'efl-stepper', 'aria-label': t('cin.phases') });
  const stage = h('section', { class: 'efl-stage', 'aria-live': 'off' });
  const resumeSlot = h('div');
  root.append(h('nav', { 'aria-label': t('cin.phases') }, stepper), resumeSlot, stage);
  const phases = SCENE_PHASES;
  let player = null;
  const stopPlayer = () => { if (player && player.player) { player.player.stop(); } player = null; };

  const drawStepper = (current) => {
    clear(stepper);
    phases.forEach((p, i) => {
      const a = rec().activities[p];
      const b = h('button', { type: 'button', class: `efl-stepper__btn${i === current ? ' is-current' : ''}${a ? ' is-done' : ''}`, 'aria-current': i === current ? 'step' : null, 'data-step': p },
        h('span', { class: 'efl-stepper__n', 'aria-hidden': 'true' }, a ? `✓ ${i + 1}` : String(i + 1)),
        h('span', null, h('span', { class: 'efl-sr' }, `${t('lesson.stepOf', { n: i + 1, total: phases.length })}: `), t(`cin.phase.${p}`)),
        h('span', { class: 'efl-sr' }, a ? ` (${t('lesson.done')})` : ''));
      b.addEventListener('click', () => show(i));
      stepper.append(h('li', null, b));
    });
    const sb = h('button', { type: 'button', class: `efl-stepper__btn${current === phases.length ? ' is-current' : ''}`, 'data-step': 'summary' },
      h('span', { class: 'efl-stepper__n', 'aria-hidden': 'true' }, '★'), h('span', null, t('step.summary')));
    sb.addEventListener('click', () => show(phases.length));
    stepper.append(h('li', null, sb));
  };

  const save = (phase, result) => {
    ctx.store.update((s) => {
      recordActivity(s, lessonId, phase, { ...result, skill: PHASE_SKILL[phase] });
      s.lessons[lessonId].cursor = Math.max(s.lessons[lessonId].cursor || 0, phases.indexOf(phase) + 1);
    });
  };

  /* expressions to spaced repetition: first attempt reviews every card it
     touches; a repeat only reviews cards that are due or answered wrongly */
  const srsFromResults = (results, isRepeat) => {
    const byId = Object.fromEntries(scene.remember.exercises.map((e) => [e.id, e]));
    ctx.store.update((s) => {
      for (const r of results) {
        const ex = byId[r.id];
        if (!ex || !ex.expr || r.skipped) { continue; }
        const cid = sceneCardId(scene.id, ex.expr);
        if (isRepeat && !reviewOnRepeat(s.srs[cid], r.correct)) { continue; }
        s.srs[cid] = review(s.srs[cid] || newCard(), qualityFromAttempt({ correct: r.correct, attempts: r.attempts }));
      }
      for (const x of scene.remember.items) {
        const cid = sceneCardId(scene.id, x);
        if (!s.srs[cid]) { s.srs[cid] = newCard(); }
      }
    });
  };

  const focusHeading = () => {
    const hd = stage.querySelector('h3, h2');
    if (hd && ctx.focusOnRender) { hd.focus({ preventScroll: false }); }
  };
  const describe = (a, phase) => (phase === 'watch' ? t('cin.watched') : (a.ratio == null ? sourceLabel(a.source) : `${pct(a.ratio)} (${sourceLabel(a.source)})`));

  const show = (i, { resumed = false } = {}) => {
    stopPlayer();
    drawStepper(i);
    clear(stage);
    clear(resumeSlot);
    if (resumed) { add(resumeSlot, resumeNotice(i)); }
    if (i >= phases.length) { stage.append(summary()); focusHeading(); return; }
    const phase = phases[i];
    const prev = rec().activities[phase];
    const next = h('button', { type: 'button', class: 'efl-btn efl-btn--primary', 'data-testid': 'next-step', disabled: !prev }, i === phases.length - 1 ? t('lesson.toSummary') : t('lesson.nextStep'), ' →');
    next.addEventListener('click', () => show(i + 1));
    const status = h('p', { class: 'efl-small', 'aria-live': 'polite' }, prev ? t('lesson.stepDonePrev', { score: describe(prev, phase) }) : '');
    const prevHistory = h('div', null, prev && phase !== 'watch' ? attemptHistory(prev, ctx) : null);
    const back = i > 0 ? h('button', { type: 'button', class: 'efl-btn efl-btn--ghost', 'data-testid': 'prev-step', onclick: () => show(i - 1) }, '← ', t('lesson.prevStep')) : null;
    const onDone = (result) => {
      save(phase, result);
      next.disabled = false;
      status.textContent = t('lesson.stepSaved');
      clear(prevHistory);
      announce(t('lesson.stepSaved'));
      drawStepper(i);
    };
    const intro = scene[phase] && scene[phase].intro;
    add(stage,
      h('p', { class: 'efl-eyebrow efl-stage__pos', 'data-testid': 'step-position' }, t('lesson.stepOf', { n: i + 1, total: phases.length })),
      h('h3', { class: 'efl-h3', tabindex: '-1' }, `${i + 1}. ${t(`cin.phase.${phase}`)}`),
      h('p', { class: 'efl-small efl-muted' }, t(`cin.phaseHelp.${phase}`)),
      intro ? h('p', { lang: 'en' }, pick(intro, 'en')) : null,
      intro && intro.es && es ? h('p', { class: 'efl-es', lang: 'es' }, intro.es) : null,
      renderPhase(phase, onDone),
      h('div', { class: 'efl-stage__foot' }, h('div', null, status, prevHistory), h('div', { class: 'efl-row' }, back, next)));
    focusHeading();
  };

  const entry = (phase) => () => (rec() || { activities: {} }).activities[phase];

  function renderPhase(phase, onDone) {
    const box = h('div', { class: `efl-step efl-step--cinema-${phase}` });
    switch (phase) {
      case 'watch': {
        /* «watched» = the whole scene played once, or the learner says so
           after starting it (a TTS voice may be cut by the browser) */
        let marked = !!rec().activities.watch;
        const mark = () => { if (!marked) { marked = true; onDone({ score: 0, max: 0, source: 'self' }); markBtn.remove(); } };
        const markBtn = h('button', { type: 'button', class: 'efl-btn', 'data-testid': 'mark-watched', disabled: true }, t('cin.markWatched'));
        markBtn.addEventListener('click', mark);
        player = scenePlayer(scene, ctx, { onFirstPlay: () => { markBtn.disabled = false; }, onEnded: mark, cast });
        add(box, h('p', { class: 'efl-small' }, t('cin.watchTip')), player, marked ? null : markBtn);
        break;
      }
      case 'understand': {
        player = scenePlayer(scene, ctx, { cast });
        const exs = scene.understand.exercises.map((e) => ({ ...e, id: `cin-${e.id}`, ...(e.evidence ? { explanation: { en: `${e.explanation.en} (${e.evidence.en})`, es: `${e.explanation.es} (${e.evidence.es})` } } : {}) }));
        const yt = scene.media.provider === 'youtube-nocookie';
        /* YouTube: each detail question links to the clip that supports its answer */
        const clips = yt ? h('ul', { class: 'efl-plain', 'data-testid': 'yt-clips' }, scene.understand.exercises.filter((e) => e.cue).map((e) =>
          h('li', null, clipButton(scene, e.cue, player, t('cin.yt.clipFor', { n: scene.understand.exercises.indexOf(e) + 1 }))))) : null;
        add(box, h('details', { class: 'efl-model', open: yt ? true : null }, h('summary', null, t('cin.listenAgain')), player, clips),
          h('h4', null, t('lesson.comprehension')),
          exerciseSet(exs, ctx, (r) => onDone({ ...setResult(r), detail: { skipped: r.skipped, total: r.total, results: r.results.map((x) => ({ id: x.id, correct: x.correct, ...(x.skipped ? { skipped: true } : {}) })) } }), { history: entry('understand') }));
        break;
      }
      case 'repeat': {
        if (scene.media.provider === 'whole-video') {
          player = scenePlayer(scene, ctx, {});
          add(box, h('div', { class: 'efl-callout', 'data-testid': 'wv-moment' }, h('p', null, pick(scene.repeat.moment, lang)), h('p', { class: 'efl-small' }, t('wv.repeatHow'))), player,
            scene.repeat.lines && scene.repeat.lines.length ? [h('h4', null, t('wv.synthetic')), h('div', { class: 'efl-repeat-list' }, scene.repeat.lines.map((c, k) => repeatCard({ ...c, onAsr: (r) => ctx.store.update((s) => {
              recordActivity(s, lessonId, `repeat-asr-${k}`, { score: r.matched, max: r.total, source: 'asr', skill: 'speaking' });
            }) }, ctx, { key: `cinema/${scene.id}/line-${k}`, tips: ctx.data.tips, attempt: { lessonId, activityId: `repeat-rec-${k}` } })))] : null,
            rubricForm(SHADOW_RUBRIC, ctx, (r) => onDone({ score: r.score, max: r.max, source: 'self', detail: { ratings: r.ratings } }), { title: t('sp.shadowRubric'), history: entry('repeat') }));
          break;
        }
        const lines = scene.repeat.cues.map((cid) => scene.cues.find((c) => c.id === cid));
        const yt = scene.media.provider === 'youtube-nocookie';
        /* YouTube: the original line plays in the official player; the
           synthetic voice of each card stays as a model */
        if (yt) { player = scenePlayer(scene, ctx, { cast }); }
        const withClip = (c, card) => (yt ? h('div', { class: 'efl-yt__line' }, clipButton(scene, c.id, player, t('cin.yt.playLine')), card) : card);
        add(box, yt ? h('div', { class: 'efl-yt__repeat' }, player, h('p', { class: 'efl-small efl-muted' }, t('cin.yt.repeatNote'))) : null,
          h('h4', null, t('lesson.listenRepeat')), h('div', { class: 'efl-repeat-list' },
          lines.map((c) => withClip(c, repeatCard({ text: c.text, es: c.es, speaker: c.speaker, onAsr: (r) => ctx.store.update((s) => {
            recordActivity(s, lessonId, `repeat-asr-${c.id}`, { score: r.matched, max: r.total, source: 'asr', skill: 'speaking' });
          }) }, ctx, { key: `cinema/${scene.id}/${c.id}`, tips: ctx.data.tips, attempt: { lessonId, activityId: `repeat-rec-${c.id}` }, voice: () => cast.voiceFor(c.speaker), clip: c.audio ? dataURL(c.audio) : null })))),
        rubricForm(SHADOW_RUBRIC, ctx, (r) => onDone({ score: r.score, max: r.max, source: 'self', detail: { ratings: r.ratings } }), { title: t('sp.shadowRubric'), history: entry('repeat') }));
        break;
      }
      case 'speak': {
        box.append(speakingChallenge(scene.speak.challenge, scene.speak.rubric, ctx,
          (r) => onDone({ score: r.rubric.score, max: r.rubric.max, source: 'self', detail: { recorded: r.recorded, seconds: r.seconds, ratings: r.rubric.ratings } }),
          { key: `cinema/${scene.id}/challenge`, attempt: { lessonId, activityId: 'speak-rec' } }));
        break;
      }
      case 'remember': {
        const items = scene.remember.items.map((x) => scene.expressions.find((e) => e.id === x));
        /* complementary expressions: explained, never turned into review cards */
        const extra = scene.expressions.filter((e) => !scene.remember.items.includes(e.id));
        const exs = scene.remember.exercises.map((e) => ({ ...e, id: `cin-${e.id}` }));
        add(box, h('ul', { class: 'efl-vocab-grid' }, items.map((x) => expressionCard(x, scene, ctx, (k) => playLine(k), cast))),
          h('h4', null, t('lesson.quickCheck')),
          exerciseSet(exs, ctx, (r) => {
            const isRepeat = !!rec().activities.remember;
            srsFromResults(r.results.map((x) => ({ ...x, id: x.id.replace(/^cin-/, '') })), isRepeat);
            onDone(setResult(r));
          }, { history: entry('remember'), shuffleQuestions: true }),
          h('p', { class: 'efl-small efl-muted' }, t('cin.toSrs', { n: items.length })),
          extra.length ? h('section', { class: 'efl-also', 'data-testid': 'also-useful', 'aria-labelledby': 'cin-also-useful' },
            h('h4', { id: 'cin-also-useful' }, t('cin.alsoUseful')),
            h('p', { class: 'efl-small efl-muted' }, t('cin.alsoUsefulNote')),
            h('ul', { class: 'efl-vocab-grid' }, extra.map((x) => expressionCard(x, scene, ctx, (k) => playLine(k), cast)))) : null);
        break;
      }
      default:
    }
    return box;
  }

  /* a line from the scene, spoken (expression cards) */
  function playLine(cueId) {
    const c = scene.cues.find((x) => x.id === cueId);
    return c ? listenButtons(c.text, ctx, { slow: true, label: `${t('cin.hearInScene')} (${c.speaker})`, voice: () => cast.voiceFor(c.speaker), clip: c.audio ? dataURL(c.audio) : null }) : null;
  }

  function summary() {
    let res = null;
    ctx.store.update((s) => { res = completeLesson(s, lessonId, phases, REVIEW_THRESHOLD); });
    const box = h('div', { class: 'efl-summary' }, h('h3', { class: 'efl-h3', tabindex: '-1' }, t('lesson.summaryTitle')));
    if (!res.ok) {
      box.append(h('p', { class: 'efl-warn' }, t('cin.missingPhases')),
        h('ul', null, res.missing.map((p) => {
          const idx = phases.indexOf(p);
          return h('li', null, h('button', { type: 'button', class: 'efl-linkbtn', onclick: () => show(idx) }, `${idx + 1}. ${t(`cin.phase.${p}`)}`));
        })));
      return box;
    }
    const r = rec();
    box.append(h('p', { class: 'efl-ok', 'data-testid': 'scene-complete' }, '✓ ', t('cin.completed')),
      h('table', { class: 'efl-table' },
        h('caption', { class: 'efl-sr' }, t('lesson.resultsCaption')),
        h('thead', null, h('tr', null, h('th', { scope: 'col' }, t('cin.phase')), h('th', { scope: 'col' }, t('lesson.result')), h('th', { scope: 'col' }, t('lesson.source')), h('th', { scope: 'col' }, t('lesson.attempts')))),
        h('tbody', null, phases.map((p) => {
          const a = r.activities[p];
          return h('tr', null, h('td', null, t(`cin.phase.${p}`)), h('td', null, a.ratio == null ? '—' : pct(a.ratio)), h('td', null, p === 'watch' ? t('cin.watched') : sourceLabel(a.source)), h('td', null, String(a.attempts)));
        }))));
    if (r.weakActivities && r.weakActivities.length) {
      box.append(h('p', { class: 'efl-warn' }, t('lesson.reviewRecommended')),
        h('ul', null, r.weakActivities.map((p) => h('li', null, h('button', { type: 'button', class: 'efl-linkbtn', onclick: () => show(phases.indexOf(p)) }, t(`cin.phase.${p}`))))));
    } else {
      box.append(h('p', null, t('lesson.allGood')));
    }
    box.append(h('div', { class: 'efl-row efl-row--wrap' },
      h('button', { type: 'button', class: 'efl-btn efl-btn--primary', 'data-testid': 'back-to-scenes', onclick: () => ctx.go('cinema') }, t('cin.backToList')),
      h('button', { type: 'button', class: 'efl-btn', onclick: () => ctx.go('vocab') }, t('lesson.reviewVocab'))));
    return box;
  }

  function resumeNotice(i) {
    const done = phases.map((p, k) => ({ p, k })).filter(({ p }) => rec().activities[p]);
    if (!done.length || i >= phases.length) { return null; }
    return h('div', { class: 'efl-notice efl-resume', role: 'note', 'data-testid': 'resume-notice' },
      h('p', null, t('lesson.resumeAt', { n: i + 1, type: t(`cin.phase.${phases[i]}`) })),
      h('p', { class: 'efl-small' }, t('lesson.doneSteps')),
      h('ul', { class: 'efl-plain efl-resume__list' }, done.map(({ p, k }) => h('li', null,
        h('button', { type: 'button', class: 'efl-linkbtn', 'data-testid': `resume-repeat-${p}`, onclick: () => show(k) },
          `✓ ${t('lesson.stepOf', { n: k + 1, total: phases.length })} · ${t(`cin.phase.${p}`)}`)))));
  }

  const start = Math.min(rec().cursor || 0, phases.length);
  if (rec().status === 'completed') { show(0); } else { show(start, { resumed: start > 0 }); }
  return root;
}

export function expressionCard(x, scene, ctx, lineButton, cast = null) {
  const es = ctx.esOn();
  const lang = ctx.lang();
  return h('li', { class: 'efl-vcard efl-expr', 'data-testid': `expr-${x.id}` },
    h('p', { class: 'efl-vcard__word', lang: 'en' }, x.text),
    h('p', { class: 'efl-small' }, h('span', { class: 'efl-pos' }, t(`cin.reg.${x.register}`))),
    h('p', { lang: 'en' }, x.meaning.en),
    es ? h('p', { class: 'efl-es', lang: 'es' }, x.meaning.es) : null,
    listenButtons(x.text, ctx, { voice: cast && x.cue ? () => cast.voiceForCue(x.cue) : null }),
    x.cue && lineButton ? h('p', { class: 'efl-vcard__ex', lang: 'en' }, scene.cues.find((c) => c.id === x.cue).text, ' ', lineButton(x.cue)) : null,
    x.note ? h('p', { class: 'efl-small efl-trap' }, pick(x.note, lang)) : null);
}
