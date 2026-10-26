// Regenerates the static images in assets/ from the fictional fixture account:
//   assets/sample-card.webp  the example card on the home page
//   assets/og.jpg            the 1200x630 link preview image
// Usage: node tools/make-assets.mjs

import fs from 'node:fs';
import path from 'node:path';
import { ROOT, startServer, launch, newPage } from '../test/harness.mjs';

const { base, close } = await startServer();
const browser = await launch();
const { page, errors } = await newPage(browser);
await page.goto(base);

const out = await page.evaluate(async () => {
  const [{ fetchProfile }, { analyze }, { buildResult }, { renderCard }, { buildGrid, drawGrid, roundRect }] = await Promise.all([
    import('./js/github.js'), import('./js/analyze.js'), import('./js/persona.js'), import('./js/card.js'), import('./js/pixel.js'),
  ]);
  const raw = await fetchProfile('demo-night-owl', { useCache: false });
  const r = buildResult(analyze(raw, { fallbackOffset: 480 }));
  const card = await renderCard(r, { sample: true });

  const small = document.createElement('canvas');
  small.width = 720;
  small.height = 960;
  const s = small.getContext('2d');
  s.imageSmoothingQuality = 'high';
  s.drawImage(card, 0, 0, 720, 960);

  const SANS = 'system-ui,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif';
  const MONO = '"SF Mono",Menlo,"DejaVu Sans Mono","WenQuanYi Zen Hei Mono",monospace';
  const og = document.createElement('canvas');
  og.width = 1200;
  og.height = 630;
  const c = og.getContext('2d');
  c.fillStyle = '#0d1210';
  c.fillRect(0, 0, 1200, 630);
  const g = c.createRadialGradient(1000, 90, 0, 1000, 90, 700);
  g.addColorStop(0, 'rgba(126,230,166,0.18)');
  g.addColorStop(1, 'rgba(126,230,166,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, 1200, 630);
  c.fillStyle = 'rgba(255,255,255,0.03)';
  for (let y = 24; y < 630; y += 30) for (let x = 24; x < 1200; x += 30) c.fillRect(x, y, 2, 2);

  c.save();
  roundRect(c, 760, 42, 408, 544, 22);
  c.clip();
  c.drawImage(card, 760, 42, 408, 544);
  c.restore();
  c.strokeStyle = 'rgba(255,255,255,0.1)';
  c.lineWidth = 2;
  roundRect(c, 760, 42, 408, 544, 22);
  c.stroke();

  const ramp = ['#1a221d', '#14532d', '#1f8a4c', '#36c26f', '#8ff0b4'];
  drawGrid(c, buildGrid('BTI', { noise: 0.12, seed: 'og', cols: 19 }), { x: 72, y: 70, cell: 14, gap: 4, radius: 3, colors: ramp });
  c.fillStyle = '#7ee6a6';
  c.font = `600 24px ${MONO}`;
  c.fillText('GitHub code personality test', 72, 232);
  c.fillStyle = '#eef3ef';
  c.font = `850 54px ${SANS}`;
  ['Your commit history', 'knows what kind of', 'developer you are.'].forEach((l, i) => c.fillText(l, 72, 316 + i * 72));
  c.fillStyle = '#9aa79f';
  c.font = `500 25px ${SANS}`;
  c.fillText('16 types · badges · coding hours · friend match', 72, 560);

  return { sample: small.toDataURL('image/webp', 0.86), og: og.toDataURL('image/jpeg', 0.9) };
});

const write = (file, dataURL) => {
  const target = path.join(ROOT, 'assets', file);
  fs.writeFileSync(target, Buffer.from(dataURL.split(',')[1], 'base64'));
  console.log(`wrote ${path.relative(ROOT, target)} (${Math.round(fs.statSync(target).size / 1024)} KB)`);
};
write('sample-card.webp', out.sample);
write('og.jpg', out.og);
if (errors.length) console.log('page errors:', errors.join('\n'));
await browser.close();
close();
