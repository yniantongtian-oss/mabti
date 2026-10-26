import { SITE } from './config.js';
import { fetchProfile, parseLogin, getToken, setToken, onQuota, isDemo } from './github.js';
import { analyze } from './analyze.js';
import { buildResult, compat } from './persona.js';
import { AXES, PERSONAS, TEMPERAMENTS, ORG, temperamentOf, partnerOf, nemesisOf } from './content.js';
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

const FAMOUS = ['torvalds', 'yyx990803', 'ruanyf', 'karpathy', 'antirez', 'gaearon'];
const DEMO_ACCOUNTS = [
  ['demo-night-owl', '夜猫子'], ['demo-vibe-coder', 'Vibe Coder'], ['demo-maintainer', '维护者'],
  ['demo-pit-digger', '开坑王'], ['demo-nine-to-five', '准点下班'], ['demo-hype', '气氛组'], ['demo-ai-pair', 'AI 搭子'],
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
  [720, '奥克兰'], [600, '悉尼'], [540, '东京、首尔'], [480, '北京、台北、新加坡'], [420, '曼谷、雅加达'],
  [330, '印度'], [240, '迪拜'], [180, '莫斯科'], [120, '柏林、巴黎（夏令时）'], [60, '柏林、巴黎（冬令时）、伦敦（夏令时）'],
  [0, '伦敦（冬令时）'], [-180, '圣保罗'], [-240, '纽约（夏令时）'], [-300, '纽约（冬令时）'],
  [-420, '旧金山（夏令时）'], [-480, '旧金山（冬令时）'], [-600, '夏威夷'],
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
  return `我的码BTI是 ${r.code}「${r.persona.name}」：${r.persona.tagline}${link ? ` 测测你的 → ${link}` : ''}`;
}

const profileURL = (login) => `https://github.com/${encodeURIComponent(login)}`;
const repoURL = (login, name) => `${profileURL(login)}/${encodeURIComponent(name)}`;

function tzLabel(tz) {
  const t = tzText(tz.offset);
  if (tz.source === 'manual') return `时区 ${t}（手动选择）`;
  if (tz.source === 'guess' && tz.reason === 'ai') return `大部分提交由 AI 合作完成，时区按你的浏览器估计为 ${t}`;
  if (tz.source === 'guess') return `时区按你的浏览器估计为 ${t}`;
  return `时区 ${t}（按提交记录推断）`;
}

const ageText = (y) => (y < 1 ? '不到 1 年' : `${Math.floor(y)} 年`);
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
  if (DEMO) $('#try-label').textContent = '示例账号：';

  $('#axes-grid').innerHTML = Object.values(AXES).map((a) => `
    <div class="axis-card">
      <div class="axis-letters">${miniCode(a.first, 6)}<span>/</span>${miniCode(a.second, 6)}</div>
      <h3>${a.title}：${a.firstName}还是${a.secondName}</h3>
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
  body.innerHTML = `<div class="term-line cmd"><span class="lbl"><b>$</b> mabti analyze ${esc(login)}</span></div>`;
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
  const LABELS = { repos: '拉取公开仓库', events: '翻看最近动态', commits: '检索提交记录' };
  return {
    step(name, info) {
      const [key, phase] = name.split(':');
      if (name === 'cache') set('cache', '读取本地缓存', 'ok');
      else if (name === 'user') set('user', '读取主页资料', '…');
      else if (name === 'user:done') {
        set('user', '读取主页资料', 'ok');
        if (info?.type === 'User') Object.entries(LABELS).forEach(([k, l]) => set(k, l, '…'));
      } else if (LABELS[key] && phase === 'done') set(key, LABELS[key], `${info.length} ${key === 'repos' ? '个' : '条'}`);
      else if (LABELS[key] && phase === 'fail') set(key, LABELS[key], '跳过', true);
      else if (name === 'wait') set('wait', `搜索接口限流，等待 ${info} 秒`, '…', true);
      else if (name === 'analyze') set('analyze', '统计深夜提交、数 fix、找 typo', '…');
    },
    async done(r) {
      set('analyze', '统计深夜提交、数 fix、找 typo', 'ok');
      await sleep(Math.max(0, 900 - (performance.now() - started)));
      set('result', '鉴定结果', r.code);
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
        <nav class="report-nav"><button type="button" class="link-btn" data-action="home">← 测测别人</button></nav>
        <div class="report-body">
          ${headHTML(r)}
          <aside class="share" aria-label="分享卡片">${shareHTML(r)}</aside>
          <div class="report-rest">
            ${aboutHTML(r)}${badgesHTML(r)}${clockHTML(r)}${langsHTML(r)}${wordsHTML(r)}${timelineHTML(r)}${vsHTML(r)}${noteHTML(r)}
          </div>
        </div>
      </div>
    </div>`;
  show('report');
  document.title = `${r.user.login} 的码BTI：${r.code}「${r.persona.name}」`;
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
  const tempName = r.kind === 'persona' ? `${r.temperament.name} · ${r.temp}` : '空指针';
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
      <div class="code-grid">${gridSVG(buildGrid(r.code, { seed: u.login }), { label: `码BTI 类型 ${r.code}` })}</div>
      <h1 class="persona-name" tabindex="-1">${esc(p.name)}</h1>
      <p class="persona-en">${esc(p.en)} · <b>${esc(tempName)}</b></p>
      <p class="persona-quote"><span class="prompt">$ git commit -m</span>“${esc(p.quote)}”</p>
      ${r.lowData ? '<p class="lowdata">公开数据比较少，这份鉴定把握不大。多写点公开代码，过段时间再来测一次。</p>' : ''}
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
          <span class="axis-result"><b>${a.letter}</b>${a.name}<span class="mono">${a.pct}%</span>${a.low ? '<span class="low">数据较少</span>' : ''}</span>
        </div>
        <div class="axis-meter" role="img" aria-label="${a.firstName} ${a.pctFirst}%，${a.secondName} ${100 - a.pctFirst}%">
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
        <img id="card-img" alt="${esc(r.login)} 的码BTI 分享卡片：${r.code} ${esc(r.persona.name)}" hidden>
        <div class="card-skeleton" id="card-skeleton">正在生成卡片…</div>
      </div>
      <div class="share-actions">
        <button type="button" class="btn btn-primary" data-action="save"${DEMO ? ' hidden' : ''}>保存图片</button>
        <button type="button" class="btn btn-ghost" data-action="copy">复制链接</button>
        <button type="button" class="btn btn-ghost" data-action="vs">和朋友合盘</button>
        <button type="button" class="btn btn-ghost" data-action="share" hidden>分享</button>
      </div>
      <p class="share-hint">${DEMO ? '预览版不能直接下载，右键或长按卡片可以另存图片。' : `${coarse ? '长按卡片保存，' : ''}发到朋友圈、小红书或群聊。`}</p>
    </div>`;
}

function aboutHTML(r) {
  const p = r.persona;
  if (r.kind !== 'persona') {
    return `<section class="sec"><div class="sec-head"><h2>人格解读</h2></div><p class="lead">${esc(p.desc)}</p></section>`;
  }
  const rel = (code, label, why) => `
    <button type="button" class="rel-card temp-${temperamentOf(code)}" data-type="${code}">
      <span class="rel-label">${label} · ${code}</span>${miniCode(code, 4)}
      <b>${PERSONAS[code].name}</b><span class="why">${esc(why)}</span>
    </button>`;
  return `
    <section class="sec">
      <div class="sec-head"><h2>人格解读</h2><span class="sec-src">${r.temperament.name}：${r.temperament.blurb}</span></div>
      <p class="lead">${esc(p.desc)}</p>
      <dl class="traits">
        <div><dt>超能力</dt><dd>${esc(p.power)}</dd></div>
        <div><dt>致命弱点</dt><dd>${esc(p.weakness)}</dd></div>
      </dl>
      <div class="rel">${rel(r.partner, '最佳搭档', p.partnerWhy)}${rel(r.nemesis, '天敌', p.nemesisWhy)}</div>
    </section>`;
}

function badgesHTML(r) {
  const list = r.badges.map((b) => `
    <li class="badge">
      <span class="badge-icon" aria-hidden="true">${b.icon}</span>
      <span class="badge-name">${esc(b.name)}<span class="tier tier-${b.tier}">${b.tier}</span></span>
      <p>${esc(b.text)}</p>
    </li>`).join('');
  return `
    <section class="sec">
      <div class="sec-head"><h2>成就徽章</h2><span class="sec-src">解锁 ${r.badges.length} 枚</span></div>
      ${list ? `<ul class="badge-list">${list}</ul>` : '<p class="empty">还没有解锁徽章，多写点公开代码再来吧。</p>'}
    </section>`;
}

function clockHTML(r) {
  const t = r.f.time;
  if (!t.n) {
    return '<section class="sec"><div class="sec-head"><h2>代码生物钟</h2></div><p class="empty">没有找到可以分析的公开提交。</p></section>';
  }
  const src = { commits: `最近 ${t.n} 条提交`, events: `近 90 天 ${t.n} 条动态`, mixed: `${t.n} 条提交和动态` }[t.source];
  const clock = (x) => `${pad2(x.hour)}:${pad2(x.minute)}`;
  const facts = [['最活跃的时候', `${WEEKDAYS[t.peakDay]} · ${hourLabel(t.peakHour)}`]];
  if (t.latest) facts.push(['最晚的一次提交', `${clock(t.latest)} <code>${esc(trim(t.latest.msg, 48))}</code>`]);
  if (t.earliest && t.earliest.utc !== t.latest?.utc) facts.push(['最早的一次提交', `${clock(t.earliest)} <code>${esc(trim(t.earliest.msg, 48))}</code>`]);
  facts.push(['深夜提交（22–5 点）', pct(t.lateNight)], ['周末提交', pct(t.weekend)]);
  if (t.source === 'commits' && t.streak > 1) facts.push(['最长连续提交', `${t.streak} 天`]);
  return `
    <section class="sec">
      <div class="sec-head"><h2>代码生物钟</h2><span class="sec-src">${src}</span></div>
      ${tzPickerHTML(r.f.tz)}
      <div class="charts-2">
        <figure class="chart">${hourBars(t.hours, t.peakHour)}<figcaption>每小时提交次数，灰底是深夜</figcaption></figure>
        <figure class="chart">${weekGrid(t.grid)}<figcaption>星期 × 小时，颜色越深提交越多</figcaption></figure>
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
      <p class="tz-note">${esc(tzLabel(tz))}。时间不对的话，换个时区：</p>
      <label class="sr-only" for="tz-select">按哪个时区统计</label>
      <select id="tz-select">
        <option value="auto"${state.tz == null ? ' selected' : ''}>自动推断</option>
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
      <div class="sec-head"><h2>技术成分</h2><span class="sec-src">${repo.own} 个原创仓库 · ${repo.distinctLangs} 种语言</span></div>
      <p class="lang-title">主力语言 <b>${esc(r.lang.name)}</b>，江湖人称「${esc(r.lang.title)}」</p>
      ${langBar(repo.langs)}
      ${top ? `<ol class="top-repos">${top}</ol>` : ''}
    </section>`;
}

function wordsHTML(r) {
  const m = r.f.msgs;
  if (m.topWords.length < 3) return '';
  const notes = [];
  if (m.lazyTop[0]) notes.push(`写得最多的一句提交信息是「${esc(m.lazyTop[0].word)}」，一共 ${m.lazyTop[0].count} 次。`);
  if (m.aiCount) {
    const skipped = m.n < m.total - m.merges;
    notes.push(`有 ${m.aiCount} 条提交署名了 AI 合作者${skipped ? '，这些没有计入提交风格的分析' : ''}。`);
  }
  return `
    <section class="sec">
      <div class="sec-head"><h2>commit 口头禅</h2><span class="sec-src">提交信息里出现最多的词</span></div>
      <ul class="words">${m.topWords.map((w) => `<li>${esc(w.word)}<b>×${w.count}</b></li>`).join('')}</ul>
      ${notes.map((n) => `<p class="note-line">${n}</p>`).join('')}
    </section>`;
}

function timelineHTML(r) {
  const f = r.f;
  const u = r.user;
  const items = [[u.createdAt?.slice(0, 10) || '', `加入 GitHub，码龄 ${ageText(f.prof.ageYears)}`]];
  if (f.first) items.push([f.first.day, `已知最早的一次提交：<code>${esc(trim(f.first.msg, 60))}</code>（${esc(f.first.repo)}）`]);
  items.sort((a, b) => a[0].localeCompare(b[0]));
  const now = [`${fmtNum(u.publicRepos)} 个公开仓库`, `${fmtNum(f.repo.stars)} 个 Star`, `${fmtNum(u.followers)} 位关注者`];
  if (f.collab.mergedPRs != null) now.push(`给别人的项目合并了 ${fmtNum(f.collab.mergedPRs)} 个 PR`);
  items.push([today(), now.join(' · ')]);
  return `
    <section class="sec">
      <div class="sec-head"><h2>时光机</h2></div>
      <ul class="timeline">${items.map(([t, s]) => `<li><time>${esc(t)}</time><span>${s}</span></li>`).join('')}</ul>
    </section>`;
}

function vsHTML() {
  return `
    <section class="sec" id="vs">
      <div class="sec-head"><h2>和朋友合盘</h2><span class="sec-src">人格、生物钟和技术栈的契合度</span></div>
      <form class="search" data-form="vs" autocomplete="off">
        <div class="search-box">
          <span class="search-prefix">github.com/</span>
          <label class="sr-only" for="vs-input">朋友的 GitHub 用户名</label>
          <input id="vs-input" name="login" placeholder="朋友的用户名" spellcheck="false" autocapitalize="off" required>
        </div>
        <button type="submit" class="btn btn-primary">合盘</button>
      </form>
      <p class="form-error" hidden></p>
      <div class="vs-result" id="vs-result"></div>
    </section>`;
}

function noteHTML(r) {
  const s = r.f.sample;
  let text = `这份报告基于 ${s.commits} 条公开提交、${s.events} 条近 90 天的公开动态和 ${s.repos} 个公开仓库，全部在你的浏览器里计算。`;
  if (s.droppedCommits > 0) text += `另有 ${s.droppedCommits} 条提交像是别人冒名的，已忽略。`;
  if (r.f.partial.length) text += '有部分数据没能取到，结果可能不完整。';
  text += `${tzLabel(r.f.tz)}。结果仅供娱乐。`;
  return `<p class="data-note">${esc(text)}</p>`;
}

// ---- share card -------------------------------------------------------------------

async function drawCard(r) {
  const img = $('#card-img');
  const skeleton = $('#card-skeleton');
  const url = shareURL(r.login);
  const caption = DEMO ? '扫码测测你的码BTI' : undefined;
  const run = state.run;
  let blob = null;
  try {
    blob = await canvasToBlob(await renderCard(r, { url, caption }));
  } catch {
    // A cross-origin avatar can taint the canvas; draw an identicon instead.
    try { blob = await canvasToBlob(await renderCard({ ...r, user: { ...r.user, avatar: '' } }, { url, caption })); } catch (err) { console.error(err); }
  }
  if (run !== state.run || !img) return;
  if (!blob) { skeleton.textContent = '卡片生成失败，直接截图分享也可以'; return; }
  state.cardBlob = blob;
  img.src = URL.createObjectURL(blob);
  img.hidden = false;
  skeleton.hidden = true;
}

function saveBlob(blob, name) {
  if (!blob) { toast('卡片还在生成，稍等一下'); return; }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  if (coarse) toast('没有自动下载的话，长按卡片图片保存');
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast('已复制，去粘贴给朋友吧');
  } catch {
    openModal(`
      <h2>复制这段文字</h2>
      <label class="sr-only" for="copy-box">分享文字</label>
      <input id="copy-box" type="text" readonly value="${esc(text)}">
      <p class="small muted">已经帮你选中了，按 Ctrl+C 或长按复制。</p>`);
    const box = $('#copy-box');
    box.focus();
    box.select();
  }
}

async function nativeShare() {
  const r = state.result;
  const text = shareText(r);
  const file = state.cardBlob && new File([state.cardBlob], `mabti-${r.login}.png`, { type: 'image/png' });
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
    box.innerHTML = '<p class="empty">换个人吧，和自己合盘只会得到"同一种人格"。</p>';
    return;
  }
  const run = state.run;
  box.innerHTML = `<p class="empty">正在读取 @${esc(login)} 的提交记录…</p>`;
  if (fromForm) box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  try {
    const raw = await fetchProfile(login, {
      light: true,
      onStep: (n, info) => { if (n === 'wait') box.innerHTML = `<p class="empty">GitHub 搜索接口限流，${info} 秒后自动继续…</p>`; },
    });
    if (run !== state.run) return;
    if (raw.user.type !== 'User') throw Object.assign(new Error(raw.user.type), { code: raw.user.type === 'Bot' ? 'bot' : 'org' });
    const b = buildResult(analyze(raw, { fallbackOffset: browserOffset() }));
    writeURL({ u: a.login, vs: b.login, tz: state.tz }, true);
    await showPair(a, b);
  } catch (err) {
    if (run !== state.run) return;
    const info = errorInfo(err, login);
    box.innerHTML = `<p class="form-error">${esc(info.title)}。${esc(info.text)}</p>`;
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
  const bars = [['人格契合', c.typeScore], ['生物钟', c.clockScore], ['技术栈', c.langScore]];
  return `
    <div class="pair temp-${tempClass(a)}">
      <div class="pair-head">${side(a)}<span class="pair-x" aria-hidden="true">×</span>${side(b)}</div>
      <div class="pair-score"><span class="num">${c.total}</span><span>分</span></div>
      <p class="pair-verdict">${esc(c.verdict)}</p>
      <p class="pair-advice">${esc(c.advice)}</p>
      <ul class="pair-lines">${c.lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>
      <ul class="pair-bars">${bars.map(([k, v]) => `
        <li><span>${k}</span><i class="track"><i style="width:${Math.round(v)}%"></i></i><b>${Math.round(v)}</b></li>`).join('')}
      </ul>
      <div class="card-frame">
        <img id="pair-img" alt="${esc(a.login)} 和 ${esc(b.login)} 的合盘卡片" hidden>
        <div class="card-skeleton" id="pair-skeleton">正在生成合盘卡片…</div>
      </div>
      <div class="share-actions"><button type="button" class="btn btn-primary" data-action="save-pair">保存合盘卡片</button></div>
    </div>`;
}

// ---- errors -----------------------------------------------------------------------

function errorInfo(err, login) {
  const who = login ? `@${login}` : '这个账号';
  switch (err?.code) {
    case 'not_found':
      return { pixel: '404', title: `找不到 ${who}`, text: '检查一下拼写。GitHub 用户名只包含字母、数字和连字符，不区分大小写。' };
    case 'invalid':
      return { pixel: '???', title: '这不像 GitHub 用户名', text: '用户名只能包含字母、数字和单个连字符，最长 39 个字符。也可以直接粘贴主页链接。' };
    case 'rate_limit': {
      const min = Math.max(1, Math.ceil(((err.resetAt || Date.now()) - Date.now()) / 60000));
      return { pixel: '403', title: 'GitHub 接口限流了', text: `没登录时，GitHub 每小时只给每个网络 60 次调用，搜索每分钟 10 次。大约 ${min} 分钟后恢复；着急的话，在页面底部填一个 GitHub Token。`, token: true };
    }
    case 'bad_token':
      return { pixel: '401', title: 'GitHub Token 无效', text: '你保存的 Token 无效或已过期。清除它，或者换一个新的。', token: true };
    case 'network':
    case 'timeout':
      return { pixel: 'NET', title: '连不上 GitHub', text: '当前网络访问 api.github.com 不太稳定。稍后重试，或者换个网络。' };
    case 'org':
      return { pixel: 'ORG', title: ORG.name, text: ORG.desc };
    case 'bot':
      return { pixel: 'BOT', title: '这是一个机器人账号', text: '机器人的人格只有一种：while (true) { work(); }。换一个真人账号试试吧。' };
    case 'demo_missing':
      return { pixel: '404', title: '预览版没有这个账号', text: '预览版只内置了几个示例账号。部署到 GitHub Pages 之后，可以测任意 GitHub 用户。' };
    default:
      return { pixel: 'ERR', title: '出了点问题', text: String(err?.message || err || '未知错误') };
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
            <label class="sr-only" for="retry-input">GitHub 用户名</label>
            <input id="retry-input" name="login" value="${esc(login || '')}" spellcheck="false" autocapitalize="off" required>
          </div>
          <button type="submit" class="btn btn-primary">重新鉴定</button>
        </form>
        <p class="form-error" hidden></p>
        <div class="footer-row">
          ${info.token && !DEMO ? '<button type="button" class="btn btn-ghost" data-action="token">设置 Token</button>' : ''}
          <button type="button" class="btn btn-ghost" data-action="home">回到首页</button>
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
      <p class="persona-en">${p.en} · <b>${TEMPERAMENTS[t].name} · ${t}</b></p>
      <p class="persona-quote"><span class="prompt">$ git commit -m</span>“${esc(p.quote)}”</p>
      <p>${p.desc}</p>
      <dl class="traits">
        <div><dt>超能力</dt><dd>${p.power}</dd></div>
        <div><dt>致命弱点</dt><dd>${p.weakness}</dd></div>
      </dl>
      <p class="small muted">最佳搭档：<button type="button" class="link-btn" data-type="${partner}">${PERSONAS[partner].name}（${partner}）</button>
      天敌：<button type="button" class="link-btn" data-type="${nemesis}">${PERSONAS[nemesis].name}（${nemesis}）</button></p>
    </div>`);
}

function openToken() {
  const has = !!getToken();
  openModal(`
    <h2>GitHub Token</h2>
    <p class="small muted">没登录时，GitHub 每小时只给每个网络 60 次调用。填一个 Token 可以提高到每小时 5000 次。Token 只保存在你的浏览器里，只会发给 api.github.com。</p>
    <p class="small muted">在 GitHub 的 Settings → Developer settings → Fine-grained tokens 里新建一个，不需要勾选任何权限。</p>
    <form class="field" data-form="token" autocomplete="off">
      <label class="small" for="token-input">Token</label>
      <input id="token-input" type="password" placeholder="${has ? '已保存。输入新的会覆盖' : 'github_pat_…'}">
      <div class="row">
        <button type="submit" class="btn btn-primary">保存</button>
        ${has ? '<button type="button" class="btn btn-ghost" data-action="clear-token">清除已保存的 Token</button>' : ''}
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
    case 'save': saveBlob(state.cardBlob, `mabti-${r?.login}.png`); break;
    case 'save-pair': saveBlob(state.pairBlob, `mabti-${r?.login}-${state.pair?.b.login}.png`); break;
    case 'copy': copyText(shareText(r)); break;
    case 'share': nativeShare(); break;
    case 'vs': $('#vs')?.scrollIntoView({ behavior: 'smooth' }); $('#vs-input')?.focus({ preventScroll: true }); break;
    case 'token': openToken(); break;
    case 'clear-token': setToken(''); closeModal(); toast('已清除 Token'); break;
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
    if (input.value.trim()) { setToken(input.value); toast('Token 已保存'); }
    closeModal();
    return;
  }
  const errorEl = form.nextElementSibling?.classList.contains('form-error') ? form.nextElementSibling : null;
  const login = parseLogin(input.value);
  let problem = '';
  if (!login) problem = '这不像 GitHub 用户名。只能包含字母、数字和单个连字符。';
  else if (DEMO && !DEMO_ACCOUNTS.some(([l]) => l === login.toLowerCase())) problem = '预览版只能测内置的示例账号，点上面的按钮试试。';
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
  if (q.core) parts.push(`接口 ${q.core.remaining}/${q.core.limit}`);
  if (q.search) parts.push(`搜索 ${q.search.remaining}/${q.search.limit}`);
  $('#quota').textContent = parts.length ? `GitHub API 剩余额度：${parts.join(' · ')}` : '';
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
