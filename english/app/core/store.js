/* =========================================================================
   store.js — learning state, persistence, versioning and migrations.

   The whole learning record lives in one JSON document stored under
   STORAGE_KEY in localStorage (it stays small: no audio). Recordings are
   kept separately in IndexedDB (see audio/recording-db.js).

   Pure functions (createInitialState, migrate, validateState, record*)
   take and return plain objects so they can be unit-tested in Node. The
   Store class wraps them with a storage adapter and change listeners.

   Version 3 (activity repetition): every activity keeps
     attempts  total number of attempts (sum of `counts`, kept for display,
               export and older readers)
     counts    { [writerId]: n } grow-only counter per page load (see
               writer.js); `legacy` holds the attempts made before v3
     history   the last HISTORY_MAX attempts, each with a unique id
     best      best ratio ever; score/max/ratio/lastAt = most recent attempt
   ========================================================================= */

import { WRITER_ID, newId } from './writer.js';

export const STATE_VERSION = 3;
export const HISTORY_MAX = 50;
export const STORAGE_KEY = 'efl-progress';
export const SKILLS = ['speaking', 'listening', 'reading', 'writing'];
/* Where a result comes from. Never mix them when reporting. */
export const SOURCES = ['auto', 'asr', 'self', 'pending'];

export function todayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function createInitialState(now = new Date()) {
  return {
    version: STATE_VERSION,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
    settings: {
      esSupport: true,
      studyMode: 'standard',
      rate: 0.9,
      voiceURI: null,
      micConsent: false,
      saveRecordings: false
    },
    lessons: {},
    evidence: [],
    practice: {},
    srs: {},
    diagnostic: null,
    assessments: {},
    badges: {},
    events: []
  };
}

/* ---- migrations -------------------------------------------------------
   Each entry upgrades a state from version N to N+1. Version 1 (the
   format used during development) stored per-lesson results under
   `lessonProgress` and minutes under `minutesByDay`. */
const MIGRATIONS = {
  0: (s) => ({ ...s, version: 1, lessonProgress: s.lessonProgress || {} }),
  1: (s) => {
    const next = { ...s, version: 2 };
    next.lessons = s.lessons || s.lessonProgress || {};
    next.practice = s.practice || s.minutesByDay || {};
    delete next.lessonProgress;
    delete next.minutesByDay;
    return next;
  },
  /* v2 → v3: attempts made so far become the `legacy` counter (nothing is
     invented: no history entries are fabricated, best/last stay as they
     were). Weekly assessments keep their result as official first try. */
  2: (s) => {
    const next = { ...s, version: 3, lessons: {}, assessments: {} };
    for (const [lid, l] of Object.entries(s.lessons || {})) {
      const activities = {};
      for (const [aid, a] of Object.entries((l && l.activities) || {})) {
        activities[aid] = a && !a.counts ? upgradeActivity(a) : a;
      }
      next.lessons[lid] = { ...l, activities };
    }
    for (const [k, a] of Object.entries(s.assessments || {})) {
      next.assessments[k] = a && !a.counts ? upgradeAssessment(a) : a;
    }
    return next;
  }
};

function upgradeActivity(a) {
  const n = Number.isInteger(a.attempts) && a.attempts > 0 ? a.attempts : (a.done ? 1 : 0);
  return { ...a, attempts: n, counts: n ? { legacy: n } : {}, history: [] };
}

function upgradeAssessment(a) {
  const snap = assessmentSnapshot(a);
  return { ...a, first: snap, best: snap, counts: { legacy: 1 } };
}

/* deterministic JSON (sorted keys, undefined dropped) for comparisons */
export function canonicalJSON(v) {
  if (Array.isArray(v)) { return `[${v.map(canonicalJSON).join(',')}]`; }
  if (v && typeof v === 'object') {
    return `{${Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => `${JSON.stringify(k)}:${canonicalJSON(v[k])}`).join(',')}}`;
  }
  return JSON.stringify(v);
}

export function sumCounts(counts) {
  return Object.values(counts || {}).reduce((t, n) => t + (Number.isInteger(n) && n > 0 ? n : 0), 0);
}

export function migrate(input) {
  let s = { ...input };
  let v = Number.isInteger(s.version) ? s.version : 0;
  if (v > STATE_VERSION) {
    throw new Error(`Unsupported future version ${v}`);
  }
  while (v < STATE_VERSION) {
    const step = MIGRATIONS[v];
    if (!step) { throw new Error(`No migration from version ${v}`); }
    s = step(s);
    v = s.version;
  }
  /* fill any missing top-level keys with defaults */
  const base = createInitialState();
  for (const k of Object.keys(base)) {
    if (s[k] === undefined) { s[k] = base[k]; }
  }
  s.settings = { ...base.settings, ...(s.settings || {}) };
  return s;
}

const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);

/* Structural validation. Returns a list of problems (empty = valid). */
export function validateState(s) {
  const errors = [];
  if (!isObj(s)) { return ['state is not an object']; }
  if (s.version !== STATE_VERSION) { errors.push('wrong version'); }
  if (!isObj(s.settings)) { errors.push('settings must be an object'); }
  if (!isObj(s.lessons)) { errors.push('lessons must be an object'); }
  if (!Array.isArray(s.evidence)) { errors.push('evidence must be an array'); }
  if (!isObj(s.practice)) { errors.push('practice must be an object'); }
  if (!isObj(s.srs)) { errors.push('srs must be an object'); }
  if (Array.isArray(s.evidence)) {
    s.evidence.forEach((e, i) => {
      if (!SKILLS.includes(e.skill)) { errors.push(`evidence[${i}].skill invalid`); }
      if (!SOURCES.includes(e.source)) { errors.push(`evidence[${i}].source invalid`); }
      if (e.source !== 'pending' && (typeof e.score !== 'number' || e.score < 0 || e.score > 1)) {
        errors.push(`evidence[${i}].score must be within 0..1`);
      }
    });
  }
  if (isObj(s.practice)) {
    for (const [day, min] of Object.entries(s.practice)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || typeof min !== 'number' || min < 0) {
        errors.push(`practice.${day} invalid`);
      }
    }
  }
  if (isObj(s.lessons)) {
    for (const [id, l] of Object.entries(s.lessons)) {
      if (!isObj(l) || !isObj(l.activities || {})) { errors.push(`lessons.${id} invalid`); continue; }
      for (const [aid, a] of Object.entries(l.activities || {})) {
        if (!isObj(a)) { errors.push(`lessons.${id}.${aid} invalid`); continue; }
        if (a.counts !== undefined && (!isObj(a.counts) || Object.values(a.counts).some((n) => !Number.isInteger(n) || n < 0))) {
          errors.push(`lessons.${id}.${aid}.counts invalid`);
        }
        if (a.history !== undefined && (!Array.isArray(a.history) || a.history.some((x) => !isObj(x) || typeof x.id !== 'string' || typeof x.at !== 'string'))) {
          errors.push(`lessons.${id}.${aid}.history invalid`);
        }
      }
    }
  }
  return errors;
}

/* Parse + migrate + validate an exported document (string or object). */
export function importState(raw) {
  let obj = raw;
  if (typeof raw === 'string') {
    try { obj = JSON.parse(raw); } catch (e) { return { ok: false, errors: ['invalid JSON'] }; }
  }
  if (!isObj(obj)) { return { ok: false, errors: ['not an object'] }; }
  if (obj.app && obj.app !== 'english-fluency-lab') {
    return { ok: false, errors: ['file belongs to another application'] };
  }
  const payload = isObj(obj.state) ? obj.state : obj;
  let migrated;
  try { migrated = migrate(payload); } catch (e) { return { ok: false, errors: [e.message] }; }
  const errors = validateState(migrated);
  return errors.length ? { ok: false, errors } : { ok: true, state: migrated };
}

export function exportState(state, now = new Date()) {
  return JSON.stringify({
    app: 'english-fluency-lab',
    exportedAt: now.toISOString(),
    state
  }, null, 2);
}

/* ---- pure updaters ------------------------------------------------------ */

export function ensureLesson(state, lessonId, now = new Date()) {
  if (!state.lessons[lessonId]) {
    state.lessons[lessonId] = {
      status: 'in_progress',
      startedAt: now.toISOString(),
      completedAt: null,
      attempts: 1,
      activities: {}
    };
  }
  return state.lessons[lessonId];
}

/* result: { score, max, source, skill, detail? } — score/max are raw.
   Every call is ONE new attempt: it never deletes earlier results. */
export function recordActivity(state, lessonId, activityId, result, now = new Date(), writer = WRITER_ID) {
  const lesson = ensureLesson(state, lessonId, now);
  const prev = lesson.activities[activityId];
  const ratio = result.max > 0 ? result.score / result.max : null;
  const at = now.toISOString();
  const id = newId();
  const counts = { ...((prev && prev.counts) || {}) };
  if (prev && !prev.counts && prev.attempts) { counts.legacy = prev.attempts; }
  counts[writer] = (counts[writer] || 0) + 1;
  const history = [...((prev && prev.history) || []), { id, at, score: result.score, max: result.max, ratio, w: writer }].slice(-HISTORY_MAX);
  const entry = {
    done: true,
    score: result.score,
    max: result.max,
    ratio,
    source: result.source,
    skill: result.skill,
    attempts: sumCounts(counts),
    counts,
    history,
    best: prev && prev.best != null && ratio != null ? Math.max(prev.best, ratio) : (ratio != null ? ratio : (prev ? prev.best : null)),
    lastAt: at
  };
  if (result.detail) { entry.detail = result.detail; }
  lesson.activities[activityId] = entry;
  if (result.skill && SKILLS.includes(result.skill)) {
    state.evidence.push({
      skill: result.skill,
      source: result.source,
      score: result.source === 'pending' || ratio == null ? null : ratio,
      lessonId,
      activityId,
      at,
      aid: id
    });
    /* keep the log bounded */
    if (state.evidence.length > 2000) { state.evidence.splice(0, state.evidence.length - 2000); }
  }
  state.updatedAt = at;
  return entry;
}

/* ---- weekly assessments ---------------------------------------------------
   snap: { at, lessonId, bySkill, basedOn } built by the lesson runner.
   The FIRST attempt is the official result; latest and best are kept too.
   A new attempt is recorded only when the underlying activities changed
   (re-opening the summary must not create attempts). */
export function assessmentMean(a) {
  const rs = Object.values((a && a.bySkill) || {}).flat().map((r) => r.ratio).filter((x) => typeof x === 'number');
  return rs.length ? rs.reduce((t, x) => t + x, 0) / rs.length : null;
}

export function assessmentSnapshot(a) {
  /* an incomplete attempt has no mean: it can never become the best one */
  return { at: a.at, bySkill: a.bySkill, mean: a.incomplete ? null : assessmentMean(a), ...(a.incomplete ? { incomplete: true } : {}) };
}

export function recordAssessment(state, key, snap, writer = WRITER_ID) {
  const prev = state.assessments[key];
  if (prev && snap.basedOn && prev.basedOn === snap.basedOn) { return prev; }
  const cur = assessmentSnapshot(snap);
  const counts = { ...((prev && prev.counts) || (prev ? { legacy: 1 } : {})) };
  counts[writer] = (counts[writer] || 0) + 1;
  const prevBest = prev ? (prev.best || assessmentSnapshot(prev)) : null;
  const best = !prevBest || (cur.mean != null && (prevBest.mean == null || cur.mean > prevBest.mean)) ? cur : prevBest;
  state.assessments[key] = { ...snap, id: newId(), first: prev ? (prev.first || assessmentSnapshot(prev)) : cur, best, counts, attempts: sumCounts(counts) };
  return state.assessments[key];
}

export function completeLesson(state, lessonId, requiredActivityIds, reviewThreshold = 0.7, now = new Date()) {
  const lesson = ensureLesson(state, lessonId, now);
  const missing = requiredActivityIds.filter((id) => !(lesson.activities[id] && lesson.activities[id].done));
  if (missing.length) { return { ok: false, missing }; }
  const autos = requiredActivityIds
    .map((id) => lesson.activities[id])
    .filter((a) => a.source === 'auto' && a.ratio != null);
  const autoMean = autos.length ? autos.reduce((t, a) => t + a.ratio, 0) / autos.length : null;
  const weak = requiredActivityIds.filter((id) => {
    const a = lesson.activities[id];
    return a.source === 'auto' && a.ratio != null && a.ratio < reviewThreshold;
  });
  if (lesson.status !== 'completed') { lesson.completedAt = now.toISOString(); }
  lesson.status = 'completed';
  lesson.autoMean = autoMean;
  lesson.needsReview = weak.length > 0;
  lesson.weakActivities = weak;
  /* finished, but part of it could not be assessed (no audio) */
  lesson.notAssessed = requiredActivityIds.filter((id) => (lesson.activities[id].detail || {}).skipped > 0);
  state.updatedAt = now.toISOString();
  return { ok: true, autoMean, weak };
}

export function addPracticeMinutes(state, minutes, now = new Date()) {
  if (!(minutes > 0)) { return; }
  const k = todayKey(now);
  state.practice[k] = Math.round(((state.practice[k] || 0) + minutes) * 100) / 100;
}

export function awardBadge(state, id, now = new Date()) {
  if (state.badges[id]) { return false; }
  state.badges[id] = now.toISOString();
  return true;
}

/* ---- storage-backed store ---------------------------------------------- */

export function memoryStorage() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); }
  };
}

export function safeLocalStorage() {
  try {
    const ls = globalThis.localStorage;
    const probe = '__efl_probe__';
    ls.setItem(probe, '1');
    ls.removeItem(probe);
    return { storage: ls, persistent: true };
  } catch (e) {
    return { storage: memoryStorage(), persistent: false };
  }
}

/* Store: the in-memory state plus its persistence.
   Without `merge` it behaves as before (write = overwrite), which keeps
   unit tests and simple callers synchronous.
   With `merge` (the app passes mergeStates) several tabs of the same
   profile cooperate:
     - every write is read → merge → write, so one tab never overwrites the
       attempts of another;
     - with `locks` (navigator.locks) that sequence runs under an exclusive
       Web Lock per profile key, so two tabs cannot interleave it;
     - a 'storage' event from another tab is merged into memory, and if this
       tab holds something the stored copy lacks it writes it back (this
       also repairs a stale read: Chromium keeps a per-process localStorage
       cache that is updated asynchronously);
     - replace() is a deliberate overwrite (import, "use the account copy",
       reset): it changes the profile's epoch so other tabs ADOPT the new
       state instead of merging their old data back into it.
   update() changes memory immediately; with locks, persistence happens a
   few milliseconds later (coalesced). flushed() resolves when written;
   flushNow() writes synchronously (used on pagehide). */
export class Store {
  /* key: storage key of the active local profile (default profile keeps
     the original 'efl-progress' key, so existing progress is untouched). */
  constructor(storage, key = STORAGE_KEY, { merge = null, locks = null } = {}) {
    this.key = key;
    if (storage) {
      this.storage = storage;
      this.persistent = true;
    } else {
      const s = safeLocalStorage();
      this.storage = s.storage;
      this.persistent = s.persistent;
    }
    this.merge = merge;
    this.locks = locks;
    /* own prefix: never mistaken for a progress document by code (or
       people) that scan keys starting with the profile key */
    this.epochKey = `efl-epoch:${key}`;
    this.listeners = new Set();
    this.notice = null;
    this.queued = false;
    this.inflight = null;
    this.settingsDirty = false;
    this.state = this.load();
    this.lastRaw = this.readRaw();
    this.epoch = this.readEpoch();
  }

  readRaw() { try { return this.storage.getItem(this.key); } catch (e) { return null; } }
  readEpoch() { try { return this.storage.getItem(this.epochKey); } catch (e) { return null; } }

  load() {
    const raw = this.readRaw();
    if (!raw) { return createInitialState(); }
    const res = importState(raw);
    if (res.ok) {
      if (res.state.version !== (JSON.parse(raw).version)) { this.notice = 'migrated'; }
      return res.state;
    }
    /* Corrupt or unreadable: keep a copy for manual recovery, start fresh. */
    try { this.storage.setItem(`${this.key}-corrupt-${Date.now()}`, raw); } catch (e) { /* ignore */ }
    this.notice = 'corrupt';
    return createInitialState();
  }

  emit() { this.listeners.forEach((l) => l(this.state)); }

  writeRaw() {
    const raw = JSON.stringify(this.state);
    try {
      this.storage.setItem(this.key, raw);
      this.lastRaw = raw;
      this.settingsDirty = false;
      this.saveError = null;
    } catch (e) {
      this.saveError = e;
    }
  }

  /* fold the stored copy into memory. Returns { changed, stored }:
     changed = memory changed; stored = the parsed stored state (or null) */
  absorb() {
    const raw = this.readRaw();
    const epoch = this.readEpoch();
    if (epoch !== this.epoch) {
      /* another tab deliberately replaced the profile: adopt it */
      this.epoch = epoch;
      const res = raw ? importState(raw) : null;
      if (res && res.ok) { this.state = res.state; this.lastRaw = raw; return { changed: true, stored: res.state, adopted: true }; }
      return { changed: false, stored: null };
    }
    if (!raw || raw === this.lastRaw) { return { changed: false, stored: null }; }
    const res = importState(raw);
    if (!res.ok) { return { changed: false, stored: null }; }
    let merged;
    try { merged = this.merge(this.state, res.state); } catch (e) { return { changed: false, stored: res.state }; }
    /* settings are preferences: the newest change wins (ours only if we
       changed them since our last write) */
    if (!this.settingsDirty) { merged.settings = res.state.settings; }
    const changed = progressKey(merged) !== progressKey(this.state);
    this.state = merged;
    this.lastRaw = raw;
    return { changed, stored: res.state };
  }

  persistNow() {
    const { changed } = this.absorb();
    this.writeRaw();
    return changed;
  }

  schedule() {
    if (this.queued) { return; }
    this.queued = true;
    this.inflight = this.locks.request(`efl-store:${this.key}`, { mode: 'exclusive' }, () => {
      this.queued = false;
      if (this.persistNow()) { this.emit(); }
    }).catch((e) => { this.queued = false; this.saveError = e; });
  }

  save() {
    this.state.updatedAt = new Date().toISOString();
    if (!this.merge) { this.writeRaw(); return; }
    if (this.locks) { this.schedule(); return; }
    if (this.persistNow()) { queueMicrotask(() => this.emit()); }
  }

  /* resolves once everything updated so far is written */
  flushed() { return this.inflight || Promise.resolve(); }

  /* synchronous last-chance write (pagehide) of a change still waiting for
     its lock; not under the lock. Nothing pending → nothing written. */
  flushNow() {
    if (this.merge && this.queued) { this.persistNow(); }
  }

  /* Mutate state through a function, then persist and notify. */
  update(fn) {
    const before = this.merge ? JSON.stringify(this.state.settings) : null;
    const out = fn(this.state);
    if (this.merge && JSON.stringify(this.state.settings) !== before) { this.settingsDirty = true; }
    this.save();
    this.emit();
    return out;
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /* Deliberate overwrite (import, account choice, reset). With
     { force: false } the new state is merged like a normal save (used by
     the sync engine, whose state already contains everything local). */
  replace(newState, { force = true } = {}) {
    this.state = newState;
    if (this.merge && !force) { this.save(); this.emit(); return; }
    this.state.updatedAt = new Date().toISOString();
    if (this.merge) {
      this.epoch = newId();
      try { this.storage.setItem(this.epochKey, this.epoch); } catch (e) { /* ignore */ }
    }
    this.writeRaw();
    this.emit();
  }

  reset() {
    this.replace(createInitialState());
  }

  /* listen to the other tabs of this profile (window 'storage' events) */
  listenToOtherTabs(target = globalThis) {
    if (!this.merge || !target || !target.addEventListener) { return () => {}; }
    const onStorage = (e) => {
      if (e.key !== this.key && e.key !== this.epochKey) { return; }
      if (e.storageArea && e.storageArea !== this.storage) { return; }
      const { changed, stored, adopted } = this.absorb();
      if (changed) { this.emit(); }
      /* this tab holds something the stored copy lacks: write it back */
      if (!adopted && stored && progressKey(stored) !== progressKey(this.state)) { this.save(); }
    };
    target.addEventListener('storage', onStorage);
    return () => target.removeEventListener('storage', onStorage);
  }
}

function progressKey(s) {
  return canonicalJSON({ ...s, updatedAt: undefined, events: undefined });
}
