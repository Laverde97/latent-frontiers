/* Combines the published manifests with the unreviewed drafts, in memory.
   Used by the local server and by the content validator; never published
   ("_" folder). A draft entry becomes "available" with preview: true, so
   the interface labels it as pending human review. */
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';

const json = async (p) => { try { return JSON.parse(await readFile(p, 'utf8')); } catch (e) { if (e.code === 'ENOENT') { return null; } throw new Error(`${p}: ${e.message}`); } };
const names = async (dir) => (await readdir(dir).catch(() => [])).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).sort();
const mark = (entry, ids) => (entry.status !== 'available' && ids.has(entry.id) ? { ...entry, status: 'available', preview: true } : entry);

export const MANIFESTS = ['curriculum.json', 'cinema/index.json', 'assessment/exams/index.json', 'vocab/index.json'];

/* → the merged document, or null when `path` is not a manifest */
export async function mergedManifest(path, base, drafts) {
  if (!MANIFESTS.includes(path)) { return null; }
  const pub = await json(join(base, path));
  if (path === 'curriculum.json') {
    const lessons = new Set(await names(join(drafts, 'lessons')));
    const dialogues = await names(join(drafts, 'dialogues'));
    return { ...pub,
      weeks: pub.weeks.map((w) => ({ ...w, lessons: w.lessons.map((l) => mark(l, lessons)), integrative: mark(w.integrative, lessons) })),
      dialogues: [...new Set([...pub.dialogues, ...dialogues])] };
  }
  if (path === 'assessment/exams/index.json') {
    const ids = new Set(await names(join(drafts, 'assessment', 'exams')));
    return { ...pub, exams: pub.exams.map((e) => mark(e, ids)) };
  }
  if (path === 'vocab/index.json') {
    const ids = await names(join(drafts, 'vocab'));
    return { ...(pub || {}), files: [...new Set([...((pub && pub.files) || []), ...ids.filter((x) => x !== 'index')])] };
  }
  /* cinema: the draft index lists the real videos; a planned scene with a draft
     file (the scripted scenes) becomes available as well */
  const key = 'scenes';
  const extra = ((await json(join(drafts, path))) || { [key]: [] })[key].map((x) => ({ ...x, status: 'available', preview: true }));
  const ids = new Set(extra.map((x) => x.id));
  const files = new Set(await names(join(drafts, 'cinema', 'scenes')));
  return { ...(pub || {}), [key]: [...((pub && pub[key]) || []).filter((x) => !ids.has(x.id)).map((x) => mark(x, files)), ...extra] };
}
