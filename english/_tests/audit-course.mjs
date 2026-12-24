#!/usr/bin/env node
/* Measures the compiled course: what a schema check can't see.
   Usage: node _tests/audit-course.mjs            summary by level
          node _tests/audit-course.mjs w17 [w18]  every finding of those weeks
          node _tests/audit-course.mjs --check    exit 1 if a limit is broken
   It reports; a person decides. It doesn't judge the quality of the English. */
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dirs = [join(root, '_drafts', 'data'), join(root, 'data')];
const load = (sub) => { const m = new Map(); for (const d of dirs) { const p = join(d, sub); if (!existsSync(p)) { continue; } for (const f of readdirSync(p)) { if (f.endsWith('.json') && f !== 'index.json' && !m.has(f)) { m.set(f, JSON.parse(readFileSync(join(p, f), 'utf8'))); } } } return [...m.values()]; };
const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1'];
const argv = process.argv.slice(2);
const only = argv.filter((a) => /^w\d\d$/.test(a));

/* A learner can see that one option is clearly longer than the rest. */
export const standsOut = (ex) => {
  if (ex.type !== 'mcq' || ex.options.length < 3) { return false; }
  const len = ex.options.map((o) => o.length);
  const next = Math.max(...len.filter((_, i) => i !== ex.answer));
  return len[ex.answer] >= next * 1.15 && len[ex.answer] - next >= 5;
};
/* Usage from Spain; the course uses Latin American Spanish. */
const SPAIN = /(?<![\wáéíóúñü«"(])(vosotr[oa]s|\w+(?:áis|(?<!dieci|veinti)(?<!s)éis|asteis|isteis)|os (?!a\b)\w+|móvil(?:es)?|ordenador(?:es)?|aparcar\w*|coches?|vale(?=[.,])|zumo|patatas?|billetes? de (?:tren|avión|autobús)|coger|cojo|alquiler de coches|echar de menos|echo de menos|fontaner\w+|atascos?|cribado|dimisión|dimitir|te apetece|bocadillos?|gafas de sol|enfadad[oa]s?|tarta|ruegos y preguntas|costes?|de media\b|becari[oa]s?|pillado|chuzos|pachuch[oa]|cotilla)(?![\wáéíóúñü])/i;
const strings = (o, out = []) => { if (typeof o === 'string') { out.push(o); } else if (o && typeof o === 'object') { Object.values(o).forEach((v) => strings(v, out)); } return out; };
const spanish = (o, out = []) => { if (o && typeof o === 'object') { for (const [k, v] of Object.entries(o)) { if (['es', 'promptEs'].includes(k) && typeof v === 'string') { out.push(v); } else if (k === 'glossary') { out.push(...Object.values(v)); } else { spanish(v, out); } } } return out; };
const stem = (w) => w.toLowerCase().replace(/^(to|a|an|the) /, '').replace(/[’']/g, "'");
const inText = (word, text) => { const T = text.toLowerCase().replace(/[’']/g, "'"); return stem(word).split(/[ -]+/).filter((w) => w.length > 2).every((w) => T.includes(w.slice(0, Math.max(3, w.length - (w.length > 5 ? 2 : 1))))); };

const lessons = load('lessons').sort((a, b) => a.id.localeCompare(b.id));
const exams = load('assessment/exams');
const vocab = load('vocab').flatMap((v) => v.items.map((x) => ({ ...x, level: v.level })));
const dialogues = new Map(load('dialogues').map((d) => [d.id, d]));
const found = [];
const add = (lesson, where, kind, text) => found.push({ week: lesson.id.slice(0, 3), id: lesson.id, where, kind, text });
const stats = Object.fromEntries(LEVELS.map((l) => [l, { lessons: 0, questions: 0, mcq: 0, standsOut: 0, silent: 0, dictation: 0, pronunciation: 0, pairs: 0, speaking: 0, dialogue: 0, writing: 0, listeningWords: 0, listenings: 0, readingWords: 0, readings: 0, sentence: [], accents: {} }]));

const firstSeen = new Map();
for (const v of vocab) { const k = `${v.word.toLowerCase()} (${v.pos})`; firstSeen.set(k, [...(firstSeen.get(k) || []), v.id]); }

for (const L of lessons) {
  const S = stats[L.level]; S.lessons += 1;
  const sources = [L, ...L.steps.filter((s) => s.dialogue).map((s) => dialogues.get(s.dialogue)).filter(Boolean), ...vocab.filter((v) => (L.vocabIds || []).includes(v.id))];
  for (const t of sources.flatMap((x) => spanish(x))) { const m = SPAIN.exec(t); if (m) { add(L, '', 'spain', `${m[0]}: ${t.slice(0, 90)}`); } }
  for (const s of L.steps) {
    const at = s.id;
    if (s.type === 'listening') {
      S.listenings += 1;
      const words = s.lines.map((l) => l.text).join(' '); S.listeningWords += words.split(/\s+/).length;
      s.lines.forEach((l) => { const a = l.lang || 'not set'; S.accents[a] = (S.accents[a] || 0) + 1; });
      S.sentence.push(...words.split(/[.!?]+\s/).map((x) => x.split(/\s+/).length));
    }
    if (s.type === 'reading') {
      S.readings += 1; S.readingWords += s.text.split(/\s+/).length;
      S.sentence.push(...s.text.split(/[.!?]+\s/).map((x) => x.split(/\s+/).length));
      for (const g of Object.keys(s.glossary || {})) { if (!inText(g, `${s.text} ${strings(s.exercises).join(' ')}`)) { add(L, at, 'glossary', g); } }
    }
    if (s.type === 'pronunciation') { S.pronunciation += 1; }
    if (s.type === 'speaking') { S.speaking += 1; }
    if (s.type === 'interaction') { S.dialogue += 1; }
    if (s.type === 'writing') { S.writing += 1; }
    for (const ex of s.exercises || []) {
      S.questions += 1;
      if (ex.type === 'mcq') { S.mcq += 1; }
      if (ex.type === 'dictation') { S.dictation += 1; }
      if (ex.type === 'minimalPair') { S.pairs += 1; }
      if (standsOut(ex)) { S.standsOut += 1; add(L, `${at}/${ex.id}`, 'length', `${ex.options[ex.answer]} ← ${ex.options.filter((_, i) => i !== ex.answer).join(' / ')}`); }
      if (!ex.explanation && !ex.vocab && !ex.nearMiss && !ex.quote && ['mcq', 'gap'].includes(ex.type)) { S.silent += 1; add(L, `${at}/${ex.id}`, 'silent', ex.prompt); }
    }
  }
}
for (const [w, ids] of firstSeen) { if (ids.length > 1) { ids.slice(1).forEach((id) => found.push({ week: id.slice(0, 3), id, where: '', kind: 'repeated', text: `${w}: ${ids.join(', ')}` })); } }
const examRows = exams.map((x) => {
  const qs = x.sections.flatMap((s) => s.forms.flatMap((f) => [...(f.items || []), ...((f.passages || []).flatMap((p) => p.items)), ...((f.video && f.video.items) || [])].map((e) => ({ e, s: s.id, f: f.id }))));
  const m = qs.filter(({ e }) => e.type === 'mcq');
  const out = m.filter(({ e }) => standsOut(e));
  out.forEach(({ e, s, f }) => found.push({ week: 'exam', id: `exam-${x.id}-${f}`, where: `${s}/${e.id}`, kind: 'length', text: `${e.options[e.answer]} ← ${e.options.filter((_, i) => i !== e.answer).join(' / ')}` }));
  return { exam: x.id, questions: qs.length, mcq: m.length, 'key stands out %': Math.round((100 * out.length) / m.length) };
});

if (only.length || argv.includes('exam')) {
  for (const x of found.filter((y) => only.includes(y.week) || (argv.includes('exam') && y.week === 'exam'))) { console.log(`${x.kind}\t${x.id}/${x.where}\t${x.text}`); }
} else {
  console.table(Object.fromEntries(LEVELS.map((l) => { const s = stats[l]; return [l, { lessons: s.lessons, questions: s.questions, 'key stands out %': Math.round((100 * s.standsOut) / s.mcq), 'no feedback': s.silent, dictation: s.dictation, pronunciation: s.pronunciation, pairs: s.pairs, speaking: s.speaking, dialogue: s.dialogue, writing: s.writing, 'words/listening': Math.round(s.listeningWords / s.listenings), 'words/reading': Math.round(s.readingWords / s.readings), 'words/sentence': (s.sentence.reduce((a, b) => a + b, 0) / s.sentence.length).toFixed(1), accents: JSON.stringify(s.accents) }]; })));
  console.table(examRows);
  const n = {}; found.forEach((x) => { n[x.kind] = (n[x.kind] || 0) + 1; }); console.log(n);
}
if (argv.includes('--check')) {
  const bad = [];
  for (const l of LEVELS) { const s = stats[l]; const p = s.standsOut / s.mcq; if (p > 0.15) { bad.push(`${l}: the right option is clearly the longest in ${Math.round(p * 100)} % of the questions (limit 15 %)`); } }
  examRows.forEach((x) => { if (x['key stands out %'] > 20) { bad.push(`exam ${x.exam}: ${x['key stands out %']} % (limit 20 %)`); } });
  const c = (k) => found.filter((x) => x.kind === k).length;
  for (const k of ['silent', 'glossary', 'spain']) { if (c(k)) { bad.push(`${k}: ${c(k)}`); } }
  bad.forEach((b) => console.error(`✗ ${b}`));
  if (bad.length) { process.exit(1); }
  console.log('✓ within the limits');
}
