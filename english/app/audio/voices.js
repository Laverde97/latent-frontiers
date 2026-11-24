/* =========================================================================
   voices.js — casting browser voices to the characters of a scene.

   Pure (no DOM): it receives plain voice records { name, lang, voiceURI }
   so Node tests cover it.

   LIMITS, stated in the interface and the docs:
   - SpeechSynthesisVoice does not report gender or age. The voice type is
     INFERRED from the name the browser publishes ("Microsoft Guy", "Google
     UK English Female", "Samantha"…). It can be wrong, so it is never
     presented as guaranteed; an unknown name gives gender null, never a
     guess.
   - Browser voices are adult voices. A child character gets an adult voice
     with a higher pitch, labelled as an approximation.
   ========================================================================= */

/* first names used by common system/browser voices (lower case) */
const MALE = new Set(['david', 'mark', 'guy', 'ryan', 'george', 'james', 'richard', 'sean', 'william', 'christopher', 'eric', 'roger', 'steffan', 'andrew', 'brian', 'davis', 'tony', 'jason', 'thomas', 'liam', 'prabhat', 'ravi', 'connor', 'mitchell',
  'alex', 'daniel', 'fred', 'tom', 'oliver', 'arthur', 'aaron', 'gordon', 'lee', 'rishi', 'ralph', 'albert', 'junior', 'reed', 'rocko', 'eddy', 'grandpa', 'evan', 'nathan', 'matthew', 'joey', 'justin', 'kevin', 'russell']);
const FEMALE = new Set(['zira', 'jenny', 'aria', 'sonia', 'libby', 'hazel', 'susan', 'catherine', 'heera', 'neerja', 'clara', 'emily', 'michelle', 'ana', 'sara', 'jane', 'nancy', 'amber', 'ashley', 'cora', 'elizabeth', 'monica', 'natasha', 'linda', 'heather', 'emma', 'ava', 'maisie', 'molly', 'leah', 'yan',
  'samantha', 'karen', 'moira', 'tessa', 'fiona', 'victoria', 'allison', 'susan', 'kate', 'serena', 'veena', 'nicky', 'zoe', 'joanna', 'kimberly', 'kendra', 'salli', 'ivy', 'grandma', 'flo', 'sandy', 'shelley', 'isha', 'olivia', 'aditi', 'raveena', 'ruth', 'danielle']);
const CHILD_LIKE = new Set(['ivy', 'justin', 'junior', 'maisie', 'ana']);   /* names some vendors publish as child voices */

export const ACCENTS = ['en-US', 'en-GB', 'en-AU', 'en-CA', 'en-IE', 'en-IN', 'en-NZ', 'en-ZA'];
export const CAST_QUALITY = ['distinct', 'pitch-only', 'single', 'none'];
const SHARED_PITCH = [1, 0.85, 1.15, 0.75, 1.25];
const CHILD_PITCH = 1.35;

const normLang = (l) => String(l || '').replace('_', '-').toLowerCase();

/* { gender: 'male'|'female'|null, basis: 'name'|null, childName: bool } */
export function inferVoiceProfile(voice) {
  const name = String((voice && voice.name) || '').toLowerCase();
  if (/\bfemale\b|\bwoman\b/.test(name)) { return { gender: 'female', basis: 'name', childName: false }; }
  if (/\bmale\b|\bman\b/.test(name)) { return { gender: 'male', basis: 'name', childName: false }; }
  const words = name.replace(/[^a-z ]/g, ' ').split(/\s+/).filter(Boolean);
  for (const w of words) {
    const childName = CHILD_LIKE.has(w);
    if (FEMALE.has(w)) { return { gender: 'female', basis: 'name', childName }; }
    if (MALE.has(w)) { return { gender: 'male', basis: 'name', childName }; }
  }
  return { gender: null, basis: null, childName: false };
}

/* Deterministic: candidates are sorted by name before choosing, so the same
   set of voices always gives the same cast, whatever order the browser
   lists them in. characters: [{ name, voice:{ gender, age, accent, pitch? } }]
   voices: [{ name, lang, voiceURI }] (English voices only).
   sceneAccent: the scene's main accent, used for characters that declare
   none and preferred before "any English voice" (en-GB from B1).
   practiceAccent: session-only choice of the learner ("practise with
   another accent"): replaces every character's accent, keeps their gender
   wishes so voices stay distinct. It never touches progress or scores.
   Returns { cast: Map(name -> entry), quality, voiceCount }. */
export function castVoices(characters, voices, { singleVoice = false, preferredURI = null, sceneAccent = null, practiceAccent = null } = {}) {
  const list = [...(voices || [])].filter((v) => v && v.voiceURI)
    .sort((a, b) => String(a.name).localeCompare(String(b.name)) || String(a.voiceURI).localeCompare(String(b.voiceURI)));
  const cast = new Map();
  if (!list.length) {
    for (const c of characters) { cast.set(c.name, { voiceURI: null, lang: (c.voice && c.voice.accent) || 'en-US', pitch: 1, label: null, genderMatch: 'unknown', approx: null }); }
    return { cast, quality: 'none', voiceCount: 0 };
  }
  const profiles = new Map(list.map((v) => [v.voiceURI, inferVoiceProfile(v)]));
  const preferred = preferredURI ? list.find((v) => v.voiceURI === preferredURI) : null;
  const used = new Map();   /* voiceURI -> times used */
  const accentOk = (v, accent) => !accent || normLang(v.lang) === normLang(accent);
  const english = (v) => /^en(-|$)/.test(normLang(v.lang));

  const accentOf = (c) => practiceAccent || (c.voice && c.voice.accent) || sceneAccent || null;
  const pick = (c) => {
    const want = c.voice || {};
    const accent = accentOf(c);
    const g = want.gender === 'male' || want.gender === 'female' ? want.gender : null;
    const free = list.filter((v) => !used.has(v.voiceURI));
    const genderOk = (v) => !g || profiles.get(v.voiceURI).gender === g;
    const tiers = [
      (v) => accentOk(v, accent) && genderOk(v),
      (v) => english(v) && genderOk(v),
      (v) => accentOk(v, accent),
      (v) => accentOk(v, sceneAccent),
      () => true
    ];
    /* the voice chosen in Settings goes to the first character with no
       gender wish (e.g. a narrator), never to everyone */
    if (preferred && !g && !used.has(preferred.voiceURI)) { return preferred; }
    for (const ok of tiers) {
      const v = free.find(ok);
      if (v) { return v; }
    }
    /* every voice is taken: reuse the least used one matching the wish */
    const reuse = [...list].sort((a, b) => (used.get(a.voiceURI) || 0) - (used.get(b.voiceURI) || 0));
    return reuse.find((v) => genderOk(v) && accentOk(v, accent)) || reuse.find(genderOk) || reuse[0];
  };

  for (const c of characters) {
    const want = c.voice || {};
    const v = singleVoice ? (preferred || list.find((x) => accentOk(x, practiceAccent || sceneAccent || 'en-US')) || list[0]) : pick(c);
    const n = used.get(v.voiceURI) || 0;
    used.set(v.voiceURI, n + 1);
    const prof = profiles.get(v.voiceURI);
    const child = want.age === 'child';
    let pitch = typeof want.pitch === 'number' ? want.pitch : (singleVoice ? 1 : SHARED_PITCH[n % SHARED_PITCH.length]);
    if (child) { pitch = Math.max(pitch, CHILD_PITCH); }
    const g = want.gender === 'male' || want.gender === 'female' ? want.gender : null;
    cast.set(c.name, {
      voiceURI: v.voiceURI,
      voiceName: v.name,
      lang: v.lang,
      pitch,
      label: `${v.name} · ${v.lang}`,
      /* 'name' = the voice name suggests the wished type; never a guarantee */
      genderMatch: g && prof.gender === g ? 'name' : 'unknown',
      /* the accent asked for and whether the voice's language tag matches it
         (a tag, never a guarantee of pronunciation) */
      accent: accentOf(c),
      accentMatch: !accentOf(c) || normLang(v.lang) === normLang(accentOf(c)),
      approx: child ? 'child-pitch' : (n > 0 && !singleVoice ? 'shared-pitch' : null),
      shared: n > 0 || singleVoice
    });
  }
  const uris = new Set([...cast.values()].map((e) => e.voiceURI));
  let quality = 'distinct';
  if (characters.length > 1 && uris.size < characters.length) {
    const keys = new Set([...cast.values()].map((e) => `${e.voiceURI}|${e.pitch}`));
    quality = singleVoice || keys.size < characters.length ? 'single' : 'pitch-only';
  }
  return { cast, quality, voiceCount: list.length };
}

/* Suggested starting speed by level (the learner can change it). */
export const LEVEL_RATE = { A1: 0.8, A2: 0.9, B1: 1, B2: 1, C1: 1 };
