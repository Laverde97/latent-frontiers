/* Checks the generated site (after `quarto render`) before anybody thinks
   of publishing it: no draft, not even as an unlinked JSON file, no private
   pilot, no credential, no working folder.
   Usage: node _tests/check-site.mjs [path of _site] */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, dirname, extname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const english = join(here, '..');
const site = process.argv[2] || join(english, '..', '_site');
const walk = (d) => (existsSync(d) ? readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; }) : []);
const errors = [];
if (!existsSync(join(site, 'english', 'index.html'))) { console.error(`✗ no generated site in ${site}`); process.exit(1); }

const files = walk(site);
const rel = (p) => relative(site, p);
/* 1. working folders */
for (const f of files) { if (/(^|\/)(_drafts|_tools|_tests|_docs|_local|_research|node_modules)\//.test(rel(f))) { errors.push(`working folder published: ${rel(f)}`); } }
/* 2. every draft file that has no reviewed twin must be absent */
const drafts = walk(join(english, '_drafts', 'data')).map((p) => relative(join(english, '_drafts', 'data'), p));
for (const d of drafts) { if (!existsSync(join(english, 'data', d)) && existsSync(join(site, 'english', 'data', d))) { errors.push(`draft published: ${d}`); } }
const draftIds = new Set(drafts.filter((d) => /^(lessons|cinema\/scenes|assessment\/exams)\//.test(d) && !d.endsWith('index.json') && !existsSync(join(english, 'data', d))).map((d) => basename(d, '.json')));
/* 3. no published JSON is marked as draft, and no manifest offers one */
for (const f of files.filter((x) => rel(x).startsWith('english/data/') && x.endsWith('.json'))) {
  const j = JSON.parse(readFileSync(f, 'utf8'));
  if (j.status === 'draft' || (j.review && j.review.status === 'draft')) { errors.push(`marked as draft: ${rel(f)}`); }
  const offered = (x) => { if (Array.isArray(x)) { x.forEach(offered); } else if (x && typeof x === 'object') { if (x.status === 'available' && draftIds.has(x.id)) { errors.push(`${rel(f)} offers the draft ${x.id}`); } Object.values(x).forEach(offered); } };
  offered(j);
}
/* 4. the private pilot: its name and every quotation, wherever they appear */
const pilots = join(english, '_tools', 'pilots');
const pilotIds = (existsSync(pilots) ? readdirSync(pilots) : []).filter((x) => x.endsWith('.scene.json')).map((x) => x.slice(0, -11));
const quotes = new Set();
const collect = (x, k) => { if (Array.isArray(x)) { x.forEach((y) => collect(y, k)); } else if (x && typeof x === 'object') { Object.entries(x).forEach(([a, b]) => collect(b, a)); } else if (typeof x === 'string' && /^(quote|text|transcript|line)$/i.test(k || '') && x.split(' ').length >= 5) { quotes.add(x); } };
for (const p of existsSync(pilots) ? readdirSync(pilots).filter((x) => x.endsWith('.json')) : []) { collect(JSON.parse(readFileSync(join(pilots, p), 'utf8'))); }
/* the release has no pilot folder: its private terms come from a file outside the repository */
const extra = process.env.EFL_PRIVATE_TERMS;
if (extra) { readFileSync(extra, 'utf8').split('\n').map((x) => x.trim()).filter(Boolean).forEach((x) => quotes.add(x)); }
/* 5. credentials */
const SECRET = /sb_secret_[A-Za-z0-9]{8,}|SUPABASE_SERVICE_ROLE_KEY\s*[=:]\s*['"]?\w{8,}|-----BEGIN [A-Z ]*PRIVATE KEY|gh[pousr]_[A-Za-z0-9]{30,}|sk-ant-[A-Za-z0-9-]{20,}|AKIA[0-9A-Z]{16}/;
/* a JWT is a secret when its payload says so: a guard or a warning that names the role is not */
const JWT = /eyJ[A-Za-z0-9_-]{10,}\.(eyJ[A-Za-z0-9_-]{10,})\.[A-Za-z0-9_-]{10,}/g;
const serviceToken = (s) => [...s.matchAll(JWT)].some((m) => { try { return JSON.parse(Buffer.from(m[1], 'base64url').toString()).role !== 'anon'; } catch { return true; } });
const TEXT = new Set(['.html', '.js', '.mjs', '.json', '.css', '.xml', '.txt', '.md', '.svg', '']);
let read = 0;
for (const f of files.filter((x) => TEXT.has(extname(x)))) {
  const s = readFileSync(f, 'utf8'); read += 1;
  if (pilotIds.some((id) => s.includes(id))) { errors.push(`private pilot named in ${rel(f)}`); }
  for (const q of quotes) { if (s.includes(q)) { errors.push(`private pilot quotation in ${rel(f)}`); break; } }
  const m = SECRET.exec(s);
  if (m || serviceToken(s)) { errors.push(`possible credential in ${rel(f)}`); }
}
if (errors.length) { console.error(`✗ ${errors.length} problem(s) in the generated site:\n${errors.map((e) => `  - ${e}`).join('\n')}`); process.exit(1); }
console.log(`✓ generated site clean: ${files.length} files (${read} text files read), ${drafts.length} drafts absent, ${quotes.size} pilot quotations absent, no credentials`);
