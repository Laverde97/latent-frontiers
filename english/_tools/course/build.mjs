#!/usr/bin/env node
/* Compiles the course sources (_tools/course/wNN.txt, videos/*.txt) into
   JSON drafts under _drafts/data/. The sources are what a person reads and
   edits; the JSON is generated, so never edit it by hand.
   Usage: node _tools/course/build.mjs [wNN …]   (no arguments = all)
   Format: _tools/course/FORMAT.md */
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const OUT = join(here, '..', '..', '_drafts', 'data');
const DATE = '2026-12-23';
const curriculum = JSON.parse(readFileSync(join(here, '..', '..', 'data', 'curriculum.json'), 'utf8'));
export const slug = (s) => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[’']/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
/* \\| writes a literal bar (tone units in pronunciation tips) */
const parts = (s, sep = '|') => s.replaceAll('\\|', '\u0000').split(sep).map((x) => x.replaceAll('\u0000', '|').trim());
const list = (s) => (s ? s.split(';').map((x) => x.trim()).filter(Boolean) : []);
const bi = (s, where) => { const [en, es, ...more] = parts(s); if (!en || !es || more.length) { throw new Error(`${where}: needs "English | español": ${s}`); } return { en, es }; };

/* ---- questions ------------------------------------------------------------
   ? prompt | *right | wrong | wrong     multiple choice
   _ prompt with ___ | accepted ; also   gap
   " sentence                            dictation
   ~ sentence in order | also accepted   word order
   = say / other                         minimal pair (hear one of two)
   modifiers on the following lines:
     > why, English | español            explanation
     ! wrong ; wrong => en | es          specific feedback for a known error
     @ word                              vocabulary card it reviews
     a: text to hear                     audio of the question
     v: en-GB                            accent wanted for that audio
     e: 2,3                              lines (or paragraphs) that hold the answer
     k: gist|detail|vocab|inference      kind (videos)
     r: en | es                          evidence reference (videos)
     l: wNN-lN                           lesson that teaches it (exams)   */
const Q = /^[?_"~=] /;
function question(line, id, where) {
  const body = line.slice(2).trim();
  switch (line[0]) {
    case '?': {
      const [prompt, ...opts] = parts(body);
      const answer = opts.findIndex((o) => o.startsWith('*'));
      if (answer < 0 || opts.filter((o) => o.startsWith('*')).length !== 1) { throw new Error(`${where}: mark exactly one *right option: ${line}`); }
      return { id, type: 'mcq', prompt, options: opts.map((o) => o.replace(/^\*/, '').trim()), answer };
    }
    case '_': {
      const [prompt, acc] = parts(body);
      if (!prompt.includes('___') || !acc) { throw new Error(`${where}: gap needs ___ and an answer: ${line}`); }
      return { id, type: 'gap', prompt, accept: list(acc) };
    }
    case '"': { const [audio, acc] = parts(body); return { id, type: 'dictation', audio, accept: [audio, ...list(acc)] }; }
    case '~': {
      const [sentence, acc] = parts(body);
      return { id, type: 'order', prompt: 'Put the words in order.', words: sentence.split(' '), accept: [sentence, ...list(acc)] };
    }
    default: {
      const [say, other] = parts(body, '/');
      return { id, type: 'minimalPair', pair: [say, other].sort(), say };
    }
  }
}
function questions(lines, prefix, where, words, source = null) {
  const out = [];
  for (const l of lines) {
    if (Q.test(l)) { out.push(question(l, `${prefix}${out.length + 1}`, where)); continue; }
    const ex = out[out.length - 1];
    if (!ex) { throw new Error(`${where}: "${l}" before any question`); }
    if (l.startsWith('> ')) { ex.explanation = bi(l.slice(2), where); } else if (l.startsWith('! ')) {
      const [wrong, fb] = l.slice(2).split('=>');
      (ex.nearMiss = ex.nearMiss || []).push({ answers: list(wrong), feedback: bi(fb, where) });
    } else if (l.startsWith('@ ')) {
      const id = words && words.get(l.slice(2).trim().toLowerCase());
      if (!id) { throw new Error(`${where}: @ unknown word "${l.slice(2)}"`); }
      ex.vocab = id;
    } else if (l.startsWith('a: ')) { ex.audio = l.slice(3).trim(); } else if (l.startsWith('e: ')) {
      ex.quote = l.slice(3).split(',').map((n) => { const q = source && source[Number(n) - 1]; if (!q) { throw new Error(`${where}: no line ${n} for "${ex.prompt}"`); } return q; });
    } else if (l.startsWith('v: ')) { ex.accent = l.slice(3).trim(); } else if (l.startsWith('k: ')) { ex.kind = l.slice(3).trim(); } else if (l.startsWith('r: ')) { ex.evidence = bi(l.slice(3), where); } else if (l.startsWith('l: ')) { ex.lesson = l.slice(3).trim(); } else { throw new Error(`${where}: cannot read "${l}"`); }
  }
  return out;
}

/* key: value lines; repeated keys collect into a list */
function fields(lines, keys) {
  const f = {};
  const rest = [];
  for (const l of lines) {
    const m = /^([a-z]+): (.*)$/.exec(l);
    if (m && keys.includes(m[1])) { (f[m[1]] = f[m[1]] || []).push(m[2].trim()); } else { rest.push(l); }
  }
  return { f, rest };
}
const RUBRIC = {
  fluency: { en: 'I kept going without long pauses, and rephrased instead of stopping.', es: 'Seguí hablando sin pausas largas y reformulé en vez de detenerme.' },
  clarity: { en: 'A listener who does not know me would understand every idea.', es: 'Alguien que no me conoce entendería todas las ideas.' }
};
const rubric = (rows, extra, where) => [...rows.map((r, i) => ({ id: `c${i + 1}`, label: bi(r, where) })), ...extra.map((id) => ({ id, label: RUBRIC[id] }))];

/* writing checks: "id args | label en | label es" */
function check(c, i, where) {
  const [spec, en, es] = c.split(' | ').map((x) => x.trim());
  const [type, ...args] = spec.split(' ');
  const label = en && es ? { en, es } : null;
  const n = Number(args[0]);
  const mk = (o, dEn, dEs) => ({ id: `k${i + 1}`, ...o, label: label || { en: dEn, es: dEs } });
  switch (type) {
    case 'min': return mk({ type: 'minWords', n }, `At least ${n} words`, `Al menos ${n} palabras`);
    case 'max': return mk({ type: 'maxWords', n }, `No more than ${n} words`, `No más de ${n} palabras`);
    case 'any': if (!label) { throw new Error(`${where}: "any" needs labels`); } return mk({ type: 'includesAny', patterns: [args.join(' ')] });
    case 'no': if (!label) { throw new Error(`${where}: "no" needs labels`); } return mk({ type: 'excludes', patterns: [args.join(' ')] });
    case 'basics': return null;
    default: throw new Error(`${where}: unknown check ${type}`);
  }
}
const BASICS = [
  { id: 'capI', type: 'capitalI', label: { en: 'The pronoun I is a capital letter', es: 'El pronombre I va en mayúscula' } },
  { id: 'caps', type: 'sentenceCase', label: { en: 'Sentences start with a capital letter', es: 'Las frases empiezan con mayúscula' } }
];

function dialogue(lines, week, level, where) {
  const { f, rest } = fields(lines, ['bot', 'set', 'goal', 'follow']);
  const [title] = rest.splice(0, 1);
  const d = { id: `d-w${week}-${slug(title)}`, title, level, minutes: 4, goal: bi(f.goal[0], where), setting: bi(f.set[0], where), roles: { bot: f.bot[0] }, start: null, nodes: {} };
  let node = null;
  for (const l of rest) {
    const m = /^\[(\w+)\] (.*)$/.exec(l);
    if (m) { const { en, es } = bi(m[2], where); node = { say: en, es }; d.nodes[m[1]] = node; d.start = d.start || m[1]; continue; }
    const o = /^([+o-]) (.*?) -> (\w+)(?: ! (.*))?$/.exec(l);
    if (!o || !node) { throw new Error(`${where}: dialogue line "${l}"`); }
    (node.options = node.options || []).push({ text: o[2], next: o[3], fit: { '+': 'good', o: 'ok', '-': 'off' }[o[1]], ...(o[4] ? { feedback: bi(o[4], where) } : {}) });
  }
  for (const n of Object.values(d.nodes)) { if (!n.options) { n.end = true; } }
  return { d, followUp: f.follow ? bi(f.follow[0], where) : undefined };
}

const SECTION = { vocab: 'v', listening: 'l', grammar: 'g', pronunciation: 'p', speaking: 's', dialogue: 'd', reading: 'r', writing: 'w', retrieval: 'q' };

function lesson(block, week, meta, level) {
  const [head, ...body] = block.split('\n').map((l) => l.trimEnd()).filter((l) => l && !l.startsWith('//'));
  const [id, minutes] = parts(head);
  const isReview = id.endsWith('review');
  const info = isReview ? meta.integrative : meta.lessons.find((l) => l.id === id);
  if (!info) { throw new Error(`${id}: not in the curriculum`); }
  const { f } = fields(body.slice(0, body.findIndex((l) => l.startsWith('# '))), ['goal', 'back', 'pre']);
  const L = { id, kind: isReview ? 'review' : 'core', structure: 2, title: info.title, level, week: Number(week), minutes: Number(minutes),
    objectives: f.goal.map((g) => bi(g, id)), prerequisites: isReview ? meta.lessons.map((l) => l.id) : (f.pre ? list(f.pre[0]) : []), vocabIds: [],
    completion: { reviewThreshold: 0.7, rule: 'All steps saved. Automatic steps below 70 % are flagged for review.' },
    review: { status: 'pending-human-review', author: 'AI-assisted draft for Latent Frontiers', date: DATE, checks: 'schema, answer keys and references validated automatically' },
    feedback: bi(f.back[0], id), steps: [] };
  const words = new Map();
  const vocab = [];
  const dialogues = [];
  const sections = body.join('\n').split(/^# /m).slice(1);
  sections.forEach((sec, i) => {
    const [h1, ...raw] = sec.split('\n').filter(Boolean);
    const [type, title = ''] = [h1.split(' ')[0], h1.slice(h1.indexOf(' ') + 1)];
    if (!SECTION[type]) { throw new Error(`${id}: unknown section ${type}`); }
    const where = `${id}/${type}`;
    const px = `${SECTION[type]}${sections.slice(0, i).filter((x) => x.startsWith(type)).length || ''}${sections.slice(0, i).some((x) => x.startsWith(type)) ? 'x' : ''}`;
    const s = { id: `s${i + 1}`, type: type === 'dialogue' ? 'interaction' : type, title };
    if (type === 'vocab') {
      s.items = [];
      const rest = [];
      for (const l of raw) {
        if (!l.startsWith('* ')) { rest.push(l); continue; }
        const [word, ipa, pos, es, example, coll, trap, acc] = parts(l.slice(2));
        const vid = `w${week}-${slug(word)}`;
        const [tEn, tEs] = (trap || '').split(' // ').map((x) => x && x.trim());
        if (trap && !tEs) { throw new Error(`${where}: trap of "${word}" needs "en // es"`); }
        vocab.push({ id: vid, word, ipa, pos, es, example, collocations: list(coll), ...(trap ? { trap: { en: tEn, es: tEs } } : {}), ...(acc ? { accept: list(acc) } : {}) });
        words.set(word.toLowerCase(), vid);
        s.items.push(vid);
        L.vocabIds.push(vid);
      }
      s.exercises = questions(rest, px, where, words);
    } else if (type === 'listening') {
      const { f: ff, rest } = fields(raw, ['intro', 'shadow']);
      const at = rest.findIndex((l) => Q.test(l));
      s.lines = rest.slice(0, at).map((l) => { const m = /^([^:]+?)(?: \((en-[A-Z]{2})\))?: (.*)$/.exec(l); if (!m) { throw new Error(`${where}: line "${l}"`); } const { en, es } = bi(m[3], where); return { speaker: m[1], text: en, es, ...(m[2] ? { lang: m[2] } : {}) }; });
      /* a speaker's accent is declared once and kept */
      const acc = new Map(s.lines.filter((l) => l.lang).map((l) => [l.speaker, l.lang]));
      s.lines.forEach((l) => { const a = acc.get(l.speaker); if (a) { l.lang = a; } });
      if (ff.intro) { s.intro = bi(ff.intro[0], where); }
      if (ff.shadow) { s.shadow = ff.shadow[0].split(',').map((n) => Number(n) - 1); }
      s.exercises = questions(rest.slice(at), px, where, words, s.lines.map((l) => l.text));
    } else if (type === 'grammar') {
      const { f: ff, rest } = fields(raw, ['en', 'es', 'table', 'row', 'ex', 'watch']);
      s.explanation = { en: ff.en.join(' '), es: ff.es.join(' ') };
      if (ff.table) { s.table = { head: parts(ff.table[0]), rows: ff.row.map((r) => parts(r)) }; }
      s.examples = ff.ex.map((x) => bi(x, where));
      s.watchOut = bi(ff.watch[0], where);
      s.exercises = questions(rest, px, where, words);
    } else if (type === 'pronunciation') {
      const { f: ff, rest } = fields(raw, ['focus', 'tip', 'rep']);
      s.focus = ff.focus[0];
      s.tip = bi(ff.tip[0], where);
      s.repeat = ff.rep.map((r) => { const [text, es, ipa] = parts(r); return { text, es, ...(ipa ? { ipa } : {}) }; });
      s.exercises = questions(rest, px, where, words);
    } else if (type === 'speaking') {
      const { f: ff, rest } = fields(raw, ['rep', 'task', 'secs', 'prep', 'think', 'model', 'follow', 'check']);
      if (rest.length) { throw new Error(`${where}: "${rest[0]}"`); }
      const task = bi(ff.task[0], where);
      s.repeat = ff.rep.map((r) => { const [text, es] = parts(r); return { text, es }; });
      s.challenge = { prompt: task.en, promptEs: task.es, seconds: ff.secs[0].split(' ').map(Number), ...(ff.think ? { think: ff.think[0] } : {}), prepare: list(ff.prep[0]), model: ff.model.join(' '), followUps: ff.follow ? ff.follow.flatMap(list) : [] };
      s.rubric = rubric(ff.check, ['fluency', 'clarity'], where);
    } else if (type === 'dialogue') {
      const { d, followUp } = dialogue([title, ...raw], week, level, where);
      s.dialogue = d.id;
      s.difficulty = isReview || ['B1', 'B2', 'C1'].includes(level) ? 'challenge' : 'guided';
      if (followUp) { s.followUp = followUp; }
      dialogues.push(d);
    } else if (type === 'reading') {
      const at = raw.findIndex((l) => Q.test(l));
      const { f: ff, rest } = fields(raw.slice(0, at), ['gloss']);
      s.text = rest.join('\n\n');
      if (ff.gloss) { s.glossary = Object.fromEntries(list(ff.gloss[0]).map((x) => parts(x, '='))); }
      s.exercises = questions(raw.slice(at), px, where, words, rest);
    } else if (type === 'writing') {
      const { f: ff, rest } = fields(raw, ['task', 'chk', 'check', 'model']);
      if (rest.length) { throw new Error(`${where}: "${rest[0]}"`); }
      const task = bi(ff.task[0], where);
      Object.assign(s, { prompt: task.en, promptEs: task.es, checks: [...ff.chk.map((c, k) => check(c, k, where)).filter(Boolean), ...BASICS], rubric: rubric(ff.check, ['clarity'], where), model: ff.model.join('\n\n') });
    } else { s.exercises = questions(raw, px, where, words); }
    L.steps.push(s);
  });
  return { L, vocab, dialogues };
}

const write = (p, o) => { mkdirSync(dirname(join(OUT, p)), { recursive: true }); writeFileSync(join(OUT, p), `${JSON.stringify(o, null, 1)}\n`); };

export function buildWeek(n) {
  const week = String(n).padStart(2, '0');
  const src = readFileSync(join(here, `w${week}.txt`), 'utf8').replace(/\r/g, '');
  const meta = curriculum.weeks[n - 1];
  const all = src.split(/^=== /m).slice(1).map((b) => lesson(b, week, meta, meta.level));
  const seen = new Set();
  for (const v of all.flatMap((x) => x.vocab)) { if (seen.has(v.id)) { throw new Error(`w${week}: word repeated: ${v.word}`); } seen.add(v.id); }
  for (const { L, dialogues } of all) { write(`lessons/${L.id}.json`, L); dialogues.forEach((d) => write(`dialogues/${d.id}.json`, d)); }
  const items = all.flatMap((x) => x.vocab);
  if (items.length) { write(`vocab/${meta.level.toLowerCase()}-w${week}.json`, { set: `w${week}`, level: meta.level, ipaConvention: ['A1', 'A2'].includes(meta.level) ? 'General American, broad transcription' : 'Standard Southern British, broad transcription', review: { status: 'pending-human-review', method: 'AI-assisted draft; automated schema validation' }, items }); }
  return { week, lessons: all.length, words: items.length };
}

/* results of the live check, per source */
const PLAYBACK = JSON.parse(readFileSync(join(here, 'playback.json'), 'utf8')).sources;
/* header shortcuts for a video's source */
function expandSource(h) {
  /* "voa: title | page path | player id" and "ted: title | slug" fill the
     fields that are the same for every video of that publisher. */
  if (h.voa) {
    const [t, path, pid] = parts(h.voa); const url = `https://learningenglish.voanews.com/a/${path}`;
    Object.assign(h, { video: `Let's Learn English — ${t}`, publisher: 'VOA Learning English', url, embed: `voa | https://learningenglish.voanews.com/embed/player/0/${pid}.html?type=video`, evidence: `official-transcript | ${url}`,
      playback: PLAYBACK[url] || 'unverified | Official player address found on the lesson page; playback not yet confirmed.', accent: '- | The publisher teaches American English; the accent of each speaker is not documented.',
      rights: 'VOA states that its Learning English texts and videos are in the public domain, except agency material. Credit: learningenglish.voanews.com. | VOA indica que sus textos y vídeos de Learning English son de dominio público, salvo material de agencias. Crédito: learningenglish.voanews.com.', ...h });
  }
  if (h.ted) {
    const [t, s] = parts(h.ted); const url = `https://www.ted.com/talks/${s}`;
    Object.assign(h, { video: t, publisher: 'TED', url, embed: `ted | https://embed.ted.com/talks/${s}`, evidence: `official-transcript | ${url}/transcript`,
      playback: PLAYBACK[url] || 'unverified | Official TED player; playback not yet confirmed.', accent: "- | TED does not document the speaker's accent.",
      rights: "© TED. Shown only in TED's own player; no text or video is copied. | © TED. Solo se muestra en el reproductor de TED; no se copia ni el texto ni el vídeo.",
      screen: 'Switch subtitles off for the first viewing. | Desactiva los subtítulos la primera vez.', ...h });
  }
}
function mediaOf(h, id) {
  const need = needIn(h, id);
  const [ek, ev] = h.embed ? parts(h.embed) : [];
  const [pk, pn] = parts(h.playback || PLAYBACK[h.url] || 'unverified | Playback not yet confirmed.');
  const [method, evUrl] = parts(need('evidence'));
  const [accent, basis] = parts(need('accent'));
  return { provider: 'whole-video', videoTitle: need('video'), publisher: need('publisher'), url: need('url'), checkedAt: need('checked'), embed: !ek ? null : (ek === 'youtube' ? { kind: ek, videoId: ev } : { kind: ek, src: ev }),
      ...(h.channel ? { channel: { name: parts(h.channel)[0], url: parts(h.channel)[1] } } : {}), evidence: { method, url: evUrl }, playback: { status: pk, note: pn || '' }, accentInfo: { value: accent === '-' ? null : accent, basis }, rights: bi(need('rights'), id), ...(h.screen ? { onScreenText: bi(h.screen, id) } : {}) };
}
const needIn = (h, id) => (k) => { if (!h[k]) { throw new Error(`${id}: ${k} missing`); } return h[k]; };

/* ---- exams: exams/<id>.txt -------------------------------------------------
   Header (level, title, accent, words: min max accepted, listening: en | es),
   then "== A" and "== B", each with # reading (text: / text+ paragraphs, then
   questions), # listening (questions with a:), # video (source fields, then
   questions with k: and r:), # grammar, # vocabulary, # writing, # speaking.
   Every question needs > (why) and l: (the lesson that teaches it).
   "base: a1" keeps a published exam and only adds the videos.              */
const EXAM_SECTIONS = {
  reading: [{ en: 'Reading', es: 'Comprensión lectora' }, { en: 'Read the texts and answer.', es: 'Lee los textos y responde.' }],
  listening: [{ en: 'Listening', es: 'Comprensión auditiva' }],
  grammar: [{ en: 'Grammar', es: 'Gramática' }, { en: 'Choose or write the correct words.', es: 'Elige o escribe las palabras correctas.' }],
  vocabulary: [{ en: 'Vocabulary', es: 'Vocabulario' }, { en: 'Choose or write the best word.', es: 'Elige o escribe la mejor palabra.' }],
  writing: [{ en: 'Writing', es: 'Expresión escrita' }],
  speaking: [{ en: 'Speaking', es: 'Expresión oral' }, { en: 'Record yourself (optional, saved only on this device) and rate yourself with the rubric. No speech recognition is used.', es: 'Grábate (opcional, solo se guarda en este dispositivo) y valórate con la rúbrica. No se usa reconocimiento de voz.' }]
};
const LESSON_IDS = new Set(curriculum.weeks.flatMap((w) => w.lessons.map((l) => l.id)));
function examQuestions(lines, px, where, { video = false, audio = false } = {}) {
  const qs = questions(lines, px, where);
  for (const x of qs) {
    if (!x.explanation) { throw new Error(`${where}: no explanation for "${x.prompt || x.audio}"`); }
    if (!LESSON_IDS.has(x.lesson)) { throw new Error(`${where}: l: lesson missing or unknown for "${x.prompt || x.audio}"`); }
    if (video && !(x.kind && x.evidence)) { throw new Error(`${where}: k: and r: needed for "${x.prompt}"`); }
    if (audio && !x.audio) { throw new Error(`${where}: a: needed for "${x.prompt}"`); }
  }
  return qs;
}
export function buildExam(id) {
  const [head, ...formSrc] = readFileSync(join(here, 'exams', `${id}.txt`), 'utf8').replace(/\r/g, '').split('\n').map((l) => l.trimEnd()).filter((l) => l && !l.startsWith('//')).join('\n').split(/^== /m);
  const h = Object.fromEntries(head.split('\n').filter(Boolean).map((l) => { const m = /^([a-z]+): (.*)$/.exec(l); if (!m) { throw new Error(`${id}: "${l}"`); } return [m[1], m[2]]; }));
  const forms = formSrc.map((src) => {
    const fid = src.slice(0, src.indexOf('\n')).trim();
    const F = {};
    for (const sec of src.split(/^# /m).slice(1)) {
      const [name, ...lines] = sec.split('\n').filter(Boolean);
      const where = `exam ${id}/${fid}/${name}`;
      const px = `${name[0]}${fid.toLowerCase()}`;
      const at = lines.findIndex((l) => Q.test(l));
      if (name === 'reading') {
        const passages = [];
        for (const l of lines) {
          if (l.startsWith('text: ')) { passages.push({ id: `p${passages.length + 1}`, text: l.slice(6), q: [] }); } else if (l.startsWith('text+ ')) { passages[passages.length - 1].text += `\n\n${l.slice(6)}`; } else { passages[passages.length - 1].q.push(l); }
        }
        F.reading = { id: fid, passages: passages.map(({ q, ...p }, i) => ({ ...p, items: examQuestions(q, `${px}${i + 1}`, where) })) };
      } else if (name === 'video') {
        const vh = {};
        for (const l of lines.slice(0, at)) { const m = /^([a-z]+): (.*)$/.exec(l); vh[m[1]] = m[2].trim(); }
        expandSource(vh);
        F.video = { media: mediaOf(vh, where), items: examQuestions(lines.slice(at), px, where, { video: true }) };
      } else if (name === 'writing') {
        const { f, rest } = fields(lines, ['task', 'chk', 'check', 'model']);
        if (rest.length) { throw new Error(`${where}: "${rest[0]}"`); }
        const task = bi(f.task[0], where);
        F.writing = { id: fid, prompt: task.en, promptEs: task.es, checks: [...f.chk.map((c, k) => check(c, k, where)), ...BASICS], rubric: rubric(f.check, ['clarity'], where), model: f.model.join('\n\n') };
      } else if (name === 'speaking') {
        const { f, rest } = fields(lines, ['task', 'secs', 'prep', 'think', 'model', 'follow', 'check']);
        if (rest.length) { throw new Error(`${where}: "${rest[0]}"`); }
        const task = bi(f.task[0], where);
        F.speaking = { id: fid, challenge: { prompt: task.en, promptEs: task.es, seconds: f.secs[0].split(' ').map(Number), ...(f.think ? { think: f.think[0] } : {}), prepare: list(f.prep[0]), model: f.model.join(' '), followUps: f.follow ? f.follow.flatMap(list) : [] }, rubric: rubric(f.check, ['fluency', 'clarity'], where) };
      } else { F[name] = { id: fid, items: examQuestions(lines, px, where, { audio: name === 'listening' }) }; }
    }
    return { fid, F };
  });
  if (h.base) {
    const X = JSON.parse(readFileSync(join(here, 'exams', `${h.base}.base.json`), 'utf8'));
    for (const { fid, F } of forms) { X.sections.find((s) => s.id === 'listening').forms.find((f) => f.id === fid).video = F.video; }
    write(`assessment/exams/${id}.json`, X);
    return X;
  }
  const [wMin, wRec, wMax] = h.words.split(' ').map(Number);
  const intros = { listening: bi(h.listening, id), writing: { en: `Recommended length: ${wMin}–${wRec} words. The checks accept up to ${wMax} without penalty and only look at form; then rate your text honestly with the rubric.`, es: `Extensión recomendada: ${wMin}–${wRec} palabras. Las comprobaciones aceptan hasta ${wMax} sin penalización y solo miran la forma; después valora tu texto con sinceridad con la rúbrica.` } };
  const wChecks = [{ id: 'min', type: 'minWords', n: wMin, label: { en: `At least ${wMin} words`, es: `Al menos ${wMin} palabras` } }, { id: 'max', type: 'maxWords', n: wMax, label: { en: `No more than ${wMax} words (recommended: ${wMin}–${wRec})`, es: `No más de ${wMax} palabras (recomendado: ${wMin}–${wRec})` } }];
  const X = { id, level: h.level, title: `${h.level} English exam (Assessment Center)`, accent: h.accent, note: 'Original items. Indicative result, not a certification or an official level.', passRule: { autoMin: 0.6, selfMin: 2.5 }, review: { status: 'draft' },
    sections: Object.entries(EXAM_SECTIONS).map(([k, [title, intro]]) => ({ id: k, skill: k, title, intro: intro || intros[k],
      forms: forms.map(({ fid, F }) => { if (!F[k]) { throw new Error(`exam ${id}/${fid}: no # ${k}`); } if (k === 'listening') { if (!F.video) { throw new Error(`exam ${id}/${fid}: no # video`); } return { ...F.listening, video: F.video }; } if (k === 'writing') { return { ...F.writing, checks: [...wChecks, ...F.writing.checks] }; } return F[k]; }) })) };
  write(`assessment/exams/${id}.json`, X);
  return X;
}

/* ---- real videos: videos/<id>.txt ---------------------------------------- */
export function buildVideo(id) {
  const raw = readFileSync(join(here, 'videos', `${id}.txt`), 'utf8').split('\n').map((l) => l.trimEnd()).filter((l) => l && !l.startsWith('//'));
  const cut = (name) => { const a = raw.findIndex((l) => l.startsWith(`# ${name}`)); if (a < 0) { throw new Error(`${id}: no # ${name}`); } const rest = raw.slice(a + 1); const b = rest.findIndex((l) => l.startsWith('# ')); return b < 0 ? rest : rest.slice(0, b); };
  const h = {};
  for (const l of raw.slice(0, raw.findIndex((x) => x.startsWith('# ')))) { const m = /^([a-z]+): (.*)$/.exec(l); if (!m) { throw new Error(`${id}: "${l}"`); } h[m[1]] = m[2].trim(); }
  expandSource(h);
  const need = needIn(h, id);
  const rep = fields(cut('repeat'), ['moment', 'line']).f;
  const sp = fields(cut('speak'), ['task', 'secs', 'prep', 'think', 'model', 'follow', 'check']).f;
  const task = bi(sp.task[0], id);
  const expr = cut('expressions').map((l) => { const [text, register, en, es, example] = parts(l.replace(/^\* /, '')); return { id: slug(text), text, register, meaning: { en, es }, example }; });
  const byText = new Map(expr.map((x) => [x.text.toLowerCase(), x.id]));
  const remember = questions(cut('remember'), 'm', id, byText).map(({ vocab, ...e }) => ({ ...e, ...(vocab ? { expr: vocab } : {}) }));
  const scene = { id, title: need('title'), level: need('level'), week: Number(need('week')), topic: need('topic'), minutes: Number(need('minutes')), register: h.register || 'neutral', goal: bi(need('goal'), id),
    media: mediaOf(h, id),
    cues: [], expressions: expr, watch: { intro: bi(need('focus'), id) }, understand: { exercises: questions(cut('understand'), 'u', id) },
    repeat: { moment: bi(rep.moment[0], id), lines: (rep.line || []).map((l) => { const { en, es } = bi(l, id); return { text: en, es }; }) },
    speak: { challenge: { prompt: task.en, promptEs: task.es, seconds: sp.secs[0].split(' ').map(Number), ...(sp.think ? { think: sp.think[0] } : {}), prepare: list(sp.prep[0]), model: sp.model.join(' '), followUps: sp.follow.flatMap(list) }, rubric: rubric(sp.check, ['fluency', 'clarity'], id) },
    remember: { items: expr.map((x) => x.id), exercises: remember }, review: { status: 'draft' } };
  write(`cinema/scenes/${id}.json`, scene);
  return { id, title: scene.title, level: scene.level, topic: scene.topic, minutes: scene.minutes, provider: 'whole-video', week: scene.week, embedded: !!scene.media.embed, ...(scene.media.accentInfo.value ? { accent: scene.media.accentInfo.value } : {}) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const only = process.argv.slice(2).filter((a) => /^w\d\d$/.test(a)).map((a) => Number(a.slice(1)));
  const weeks = only.length ? only : readdirSync(here).filter((f) => /^w\d\d\.txt$/.test(f)).map((f) => Number(f.slice(1, 3)));
  for (const n of weeks) { const r = buildWeek(n); console.log(`w${r.week}: ${r.lessons} lessons, ${r.words} words`); }
  const vdir = join(here, 'videos');
  if (existsSync(vdir)) {
    const scenes = readdirSync(vdir).filter((f) => f.endsWith('.txt')).map((f) => buildVideo(f.slice(0, -4))).sort((a, b) => a.week - b.week);
    write('cinema/index.json', { scenes });
    console.log(`videos: ${scenes.length}`);
  }
  const xdir = join(here, 'exams');
  if (existsSync(xdir)) { const xs = readdirSync(xdir).filter((f) => f.endsWith('.txt')).map((f) => buildExam(f.slice(0, -4)).id); console.log(`exams: ${xs.join(' ')}`); }
}
