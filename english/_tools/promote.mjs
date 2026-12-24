/* Moves the course from _drafts/data to data, in the folder it is given.
   Run it only after the author has decided to publish. It doesn't review
   anything: lessons keep "pending-human-review", and scenes and exams get
   the same status, so nothing is presented as checked by a teacher.
   Usage: node _tools/promote.mjs <english folder> --yes
   Without --yes it only says what it would do. */
import { copyFile, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join, relative } from 'node:path';
import { MANIFESTS, mergedManifest } from './drafts.mjs';

const [target, yes] = process.argv.slice(2);
if (!target) { console.error('usage: node _tools/promote.mjs <english folder> [--yes]'); process.exit(1); }
const drafts = join(target, '_drafts', 'data'); const data = join(target, 'data');
const walk = async (d) => (await Promise.all((await readdir(d, { withFileTypes: true })).map((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)])))).flat();
const files = (await walk(drafts)).map((f) => relative(drafts, f));
console.log(`${files.length} draft files, ${MANIFESTS.length} manifests${yes === '--yes' ? '' : ' (nothing written: add --yes)'}`);
if (yes === '--yes') {
  const merged = await Promise.all(MANIFESTS.map(async (m) => [m, await mergedManifest(m, data, drafts)]));
  for (const f of files.filter((x) => !MANIFESTS.includes(x.replaceAll('\\', '/')))) {
    const to = join(data, f); await mkdir(dirname(to), { recursive: true });
    if (!f.endsWith('.json')) { await copyFile(join(drafts, f), to); continue; }
    const j = JSON.parse(await readFile(join(drafts, f), 'utf8'));
    if (j.review && j.review.status === 'draft') { j.review.status = 'pending-human-review'; }
    await writeFile(to, `${JSON.stringify(j, null, 1)}\n`);
  }
  const published = (x) => JSON.parse(JSON.stringify(x, (k, v) => (k === 'preview' ? undefined : v)));
  for (const [m, j] of merged) { await writeFile(join(data, m), `${JSON.stringify(published(j), null, 1)}\n`); }
  await rm(join(target, '_drafts'), { recursive: true });
  console.log('✓ promoted; now run validate-content.js --published, quarto render and check-site.mjs');
}
