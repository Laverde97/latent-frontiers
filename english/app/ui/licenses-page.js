/* =========================================================================
   licenses-page.js — attribution table of the licences page
   (english/licencias.qmd, a draft that is not published yet).

   Built from the data, so it can never drift from what the lab shows:
   every licensed scene video and recorded voice (collectAttributions).
   Script-mode scenes with synthetic voices add no row.
   ========================================================================= */

import { h, clear } from './dom.js';
import { getLang, onLangChange } from '../i18n.js';
import { collectAttributions } from '../core/content.js';

const TXT = {
  es: {
    title: 'Atribuciones de vídeos y grabaciones', caption: 'Vídeos y grabaciones de voz con licencia',
    scene: 'Escena', kind: 'Tipo', video: 'Vídeo', voice: 'Voz grabada', holder: 'Titular', licence: 'Licencia',
    credit: 'Atribución', verified: 'Verificada', none: 'Aún no hay vídeos ni grabaciones con licencia: todas las escenas usan el modo guion con voces sintéticas del navegador.',
    error: 'No se pudo cargar la lista de escenas.', changes: 'Cambios'
  },
  en: {
    title: 'Video and recording attributions', caption: 'Licensed videos and voice recordings',
    scene: 'Scene', kind: 'Type', video: 'Video', voice: 'Recorded voice', holder: 'Rights holder', licence: 'Licence',
    credit: 'Attribution', verified: 'Verified', none: 'There are no licensed videos or recordings yet: every scene uses script mode with the browser\'s synthetic voices.',
    error: 'The scene list could not be loaded.', changes: 'Changes'
  }
};

const dataURL = (p) => new URL(`../../data/${p}`, import.meta.url).href;
const getJSON = async (p) => { const r = await fetch(dataURL(p)); if (!r.ok) { throw new Error(`${p}: ${r.status}`); } return r.json(); };

export async function loadAttributions() {
  const index = await getJSON('cinema/index.json');
  const ids = index.scenes.filter((s) => s.status === 'available').map((s) => s.id);
  const scenes = await Promise.all(ids.map((id) => getJSON(`cinema/scenes/${id}.json`)));
  return collectAttributions(scenes);
}

function credit(row, T) {
  const a = row.attribution;
  if (!a) { return h('span', null, row.holder); }
  return h('span', null,
    `«${a.title}», ${a.author}. `,
    h('a', { href: a.source }, a.source), ' · ',
    h('a', { href: a.licenseUrl }, row.type),
    a.changes ? `. ${T.changes}: ${a.changes}` : '');
}

export function renderAttributions(root, rows, lang) {
  const T = TXT[lang] || TXT.es;
  clear(root);
  root.append(h('h2', null, T.title));
  if (!rows.length) { root.append(h('p', { 'data-testid': 'no-attributions' }, T.none)); return; }
  root.append(h('table', { class: 'efl-table', 'data-testid': 'attributions' },
    h('caption', null, T.caption),
    h('thead', null, h('tr', null, [T.scene, T.kind, T.holder, T.licence, T.credit, T.verified].map((x) => h('th', { scope: 'col' }, x)))),
    h('tbody', null, rows.map((r) => h('tr', null,
      h('td', null, r.title),
      h('td', null, r.kind === 'video' ? T.video : `${T.voice} (${r.character})`),
      h('td', null, r.holder),
      h('td', null, h('a', { href: r.url }, r.type)),
      h('td', null, credit(r, T)),
      h('td', null, r.verifiedAt))))));
}

async function main() {
  const root = document.getElementById('efl-licenses');
  if (!root) { return; }
  let rows = null;
  try { rows = await loadAttributions(); } catch (e) {
    clear(root);
    root.append(h('p', { class: 'efl-bad', role: 'alert' }, (TXT[getLang()] || TXT.es).error));
    return;
  }
  renderAttributions(root, rows, getLang());
  onLangChange((l) => renderAttributions(root, rows, l));
}

main();
