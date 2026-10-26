// GitHub-style 5x5 mirrored identicons, used when an avatar can't be loaded.

import { hash32 } from './util.js';

function pattern(seed) {
  const bits = hash32(`${seed}:bits`);
  const cells = [];
  for (let x = 0; x < 3; x++) {
    for (let y = 0; y < 5; y++) {
      if ((bits >> (x * 5 + y)) & 1) {
        cells.push([x, y]);
        if (x < 2) cells.push([4 - x, y]);
      }
    }
  }
  return { cells, hue: hash32(seed) % 360 };
}

export function identiconURL(seed) {
  const { cells, hue } = pattern(seed);
  const rects = cells.map(([x, y]) => `<rect x="${x + 0.5}" y="${y + 0.5}" width="1" height="1"/>`).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 6 6" shape-rendering="crispEdges"><rect width="6" height="6" fill="#eef0ec"/><g fill="hsl(${hue} 52% 52%)">${rects}</g></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function drawIdenticon(ctx, seed, x, y, size) {
  const { cells, hue } = pattern(seed);
  const u = size / 6;
  ctx.fillStyle = '#eef0ec';
  ctx.fillRect(x, y, size, size);
  ctx.fillStyle = `hsl(${hue} 52% 52%)`;
  for (const [cx, cy] of cells) ctx.fillRect(x + (cx + 0.5) * u, y + (cy + 0.5) * u, u + 0.5, u + 0.5);
}
