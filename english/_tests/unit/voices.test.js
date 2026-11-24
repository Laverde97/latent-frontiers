/* Cinema English voices: type inferred from voice names (never guessed),
   deterministic casting, one consistent voice per character, honest
   fallbacks when the browser has few voices, child = pitch approximation,
   accents. Pure: plain voice records, no browser. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inferVoiceProfile, castVoices, LEVEL_RATE, ACCENTS } from '../../app/audio/voices.js';

const V = (name, lang = 'en-US') => ({ name, lang, voiceURI: `uri:${name}` });
const GUY = V('Microsoft Guy Online (Natural) - English (United States)');
const JENNY = V('Microsoft Jenny Online (Natural) - English (United States)');
const GB_M = V('Google UK English Male', 'en-GB');
const GB_F = V('Google UK English Female', 'en-GB');
const UNKNOWN = V('Test Voice');
const SAMANTHA = V('Samantha');
const WAITER = { name: 'Waiter', voice: { gender: 'male', age: 'adult', accent: 'en-US' } };
const LAURA = { name: 'Laura', voice: { gender: 'female', age: 'adult', accent: 'en-US' } };

test('voice type is inferred from the name only, and unknown names give null (no guessing)', () => {
  assert.deepEqual(inferVoiceProfile(GUY).gender, 'male');
  assert.deepEqual(inferVoiceProfile(JENNY).gender, 'female');
  assert.equal(inferVoiceProfile(GB_M).gender, 'male');
  assert.equal(inferVoiceProfile(GB_F).gender, 'female', '"Female" must not be read as "male"');
  assert.equal(inferVoiceProfile(SAMANTHA).gender, 'female');
  assert.deepEqual(inferVoiceProfile(UNKNOWN), { gender: null, basis: null, childName: false });
  assert.equal(inferVoiceProfile({ name: '' }).gender, null);
});

test('Restaurant A1 cast: waiter → a male-named voice, Laura → a female-named voice, distinct, marked as inferred', () => {
  const r = castVoices([WAITER, LAURA], [JENNY, UNKNOWN, GUY]);
  assert.equal(r.quality, 'distinct');
  assert.equal(r.cast.get('Waiter').voiceURI, GUY.voiceURI);
  assert.equal(r.cast.get('Laura').voiceURI, JENNY.voiceURI);
  assert.equal(r.cast.get('Waiter').genderMatch, 'name');
  assert.equal(r.cast.get('Laura').approx, null);
  assert.match(r.cast.get('Waiter').label, /Guy.*en-US/);
});

test('deterministic and consistent: the same voices in any order give the same cast', () => {
  const a = castVoices([WAITER, LAURA], [GUY, JENNY, UNKNOWN, GB_M, GB_F]);
  const b = castVoices([WAITER, LAURA], [GB_F, UNKNOWN, JENNY, GB_M, GUY]);
  assert.deepEqual([...a.cast], [...b.cast]);
});

test('no gender match available: distinct voices anyway, flagged unknown (no claim)', () => {
  const r = castVoices([WAITER, LAURA], [UNKNOWN, V('Other Voice')]);
  assert.equal(r.quality, 'distinct');
  assert.notEqual(r.cast.get('Waiter').voiceURI, r.cast.get('Laura').voiceURI);
  assert.equal(r.cast.get('Waiter').genderMatch, 'unknown');
  assert.equal(r.cast.get('Laura').genderMatch, 'unknown');
});

test('one voice only: characters share it with different pitches (pitch-only); single-voice choice gives "single"; no voices gives "none"', () => {
  const one = castVoices([WAITER, LAURA], [UNKNOWN]);
  assert.equal(one.quality, 'pitch-only');
  assert.equal(one.cast.get('Waiter').voiceURI, one.cast.get('Laura').voiceURI);
  assert.notEqual(one.cast.get('Waiter').pitch, one.cast.get('Laura').pitch);
  assert.equal(one.cast.get('Laura').approx, 'shared-pitch');
  const single = castVoices([WAITER, LAURA], [GUY, JENNY], { singleVoice: true });
  assert.equal(single.quality, 'single');
  assert.equal(single.cast.get('Waiter').voiceURI, single.cast.get('Laura').voiceURI);
  assert.equal(single.cast.get('Laura').pitch, 1);
  const none = castVoices([WAITER, LAURA], []);
  assert.equal(none.quality, 'none');
  assert.equal(none.cast.get('Waiter').voiceURI, null);
});

test('child characters: an adult voice with a higher pitch, labelled as an approximation', () => {
  const kid = { name: 'Leo', voice: { gender: 'male', age: 'child', accent: 'en-US' } };
  const r = castVoices([WAITER, kid], [GUY, V('Microsoft Mark - English (United States)'), JENNY]);
  const e = r.cast.get('Leo');
  assert.equal(e.approx, 'child-pitch');
  assert.ok(e.pitch >= 1.3);
  assert.notEqual(e.voiceURI, r.cast.get('Waiter').voiceURI);
});

test('accents: an en-GB character gets an en-GB voice when there is one; the declared tag is shown as is', () => {
  const brit = { name: 'Clerk', voice: { gender: 'female', age: 'adult', accent: 'en-GB' } };
  const r = castVoices([WAITER, brit], [GUY, JENNY, GB_F]);
  assert.equal(r.cast.get('Clerk').voiceURI, GB_F.voiceURI);
  assert.equal(r.cast.get('Clerk').lang, 'en-GB');
  assert.ok(ACCENTS.includes('en-IN') && ACCENTS.includes('en-AU'));
});

test('the voice chosen in Settings does not flatten the cast: it goes only to a character without a gender wish', () => {
  const narrator = { name: 'Narrator', voice: { gender: 'any', age: 'adult', accent: 'en-US' } };
  const r = castVoices([WAITER, LAURA, narrator], [GUY, JENNY, SAMANTHA, UNKNOWN], { preferredURI: SAMANTHA.voiceURI });
  assert.equal(r.cast.get('Waiter').voiceURI, GUY.voiceURI);
  assert.equal(r.cast.get('Laura').voiceURI, JENNY.voiceURI);
  assert.equal(r.cast.get('Narrator').voiceURI, SAMANTHA.voiceURI);
  assert.equal(r.quality, 'distinct');
});

test('suggested starting speed by level', () => {
  assert.deepEqual(LEVEL_RATE, { A1: 0.8, A2: 0.9, B1: 1, B2: 1, C1: 1 });
});

test('accents: a British receptionist gets an en-GB voice; practising with another accent changes every character but keeps distinct voices', () => {
  const emma = { name: 'Emma', voice: { gender: 'female', age: 'adult', accent: 'en-GB' } };
  const mark = { name: 'Mark', voice: { gender: 'male', age: 'adult', accent: 'en-US' } };
  const all = [GUY, JENNY, GB_M, GB_F];
  const r = castVoices([emma, mark], all);
  assert.equal(r.cast.get('Emma').voiceURI, GB_F.voiceURI);
  assert.equal(r.cast.get('Mark').voiceURI, GUY.voiceURI);
  assert.equal(r.cast.get('Emma').accentMatch, true);
  const gb = castVoices([emma, mark], all, { practiceAccent: 'en-GB' });
  assert.equal(gb.cast.get('Mark').voiceURI, GB_M.voiceURI, 'Mark practised with a British voice');
  assert.equal(gb.cast.get('Mark').accent, 'en-GB');
  assert.equal(gb.quality, 'distinct');
  const us = castVoices([emma, mark], all, { practiceAccent: 'en-US' });
  assert.equal(us.cast.get('Emma').voiceURI, JENNY.voiceURI);
  /* no voice for the accent: an honest mismatch flag, never a claim */
  const au = castVoices([emma, mark], all, { practiceAccent: 'en-AU' });
  assert.equal(au.cast.get('Emma').accentMatch, false);
  assert.equal(au.quality, 'distinct');
});

test('scene accent: characters without an accent use it, and its voices come before any other English voice (en-GB from B1)', () => {
  const a = { name: 'A', voice: { gender: 'any', age: 'adult' } };
  const b = { name: 'B', voice: { gender: 'any', age: 'adult' } };
  const r = castVoices([a, b], [GUY, JENNY, GB_M, GB_F], { sceneAccent: 'en-GB' });
  assert.deepEqual([r.cast.get('A').lang, r.cast.get('B').lang], ['en-GB', 'en-GB']);
});

