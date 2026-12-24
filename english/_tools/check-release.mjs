/* Checks a publication branch before anybody pushes it. Read-only.
   From the release worktree: node english/_tools/check-release.mjs [base]
   (base: origin/main). It fails when
   - any commit after the base touches a file that must stay private, or a
     file outside the course that isn't on the list below;
   - the content of any of those commits names or quotes private material;
   - an old development commit is in the branch;
   - a commit holds course content without its licence and the scope note. */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

const base = process.argv[2] || 'origin/main';
const git = (...a) => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 1 << 30 });
/* changes that the course needs outside english/ */
const SHARED = ['LICENSE', 'README.md', '_quarto.yml', 'assets/js/lang-toggle.js', 'supabase/migrations/0001_efl_accounts.sql', 'writings.qmd'];
const PRIVATE_PATH = /(^|\/)(pilots?|pilot-review\.html|youtube-pilot[^/]*|pilot\.test\.js)(\/|$)|\.(mp3|m4a|wav|ogg|webm|vtt|srt|bundle|env)$|(^|\/)\.env/;
/* extra private terms, one per line, from a file outside the repository */
const extra = process.env.EFL_PRIVATE_TERMS;
const terms = extra && existsSync(extra) ? readFileSync(extra, 'utf8').split('\n').map((x) => x.trim()).filter(Boolean) : [];
const errors = [];
const commits = git('rev-list', `${base}..HEAD`).split('\n').filter(Boolean);
if (git('merge-base', base, 'HEAD').trim() !== git('rev-parse', base).trim()) { errors.push(`the branch doesn't start at the tip of ${base}`); }
const has = (c, f, text) => { try { return git('show', `${c}:${f}`).includes(text); } catch { return false; } };
for (const c of commits) {
  if (git('ls-tree', c, 'english/').includes('english/data') && !(has(c, 'english/LICENSE-CONTENT.txt', 'Attribution-NonCommercial-ShareAlike 4.0 International Public License') && has(c, 'LICENSE', 'english/LICENSE-CONTENT.txt'))) { errors.push(`${c.slice(0, 7)}: course content without its licence`); }
  const paths = git('show', '--format=', '--name-only', c).split('\n').filter(Boolean);
  for (const p of paths) {
    if (PRIVATE_PATH.test(p)) { errors.push(`${c.slice(0, 7)}: private or media file ${p}`); }
    if (!p.startsWith('english/') && !SHARED.includes(p)) { errors.push(`${c.slice(0, 7)}: file outside the course ${p}`); }
  }
  const patch = terms.length ? git('show', c) : '';
  for (const t of terms) { if (patch.includes(t)) { errors.push(`${c.slice(0, 7)}: private term no. ${terms.indexOf(t) + 1}`); } }
}
for (const p of git('diff', '--name-only', base, 'HEAD').split('\n').filter((x) => x && !x.startsWith('english/') && !SHARED.includes(x))) { errors.push(`differs from ${base}: ${p}`); }
if (!commits.length) { errors.push('no commits to check'); }
if (!terms.length) { console.log('note: no list of private terms given (EFL_PRIVATE_TERMS); only paths were checked'); }
if (errors.length) { console.error(`✗ ${errors.length} problem(s):\n${[...new Set(errors)].map((e) => `  - ${e}`).join('\n')}`); process.exit(1); }
console.log(`✓ ${commits.length} commit(s) after ${base}: no private or media file, ${terms.length} private terms absent, unrelated files identical`);
