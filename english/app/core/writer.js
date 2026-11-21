/* =========================================================================
   writer.js — identity of THIS page load for per-writer attempt counters.

   A fresh full UUID is created every time the app module loads (each tab,
   each reload, each "Duplicate tab"). It lives only in memory: nothing is
   read from sessionStorage, which browsers copy when a tab is duplicated,
   so two live tabs can never share a writer id. A writer only ever
   increments its own counter, which is what makes "max per writer, then
   sum" an exact, idempotent merge (a grow-only counter). It identifies a
   page load, not a person.
   ========================================================================= */

export function newId() {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === 'function') { return c.randomUUID(); }
  /* fallback for very old browsers: RFC 4122 v4 from getRandomValues */
  const b = new Uint8Array(16);
  if (c && typeof c.getRandomValues === 'function') { c.getRandomValues(b); } else { for (let i = 0; i < 16; i++) { b[i] = Math.floor(Math.random() * 256); } }
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const x = [...b].map((v) => v.toString(16).padStart(2, '0')).join('');
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`;
}

export const WRITER_ID = newId();
