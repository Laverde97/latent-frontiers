#!/usr/bin/env node
/* Minimal static server for tests: serves ../../_site under the
   GitHub Pages prefix /latent-frontiers/ so relative paths are checked
   exactly as they will be in production. */
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { join, extname, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mergedManifest } from '../_tools/drafts.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '_site');
const PREFIX = '/latent-frontiers/';
const PORT = Number(process.env.PORT || 4173);
const HOST = process.env.HOST || '127.0.0.1';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.xml': 'application/xml', '.ico': 'image/x-icon', '.gif': 'image/gif', '.mp4': 'video/mp4' };

/* Opt-in local account configuration (EFL_LOCAL_CONFIG=1): serves
   english/_local/config.js in place of app/config.js. That folder is
   git-ignored and starts with "_", so Quarto never copies or publishes it;
   the committed config.js stays empty (guest mode). Never used by tests. */
const LOCAL_CONFIG = process.env.EFL_LOCAL_CONFIG === '1'
  ? join(dirname(fileURLToPath(import.meta.url)), '..', '_local', 'config.js') : null;

/* Guard: the real account still holds a v2 document. A v3 build (it ships
   core/writer.js) would migrate it and lock out every v2 client, so the
   real-account config is refused whenever the served _site is v3. Use the
   validation worktree (feat/efl-phase2-accounts, port 8765) for that. */
if (LOCAL_CONFIG) {
  const v3 = await stat(join(root, 'english', 'app', 'core', 'writer.js')).then(() => true, () => false);
  if (v3) {
    console.error('Refusing EFL_LOCAL_CONFIG=1: this _site is a v3 build (core/writer.js present).\n'
      + 'The real account is v2; serve it only from the validation worktree (feat/efl-phase2-accounts, port 8765).');
    process.exit(1);
  }
}

/* Drafts (EFL_PREVIEW_DRAFTS=1). Everything unreviewed lives in
   english/_drafts/data/, a "_" folder Quarto never copies, so a production
   build contains no draft at all, not even as an unlinked JSON file. With
   the variable, a request for english/data/<path> is answered from
   _drafts/data/<path> when it exists; the manifests (curriculum, cinema,
   videos and exams) are combined IN MEMORY by _tools/drafts.mjs.
   EFL_SOURCE=1 serves english/app and english/data from the working tree
   instead of _site, so day-to-day checks don't need a Quarto render. */
const ENGLISH = join(dirname(fileURLToPath(import.meta.url)), '..');
const DRAFTS = process.env.EFL_PREVIEW_DRAFTS === '1' ? join(ENGLISH, '_drafts', 'data') : null;
const SOURCE = process.env.EFL_SOURCE === '1';
const DATA_BASE = SOURCE ? join(ENGLISH, 'data') : join(root, 'english', 'data');

const TOOLS = join(dirname(fileURLToPath(import.meta.url)), '..', '_tools');
const PREVIEW = (process.env.EFL_PREVIEW_PILOTS || '').split(',').map((x) => x.trim()).filter((x) => /^[a-z0-9-]+$/.test(x));

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  if (LOCAL_CONFIG && url.pathname === `${PREFIX}english/app/config.js`) {
    try {
      const body = await readFile(LOCAL_CONFIG);
      res.writeHead(200, { 'Content-Type': TYPES['.js'], 'Cache-Control': 'no-store' });
      res.end(body);
      return;
    } catch { /* no local file: fall through to the empty committed config */ }
  }
  /* author tools (english/_tools/): local server only; "_" folder, never published */
  if (url.pathname.startsWith(`${PREFIX}english/_tools/`)) {
    const name = url.pathname.slice(`${PREFIX}english/_tools/`.length);
    /* tool pages and pilot drafts (author work, not content) */
    if (!/^([a-z0-9-]+\.html|pilots\/[a-z0-9-]+\.json)$/.test(name)) { res.writeHead(404); res.end('not found'); return; }
    try {
      const body = await readFile(join(dirname(fileURLToPath(import.meta.url)), '..', '_tools', ...name.split('/')));
      res.writeHead(200, { 'Content-Type': TYPES[extname(name)], 'Cache-Control': 'no-store' });
      res.end(body);
    } catch { res.writeHead(404); res.end('not found'); }
    return;
  }
  /* Local preview of unpublished pilot scenes (EFL_PREVIEW_PILOTS=id1,id2):
     the scene comes from english/_tools/pilots/<id>.scene.json and an entry
     is added to the cinema index IN MEMORY. The published index and data/
     are never touched; without the variable nothing changes. */
  if (PREVIEW.length && url.pathname === `${PREFIX}english/data/cinema/index.json`) {
    try {
      const index = JSON.parse(await readFile(join(root, 'english', 'data', 'cinema', 'index.json'), 'utf8'));
      for (const id of PREVIEW) {
        const sc = JSON.parse(await readFile(join(TOOLS, 'pilots', `${id}.scene.json`), 'utf8'));
        index.scenes = index.scenes.filter((x) => x.id !== id).concat({ id, title: `${sc.title} (vista previa local)`, level: sc.level, topic: sc.topic, minutes: sc.minutes, status: 'available', accent: sc.accent, provider: sc.media.provider });
      }
      res.writeHead(200, { 'Content-Type': TYPES['.json'], 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(index));
    } catch { res.writeHead(500); res.end('preview error'); }
    return;
  }
  const pm = /^\/latent-frontiers\/english\/data\/cinema\/scenes\/([a-z0-9-]+)\.json$/.exec(url.pathname);
  if (pm && PREVIEW.includes(pm[1])) {
    try {
      const body = await readFile(join(TOOLS, 'pilots', `${pm[1]}.scene.json`));
      res.writeHead(200, { 'Content-Type': TYPES['.json'], 'Cache-Control': 'no-store' });
      res.end(body);
    } catch { res.writeHead(404); res.end('not found'); }
    return;
  }
  const dm = /^\/latent-frontiers\/english\/(app|data)\/([A-Za-z0-9._/-]+)$/.exec(url.pathname);
  if (dm && !dm[2].split('/').includes('..') && (DRAFTS || SOURCE)) {
    const type = TYPES[extname(dm[2])] || 'application/octet-stream';
    if (dm[1] === 'data' && DRAFTS) {
      const merged = await mergedManifest(dm[2], DATA_BASE, DRAFTS);
      if (merged) {
        res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' });
        res.end(JSON.stringify(merged));
        return;
      }
      const body = await readFile(join(DRAFTS, dm[2])).catch(() => null);
      if (body) { res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' }); res.end(body); return; }
    }
    if (SOURCE) {
      const body = await readFile(join(ENGLISH, dm[1], dm[2])).catch(() => null);
      res.writeHead(body ? 200 : 404, { 'Content-Type': type, 'Cache-Control': 'no-store' });
      res.end(body || 'not found');
      return;
    }
  }
  if (url.pathname === '/latent-frontiers') { res.writeHead(301, { Location: PREFIX }); res.end(); return; }
  if (!url.pathname.startsWith(PREFIX)) { res.writeHead(404); res.end('not under prefix'); return; }
  let p = normalize(decodeURIComponent(url.pathname.slice(PREFIX.length)));
  if (p.startsWith('..')) { res.writeHead(403); res.end(); return; }
  let file = join(root, p);
  try {
    const s = await stat(file);
    if (s.isDirectory()) {
      if (!url.pathname.endsWith('/')) { res.writeHead(301, { Location: `${url.pathname}/` }); res.end(); return; }
      file = join(file, 'index.html');
    }
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream' });
    res.end(body);
  } catch (e) {
    res.writeHead(404); res.end('not found');
  }
}).listen(PORT, HOST, () => console.log(`serving ${root} at http://${HOST}:${PORT}${PREFIX}${LOCAL_CONFIG ? ' (local account config: english/_local/config.js)' : ''}${PREVIEW.length ? ` (local preview: ${PREVIEW.join(', ')})` : ''}${DRAFTS ? ' (drafts visible)' : ''}${SOURCE ? ' (app and data from source)' : ''}`));
