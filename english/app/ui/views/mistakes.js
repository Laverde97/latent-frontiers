/* My mistakes (?view=mistakes): the exercises the learner missed, brought
   back in small groups. A right answer on the first try repairs it; the
   original result of the lesson never changes. */
import { h, add, clear } from '../dom.js';
import { t } from '../../i18n.js';
import { exerciseSet } from '../components/exercises.js';
import { openMistakes } from '../../core/daily-plan.js';
import { recordActivity } from '../../core/store.js';

const GROUP = 8;

export async function renderMistakes(ctx) {
  const root = h('div', { class: 'efl-studio' }, h('h2', { class: 'efl-h2', tabindex: '-1' }, t('nav.mistakes')), h('p', null, t('mis.intro')));
  const slot = h('div', { 'data-testid': 'mistakes' });
  root.append(slot);
  const draw = async () => {
    const all = openMistakes(ctx.store.state);
    clear(slot);
    if (!all.length) {
      add(slot, h('p', { class: 'efl-ok', 'data-testid': 'mis-none' }, '✓ ', t('mis.none')), h('button', { type: 'button', class: 'efl-btn', onclick: () => ctx.go('dashboard') }, t('nav.dashboard')));
      return;
    }
    const items = [];
    for (const m of all.slice(0, GROUP)) {
      const L = await ctx.data.getLesson(m.lessonId).catch(() => null);
      const step = L && L.steps.find((s) => s.id === m.stepId);
      const ex = step && (step.exercises || []).find((e) => e.id === m.exId);
      if (ex) { items.push({ m, L, step, ex: { ...ex, id: `mis-${m.lessonId}-${m.stepId}-${ex.id}` } }); }
    }
    const byId = new Map(items.map((x) => [x.ex.id, x]));
    add(slot, h('p', { class: 'efl-small', 'data-testid': 'mis-left' }, t('mis.left', { n: all.length })),
      exerciseSet(items.map((x) => x.ex), ctx, (r) => {
        ctx.store.update((s) => {
          for (const x of r.results) {
            if (x.skipped) { continue; }
            const { m } = byId.get(x.id);
            recordActivity(s, m.lessonId, `fix-${m.stepId}-${m.exId}`, { score: x.score, max: 1, source: 'auto', skill: null });
          }
        });
        add(slot, h('button', { type: 'button', class: 'efl-btn efl-btn--primary', 'data-testid': 'mis-more', onclick: draw }, t('mis.more')));
      }, { repeatable: false }),
      h('details', { class: 'efl-small' }, h('summary', null, t('mis.context')), h('ul', null, [...new Map(items.map((x) => [x.L.id, x.L])).values()].map((L) => h('li', null, h('button', { type: 'button', class: 'efl-linkbtn', lang: 'en', onclick: () => ctx.go('lesson', { id: L.id }) }, L.title))))));
  };
  await draw();
  return root;
}
