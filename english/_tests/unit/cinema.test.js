/* Cinema English: cue utilities, scene validation (licences, providers,
   cues, references), progress in the v3 record, merges between devices,
   recommendations and spaced-repetition ids. Pure: no network, no account. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cuesToLines, cuesToVTT, cueAt, cueAtOrBefore, segment, cueErrors, vttTime } from '../../app/core/cues.js';
import { validateScene, validateCinemaIndex, expressionAsVocab, sceneCardId, sceneLessonId, MEDIA_PROVIDERS, flattenCurriculum } from '../../app/core/content.js';
import { createInitialState, recordActivity, completeLesson, validateState } from '../../app/core/store.js';
import { mergeStates } from '../../app/core/sync.js';
import { recommend } from '../../app/core/recommender.js';
import { countDue, newCard } from '../../app/core/srs.js';
import { skillSummary } from '../../app/core/scoring.js';

const dataDir = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'data');
const read = (p) => JSON.parse(readFileSync(join(dataDir, p), 'utf8'));
const SCENE = read('cinema/scenes/restaurant-a1.json');
const INDEX = read('cinema/index.json');
const clone = (x) => JSON.parse(JSON.stringify(x));
const T = (m) => new Date(Date.UTC(2026, 10, 23, 10, m, 0));

const CUES = [
  { id: 'a', start: 0, end: 2, speaker: 'A', text: 'Hello <there> & welcome', es: 'Hola' },
  { id: 'b', start: 2.5, end: 4, speaker: 'B', text: 'Hi!' },
  { id: 'c', start: 4.2, end: 6, speaker: 'A', text: 'How are you?', es: '¿Cómo estás?' }
];

test('cues: lines, active cue by time (binary search), gaps, segments', () => {
  assert.deepEqual(cuesToLines(CUES)[0], { id: 'a', speaker: 'A', text: 'Hello <there> & welcome', es: 'Hola' });
  assert.equal(cueAt(CUES, 0), 0);
  assert.equal(cueAt(CUES, 1.99), 0);
  assert.equal(cueAt(CUES, 2), -1, 'end is exclusive');
  assert.equal(cueAt(CUES, 2.2), -1, 'gap between cues');
  assert.equal(cueAt(CUES, 2.5), 1);
  assert.equal(cueAt(CUES, 5.9), 2);
  assert.equal(cueAt(CUES, 99), -1);
  assert.equal(cueAtOrBefore(CUES, 2.2), 0);
  assert.equal(cueAtOrBefore(CUES, -1), -1);
  assert.deepEqual(segment(CUES, 'b', 'c'), { start: 2.5, end: 6, cues: CUES.slice(1) });
  assert.equal(segment(CUES, 'c', 'a'), null);
  assert.equal(segment(CUES, 'zz'), null);
});

test('cues: WebVTT in English and Spanish, escaped, with voices; Spanish skips untranslated cues', () => {
  assert.equal(vttTime(75.5), '00:01:15.500');
  assert.equal(vttTime(3723.004), '01:02:03.004');
  const en = cuesToVTT(CUES);
  assert.ok(en.startsWith('WEBVTT\n\n'));
  assert.match(en, /a\n00:00:00\.000 --> 00:00:02\.000\n<v A>Hello &lt;there&gt; &amp; welcome\n/);
  assert.equal((en.match(/-->/g) || []).length, 3);
  const es = cuesToVTT(CUES, { lang: 'es', speaker: false });
  assert.equal((es.match(/-->/g) || []).length, 2);
  assert.match(es, /c\n00:00:04\.200 --> 00:00:06\.000\n¿Cómo estás\?\n/);
});

test('cues: structural errors (overlap, order, times, ids, arrows)', () => {
  assert.deepEqual(cueErrors(CUES), []);
  const bad = clone(CUES);
  bad[1].start = 1.5;
  assert.ok(cueErrors(bad).some((e) => /overlaps/.test(e)));
  const bad2 = clone(CUES); bad2[2].end = 4.2;
  assert.ok(cueErrors(bad2).some((e) => /start < end/.test(e)));
  const bad3 = clone(CUES); bad3[2].id = 'a';
  assert.ok(cueErrors(bad3).some((e) => /duplicate id/.test(e)));
  const bad4 = clone(CUES); bad4[0].text = 'a --> b';
  assert.ok(cueErrors(bad4).some((e) => /-->/.test(e)));
});

test('the pilot scene and the index are valid; the pilot is script mode and a draft', () => {
  assert.deepEqual(validateScene(SCENE), []);
  assert.equal(SCENE.media.provider, 'script');
  assert.equal(SCENE.review.status, 'draft');
  assert.deepEqual(validateCinemaIndex(INDEX, new Set(['restaurant-a1', 'airport-a1', 'hotel-a2', 'pharmacy-a2'])), []);
  /* A1 → C1 progression is kept in the index */
  assert.deepEqual([...new Set(INDEX.scenes.map((s) => s.level))], ['A1', 'A2', 'B1', 'B2', 'C1']);
  assert.ok(validateCinemaIndex(INDEX, new Set()).some((e) => /no validated scene file/.test(e)));
});

test('licences: any audiovisual provider needs a complete, verified licence; unknown providers are rejected', () => {
  assert.deepEqual(MEDIA_PROVIDERS, ['script', 'self', 'youtube-nocookie', 'vimeo']);
  const own = clone(SCENE);
  own.media = { provider: 'self', src: 'cinema/media/restaurant-a1.webm', allowsSegments: true };
  assert.ok(validateScene(own).some((e) => /complete license/.test(e)), 'no licence');
  own.media.license = { type: 'CC BY 4.0', holder: 'Latent Frontiers', url: 'https://example.org/licence', verifiedAt: '2026-11-23' };
  assert.deepEqual(validateScene(own), []);
  own.media.license.verifiedAt = 'soon';
  assert.ok(validateScene(own).some((e) => /complete license/.test(e)), 'unverified');
  own.media.license.verifiedAt = '2026-11-23';
  own.media.license.url = 'http://example.org';
  assert.ok(validateScene(own).some((e) => /https/.test(e)));
  own.media.license.url = 'https://example.org/licence';
  delete own.media.allowsSegments;
  assert.ok(validateScene(own).some((e) => /allowsSegments/.test(e)));
  own.media.allowsSegments = false;
  own.media.src = 'https://cdn.example.com/film.mp4';
  assert.ok(validateScene(own).some((e) => /relative src/.test(e)), 'remote files are not accepted for self');
  own.media.src = '../../secret.mp4';
  assert.ok(validateScene(own).some((e) => /relative src/.test(e)));

  const yt = clone(SCENE);
  yt.media = { provider: 'youtube-nocookie', videoId: 'abcDEF12345', allowsSegments: false, license: { type: 'youtube-standard', holder: 'Owner', url: 'https://example.org', verifiedAt: '2026-11-23' },
    /* playable since the YouTube module: these fields are required too (see the YouTube tests below) */
    url: 'https://www.youtube.com/watch?v=abcDEF12345', channel: { name: 'Owner', url: 'https://www.youtube.com/@owner' }, embeddable: { checkedAt: '2026-11-24' },
    ownCaptions: false, transcript: { source: 'author-verified', verifiedBy: 'tests', verifiedAt: '2026-11-24' } };
  assert.deepEqual(validateScene(yt), []);
  yt.media.videoId = '';
  assert.ok(validateScene(yt).some((e) => /videoId/.test(e)));

  const film = clone(SCENE);
  film.media = { provider: 'netflix', src: 'clip.mp4' };
  assert.ok(validateScene(film).some((e) => /media.provider must be one of/.test(e)));
});

test('scene references: repeat cues, remember expressions, exercise cues, expression text in its cue', () => {
  const s = clone(SCENE);
  s.repeat.cues.push('c99');
  s.remember.items.push('nope');
  s.understand.exercises[1].cue = 'c77';
  s.expressions[0].cue = 'c3';
  s.review.status = 'reviewed';
  const errs = validateScene(s);
  for (const re of [/repeat: unknown cue c99/, /remember: unknown expression nope/, /unknown cue c77/, /does not appear in cue c3/, /reviewed scene needs reviewer/]) {
    assert.ok(errs.some((e) => re.test(e)), `expected ${re}`);
  }
});

test('progress: one activity per phase under cinema:<id>, evidence by skill, completion like a lesson, state stays v3-valid', () => {
  const st = createInitialState(T(0));
  const L = sceneLessonId(SCENE.id);
  assert.equal(L, 'cinema:restaurant-a1');
  recordActivity(st, L, 'watch', { score: 0, max: 0, source: 'self', skill: null }, T(1));
  recordActivity(st, L, 'understand', { score: 4, max: 6, source: 'auto', skill: 'listening' }, T(2));
  recordActivity(st, L, 'understand', { score: 6, max: 6, source: 'auto', skill: 'listening' }, T(3));
  recordActivity(st, L, 'repeat', { score: 9, max: 12, source: 'self', skill: 'speaking' }, T(4));
  recordActivity(st, L, 'speak', { score: 12, max: 16, source: 'self', skill: 'speaking' }, T(5));
  assert.equal(completeLesson(st, L, ['watch', 'understand', 'repeat', 'speak', 'remember']).ok, false);
  recordActivity(st, L, 'remember', { score: 2, max: 4, source: 'auto', skill: 'listening' }, T(6));
  const res = completeLesson(st, L, ['watch', 'understand', 'repeat', 'speak', 'remember'], 0.7, T(7));
  assert.equal(res.ok, true);
  assert.deepEqual(res.weak, ['remember']);
  const a = st.lessons[L].activities.understand;
  assert.equal(a.attempts, 2);
  assert.equal(a.best, 1);
  assert.equal(a.history.length, 2);
  /* watching is not graded: no evidence; repeats count once in indicators */
  assert.equal(st.evidence.filter((e) => e.activityId === 'watch').length, 0);
  const sum = skillSummary(st.evidence);
  assert.equal(sum.listening.auto.n, 2, 'understand (latest) + remember');
  assert.equal(sum.speaking.self.n, 2);
  assert.deepEqual(validateState(st), []);
});

test('merge between devices: cinema attempts from two writers are summed, history is united, nothing is lost', () => {
  const base = createInitialState(T(0));
  const L = sceneLessonId(SCENE.id);
  const A = clone(base);
  const B = clone(base);
  recordActivity(A, L, 'understand', { score: 3, max: 6, source: 'auto', skill: 'listening' }, T(1), 'writer-a');
  recordActivity(B, L, 'understand', { score: 5, max: 6, source: 'auto', skill: 'listening' }, T(2), 'writer-b');
  recordActivity(B, L, 'understand', { score: 6, max: 6, source: 'auto', skill: 'listening' }, T(3), 'writer-b');
  A.srs[sceneCardId(SCENE.id, 'id-like')] = newCard(T(1));
  const m1 = mergeStates(A, B);
  const m2 = mergeStates(B, A);
  for (const m of [m1, m2]) {
    const e = m.lessons[L].activities.understand;
    assert.equal(e.attempts, 3);
    assert.deepEqual(e.counts, { 'writer-a': 1, 'writer-b': 2 });
    assert.equal(e.history.length, 3);
    assert.equal(e.best, 1);
    assert.ok(m.srs['cin:restaurant-a1:id-like']);
    assert.equal(m.evidence.length, 3);
    assert.deepEqual(validateState(m), []);
  }
  assert.deepEqual(m1.lessons, m2.lessons, 'merge is symmetric');
});

test('spaced repetition ids: every expression card the scene creates resolves to a vocabulary item', () => {
  const ids = SCENE.remember.items.map((x) => sceneCardId(SCENE.id, x));
  const vocab = new Map(SCENE.expressions.map((x) => expressionAsVocab(SCENE, x)).map((v) => [v.id, v]));
  for (const id of ids) {
    assert.ok(vocab.has(id), id);
    const v = vocab.get(id);
    assert.ok(v.word && v.es && v.example, `${id} has word, Spanish meaning and example`);
  }
  /* what the dashboard counts is exactly what the review can show */
  const st = createInitialState(T(0));
  ids.forEach((id) => { st.srs[id] = newCard(T(0)); });
  const shown = Object.keys(st.srs).filter((id) => vocab.has(id));
  assert.equal(countDue(st.srs, T(1)), shown.length);
  assert.equal(expressionAsVocab(SCENE, SCENE.expressions.find((x) => x.id === 'id-like')).example, "Yes. I'd like the chicken salad, please.");
});

test('recommendations: a scene in progress is continued (R2); a new scene is offered after the first lesson (R8); no scenes = unchanged', () => {
  const cur = flattenCurriculum(read('curriculum.json'));
  const scenes = INDEX.scenes;
  const st = createInitialState(T(0));
  const base = recommend(st, cur, T(10)).map((r) => r.rule);
  assert.deepEqual(recommend(st, cur, T(10), { scenes }).map((r) => r.rule), base, 'nothing completed yet: no scene suggestion');
  st.lessons['w01-l1'] = { status: 'completed', activities: {}, completedAt: T(1).toISOString() };
  let recs = recommend(st, cur, T(10), { scenes });
  const r8 = recs.find((r) => r.rule === 'R8');
  assert.deepEqual(r8 && { view: r8.view, id: r8.id }, { view: 'cinema', id: 'restaurant-a1' });
  assert.ok(!recs.some((r) => r.id === 'university-a2'), 'planned scenes are never recommended');
  recordActivity(st, 'cinema:restaurant-a1', 'watch', { score: 0, max: 0, source: 'self', skill: null }, T(2));
  recs = recommend(st, cur, T(10), { scenes });
  assert.ok(recs.some((r) => r.rule === 'R2' && r.view === 'cinema' && r.id === 'restaurant-a1'));
  assert.ok(!recs.some((r) => r.rule === 'R8'));
  assert.deepEqual(recommend(st, cur, T(10)).map((r) => r.rule).filter((r) => r === 'R8'), []);
});

test('characters and voices: every speaker is cast; unknown speakers, bad voice wishes and unlicensed recordings are rejected', () => {
  assert.deepEqual(SCENE.characters.map((c) => [c.name, c.voice.gender, c.voice.age, c.voice.accent]),
    [['Waiter', 'male', 'adult', 'en-US'], ['Laura', 'female', 'adult', 'en-US']]);
  const s = clone(SCENE);
  s.cues[1].speaker = 'Ghost';
  assert.ok(validateScene(s).some((e) => /speaker Ghost is not in characters/.test(e)));
  const s2 = clone(SCENE);
  delete s2.characters;
  assert.ok(validateScene(s2).some((e) => /needs characters\[\]/.test(e)));
  const s3 = clone(SCENE);
  s3.characters[0].voice = { gender: 'boy', age: 'teen', accent: 'en-XX', pitch: 5 };
  const e3 = validateScene(s3);
  for (const re of [/voice.gender/, /voice.age/, /voice.accent/, /voice.pitch/]) { assert.ok(e3.some((e) => re.test(e)), `expected ${re}`); }
  /* pre-recorded voices: only with a complete, verified licence */
  const s4 = clone(SCENE);
  s4.cues[0].audio = 'cinema/audio/restaurant-a1/c1.webm';
  assert.ok(validateScene(s4).some((e) => /licensed recorded voice/.test(e)));
  s4.characters[0].recorded = { license: { type: 'own recording', holder: 'Latent Frontiers', url: 'https://example.org/l', verifiedAt: 'soon' } };
  assert.ok(validateScene(s4).some((e) => /recorded voice needs a complete license/.test(e)));
  s4.characters[0].recorded.license.verifiedAt = '2026-11-23';
  assert.deepEqual(validateScene(s4), []);
  s4.cues[0].audio = 'https://cdn.example.com/c1.mp3';
  assert.ok(validateScene(s4).some((e) => /audio must be a relative path/.test(e)));
});

test('Restaurant A1 review: c3 uses the contracted form; r4 explains the missing apostrophe without accepting it (no global normalisation change)', async () => {
  const { answersMatch, nearMissFeedback } = await import('../../app/core/scoring.js');
  const c3 = SCENE.cues.find((c) => c.id === 'c3');
  assert.equal(c3.text, "Of course. Here's your menu.");
  assert.equal(c3.es, 'Claro, aquí tiene la carta.');
  const r4 = SCENE.remember.exercises.find((e) => e.id === 'r4');
  for (const ok of ["No, that's all, thank you.", 'No that is all thank you', 'No, that’s all, thank you']) {
    assert.ok(answersMatch(ok, r4.accept), ok);
    assert.equal(nearMissFeedback(ok, r4.nearMiss), null, ok);
  }
  for (const near of ['No thats all thank you', 'no, thats all, thank you.']) {
    assert.equal(answersMatch(near, r4.accept), false, `${near} must stay wrong`);
    assert.match(nearMissFeedback(near, r4.nearMiss).en, /apostrophe/);
  }
  assert.equal(nearMissFeedback('something else', r4.nearMiss), null);
  /* globally, "thats" is still not "that's" */
  assert.equal(answersMatch('thats', ["that's"]), false);
});

test('nearMiss validation: only gap/dictation, needs feedback.en, never contradicts accept', () => {
  const bad = (patch) => { const s = clone(SCENE); Object.assign(s.remember.exercises.find((e) => e.id === 'r4'), patch); return validateScene(s); };
  assert.ok(bad({ nearMiss: [{ answers: ["no, that's all, thank you"], feedback: { en: 'x' } }] }).some((e) => /contradiction/.test(e)));
  assert.ok(bad({ nearMiss: [{ answers: ['no thats all'], feedback: { es: 'x' } }] }).some((e) => /feedback\.en/.test(e)));
  assert.ok(bad({ nearMiss: [] }).some((e) => /non-empty/.test(e)));
  const s = clone(SCENE);
  s.remember.exercises.find((e) => e.id === 'r2').nearMiss = [{ answers: ['x'], feedback: { en: 'x' } }];
  assert.ok(validateScene(s).some((e) => /only for gap\/dictation/.test(e)));
});

test('Restaurant A1 final review: "check" is the main form (en-US), "bill" is the UK variant, not penalised in the open challenge; the dictation card only accepts what is heard', () => {
  assert.equal(SCENE.cues.find((c) => c.id === 'c11').text, 'Excuse me. Can I have the check, please?');
  const x = SCENE.expressions.find((e) => e.id === 'the-bill');          /* id kept: existing review cards stay valid */
  assert.equal(x.text, 'Can I have the check');
  assert.match(x.note.en, /British English.*bill/);
  assert.ok(!x.accept.some((a) => /bill/.test(a)), 'a dictation of "check" must not accept "bill"');
  const r2 = SCENE.remember.exercises.find((e) => e.id === 'r2');
  assert.equal(r2.options[r2.answer], 'Can I have the check, please?');
  assert.ok(!r2.options.some((o) => /bill/.test(o)));
  assert.match(SCENE.speak.rubric.find((r) => r.id === 'task').label.en, /check \(or the bill\)/);
  assert.match(SCENE.speak.challenge.model, /check/);
  assert.match(SCENE.goal.en, /check/);
});

test('"Here you are" is a complementary expression: explained, in its cue, but not a review card', () => {
  const x = SCENE.expressions.find((e) => e.id === 'here-you-are');
  assert.ok(x && x.cue === 'c10' && x.meaning.en && x.meaning.es && x.note);
  assert.ok(!SCENE.remember.items.includes('here-you-are'));
  assert.equal(SCENE.remember.items.length, 8);
  assert.deepEqual(validateScene(SCENE), []);
});

test('licences: CC needs attribution, ND is refused; attributions are collected from videos and recorded voices only', async () => {
  const { collectAttributions } = await import('../../app/core/content.js');
  const lic = (type, extra = {}) => ({ type, holder: 'H', url: 'https://example.org/l', verifiedAt: '2026-11-24', ...extra });
  const att = { title: 'T', author: 'A', source: 'https://example.org/v', licenseUrl: 'https://creativecommons.org/licenses/by/4.0/' };
  const withMedia = (license) => { const s = clone(SCENE); s.media = { provider: 'self', src: 'cinema/media/x.webm', allowsSegments: true, license }; return validateScene(s); };
  assert.ok(withMedia(lic('CC-BY-4.0')).some((e) => /needs attribution/.test(e)));
  assert.ok(!withMedia(lic('CC-BY-4.0', { attribution: att })).some((e) => /attribution|adaptations/.test(e)));
  assert.ok(withMedia(lic('CC-BY-ND-4.0', { attribution: att })).some((e) => /does not allow adaptations/.test(e)));
  assert.ok(!withMedia(lic('own-production')).some((e) => /attribution/.test(e)));
  assert.deepEqual(collectAttributions([SCENE]), [], 'script mode + synthetic voices: nothing to credit');
  const s = clone(SCENE);
  s.media = { provider: 'self', src: 'cinema/media/x.webm', allowsSegments: true, license: lic('CC-BY-4.0', { attribution: att }) };
  s.characters[0].recorded = { license: lic('own-production') };
  const rows = collectAttributions([s]);
  assert.deepEqual(rows.map((r) => [r.kind, r.character || null, r.type]), [['video', null, 'CC-BY-4.0'], ['voice', 'Waiter', 'own-production']]);
  assert.equal(rows[0].attribution.author, 'A');
});

/* ---- airport-a1, hotel-a2, pharmacy-a2 ---------------------------------- */
const NEW = ['airport-a1', 'hotel-a2', 'pharmacy-a2'].map((id) => read(`cinema/scenes/${id}.json`));

test('new scenes: valid, drafts in script mode, declare their accent, 2+ characters with distinct roles, five phases', () => {
  for (const s of NEW) {
    assert.deepEqual(validateScene(s), [], s.id);
    assert.equal(s.review.status, 'draft', s.id);
    assert.equal(s.media.provider, 'script', s.id);
    assert.ok(s.accent, `${s.id} declares its main accent`);
    assert.equal(INDEX.scenes.find((x) => x.id === s.id).status, 'available');
    assert.ok(s.characters.length >= 2 && new Set(s.cues.map((c) => c.speaker)).size >= 2, s.id);
    assert.ok(s.characters.every((c) => c.voice.age === 'adult'), `${s.id}: adults only (recordable later)`);
    assert.ok(s.understand.exercises.length >= 6 && s.repeat.cues.length >= 4 && s.speak.rubric.length >= 4 && s.remember.exercises.length >= 4, s.id);
  }
  const accents = (id) => NEW.find((s) => s.id === id).characters.map((c) => c.voice.accent);
  assert.deepEqual([...new Set(accents('airport-a1'))], ['en-US'], 'A1: American English only');
  assert.ok(accents('hotel-a2').includes('en-GB') && accents('hotel-a2').includes('en-US'), 'A2: a British receptionist and an American guest');
  assert.ok(accents('pharmacy-a2').includes('en-GB') && accents('pharmacy-a2').includes('en-US'), 'A2: American English with a British character');
});

test('exercises assess what is heard: every gap answer appears in the text of its line; detail questions point to their line', async () => {
  const { answersMatch, tokenize } = await import('../../app/core/scoring.js');
  for (const s of NEW) {
    for (const ex of s.understand.exercises) {
      if (ex.kind !== 'gist') { assert.ok(ex.cue, `${s.id}/${ex.id} points to the line where the answer is heard`); }
      if (ex.type === 'gap') {
        const heard = tokenize(s.cues.find((c) => c.id === ex.cue).text).join(' ');
        assert.ok(ex.accept.some((a) => ` ${heard} `.includes(` ${tokenize(a).join(' ')} `)), `${s.id}/${ex.id}: answer heard in ${ex.cue}`);
      }
    }
    for (const ex of s.remember.exercises.filter((e) => e.type === 'dictation')) {
      assert.ok(answersMatch(ex.audio, ex.accept), `${s.id}/${ex.id}: the dictated text is accepted`);
    }
  }
});

test('hotel-a2: the UK first floor = US second floor equivalence is said in the dialogue BEFORE it is assessed', () => {
  const s = NEW.find((x) => x.id === 'hotel-a2');
  const u3 = s.understand.exercises.find((e) => e.id === 'u3');
  const line = s.cues.find((c) => c.id === u3.cue);
  assert.match(line.text, /In America, you'd call it the second floor/);
  const first = s.cues.findIndex((c) => /first floor is one floor up/.test(c.text));
  assert.ok(first >= 0 && first < s.cues.indexOf(line), 'the explanation comes first');
  assert.deepEqual(u3.accept.slice(0, 1), ['second']);
});

test('pharmacy-a2: no doses, quantities or frequencies of medicines; general safety instructions; paracetamol / acetaminophen', () => {
  const s = NEW.find((x) => x.id === 'pharmacy-a2');
  const all = JSON.stringify(s).toLowerCase();
  for (const bad of [/every \w+ hours/, /\d+\s?mg\b/, /times a day/, /no more than/, /tablets? a day/, /\bdose\b/, /teaspoon/]) {
    assert.ok(!bad.test(all), `no dosing language: ${bad}`);
  }
  const text = s.cues.map((c) => c.text).join(' ');
  assert.match(text, /read the label/);
  assert.match(text, /follow the directions on the box/);
  assert.match(text, /any other medicine/);
  assert.match(text, /see a doctor/);
  assert.match(text, /paracetamol/);
  assert.match(text, /acetaminophen/);
  assert.match(s.goal.en, /not medical advice/);
});

test('new scenes: complementary expressions are explained but never become review cards', () => {
  for (const s of NEW) {
    const extra = s.expressions.filter((x) => !s.remember.items.includes(x.id));
    assert.ok(extra.length >= 1, s.id);
    assert.equal(s.remember.items.length, 8, s.id);
  }
});


/* ---- author decisions of 2026-11-24 on the three new scenes -------------- */
test('airport-a1: Spanish uses «facturar» / «embarque»; «documentar», «pase de abordar» and «abordaje» only as regional notes', () => {
  const s = NEW.find((x) => x.id === 'airport-a1');
  assert.match(s.cues.find((c) => c.id === 'c5').es, /facturar/);
  const main = JSON.stringify([s.goal, s.cues, s.expressions.map((x) => x.meaning)]);
  assert.ok(!/documentar|pase de abordar|abordaje/.test(main), 'the regional variants are not the main translation');
  const notes = s.expressions.map((x) => (x.note ? x.note.es : '')).join(' ');
  for (const v of ['documentar', 'pase de abordar', 'abordaje']) { assert.ok(notes.includes(v), `variant explained: ${v}`); }
  assert.ok(s.cues.some((c) => c.speaker === 'Announcer' && /gate B12/.test(c.text)));
});

test('hotel-a2: «I can\'t sleep when it\'s noisy» replaces «I\'m a light sleeper» (kept for B1); «Lovely» is complementary', () => {
  const s = NEW.find((x) => x.id === 'hotel-a2');
  assert.ok(!JSON.stringify(s).includes('light sleeper'));
  const x = s.expressions.find((e) => e.id === 'cant-sleep-noisy');
  assert.ok(s.remember.items.includes(x.id) && s.cues.find((c) => c.id === x.cue).text.includes(x.text));
  const lovely = s.expressions.find((e) => e.id === 'lovely');
  assert.ok(lovely && !s.remember.items.includes('lovely') && s.cues.find((c) => c.id === lovely.cue).text.includes('Lovely'));
});

test('pharmacy-a2: c10 split into two consecutive lines; lozenges complementary and never an answer', () => {
  const s = NEW.find((x) => x.id === 'pharmacy-a2');
  const [c10, c11] = ['c10', 'c11'].map((id) => s.cues.find((c) => c.id === id));
  assert.match(c10.text, /read the label/);
  assert.match(c11.text, /follow the directions on the box/);
  assert.ok(c10.end < c11.start && s.cues.indexOf(c11) === s.cues.indexOf(c10) + 1);
  assert.ok(!s.remember.items.includes('lozenges'));
  for (const e of [...s.understand.exercises, ...s.remember.exercises]) {
    const ans = e.type === 'mcq' ? e.options[e.answer] : (e.accept || []).join(' ');
    assert.ok(!/lozenge/i.test(ans), `${e.id} does not assess lozenges`);
  }
  assert.match(s.cues.map((c) => c.text).join(' '), /nine fifty/);
});

/* ---- YouTube scenes (official IFrame player) ----------------------------- */
const ytScene = (over = {}) => {
  const s = JSON.parse(JSON.stringify(SCENE));
  s.id = 'yt-fixture';
  s.media = {
    provider: 'youtube-nocookie', videoId: 'FIXTUREvid1', url: 'https://www.youtube.com/watch?v=FIXTUREvid1',
    channel: { name: 'Fixture Channel', url: 'https://www.youtube.com/@fixture' }, embeddable: { checkedAt: '2026-11-24' },
    allowsSegments: true, ownCaptions: false,
    transcript: { source: 'author-verified', verifiedBy: 'tests', verifiedAt: '2026-11-24' },
    license: { type: 'youtube-standard', holder: 'Fixture Channel', url: 'https://www.youtube.com/watch?v=FIXTUREvid1', verifiedAt: '2026-11-24' },
    ...over
  };
  return s;
};

test('YouTube scenes: playable; url, channel, embedding check and author-verified transcript are required', async () => {
  const { PLAYABLE_PROVIDERS } = await import('../../app/core/content.js');
  assert.ok(PLAYABLE_PROVIDERS.includes('youtube-nocookie'));
  assert.deepEqual(validateScene(ytScene()), []);
  const has = (s, re) => validateScene(s).some((e) => re.test(e));
  assert.ok(has(ytScene({ url: 'https://www.youtube.com/watch?v=OTHERvid22' }), /media\.url/));
  assert.ok(has(ytScene({ channel: { name: 'X', url: 'http://x' } }), /media\.channel/));
  assert.ok(has(ytScene({ embeddable: undefined }), /embeddable/));
  assert.ok(has(ytScene({ transcript: undefined }), /author-verified/));
  assert.ok(has(ytScene({ transcript: { source: 'auto-captions', verifiedBy: 'x', verifiedAt: '2026-11-24' } }), /author-verified/));
  assert.ok(has(ytScene({ ownCaptions: undefined }), /ownCaptions must be/));
  assert.deepEqual(validateScene(ytScene({ clip: { start: 0, end: 120 } })), []);
  assert.ok(has(ytScene({ clip: { start: 10, end: 20 } }), /media\.clip/), 'every cue inside the clip');
});

test('YouTube scenes: no own captions under the standard licence; every non-gist question points to the line that supports it', () => {
  assert.ok(validateScene(ytScene({ ownCaptions: true })).some((e) => /ownCaptions needs an open licence/.test(e)));
  const cc = ytScene({ ownCaptions: true });
  cc.media.license = { ...cc.media.license, type: 'CC-BY-4.0', attribution: { title: 'T', author: 'A', source: 'https://www.youtube.com/watch?v=FIXTUREvid1', licenseUrl: 'https://creativecommons.org/licenses/by/4.0/' } };
  assert.deepEqual(validateScene(cc), []);
  const s = ytScene();
  delete s.understand.exercises.find((e) => e.kind !== 'gist').cue;
  assert.ok(validateScene(s).some((e) => /must point to the line/.test(e)));
});

test('YouTube scenes: the licences page lists them; the index accepts a provider', async () => {
  const { collectAttributions } = await import('../../app/core/content.js');
  const rows = collectAttributions([ytScene()]);
  assert.deepEqual(rows.map((r) => [r.kind, r.type, r.holder]), [['video', 'youtube-standard', 'Fixture Channel']]);
  const idx = { scenes: [{ id: 'yt-fixture', title: 'T', level: 'B1', topic: 'travel', status: 'planned', provider: 'youtube-nocookie' }] };
  assert.deepEqual(validateCinemaIndex(idx), []);
  assert.ok(validateCinemaIndex({ scenes: [{ ...idx.scenes[0], provider: 'dailymotion' }] }).some((e) => /provider/.test(e)));
});

/* ---- YouTube B1 pilot draft (english/_tools/pilots/, local, unpublished) -- */
test('YouTube B1 pilot draft: 5–8 questions on at most 8 quoted lines; answers come from the quotes; no times invented; valid once the author adds times', () => {
  const P = JSON.parse(readFileSync(join(dataDir, '..', '_tools', 'pilots', 'work-new-colleague-b1.json'), 'utf8'));
  assert.equal(P.review.status, 'draft');
  assert.ok(P.cues.length <= 8, 'only short quotes, never the whole transcript');
  assert.ok(P.cues.every((c) => c.start === null && c.end === null && c.verified === false), 'times are left to the author');
  const qs = P.understand.exercises;
  assert.ok(qs.length >= 5 && qs.length <= 8);
  const kinds = new Set(qs.map((q) => q.kind));
  for (const k of ['gist', 'detail', 'intention', 'context']) { assert.ok(kinds.has(k), k); }
  for (const q of qs) {
    if (q.kind !== 'gist') { assert.ok(P.cues.some((c) => c.id === q.cue), `${q.id} points to a quoted line`); }
    if (q.type === 'gap') { assert.ok(q.accept.some((a) => P.cues.find((c) => c.id === q.cue).text.toLowerCase().includes(a.toLowerCase())), `${q.id}: answer in its quote`); }
  }
  for (const x of P.expressions) { assert.ok(P.cues.find((c) => c.id === x.cue).text.includes(x.text.replace(/^be /, '').replace('get on', 'get on')), `${x.id} in its quote`); }
  /* the same file becomes a valid scene once the author's times are added (test-only times) */
  const s = JSON.parse(JSON.stringify(P));
  s.cues.forEach((c, i) => { c.start = 30 + i * 10; c.end = 36 + i * 10; delete c.hint; delete c.line; delete c.verified; });
  s.media.clip = { start: 30, end: 36 + (s.cues.length - 1) * 10 };
  s.media.transcript = { source: 'author-verified', verifiedBy: 'test', verifiedAt: '2026-11-24' };
  assert.deepEqual(validateScene(s), []);
});

test('YouTube B1 pilot scene: valid draft; the author-verified times are kept exactly; only verified lines; not in the public index', () => {
  const pilots = join(dataDir, '..', '_tools', 'pilots');
  const S = JSON.parse(readFileSync(join(pilots, 'work-new-colleague-b1.scene.json'), 'utf8'));
  const V = JSON.parse(readFileSync(join(pilots, 'work-new-colleague-b1.verified.json'), 'utf8'));
  assert.deepEqual(validateScene(S), []);
  assert.equal(S.review.status, 'draft');
  assert.equal(S.media.transcript.source, 'author-verified');
  assert.deepEqual(S.media.clip, V.segment);
  assert.ok(V.cues.every((c) => c.verified) && V.pending.length === 0);
  assert.deepEqual(S.cues.map((c) => [c.id, c.start, c.end]), V.cues.map((c) => [c.id, c.start, c.end]));
  assert.ok(S.cues.length <= 8, 'short quotes only, never the whole dialogue');
  for (const q of S.understand.exercises) {
    if (q.kind !== 'gist') { assert.ok(S.cues.some((c) => c.id === q.cue), q.id); }
    if (q.type === 'gap') { assert.ok(q.accept.some((a) => S.cues.find((c) => c.id === q.cue).text.includes(a)), `${q.id}: answer in its verified line`); }
  }
  const gist = S.understand.exercises.find((q) => q.kind === 'gist');
  assert.ok(!/\bnew\b/i.test(gist.options[gist.answer]), 'the gist answer relies only on verified lines');
  assert.ok(!INDEX.scenes.some((x) => x.id === S.id), 'not in the public index');
});
