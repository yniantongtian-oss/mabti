// SVG/HTML chart snippets for the report. Colours come from CSS classes so both
// themes and every temperament palette apply automatically.

import { esc, hash32, pct } from './util.js';
import { langColor } from './persona.js';

// 24 bars, one per hour, with the night (22:00-05:00) shaded.
export function hourBars(hours, peak) {
  const step = 14;
  const bw = 10;
  const top = 6;
  const chartH = 92;
  const H = top + chartH + 20;
  const W = 24 * step;
  const max = Math.max(1, ...hours);
  let s = `<svg class="hours" viewBox="0 0 ${W} ${H}" role="img" aria-label="Commits per hour, peaking at ${peak ?? '-'}:00">`;
  s += `<rect class="night" x="0" y="${top}" width="${5 * step}" height="${chartH}" rx="3"/>`;
  s += `<rect class="night" x="${22 * step}" y="${top}" width="${2 * step}" height="${chartH}" rx="3"/>`;
  hours.forEach((v, h) => {
    if (!v) return;
    const bh = Math.max(2, (v / max) * (chartH - 4));
    s += `<rect class="bar${h === peak ? ' peak' : ''}" x="${h * step + (step - bw) / 2}" y="${top + chartH - bh}" width="${bw}" height="${bh}" rx="2"/>`;
  });
  s += `<line class="base" x1="0" x2="${W}" y1="${top + chartH + 0.5}" y2="${top + chartH + 0.5}"/>`;
  for (const h of [0, 6, 12, 18, 23]) {
    s += `<text x="${h * step + step / 2}" y="${H - 4}" text-anchor="middle">${h}</text>`;
  }
  return `${s}</svg>`;
}

// 7 rows (Mon..Sun) x 24 hours, shaded like a contribution graph.
export function weekGrid(grid) {
  const cell = 10;
  const gap = 3;
  const step = cell + gap;
  const left = 18;
  const topPad = 14;
  const W = left + 24 * step - gap;
  const H = topPad + 7 * step - gap;
  const max = Math.max(1, ...grid.flat());
  const order = [1, 2, 3, 4, 5, 6, 0];
  const names = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
  let s = `<svg class="week" viewBox="0 0 ${W} ${H}" role="img" aria-label="Commits by weekday and hour">`;
  for (const h of [0, 6, 12, 18]) s += `<text x="${left + h * step}" y="9">${h}</text>`;
  order.forEach((d, row) => {
    s += `<text x="0" y="${topPad + row * step + 8.5}">${names[row]}</text>`;
    for (let h = 0; h < 24; h++) {
      const v = grid[d][h];
      const lv = v ? Math.min(4, Math.ceil((v / max) * 4)) : 0;
      s += `<rect class="l${lv}" x="${left + h * step}" y="${topPad + row * step}" width="${cell}" height="${cell}" rx="2"/>`;
    }
  });
  return `${s}</svg>`;
}

export function langBar(langs) {
  const top = langs.slice(0, 6).map((l) => ({ ...l, color: langColor(l.name) }));
  const rest = langs.slice(6).reduce((s, l) => s + l.share, 0);
  const items = rest > 0.005 ? [...top, { name: 'Other', share: rest, color: 'var(--faint)' }] : top;
  const bar = items.map((l) => `<span style="flex:${l.share.toFixed(4)};background:${l.color}" title="${esc(l.name)} ${pct(l.share)}"></span>`).join('');
  const legend = items.map((l) => `<li><i style="background:${l.color}"></i>${esc(l.name)}<b>${pct(l.share)}</b></li>`).join('');
  return `<div class="langbar" role="img" aria-label="Language breakdown">${bar}</div><ul class="lang-legend">${legend}</ul>`;
}

// A 20-square meter for an axis, lit from the dominant side.
export function meterHTML(pctFirst, firstDominant, seed) {
  const dominant = firstDominant ? pctFirst : 100 - pctFirst;
  const lit = Math.round(dominant / 5);
  const h = hash32(seed);
  let s = '<span class="meter" aria-hidden="true">';
  for (let i = 0; i < 20; i++) {
    const on = firstDominant ? i < lit : i >= 20 - lit;
    s += `<i${on ? ` class="${(h >> (i % 24)) & 1 ? 'l4' : 'l3'}"` : ''}></i>`;
  }
  return `${s}</span>`;
}
