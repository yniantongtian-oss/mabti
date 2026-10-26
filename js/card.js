// Draws the 1080x1440 (3:4) share cards on a canvas. 3:4 is the native ratio
// for Xiaohongshu posts and also works in WeChat Moments.

import { buildGrid, drawGrid, roundRect } from './pixel.js';
import { drawIdenticon } from './identicon.js';
import { TEMPERAMENTS, codeNames } from './content.js';
import { TIERS } from './persona.js';
import { fmtNum, pad2, hash32 } from './util.js';

const W = 1080;
const H = 1440;
const M = 72;
const SANS = 'system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,"PingFang SC","Microsoft YaHei","Noto Sans CJK SC","WenQuanYi Zen Hei",sans-serif';
const MONO = '"SF Mono","JetBrains Mono","Cascadia Code",Menlo,Consolas,"Liberation Mono","DejaVu Sans Mono","Noto Sans Mono CJK SC",monospace';
const EMOJI = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';

const C = {
  bg: '#0d1210', text: '#eef3ef', muted: '#9aa79f', faint: '#5f6c64',
  chip: '#151c18', chipLine: '#26302a',
};
// Index 0 is the empty contribution square.
const RAMPS = {
  NT: ['#1a221d', '#3b2f6e', '#5a43b8', '#8467f0', '#b9a8ff'],
  NF: ['#1a221d', '#14532d', '#1f8a4c', '#36c26f', '#8ff0b4'],
  SJ: ['#1a221d', '#16365f', '#1f5fae', '#3f8cf0', '#a9cdff'],
  SP: ['#1a221d', '#5a2c0f', '#a5521a', '#ec7f2c', '#ffc58f'],
  NULL: ['#1a221d', '#2a332d', '#47524b', '#6d7a72', '#a4b0a8'],
};
const INK = { NT: '#b9a8ff', NF: '#7ee6a6', SJ: '#94c0ff', SP: '#ffb26b', NULL: '#a4b0a8' };
const TIER = { SSR: '#f5c451', SR: '#c3aeff', R: '#9fb3c8' };

const font = (weight, size, family = SANS) => `${weight} ${size}px ${family}`;
const tempOf = (r) => (r.kind === 'persona' ? r.temp : 'NULL');

function rgba(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

function setup() {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.textBaseline = 'alphabetic';
  return { canvas, ctx };
}

function background(ctx, ink) {
  ctx.fillStyle = C.bg;
  ctx.fillRect(0, 0, W, H);
  const g = ctx.createRadialGradient(W * 0.88, 70, 0, W * 0.88, 70, 820);
  g.addColorStop(0, rgba(ink, 0.2));
  g.addColorStop(1, rgba(ink, 0));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(255,255,255,0.03)';
  for (let y = 30; y < H; y += 36) for (let x = 30; x < W; x += 36) ctx.fillRect(x, y, 2, 2);
}

function ellipsize(ctx, text, maxW) {
  if (ctx.measureText(text).width <= maxW) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > maxW) t = t.slice(0, -1);
  return `${t}…`;
}

function fitFont(ctx, text, maxW, weight, size, min, family = SANS) {
  let s = size;
  ctx.font = font(weight, s, family);
  while (s > min && ctx.measureText(text).width > maxW) {
    s -= 2;
    ctx.font = font(weight, s, family);
  }
  return s;
}

// Closing punctuation never starts a line; it hangs at the end of the previous one.
// (Includes full-width CJK punctuation, since names and bios can be in any language.)
const NO_LINE_START = /^[\u3002\uff0c\u3001\uff01\uff1f\uff1b\uff1a\u201d\u2019\uff09\u300b\u300d\u300f\u3011\u2026,.!?;:)\]]/;

// Wrap on CJK characters and on Latin word boundaries.
function wrapText(ctx, text, maxW, maxLines) {
  const tokens = text.match(/[\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef\u201c\u201d\u2018\u2019\u2026]|[^\s\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef\u201c\u201d\u2018\u2019\u2026]+\s*|\s+/g) || [];
  const lines = [];
  let line = '';
  for (const tk of tokens) {
    const test = line + tk;
    if (line && !NO_LINE_START.test(tk) && ctx.measureText(test.trimEnd()).width > maxW) {
      lines.push(line.trimEnd());
      line = tk.trimStart();
    } else {
      line = test;
    }
  }
  if (line.trim()) lines.push(line.trimEnd());
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  kept[maxLines - 1] = ellipsize(ctx, kept[maxLines - 1] + lines.slice(maxLines).join(''), maxW);
  return kept;
}

function loadImage(src, timeout = 4000) {
  return new Promise((resolve) => {
    if (!src) { resolve(null); return; }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = setTimeout(() => resolve(null), timeout);
    img.onload = () => { clearTimeout(timer); resolve(img); };
    img.onerror = () => { clearTimeout(timer); resolve(null); };
    img.src = src;
  });
}

export function avatarURL(user, size = 240) {
  if (!user.avatar) return '';
  return `${user.avatar}${user.avatar.includes('?') ? '&' : '?'}s=${size}`;
}

function drawAvatar(ctx, img, seed, x, y, size) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2);
  ctx.clip();
  if (img) ctx.drawImage(img, x, y, size, size);
  else drawIdenticon(ctx, seed, x, y, size);
  ctx.restore();
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.beginPath();
  ctx.arc(x + size / 2, y + size / 2, size / 2 - 2, 0, Math.PI * 2);
  ctx.stroke();
}

let qrLoader = null;
function loadQR() {
  if (globalThis.qrcode) return Promise.resolve(globalThis.qrcode);
  if (!qrLoader) qrLoader = new Promise((resolve) => {
    const s = document.createElement('script');
    s.src = new URL('../vendor/qrcode.js', import.meta.url).href;
    s.onload = () => resolve(globalThis.qrcode || null);
    s.onerror = () => resolve(null);
    document.head.appendChild(s);
  });
  return qrLoader;
}

async function drawQR(ctx, text, x, y, size) {
  const qrcode = text ? await loadQR() : null;
  if (!qrcode) return false;
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  const cell = Math.floor(size / (n + 6));
  const inner = cell * n;
  const ox = x + Math.round((size - inner) / 2);
  const oy = y + Math.round((size - inner) / 2);
  ctx.fillStyle = '#ffffff';
  roundRect(ctx, x, y, size, size, 14);
  ctx.fill();
  ctx.fillStyle = '#0d1210';
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) if (qr.isDark(r, c)) ctx.fillRect(ox + c * cell, oy + r * cell, cell, cell);
  }
  return true;
}

function drawQRPlaceholder(ctx, x, y, size, lines) {
  ctx.strokeStyle = C.chipLine;
  ctx.lineWidth = 3;
  ctx.setLineDash([10, 8]);
  roundRect(ctx, x, y, size, size, 14);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.textAlign = 'center';
  ctx.fillStyle = C.faint;
  ctx.font = font(600, 24);
  lines.forEach((l, i) => ctx.fillText(l, x + size / 2, y + size / 2 + 8 + (i - (lines.length - 1) / 2) * 34));
  ctx.textAlign = 'left';
}

function drawBrand(ctx, title, date) {
  ctx.fillStyle = C.text;
  ctx.font = font(800, 36);
  ctx.fillText('CodeBTI', M, 104);
  const bx = M + ctx.measureText('CodeBTI').width + 16;
  ctx.fillStyle = C.muted;
  ctx.font = font(500, 26);
  ctx.fillText(title, bx, 102);
  ctx.textAlign = 'right';
  ctx.font = font(500, 26, MONO);
  ctx.fillStyle = C.faint;
  ctx.fillText(`${date.getFullYear()}.${pad2(date.getMonth() + 1)}.${pad2(date.getDate())}`, W - M, 102);
  ctx.textAlign = 'left';
}

function drawAxis(ctx, a, y, ramp, ink, seed) {
  const firstDom = a.letter === a.first;
  const cy = y + 25;
  ctx.font = font(800, 34, MONO);
  ctx.fillStyle = firstDom ? ink : C.faint;
  ctx.fillText(a.first, M, cy + 12);
  const cell = 21;
  const gap = 5;
  const mx = M + 46;
  const lit = Math.round((firstDom ? a.pctFirst : 100 - a.pctFirst) / 5);
  const h = hash32(seed + a.key);
  for (let i = 0; i < 20; i++) {
    const on = firstDom ? i < lit : i >= 20 - lit;
    ctx.fillStyle = on ? ramp[(h >> (i % 24)) & 1 ? 4 : 3] : ramp[0];
    roundRect(ctx, mx + i * (cell + gap), cy - cell / 2, cell, cell, 4);
    ctx.fill();
  }
  const ex = mx + 20 * (cell + gap) - gap + 18;
  ctx.fillStyle = firstDom ? C.faint : ink;
  ctx.font = font(800, 34, MONO);
  ctx.fillText(a.second, ex, cy + 12);
  ctx.font = font(650, 30);
  ctx.fillStyle = C.text;
  ctx.fillText(a.name, ex + 52, cy + 11);
  ctx.textAlign = 'right';
  ctx.font = font(700, 30, MONO);
  ctx.fillStyle = ink;
  ctx.fillText(`${a.pct}%`, W - M, cy + 11);
  ctx.textAlign = 'left';
}

function drawBadges(ctx, badges, y) {
  let x = M;
  const h = 58;
  for (const b of badges.slice(0, 3)) {
    ctx.font = font(700, 26);
    const stars = TIERS[b.tier].stars;
    const w1 = ctx.measureText(stars).width;
    ctx.font = font(650, 28);
    const w2 = ctx.measureText(b.name).width;
    const w = 22 + w1 + 12 + 34 + 10 + w2 + 24;
    if (x + w > W - M) break;
    ctx.fillStyle = C.chip;
    roundRect(ctx, x, y, w, h, 29);
    ctx.fill();
    ctx.strokeStyle = C.chipLine;
    ctx.lineWidth = 2;
    ctx.stroke();
    let cx = x + 22;
    ctx.font = font(700, 26);
    ctx.fillStyle = TIER[b.tier];
    ctx.fillText(stars, cx, y + 38);
    cx += w1 + 12;
    ctx.font = `28px ${EMOJI}`;
    ctx.fillText(b.icon, cx, y + 39);
    cx += 44;
    ctx.font = font(650, 28);
    ctx.fillStyle = C.text;
    ctx.fillText(b.name, cx, y + 39);
    x += w + 12;
  }
}

function drawHours(ctx, hours, x, y, w, h, ink, peak) {
  const max = Math.max(1, ...hours);
  const step = w / 24;
  const bw = step * 0.64;
  for (let i = 0; i < 24; i++) {
    ctx.fillStyle = '#18201b';
    roundRect(ctx, x + i * step, y, bw, h, 4);
    ctx.fill();
    if (!hours[i]) continue;
    const bh = Math.max(8, (hours[i] / max) * h);
    ctx.fillStyle = i === peak ? ink : rgba(ink, 0.5);
    roundRect(ctx, x + i * step, y + h - bh, bw, bh, 4);
    ctx.fill();
  }
  ctx.font = font(500, 20, MONO);
  ctx.fillStyle = C.faint;
  for (const t of [0, 6, 12, 18]) ctx.fillText(String(t), x + t * step, y + h + 26);
}

async function drawFooter(ctx, { url, caption, left, sample = false }) {
  const qs = 188;
  const qx = W - M - qs;
  const qy = 1172;
  const ok = !sample && await drawQR(ctx, url, qx, qy, qs);
  if (!ok) drawQRPlaceholder(ctx, qx, qy, qs, sample ? ['SAMPLE'] : ['QR code', 'after deploy']);
  ctx.textAlign = 'center';
  ctx.font = font(500, 20);
  ctx.fillStyle = C.muted;
  ctx.fillText(caption, qx + qs / 2, qy + qs + 34);
  ctx.textAlign = 'left';
  left();
}

/** Persona card for one account. Returns a canvas. */
export async function renderCard(r, { url = '', date = new Date(), sample = false, caption = '' } = {}) {
  const { canvas, ctx } = setup();
  const temp = tempOf(r);
  const ramp = RAMPS[temp];
  const ink = INK[temp];
  const p = r.persona;
  const u = r.user;
  const f = r.f;
  const [img] = await Promise.all([loadImage(avatarURL(u)), document.fonts?.ready]);

  background(ctx, ink);
  drawBrand(ctx, 'GitHub code personality', date);

  drawAvatar(ctx, img, u.login, M, 132, 96);
  const tx = M + 96 + 26;
  const tw = W - M - tx;
  ctx.fillStyle = C.text;
  ctx.font = font(750, 44);
  ctx.fillText(ellipsize(ctx, u.name || u.login, tw), tx, 176);
  ctx.fillStyle = C.muted;
  ctx.font = font(500, 28, MONO);
  ctx.fillText(ellipsize(ctx, `@${u.login}`, tw), tx, 216);

  drawGrid(ctx, buildGrid(r.code, { seed: u.login }), { x: M, y: 264, cell: 35, gap: 6, radius: 7, colors: ramp });

  ctx.fillStyle = C.text;
  fitFont(ctx, p.name, W - 2 * M, 850, 80, 50);
  ctx.fillText(p.name, M, 640);

  ctx.font = font(500, 28);
  ctx.fillStyle = C.muted;
  ctx.fillText(ellipsize(ctx, r.kind === 'persona' ? codeNames(r.code).join(' · ') : 'No public footprint', 680), M, 688);
  ctx.textAlign = 'right';
  ctx.fillStyle = ink;
  ctx.font = font(650, 28);
  ctx.fillText(r.kind === 'persona' ? `${TEMPERAMENTS[temp].name} · ${temp}` : 'null pointer', W - M, 688);
  ctx.textAlign = 'left';

  ctx.font = font(600, 26, MONO);
  ctx.fillStyle = ink;
  ctx.fillText('$ git commit -m', M, 742);
  ctx.font = font(650, 38);
  ctx.fillStyle = C.text;
  const quote = wrapText(ctx, `“${p.quote}”`, W - 2 * M, 2);
  quote.forEach((line, i) => ctx.fillText(line, M, 790 + i * 50));
  let y = 790 + (quote.length - 1) * 50 + 42;

  if (r.kind === 'persona') {
    for (const a of r.axes) {
      drawAxis(ctx, a, y, ramp, ink, u.login);
      y += 50;
    }
  } else {
    ctx.font = font(500, 28, MONO);
    ctx.fillStyle = C.muted;
    ['no public repos', 'no public commits', 'no public activity'].forEach((t, i) => ctx.fillText(`> ${t}`, M, y + 36 + i * 46));
    y += 150;
  }
  drawBadges(ctx, r.badges, y + 16);

  await drawFooter(ctx, {
    url,
    sample,
    caption: caption || (sample ? 'Fictional sample account' : url ? 'Scan for the full report' : 'CodeBTI preview'),
    left: () => {
      ctx.font = font(500, 22);
      ctx.fillStyle = C.faint;
      ctx.fillText('Coding hours · commits per hour', M, 1206);
      drawHours(ctx, f.time.hours, M, 1222, 640, 66, ink, f.time.peakHour);
      const parts = [];
      if (r.lang) parts.push(r.lang.name);
      const years = Math.max(1, Math.floor(f.prof.ageYears));
      parts.push(`${years} yr${years === 1 ? '' : 's'} on GitHub`);
      parts.push(`★ ${fmtNum(f.repo.stars)}`);
      const l = f.time.latest;
      if (l) parts.push(`latest ${pad2(l.hour)}:${pad2(l.minute)}`);
      ctx.font = font(500, 26);
      ctx.fillStyle = C.muted;
      ctx.fillText(ellipsize(ctx, parts.join(' · '), 680), M, 1372);
    },
  });
  return canvas;
}

/** Compatibility card for two accounts. */
export async function renderPairCard(a, b, c, { url = '', date = new Date() } = {}) {
  const { canvas, ctx } = setup();
  const ink = INK[tempOf(a)];
  const [ia, ib] = await Promise.all([loadImage(avatarURL(a.user)), loadImage(avatarURL(b.user)), document.fonts?.ready]);

  background(ctx, ink);
  drawBrand(ctx, 'Code personality match', date);

  const cols = [[a, ia, 290], [b, ib, 790]];
  for (const [r, img, cx] of cols) {
    const t = tempOf(r);
    drawAvatar(ctx, img, r.user.login, cx - 75, 164, 150);
    ctx.textAlign = 'center';
    ctx.fillStyle = C.text;
    ctx.font = font(750, 36);
    ctx.fillText(ellipsize(ctx, r.user.name || r.user.login, 420), cx, 372);
    ctx.fillStyle = C.muted;
    ctx.font = font(500, 24, MONO);
    ctx.fillText(ellipsize(ctx, `@${r.user.login}`, 420), cx, 410);
    ctx.textAlign = 'left';
    const grid = buildGrid(r.code, { seed: r.user.login });
    const gw = grid.length * 17 - 4;
    drawGrid(ctx, grid, { x: cx - gw / 2, y: 444, cell: 13, gap: 4, radius: 3, colors: RAMPS[t] });
    ctx.textAlign = 'center';
    ctx.fillStyle = INK[t];
    fitFont(ctx, r.persona.name, 440, 750, 32, 22);
    ctx.fillText(r.persona.name, cx, 610);
    ctx.textAlign = 'left';
  }
  const heart = buildGrid('♥', { noise: 0, seed: 'heart' });
  drawGrid(ctx, heart, { x: W / 2 - 26, y: 214, cell: 8, gap: 3, radius: 2, colors: RAMPS[tempOf(a)] });

  const digits = buildGrid(String(c.total), { noise: 0, seed: a.user.login + b.user.login });
  const dw = digits.length * 32 - 6;
  drawGrid(ctx, digits, { x: W / 2 - dw / 2 - 30, y: 676, cell: 26, gap: 6, radius: 5, colors: RAMPS[tempOf(a)] });
  ctx.fillStyle = C.muted;
  ctx.font = font(700, 40);
  ctx.fillText('/100', W / 2 + dw / 2 - 10, 890);

  ctx.textAlign = 'center';
  ctx.fillStyle = C.text;
  ctx.font = font(850, 64);
  ctx.fillText(c.verdict, W / 2, 990);
  ctx.fillStyle = C.muted;
  ctx.font = font(500, 30);
  ctx.fillText(c.advice, W / 2, 1040);
  ctx.textAlign = 'left';

  ctx.font = font(500, 27);
  ctx.fillStyle = C.text;
  let y = 1100;
  for (const line of c.lines.slice(0, 2)) {
    for (const l of wrapText(ctx, line, W - 2 * M, 2)) {
      ctx.fillText(l, M, y);
      y += 40;
    }
    y += 6;
  }

  await drawFooter(ctx, {
    url,
    caption: url ? 'Scan to compare yours' : 'CodeBTI preview',
    left: () => {
      const rows = [['Type match', c.typeScore], ['Schedule', c.clockScore], ['Tech stack', c.langScore]];
      rows.forEach(([label, v], i) => {
        const ry = 1250 + i * 46;
        ctx.font = font(500, 24);
        ctx.fillStyle = C.muted;
        ctx.fillText(label, M, ry + 8);
        ctx.fillStyle = '#18201b';
        roundRect(ctx, M + 130, ry - 8, 420, 16, 8);
        ctx.fill();
        ctx.fillStyle = ink;
        roundRect(ctx, M + 130, ry - 8, Math.max(16, 4.2 * v), 16, 8);
        ctx.fill();
        ctx.font = font(600, 24, MONO);
        ctx.fillStyle = C.text;
        ctx.fillText(`${Math.round(v)}`, M + 572, ry + 8);
      });
    },
  });
  return canvas;
}

export function canvasToBlob(canvas) {
  return new Promise((resolve, reject) => {
    try {
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('toBlob failed'))), 'image/png');
    } catch (err) {
      reject(err);
    }
  });
}
