// Builds an offline preview of the site: demo mode, with the fictional fixture
// accounts baked in as JSON. Used for hosts that cannot call the GitHub API.
// The page is written without <html>/<head>/<body> so it can be embedded as-is.
// Usage: node tools/build-demo.mjs [out-dir]

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { mockFetch } from '../test/fixtures.mjs';
import { fetchProfile } from '../js/github.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.resolve(process.argv[2] || path.join(ROOT, 'dist-demo'));
const ACCOUNTS = ['demo-night-owl', 'demo-vibe-coder', 'demo-maintainer', 'demo-pit-digger',
  'demo-nine-to-five', 'demo-hype', 'demo-ai-pair'];

fs.rmSync(OUT, { recursive: true, force: true });
for (const dir of ['css', 'js', 'vendor', 'assets']) {
  fs.cpSync(path.join(ROOT, dir), path.join(OUT, dir), { recursive: true });
}

fs.mkdirSync(path.join(OUT, 'demo'), { recursive: true });
mockFetch();
for (const login of ACCOUNTS) {
  const bundle = await fetchProfile(login, { useCache: false });
  bundle.user.avatar = '';
  fs.writeFileSync(path.join(OUT, 'demo', `${login}.json`), JSON.stringify(bundle));
}

const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const head = html.match(/<head>([\s\S]*?)<\/head>/)[1];
const body = html.match(/<body>([\s\S]*?)<\/body>/)[1];
const page = [
  head.match(/<title>[\s\S]*?<\/title>/)[0],
  '<meta name="claude:viewport-fit-sides" content="cover">',
  '<meta name="mabti-mode" content="demo">',
  ...head.match(/<link rel="stylesheet"[^>]*>|<script type="module"[^>]*><\/script>/g),
  body.trim(),
  '',
].join('\n');
fs.writeFileSync(path.join(OUT, 'index.html'), page);

const files = [];
(function walk(dir) {
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f);
    if (fs.statSync(p).isDirectory()) walk(p);
    else files.push(path.relative(OUT, p));
  }
})(OUT);
console.log(`built ${files.length} files into ${OUT}`);
