// A 5x7 pixel font drawn with contribution-graph squares. Seven rows, like the
// seven weekday rows of a GitHub contribution graph.

import { rng, hash32 } from './util.js';

const G = (rows) => rows.split(' ');

export const GLYPHS = {
  A: G('.###. #...# #...# ##### #...# #...# #...#'),
  B: G('####. #...# #...# ####. #...# #...# ####.'),
  C: G('.#### #.... #.... #.... #.... #.... .####'),
  D: G('####. #...# #...# #...# #...# #...# ####.'),
  E: G('##### #.... #.... ####. #.... #.... #####'),
  F: G('##### #.... #.... ####. #.... #.... #....'),
  G: G('.#### #.... #.... #.### #...# #...# .###.'),
  H: G('#...# #...# #...# ##### #...# #...# #...#'),
  I: G('##### ..#.. ..#.. ..#.. ..#.. ..#.. #####'),
  J: G('..### ...#. ...#. ...#. #..#. #..#. .##..'),
  K: G('#...# #..#. #.#.. ##... #.#.. #..#. #...#'),
  L: G('#.... #.... #.... #.... #.... #.... #####'),
  M: G('#...# ##.## #.#.# #.#.# #...# #...# #...#'),
  N: G('#...# #...# ##..# #.#.# #..## #...# #...#'),
  O: G('.###. #...# #...# #...# #...# #...# .###.'),
  P: G('####. #...# #...# ####. #.... #.... #....'),
  Q: G('.###. #...# #...# #...# #.#.# #..#. .##.#'),
  R: G('####. #...# #...# ####. #.#.. #..#. #...#'),
  S: G('.#### #.... #.... .###. ....# ....# ####.'),
  T: G('##### ..#.. ..#.. ..#.. ..#.. ..#.. ..#..'),
  U: G('#...# #...# #...# #...# #...# #...# .###.'),
  V: G('#...# #...# #...# #...# #...# .#.#. ..#..'),
  W: G('#...# #...# #...# #.#.# #.#.# ##.## #...#'),
  X: G('#...# #...# .#.#. ..#.. .#.#. #...# #...#'),
  Y: G('#...# #...# .#.#. ..#.. ..#.. ..#.. ..#..'),
  Z: G('##### ....# ...#. ..#.. .#... #.... #####'),
  0: G('.###. #...# #..## #.#.# ##..# #...# .###.'),
  1: G('..#.. .##.. ..#.. ..#.. ..#.. ..#.. .###.'),
  2: G('.###. #...# ....# ...#. ..#.. .#... #####'),
  3: G('####. ....# ....# .###. ....# ....# ####.'),
  4: G('...#. ..##. .#.#. #..#. ##### ...#. ...#.'),
  5: G('##### #.... ####. ....# ....# #...# .###.'),
  6: G('.###. #.... #.... ####. #...# #...# .###.'),
  7: G('##### ....# ...#. ..#.. .#... .#... .#...'),
  8: G('.###. #...# #...# .###. #...# #...# .###.'),
  9: G('.###. #...# #...# .#### ....# ....# .###.'),
  '?': G('.###. #...# ....# ...#. ..#.. ..... ..#..'),
  '-': G('..... ..... ..... ##### ..... ..... .....'),
  '+': G('..... ..#.. ..#.. ##### ..#.. ..#.. .....'),
  '♥': G('..... .#.#. ##### ##### .###. ..#.. .....'),
};

// Text -> array of columns, each an array of 7 booleans.
export function textColumns(text, gap = 1) {
  const cols = [];
  [...String(text).toUpperCase()].forEach((ch, i) => {
    if (i > 0) for (let g = 0; g < gap; g++) cols.push(Array(7).fill(false));
    const glyph = GLYPHS[ch];
    if (!glyph) {
      for (let k = 0; k < 3; k++) cols.push(Array(7).fill(false));
      return;
    }
    for (let x = 0; x < glyph[0].length; x++) cols.push(glyph.map((row) => row[x] === '#'));
  });
  return cols;
}

/**
 * Build a grid of contribution levels (0-4), columns x 7 rows, with the text
 * centred. Lit cells get levels 3-4, the rest get sparse level-1 "noise" so it
 * reads like a real contribution graph without hurting legibility.
 */
export function buildGrid(text, { cols = null, seed = text, noise = 0.1 } = {}) {
  const glyphCols = textColumns(text);
  const width = Math.max(cols || 0, glyphCols.length);
  const start = Math.floor((width - glyphCols.length) / 2);
  const rand = rng(hash32(String(seed)));
  const grid = [];
  for (let x = 0; x < width; x++) {
    const col = [];
    const gc = glyphCols[x - start];
    for (let y = 0; y < 7; y++) {
      const r = rand();
      if (gc && gc[y]) col.push(r < 0.45 ? 3 : 4);
      else col.push(r < noise ? 1 : 0);
    }
    grid.push(col);
  }
  return grid;
}

export function gridSVG(grid, { cell = 10, gap = 2.5, radius = 2, label = '', className = 'px' } = {}) {
  const step = cell + gap;
  const w = grid.length * step - gap;
  const h = 7 * step - gap;
  let rects = '';
  grid.forEach((col, x) => col.forEach((lv, y) => {
    rects += `<rect class="l${lv}" x="${x * step}" y="${y * step}" width="${cell}" height="${cell}" rx="${radius}" style="--c:${x}"/>`;
  }));
  const a11y = label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"';
  return `<svg class="${className}" viewBox="0 0 ${w} ${h}" ${a11y} preserveAspectRatio="xMidYMid meet">${rects}</svg>`;
}

// Re-colour an existing gridSVG in place (used by the landing animation).
export function applyGrid(svg, grid) {
  const rects = svg.querySelectorAll('rect');
  let i = 0;
  grid.forEach((col) => col.forEach((lv) => {
    const r = rects[i++];
    if (r) r.setAttribute('class', `l${lv}`);
  }));
}

export function drawGrid(ctx, grid, { x = 0, y = 0, cell = 30, gap = 8, radius = 6, colors }) {
  const step = cell + gap;
  grid.forEach((col, cx) => col.forEach((lv, cy) => {
    ctx.fillStyle = colors[lv];
    roundRect(ctx, x + cx * step, y + cy * step, cell, cell, radius);
    ctx.fill();
  }));
  return { width: grid.length * step - gap, height: 7 * step - gap };
}

export function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}
