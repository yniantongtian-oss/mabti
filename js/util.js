// Small shared helpers. No DOM access here so the analysis code can run in Node tests.

export const DAY = 864e5;

export const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));

// Map x linearly from [lo, hi] onto [0, 1], clamped.
export const norm = (x, lo, hi) => clamp((x - lo) / (hi - lo));

export const sigmoid = (x) => 1 / (1 + Math.exp(-x));

export const sum = (arr) => arr.reduce((a, b) => a + b, 0);

export function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[c]);
}

// FNV-1a, used for deterministic "randomness" (cell shading, report ids).
export function hash32(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

// mulberry32 PRNG
export function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const trimNum = (x) => String(x >= 100 ? Math.round(x) : Math.round(x * 10) / 10);

// 12345 -> "12.3K", 950 -> "950"
export function fmtNum(n) {
  n = Math.round(n || 0);
  if (n >= 1e6) return trimNum(n / 1e6) + 'M';
  if (n >= 1e4) return trimNum(n / 1e3) + 'K';
  return n.toLocaleString('en-US');
}

export const pct = (x) => `${Math.round((x || 0) * 100)}%`;

export const pad2 = (n) => String(n).padStart(2, '0');

export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

// 0 -> "midnight", 9 -> "9 a.m.", 12 -> "noon", 23 -> "11 p.m."
export function hourLabel(h) {
  if (h === 0) return 'midnight';
  if (h === 12) return 'noon';
  return h < 12 ? `${h} a.m.` : `${h - 12} p.m.`;
}

export const CJK_RE = /[\u3400-\u9fff\uf900-\ufaff]/;

// Visual width: CJK and full-width characters count as 2.
export function displayWidth(str) {
  let w = 0;
  for (const ch of str) w += /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe4f\uff00-\uff60\uffe0-\uffe6]/.test(ch) ? 2 : 1;
  return w;
}

export function shortId(str) {
  return hash32(str).toString(16).padStart(8, '0').slice(0, 7);
}
