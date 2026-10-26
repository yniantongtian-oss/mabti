import { SITE } from './config.js';
import { fetchProfile, parseLogin, getToken, setToken, onQuota, isDemo } from './github.js';
import { analyze } from './analyze.js';
import { buildResult, compat, TIERS } from './persona.js';
import { AXES, PERSONAS, TEMPERAMENTS, ORG, codeNames, temperamentOf, partnerOf, nemesisOf } from './content.js';
import { buildGrid, gridSVG, applyGrid } from './pixel.js';
import { hourBars, weekGrid, langBar, meterHTML } from './charts.js';
import { renderCard, renderPairCard, canvasToBlob, avatarURL } from './card.js';
import { identiconURL } from './identicon.js';
import { esc, fmtNum, pct, pad2, WEEKDAYS, hourLabel, rng, hash32 } from './util.js';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const DEMO = isDemo();
const BASE_TITLE = document.title;

const FAMOUS = ['torvalds', 'gaearon', 'karpathy', 'antirez', 'sindresorhus', 'yyx990803'];
const DEMO_ACCOUNTS = [
  ['demo-night-owl', 'Night owl'], ['demo-vibe-coder', 'Vibe coder'], ['demo-maintainer', 'Maintainer'],
  ['demo-pit-digger', 'Serial starter'], ['demo-nine-to-five', 'Nine-to-five'], ['demo-hype', 'Hype engine'], ['demo-ai-pair', 'AI pair'],
];
const TEMP_CODES = {
  NT: ['INTJ', 'INTP', 'ENTJ', 'ENTP'],
  NF: ['INFJ', 'INFP', 'ENFJ', 'ENFP'],
  SJ: ['ISTJ', 'ISFJ', 'ESTJ', 'ESFJ'],
  SP: ['ISTP', 'ISFP', 'ESTP', 'ESFP'],
};

const state = { result: null, raw: null, tz: null, pair: null, run: 0, cardBlob: null, pairBlob: null };
const browserOffset = () => -new Date().getTimezoneOffset();

// Offsets in minutes for the time zone switch. DST zones list both seasons.
const TZ_OPTIONS = [
  [720, 'Auckland'], [600, 'Sydney'], [540, 'Tokyo, Seoul'], [480, 'Beijing, Singapore'], [420, 'Bangkok, Jakarta'],
  [330, 'India'], [240, 'Dubai'], [180, 'Moscow'], [120, 'Berlin, Paris (summer)'], [60, 'Berlin, Paris (winter), London (summer)'],
  [0, 'London (winter)'], [-180, 'São Paulo'], [-240, 'New York (summer)'], [-300, 'New York (winter)'],
  [-420, 'San Francisco (summer)'], [-480, 'San Francisco (winter)'], [-600, 'Hawaii'],
];

function tzText(o) {
  const h = Math.floor(Math.abs(o) / 60);
  const m = Math.abs(o) % 60;
  return `UTC${o < 0 ? '-' : '+'}${h}${m ? `:${pad2(m)}` : ''}`;
}

// "?tz=8" or "?tz=-4" or "?tz=5.5" -> minutes, or null.
function parseTz(value) {
  if (value == null || value === '') return null;
  const minutes = Math.round(Number(value) * 60);
  return Number.isFinite(minutes) && minutes >= -720 && minutes <= 840 && minutes % 15 === 0 ? minutes : null;
}
const coarse = matchMedia('(pointer: coarse)').matches;
const tempClass = (r) => (r.kind === 'persona' ? r.temp : 'NULL');
const trim = (s, n) => ([...String(s || '')].length > n ? `${[...s].slice(0, n).join('')}…` : String(s || ''));
const miniCode = (code, cell = 5) => gridSVG(buildGrid(code, { noise: 0, seed: code }), { cell, gap: 1.4, radius: 1.2, label: code });
const plural = (n, word) => `${fmtNum(n)} ${word}${n === 1 ? '' : 's'}`;
const subtitle = (r) => (r.kind === 'persona' ? codeNames(r.code).join(' · ') : 'No public footprint');

// ---- links ------------------------------------------------------------------------

function siteURL() {
  if (SITE.url) return SITE.url;
  if (DEMO || !/^https?:$/.test(location.protocol)) return '';
  return location.origin + location.pathname.replace(/index\.html$/, '');
}

function shareURL(login, vs) {
  const base = siteURL();
  if (!base) return '';
  // The preview's accounts are fictional, so its links lead to the live site's home page.
  if (DEMO) return base;
  const u = new URL(base);
  u.searchParams.set('u', login);
  if (vs) u.searchParams.set('vs', vs);
  if (state.tz != null) u.searchParams.set('tz', String(state.tz / 60));
  return u.href;
}

function shareText(r) {
  const link = shareURL(r.login);
  return `My CodeBTI is ${r.code}, ${r.persona.name}: ${r.persona.tagline}${link ? ` Find yours → ${link}` : ''}`;
}

const profileURL = (login) => `https://github.com/${encodeURIComponent(login)}`;
const repoURL = (login, name) => `${profileURL(login)}/${encodeURIComponent(name)}`;

function tzLabel(tz) {
  const t = tzText(tz.offset);
  if (tz.source === 'manual') return `Time zone ${t}, picked by hand`;
  if (tz.source === 'guess' && tz.reason === 'ai') return `Most commits were made with AI agents, so times are shown in your browser’s time zone (${t})`;
  if (tz.source === 'guess') return `Times are shown in your browser’s time zone (${t})`;
  return `Time zone ${t}, read from the commit history`;
}

const ageText = (y) => (y < 1 ? 'less than a year' : plural(Math.floor(y), 'year'));
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
};

// ---- views ------------------------------------------------------------------------

function show(name) {
  for (const v of ['home', 'loading', 'report', 'error']) $(`#view-${v}`).hidden = v !== name;
  window.scrollTo(0, 0);
}

function showHome() {
  state.run++;
  show('home');
  document.title = BASE_TITLE;
}

function readParams() {
  const q = new URLSearchParams(location.search);
  let u = q.get('u');
  // Artifact previews only pass a plain #anchor, so the demo build accepts #login too.
  const hash = location.hash.slice(1).toLowerCase();
  if (!u && DEMO && DEMO_ACCOUNTS.some(([l]) => l === hash)) u = hash;
  return { u: parseLogin(u), vs: parseLogin(q.get('vs')), tz: parseTz(q.get('tz')) };
}

function writeURL(params, replace = false) {
  const q = new URLSearchParams();
  if (params.u) q.set('u', params.u);
  if (params.vs) q.set('vs', params.vs);
  if (params.tz != null) q.set('tz', String(params.tz / 60));
  const url = `${location.pathname}${q.toString() ? `?${q}` : ''}`;
  try {
    history[replace ? 'replaceState' : 'pushState'](params, '', url);
  } catch { /* some sandboxed frames refuse history changes */ }
}

function go(params) {
  writeURL(params);
  route(params);
}

function route(params = readParams()) {
  if (params.u) runReport(params.u, params.vs, params.tz ?? null);
  else showHome();
}

// ---- home -------------------------------------------------------------------------

function renderHome() {
  const chips = DEMO ? DEMO_ACCOUNTS : FAMOUS.map((l) => [l, l]);
  $('#try-chips').innerHTML = chips
    .map(([login, label]) => `<button type="button" class="chip" data-login="${esc(login)}">${esc(label)}</button>`)
    .join('');
  if (DEMO) $('#try-label').textContent = 'Sample accounts:';

  $('#axes-grid').innerHTML = Object.values(AXES).map((a) => `
    <div class="axis-card">
      <div class="axis-letters">${miniCode(a.first, 6)}<span>/</span>${miniCode(a.second, 6)}</div>
      <h3>${a.title}: ${a.firstName} or ${a.secondName}</h3>
      <p>${a.hint}</p>
    </div>`).join('');

  $('#gallery').innerHTML = Object.entries(TEMP_CODES).map(([t, codes]) => `
    <div class="temp-group temp-${t}">
      <div class="temp-head"><h3>${TEMPERAMENTS[t].name} <span class="mono">${t}</span></h3><p>${TEMPERAMENTS[t].blurb}</p></div>
      <div class="type-grid">${codes.map((code) => `
        <button type="button" class="type-card" data-type="${code}">
          ${miniCode(code)}
          <span class="tc-name">${PERSONAS[code].name}</span>
          <span class="tc-tag">${PERSONAS[code].tagline}</span>
        </button>`).join('')}
      </div>
    </div>`).join('');
}

function startHero() {
  const el = $('#hero-grid');
  const R = rng(hash32(String(Date.now() >> 16)));
  const codes = Object.keys(PERSONAS).sort(() => R() - 0.5);
  const width = () => (innerWidth < 640 ? 27 : 53);
  let cols = width();
  let i = 0;
  const draw = (fresh) => {
    const code = codes[i];
    el.className = `hero-grid temp-${temperamentOf(code)}`;
    const grid = buildGrid(code, { cols, seed: code, noise: 0.22 });
    if (fresh || !el.firstElementChild) el.innerHTML = gridSVG(grid);
    else applyGrid(el.firstElementChild, grid);
  };
  draw(true);
  addEventListener('resize', () => {
    const next = width();
    if (next !== cols) { cols = next; draw(true); }
  });
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  setInterval(() => {
    if (document.hidden || $('#view-home').hidden) return;
    i = (i + 1) % codes.length;
    draw(false);
  }, 2600);
}

// ---- loading ----------------------------------------------------------------------

function terminal(login) {
  const body = $('#term-body');
  body.innerHTML = `<div class="term-line cmd"><span class="lbl"><b>$</b> codebti analyze ${esc(login)}</span></div>`;
  const cursor = document.createElement('span');
  cursor.className = 'cursor';
  body.appendChild(cursor);
  const started = performance.now();
  const lines = new Map();
  const set = (key, label, value, warn = false) => {
    let el = lines.get(key);
    if (!el) {
      el = document.createElement('div');
      el.className = 'term-line';
      el.innerHTML = '<span class="lbl"></span><span class="dots"></span><span class="val"></span>';
      lines.set(key, el);
    }
    el.querySelector('.lbl').textContent = label;
    const v = el.querySelector('.val');
    v.textContent = value;
    v.classList.toggle('warn', warn);
    body.appendChild(el);
    body.appendChild(cursor);
  };
  const LABELS = { repos: 'Fetching public repos', events: 'Reading recent activity', commits: 'Searching commits' };
  return {
    step(name, info) {
      const [key, phase] = name.split(':');
      if (name === 'cache') set('cache', 'Reading local cache', 'ok');
      else if (name === 'user') set('user', 'Reading profile', '…');
      else if (name === 'user:done') {
        set('user', 'Reading profile', 'ok');
        if (info?.type === 'User') Object.entries(LABELS).forEach(([k, l]) => set(k, l, '…'));
      } else if (LABELS[key] && phase === 'done') set(key, LABELS[key], String(info.length));
      else if (LABELS[key] && phase === 'fail') set(key, LABELS[key], 'skipped', true);
      else if (name === 'wait') set('wait', `Search rate limit hit, waiting ${info}s`, '…', true);
      else if (name === 'analyze') set('analyze', 'Counting 3 a.m. commits, fixes and typos', '…');
    },
    async done(r) {
      set('analyze', 'Counting 3 a.m. commits, fixes and typos', 'ok');
      await sleep(Math.max(0, 900 - (performance.now() - started)));
      set('result', 'Result', r.code);
      await sleep(500);
    },
  };
}

// ---- report -----------------------------------------------------------------------

async function runReport(login, vs, tz = null) {
  const run = ++state.run;
  const sameUser = state.result && state.result.login.toLowerCase() === login.toLowerCase();
  if (sameUser && state.tz === tz) {
    show('report');
  } else if (sameUser) {
    applyTz(tz, { keepScroll: false });
  } else {
    show('loading');
    const term = terminal(login);
    try {
      const raw = await fetchProfile(login, { onStep: (n, i) => run === state.run && term.step(n, i) });
      if (run !== state.run) return;
      if (raw.user.type !== 'User') throw Object.assign(new Error(raw.user.type), { code: raw.user.type === 'Bot' ? 'bot' : 'org' });
      term.step('analyze');
      const r = buildResult(analyze(raw, { fallbackOffset: browserOffset(), forceOffset: tz }));
      await term.done(r);
      if (run !== state.run) return;
      state.result = r;
      state.raw = raw;
      state.tz = tz;
      state.pair = null;
      renderReport(r);
    } catch (err) {
      if (run === state.run) showError(err, login);
      return;
    }
  }
  if (vs) runPair(vs, false);
}

// Re-read the same data in another time zone (null = infer it again).
function applyTz(tz, { keepScroll = true } = {}) {
  if (!state.raw) return;
  const y = window.scrollY;
  state.tz = tz;
  state.result = buildResult(analyze(state.raw, { fallbackOffset: browserOffset(), forceOffset: tz }));
  renderReport(state.result, { focus: !keepScroll });
  if (keepScroll) {
    window.scrollTo(0, y);
    $('#tz-select')?.focus({ preventScroll: true });
  }
  writeURL({ u: state.result.login, vs: state.pair?.b.login, tz }, true);
  if (state.pair) showPair(state.result, state.pair.b);
}

function renderReport(r, { focus = true } = {}) {
  const view = $('#view-report');
  view.innerHTML = `
    <div class="report temp-${tempClass(r)}">
      <div class="wrap">
        <nav class="report-nav"><button type="button" class="link-btn" data-action="home">← Try another account</button></nav>
        <div class="report-body">
          ${headHTML(r)}
          <aside class="share" aria-label="Share card">${shareHTML(r)}</aside>
          <div class="report-rest">
            ${aboutHTML(r)}${badgesHTML(r)}${clockHTML(r)}${langsHTML(r)}${wordsHTML(r)}${timelineHTML(r)}${vsHTML(r)}${noteHTML(r)}
          </div>
        </div>
      </div>
    </div>`;
  show('report');
  document.title = `${r.user.login} is ${r.code}, ${r.persona.name} · CodeBTI`;
  fixAvatars(view);
  if (navigator.share && !DEMO) $('[data-action="share"]', view).hidden = false;
  if (focus) $('.persona-name', view)?.focus({ preventScroll: true });
  drawCard(r);
}

function fixAvatars(root) {
  for (const img of $$('img[data-avatar]', root)) {
    const fallback = () => { img.onerror = null; img.src = identiconURL(img.dataset.avatar); };
    img.onerror = fallback;
    if (img.dataset.src) img.src = img.dataset.src;
    else fallback();
  }
}

function headHTML(r) {
  const u = r.user;
  const p = r.persona;
  const tempName = r.kind === 'persona' ? `${r.temperament.name} · ${r.temp}` : 'null pointer';
  const gitlog = [
    `<span class="k">commit</span> <span class="hash">${r.id}</span> (HEAD -&gt; ${esc(u.login)})`,
    `<span class="k">Author:</span> ${esc(u.name || u.login)} &lt;@${esc(u.login)}&gt;`,
    `<span class="k">Date:</span>   ${today()}`,
  ].join('\n');
  return `
    <div class="report-head">
      <pre class="gitlog" aria-hidden="true">${gitlog}</pre>
      <a class="who" href="${profileURL(u.login)}" target="_blank" rel="noopener noreferrer">
        <img data-avatar="${esc(u.login)}" data-src="${esc(avatarURL(u, 120))}" alt="" width="52" height="52">
        <span><b>${esc(u.name || u.login)}</b><span class="mono">@${esc(u.login)}${u.bio ? ` · ${esc(trim(u.bio, 60))}` : ''}</span></span>
      </a>
      <div class="code-grid">${gridSVG(buildGrid(r.code, { seed: u.login }), { label: `CodeBTI type ${r.code}` })}</div>
      <h1 class="persona-name" tabindex="-1">${esc(p.name)}</h1>
      <p class="persona-en">${esc(subtitle(r))} · <b>${esc(tempName)}</b></p>
      <p class="persona-quote"><span class="prompt">$ git commit -m</span>“${esc(p.quote)}”</p>
      ${r.lowData ? '<p class="lowdata">There isn’t much public data, so this result is a rough guess. Write more public code and check back later.</p>' : ''}
      ${r.kind === 'persona' ? axesHTML(r) : ''}
    </div>`;
}

function axesHTML(r) {
  return `<div class="axes">${r.axes.map((a) => {
    const firstDom = a.letter === a.first;
    return `
      <div class="axis">
        <div class="axis-top">
          <span class="axis-title">${a.title}</span>
          <span class="axis-result"><b>${a.letter}</b>${a.name}<span class="mono">${a.pct}%</span>${a.low ? '<span class="low">little data</span>' : ''}</span>
        </div>
        <div class="axis-meter" role="img" aria-label="${a.firstName} ${a.pctFirst}%, ${a.secondName} ${100 - a.pctFirst}%">
          <span class="side${firstDom ? ' on' : ''}">${a.first}</span>
          ${meterHTML(a.pctFirst, firstDom, r.login + a.key)}
          <span class="side${firstDom ? '' : ' on'}">${a.second}</span>
        </div>
        <div class="axis-names"><span>${a.firstName}</span><span>${a.secondName}</span></div>
        ${a.evidence.length ? `<ul class="axis-ev">${a.evidence.map((e) => `<li>${esc(e)}</li>`).join('')}</ul>` : ''}
      </div>`;
  }).join('')}</div>`;
}

function shareHTML(r) {
  return `
    <div class="share-inner">
      <div class="card-frame">
        <img id="card-img" alt="Share card for ${esc(r.login)}: ${r.code}, ${esc(r.persona.name)}" hidden>
        <div class="card-skeleton" id="card-skeleton">Drawing your card…</div>
      </div>
      <div class="share-actions">
        <button type="button" class="btn btn-primary" data-action="save"${DEMO ? ' hidden' : ''}>Save image</button>
        <button type="button" class="btn btn-ghost" data-action="copy">Copy link</button>
        <button type="button" class="btn btn-ghost" data-action="vs">Compare with a friend</button>
        <button type="button" class="btn btn-ghost" data-action="share" hidden>Share</button>
      </div>
      <p class="share-hint">${DEMO ? 'Downloads are off in the preview. Right-click or long-press the card to save it.' : (coarse ? 'Long-press the card to save it, then post it' : 'Post it') + ' and see which type your friends are.'}</p>
    </div>`;
}

function aboutHTML(r) {
  const p = r.persona;
  if (r.kind !== 'persona') {
    return `<section class="sec"><div class="sec-head"><h2>Your personality</h2></div><p class="lead">${esc(p.desc)}</p></section>`;
  }
  const rel = (code, label, why) => `
    <button type="button" class="rel-card temp-${temperamentOf(code)}" data-type="${code}">
      <span class="rel-label">${label} · ${code}</span>${miniCode(code, 4)}
      <b>${PERSONAS[code].name}</b><span class="why">${esc(why)}</span>
    </button>`;
  return `
    <section class="sec">
      <div class="sec-head"><h2>Your personality</h2><span class="sec-src">${r.temperament.name}: ${r.temperament.blurb}</span></div>
      <p class="lead">${esc(p.desc)}</p>
      <dl class="traits">
        <div><dt>Superpower</dt><dd>${esc(p.power)}</dd></div>
        <div><dt>Fatal flaw</dt><dd>${esc(p.weakness)}</dd></div>
      </dl>
      <div class="rel">${rel(r.partner, 'Best match', p.partnerWhy)}${rel(r.nemesis, 'Nemesis', p.nemesisWhy)}</div>
    </section>`;
}

function badgesHTML(r) {
  const list = r.badges.map((b) => `
    <li class="badge">
      <span class="badge-icon" aria-hidden="true">${b.icon}</span>
      <span class="badge-name">${esc(b.name)}<span class="tier tier-${b.tier}" title="${TIERS[b.tier].label}">${TIERS[b.tier].stars} ${TIERS[b.tier].label}</span></span>
      <p>${esc(b.text)}</p>
    </li>`).join('');
  return `
    <section class="sec">
      <div class="sec-head"><h2>Badges</h2><span class="sec-src">${plural(r.badges.length, 'badge')} unlocked</span></div>
      ${list ? `<ul class="badge-list">${list}</ul>` : '<p class="empty">No badges yet. Write more public code and come back.</p>'}
    </section>`;
}

function clockHTML(r) {
  const t = r.f.time;
  if (!t.n) {
    return '<section class="sec"><div class="sec-head"><h2>Coding hours</h2></div><p class="empty">No public commits to analyze.</p></section>';
  }
  const src = { commits: `Last ${plural(t.n, 'commit')}`, events: `${plural(t.n, 'event')} from the last 90 days`, mixed: `${t.n} commits and events` }[t.source];
  const clock = (x) => `${pad2(x.hour)}:${pad2(x.minute)}`;
  const facts = [['Most active', `${WEEKDAYS[t.peakDay]} · ${hourLabel(t.peakHour)}`]];
  if (t.latest) facts.push(['Latest commit', `${clock(t.latest)} <code>${esc(trim(t.latest.msg, 48))}</code>`]);
  if (t.earliest && t.earliest.utc !== t.latest?.utc) facts.push(['Earliest commit', `${clock(t.earliest)} <code>${esc(trim(t.earliest.msg, 48))}</code>`]);
  facts.push(['Late night (10 p.m.–5 a.m.)', pct(t.lateNight)], ['Weekends', pct(t.weekend)]);
  if (t.source === 'commits' && t.streak > 1) facts.push(['Longest streak', plural(t.streak, 'day')]);
  return `
    <section class="sec">
      <div class="sec-head"><h2>Coding hours</h2><span class="sec-src">${src}</span></div>
      ${tzPickerHTML(r.f.tz)}
      <div class="charts-2">
        <figure class="chart">${hourBars(t.hours, t.peakHour)}<figcaption>Commits per hour; the shaded bands are night</figcaption></figure>
        <figure class="chart">${weekGrid(t.grid)}<figcaption>Weekday × hour; darker means more commits</figcaption></figure>
      </div>
      <dl class="facts">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
    </section>`;
}

function tzPickerHTML(tz) {
  const options = [...TZ_OPTIONS];
  if (state.tz != null && !options.some(([o]) => o === state.tz)) options.push([state.tz, '']);
  const opts = options
    .map(([o, city]) => `<option value="${o}"${state.tz === o ? ' selected' : ''}>${tzText(o)}${city ? ` · ${city}` : ''}</option>`)
    .join('');
  return `
    <div class="tz-row">
      <p class="tz-note">${esc(tzLabel(tz))}. If the hours look off, pick another time zone:</p>
      <label class="sr-only" for="tz-select">Time zone for the charts</label>
      <select id="tz-select">
        <option value="auto"${state.tz == null ? ' selected' : ''}>Detect automatically</option>
        ${opts}
      </select>
    </div>`;
}

function langsHTML(r) {
  const repo = r.f.repo;
  if (!repo.langs.length || !r.lang) return '';
  const top = repo.top.map((x) => `
    <li><a href="${repoURL(r.login, x.name)}" target="_blank" rel="noopener noreferrer">${esc(x.name)}</a><span>★ ${fmtNum(x.stars)}</span></li>`).join('');
  return `
    <section class="sec">
      <div class="sec-head"><h2>Tech stack</h2><span class="sec-src">${plural(repo.own, 'original repo')} · ${plural(repo.distinctLangs, 'language')}</span></div>
      <p class="lang-title">Main language: <b>${esc(r.lang.name)}</b>, which makes you a <b>${esc(r.lang.title)}</b></p>
      ${langBar(repo.langs)}
      ${top ? `<ol class="top-repos">${top}</ol>` : ''}
    </section>`;
}

function wordsHTML(r) {
  const m = r.f.msgs;
  if (m.topWords.length < 3) return '';
  const notes = [];
  if (m.lazyTop[0]) notes.push(`Your most repeated commit message is “${esc(m.lazyTop[0].word)}”, used ${plural(m.lazyTop[0].count, 'time')}.`);
  if (m.aiCount) {
    const skipped = m.n < m.total - m.merges;
    notes.push(`${plural(m.aiCount, 'commit')} credit an AI co-author${skipped ? '; those were left out of the commit style analysis' : ''}.`);
  }
  return `
    <section class="sec">
      <div class="sec-head"><h2>Commit vocabulary</h2><span class="sec-src">Most frequent words in your commit messages</span></div>
      <ul class="words">${m.topWords.map((w) => `<li>${esc(w.word)}<b>×${w.count}</b></li>`).join('')}</ul>
      ${notes.map((n) => `<p class="note-line">${n}</p>`).join('')}
    </section>`;
}

function timelineHTML(r) {
  const f = r.f;
  const u = r.user;
  const items = [[u.createdAt?.slice(0, 10) || '', `Joined GitHub (${ageText(f.prof.ageYears)} ago)`]];
  if (f.first) items.push([f.first.day, `Earliest known commit: <code>${esc(trim(f.first.msg, 60))}</code> in ${esc(f.first.repo)}`]);
  items.sort((a, b) => a[0].localeCompare(b[0]));
  const now = [plural(u.publicRepos, 'public repo'), plural(f.repo.stars, 'star'), plural(u.followers, 'follower')];
  if (f.collab.mergedPRs != null) now.push(`${plural(f.collab.mergedPRs, 'PR')} merged into other people’s projects`);
  items.push([today(), now.join(' · ')]);
  return `
    <section class="sec">
      <div class="sec-head"><h2>Timeline</h2></div>
      <ul class="timeline">${items.map(([t, s]) => `<li><time>${esc(t)}</time><span>${s}</span></li>`).join('')}</ul>
    </section>`;
}

function vsHTML() {
  return `
    <section class="sec" id="vs">
      <div class="sec-head"><h2>Compare with a friend</h2><span class="sec-src">How well your types, schedules and stacks match</span></div>
      <form class="search" data-form="vs" autocomplete="off">
        <div class="search-box">
          <span class="search-prefix">github.com/</span>
          <label class="sr-only" for="vs-input">Your friend’s GitHub username</label>
          <input id="vs-input" name="login" placeholder="friend’s username" spellcheck="false" autocapitalize="off" required>
        </div>
        <button type="submit" class="btn btn-primary">Compare</button>
      </form>
      <p class="form-error" hidden></p>
      <div class="vs-result" id="vs-result"></div>
    </section>`;
}

function noteHTML(r) {
  const s = r.f.sample;
  let text = `This report is based on ${plural(s.commits, 'public commit')}, ${plural(s.events, 'public event')} from the last 90 days and ${plural(s.repos, 'public repo')}, all processed in your browser.`;
  if (s.droppedCommits > 0) text += ` ${plural(s.droppedCommits, 'commit')} that looked forged by someone else were ignored.`;
  if (r.f.partial.length) text += ' Some data couldn’t be loaded, so the result may be incomplete.';
  text += ` ${tzLabel(r.f.tz)}. Just for fun.`;
  return `<p class="data-note">${esc(text)}</p>`;
}

// ---- share card -------------------------------------------------------------------

async function drawCard(r) {
  const img = $('#card-img');
  const skeleton = $('#card-skeleton');
  const url = shareURL(r.login);
  const caption = DEMO ? 'Scan to find your type' : undefined;
  const run = state.run;
  let blob = null;
  try {
    blob = await canvasToBlob(await renderCard(r, { url, caption }));
  } catch {
    // A cross-origin avatar can taint the canvas; draw an identicon instead.
    try { blob = await canvasToBlob(await renderCard({ ...r, user: { ...r.user, avatar: '' } }, { url, caption })); } catch (err) { console.error(err); }
  }
  if (run !== state.run || !img) return;
  if (!blob) { skeleton.textContent = 'Couldn’t draw the card. A screenshot works too.'; return; }
  state.cardBlob = blob;
  img.src = URL.createObjectURL(blob);
  img.hidden = false;
  skeleton.hidden = true;
}

function saveBlob(blob, name) {
  if (!blob) { toast('The card is still being drawn. One moment.'); return; }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  if (coarse) toast('If nothing downloaded, long-press the card image to save it');
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast('Copied. Go paste it somewhere.');
  } catch {
    openModal(`
      <h2>Copy this text</h2>
      <label class="sr-only" for="copy-box">Share text</label>
      <input id="copy-box" type="text" readonly value="${esc(text)}">
      <p class="small muted">It’s already selected. Press Ctrl+C, or long-press to copy.</p>`);
    const box = $('#copy-box');
    box.focus();
    box.select();
  }
}

async function nativeShare() {
  const r = state.result;
  const text = shareText(r);
  const file = state.cardBlob && new File([state.cardBlob], `codebti-${r.login}.png`, { type: 'image/png' });
  try {
    if (file && navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], text });
    else await navigator.share({ title: document.title, text, url: shareURL(r.login) || undefined });
  } catch (err) {
    if (err?.name !== 'AbortError') copyText(text);
  }
}

// ---- compatibility ----------------------------------------------------------------

async function showPair(a, b) {
  const box = $('#vs-result');
  if (!box) return;
  const run = state.run;
  const c = compat(a, b);
  state.pair = { b, c };
  state.pairBlob = null;
  box.innerHTML = pairHTML(a, b, c);
  fixAvatars(box);
  const blob = await canvasToBlob(await renderPairCard(a, b, c, { url: shareURL(a.login, b.login) })).catch(() => null);
  if (run !== state.run || state.pair?.b !== b) return;
  const img = $('#pair-img');
  if (blob && img) {
    state.pairBlob = blob;
    img.src = URL.createObjectURL(blob);
    img.hidden = false;
    $('#pair-skeleton').hidden = true;
  }
}

async function runPair(login, fromForm = true) {
  const box = $('#vs-result');
  const a = state.result;
  if (!box || !a) return;
  if (login.toLowerCase() === a.login.toLowerCase()) {
    box.innerHTML = '<p class="empty">Pick someone else. Comparing with yourself only ever says “same type”.</p>';
    return;
  }
  const run = state.run;
  box.innerHTML = `<p class="empty">Reading @${esc(login)}’s commits…</p>`;
  if (fromForm) box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  try {
    const raw = await fetchProfile(login, {
      light: true,
      onStep: (n, info) => { if (n === 'wait') box.innerHTML = `<p class="empty">Hit GitHub’s search rate limit. Continuing in ${info}s…</p>`; },
    });
    if (run !== state.run) return;
    if (raw.user.type !== 'User') throw Object.assign(new Error(raw.user.type), { code: raw.user.type === 'Bot' ? 'bot' : 'org' });
    const b = buildResult(analyze(raw, { fallbackOffset: browserOffset() }));
    writeURL({ u: a.login, vs: b.login, tz: state.tz }, true);
    await showPair(a, b);
  } catch (err) {
    if (run !== state.run) return;
    const info = errorInfo(err, login);
    box.innerHTML = `<p class="form-error">${esc(info.title)}. ${esc(info.text)}</p>`;
  }
}

function pairHTML(a, b, c) {
  const side = (r) => `
    <div class="pair-side temp-${tempClass(r)}">
      <img data-avatar="${esc(r.login)}" data-src="${esc(avatarURL(r.user, 112))}" alt="" width="56" height="56">
      <span class="mono">@${esc(r.login)}</span>
      ${miniCode(r.code, 4)}
      <b>${esc(r.persona.name)}</b>
    </div>`;
  const bars = [['Type match', c.typeScore], ['Schedule', c.clockScore], ['Tech stack', c.langScore]];
  return `
    <div class="pair temp-${tempClass(a)}">
      <div class="pair-head">${side(a)}<span class="pair-x" aria-hidden="true">×</span>${side(b)}</div>
      <div class="pair-score"><span class="num">${c.total}</span><span>/ 100</span></div>
      <p class="pair-verdict">${esc(c.verdict)}</p>
      <p class="pair-advice">${esc(c.advice)}</p>
      <ul class="pair-lines">${c.lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>
      <ul class="pair-bars">${bars.map(([k, v]) => `
        <li><span>${k}</span><i class="track"><i style="width:${Math.round(v)}%"></i></i><b>${Math.round(v)}</b></li>`).join('')}
      </ul>
      <div class="card-frame">
        <img id="pair-img" alt="Compatibility card for ${esc(a.login)} and ${esc(b.login)}" hidden>
        <div class="card-skeleton" id="pair-skeleton">Drawing the compatibility card…</div>
      </div>
      <div class="share-actions"><button type="button" class="btn btn-primary" data-action="save-pair">Save compatibility card</button></div>
    </div>`;
}

// ---- errors -----------------------------------------------------------------------

function errorInfo(err, login) {
  const who = login ? `@${login}` : 'that account';
  switch (err?.code) {
    case 'not_found':
      return { pixel: '404', title: `Can’t find ${who}`, text: 'Check the spelling. GitHub usernames contain only letters, numbers and hyphens, and aren’t case-sensitive.' };
    case 'invalid':
      return { pixel: '???', title: 'That doesn’t look like a GitHub username', text: 'Usernames use letters, numbers and single hyphens, up to 39 characters. You can also paste a profile link.' };
    case 'rate_limit': {
      const min = Math.max(1, Math.ceil(((err.resetAt || Date.now()) - Date.now()) / 60000));
      return { pixel: '403', title: 'GitHub’s rate limit was hit', text: `Without a login, GitHub allows 60 requests an hour per network, and 10 searches a minute. It resets in about ${plural(min, 'minute')}. In a hurry? Add a GitHub token at the bottom of the page.`, token: true };
    }
    case 'bad_token':
      return { pixel: '401', title: 'That GitHub token doesn’t work', text: 'The token you saved is invalid or expired. Clear it, or add a new one.', token: true };
    case 'network':
    case 'timeout':
      return { pixel: 'NET', title: 'Can’t reach GitHub', text: 'Your connection to api.github.com is unreliable right now. Try again in a moment, or from another network.' };
    case 'org':
      return { pixel: 'ORG', title: ORG.name, text: ORG.desc };
    case 'bot':
      return { pixel: 'BOT', title: 'This is a bot account', text: 'Bots only have one personality: while (true) { work(); }. Try a human account.' };
    case 'demo_missing':
      return { pixel: '404', title: 'The preview doesn’t have that account', text: 'The preview only includes a few sample accounts. The live site works with any GitHub user.' };
    default:
      return { pixel: 'ERR', title: 'Something went wrong', text: String(err?.message || err || 'Unknown error') };
  }
}

function showError(err, login) {
  if (!err?.code) console.error(err);
  const info = errorInfo(err, login);
  $('#view-error').innerHTML = `
    <div class="wrap">
      <div class="error-view temp-NULL">
        <div class="code-grid">${gridSVG(buildGrid(info.pixel, { seed: info.pixel }), { label: info.pixel })}</div>
        <h1>${esc(info.title)}</h1>
        <p>${esc(info.text)}</p>
        <form class="search" data-form="search" autocomplete="off">
          <div class="search-box">
            <span class="search-prefix">github.com/</span>
            <label class="sr-only" for="retry-input">GitHub username</label>
            <input id="retry-input" name="login" value="${esc(login || '')}" spellcheck="false" autocapitalize="off" required>
          </div>
          <button type="submit" class="btn btn-primary">Try again</button>
        </form>
        <p class="form-error" hidden></p>
        <div class="footer-row">
          ${info.token && !DEMO ? '<button type="button" class="btn btn-ghost" data-action="token">Add a token</button>' : ''}
          <button type="button" class="btn btn-ghost" data-action="home">Back to home</button>
        </div>
      </div>
    </div>`;
  show('error');
  document.title = BASE_TITLE;
}

// ---- modal, toast -----------------------------------------------------------------

let lastFocus = null;

function openModal(html) {
  $('#modal-content').innerHTML = html;
  $('#modal').hidden = false;
  lastFocus = document.activeElement;
  $('#modal .modal-close').focus();
}

function closeModal() {
  $('#modal').hidden = true;
  lastFocus?.focus?.();
}

function openType(code) {
  const p = PERSONAS[code];
  if (!p) return;
  const t = temperamentOf(code);
  const partner = partnerOf(code);
  const nemesis = nemesisOf(code);
  openModal(`
    <div class="temp-${t} type-detail" style="display:grid;gap:14px">
      <div class="code-grid">${gridSVG(buildGrid(code, { seed: code }), { label: code })}</div>
      <h2>${p.name}</h2>
      <p class="persona-en">${codeNames(code).join(' · ')} · <b>${TEMPERAMENTS[t].name} · ${t}</b></p>
      <p class="persona-quote"><span class="prompt">$ git commit -m</span>“${esc(p.quote)}”</p>
      <p>${p.desc}</p>
      <dl class="traits">
        <div><dt>Superpower</dt><dd>${p.power}</dd></div>
        <div><dt>Fatal flaw</dt><dd>${p.weakness}</dd></div>
      </dl>
      <p class="small muted">Best match: <button type="button" class="link-btn" data-type="${partner}">${PERSONAS[partner].name} (${partner})</button>.
      Nemesis: <button type="button" class="link-btn" data-type="${nemesis}">${PERSONAS[nemesis].name} (${nemesis})</button>.</p>
    </div>`);
}

function openToken() {
  const has = !!getToken();
  openModal(`
    <h2>GitHub token</h2>
    <p class="small muted">Without a login, GitHub allows 60 requests an hour per network. A token raises that to 5,000. The token stays in your browser and is only ever sent to api.github.com.</p>
    <p class="small muted">Create one under GitHub Settings → Developer settings → Fine-grained tokens. It doesn’t need any permissions.</p>
    <form class="field" data-form="token" autocomplete="off">
      <label class="small" for="token-input">Token</label>
      <input id="token-input" type="password" placeholder="${has ? 'Saved. Enter a new one to replace it.' : 'github_pat_…'}">
      <div class="row">
        <button type="submit" class="btn btn-primary">Save</button>
        ${has ? '<button type="button" class="btn btn-ghost" data-action="clear-token">Clear saved token</button>' : ''}
      </div>
    </form>`);
}

let toastTimer = null;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 2400);
}

// ---- events -----------------------------------------------------------------------

document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-action], [data-type], [data-login], [data-scroll]');
  if (!t) return;
  if (t.tagName === 'A') e.preventDefault();
  if (t.dataset.scroll) {
    if ($('#view-home').hidden) go({});
    requestAnimationFrame(() => document.getElementById(t.dataset.scroll)?.scrollIntoView({ behavior: 'smooth' }));
    return;
  }
  if (t.dataset.login) { go({ u: t.dataset.login }); return; }
  if (t.dataset.type) { openType(t.dataset.type); return; }
  const r = state.result;
  switch (t.dataset.action) {
    case 'home': go({}); break;
    case 'save': saveBlob(state.cardBlob, `codebti-${r?.login}.png`); break;
    case 'save-pair': saveBlob(state.pairBlob, `codebti-${r?.login}-${state.pair?.b.login}.png`); break;
    case 'copy': copyText(shareText(r)); break;
    case 'share': nativeShare(); break;
    case 'vs': $('#vs')?.scrollIntoView({ behavior: 'smooth' }); $('#vs-input')?.focus({ preventScroll: true }); break;
    case 'token': openToken(); break;
    case 'clear-token': setToken(''); closeModal(); toast('Token cleared'); break;
    case 'close': closeModal(); break;
    default: break;
  }
});

document.addEventListener('submit', (e) => {
  const form = e.target.closest('form[data-form]');
  if (!form) return;
  e.preventDefault();
  const input = form.querySelector('input');
  if (form.dataset.form === 'token') {
    if (input.value.trim()) { setToken(input.value); toast('Token saved'); }
    closeModal();
    return;
  }
  const errorEl = form.nextElementSibling?.classList.contains('form-error') ? form.nextElementSibling : null;
  const login = parseLogin(input.value);
  let problem = '';
  if (!login) problem = 'That doesn’t look like a GitHub username. Use letters, numbers and single hyphens.';
  else if (DEMO && !DEMO_ACCOUNTS.some(([l]) => l === login.toLowerCase())) problem = 'The preview only works with the sample accounts. Try one of the buttons.';
  if (errorEl) { errorEl.textContent = problem; errorEl.hidden = !problem; }
  if (problem) { input.focus(); return; }
  if (form.dataset.form === 'vs') runPair(login);
  else go({ u: login });
});

document.addEventListener('change', (e) => {
  if (e.target.id !== 'tz-select') return;
  applyTz(e.target.value === 'auto' ? null : Number(e.target.value));
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !$('#modal').hidden) closeModal();
});

addEventListener('popstate', () => route());

onQuota((q) => {
  const parts = [];
  if (q.core) parts.push(`API ${q.core.remaining}/${q.core.limit}`);
  if (q.search) parts.push(`search ${q.search.remaining}/${q.search.limit}`);
  $('#quota').textContent = parts.length ? `GitHub API requests left: ${parts.join(' · ')}` : '';
});

// ---- start --------------------------------------------------------------------------

if (DEMO) {
  $('#demo-banner').hidden = false;
  $('#token-btn').hidden = true;
}
if (SITE.repo) {
  const link = $('#repo-link');
  link.href = SITE.repo;
  link.hidden = false;
}
renderHome();
startHero();
route();
