import { test } from 'node:test';
import assert from 'node:assert/strict';

import { parseGitDate, inferOffset, voteOffset, isLazy, analyze, localParts } from '../js/analyze.js';
import { buildResult, compat, BADGES } from '../js/persona.js';
import { PERSONAS, partnerOf, nemesisOf, temperamentOf, AXES } from '../js/content.js';
import { fetchProfile, parseLogin, GitHubError } from '../js/github.js';
import { buildGrid, textColumns, GLYPHS } from '../js/pixel.js';
import { NOW, LOGINS, mockFetch } from './fixtures.mjs';

async function resultFor(login, opts) {
  mockFetch(opts);
  const raw = await fetchProfile(login, { useCache: false });
  const f = analyze(raw, { now: NOW, fallbackOffset: 480 });
  return { raw, f, r: buildResult(f) };
}

test('parseGitDate keeps the author offset', () => {
  const p = parseGitDate('2024-05-01T02:13:09.000+08:00');
  assert.equal(p.offset, 480);
  assert.equal(new Date(p.utc).toISOString(), '2024-04-30T18:13:09.000Z');
  assert.equal(localParts(p.utc, p.offset).hour, 2);
  assert.equal(parseGitDate('2024-05-01T02:13:09Z').offset, 0);
  assert.equal(parseGitDate('2019-03-03T00:37:25-05:30').offset, -330);
  assert.equal(parseGitDate('nope'), null);
});

test('voteOffset prefers a consistent non-zero home offset', () => {
  const mk = (off) => ({ offset: off });
  assert.equal(voteOffset([mk(480), mk(480), mk(0), mk(0), mk(0)]).offset, 480);
  assert.equal(voteOffset([mk(0), mk(0), mk(0)]).offset, 0);
  assert.equal(voteOffset([], -300).offset, -300);
  assert.equal(voteOffset([], -300).source, 'guess');
});

test('inferOffset ignores agent clocks when AI commits dominate', () => {
  const c = (offset, ai) => ({ p: { offset }, ai });
  const agentHeavy = [c(-240, true), c(-240, true), c(-240, true), c(-240, true), c(480, false)];
  const tz = inferOffset(agentHeavy, 480);
  assert.equal(tz.offset, 480);
  assert.equal(tz.reason, 'ai');
  assert.equal(tz.uniform, true);
  // With enough human commits, only those vote.
  const mixed = [c(-240, true), c(-240, true), c(-240, true), c(-240, true), c(60, false), c(60, false), c(60, false)];
  assert.equal(inferOffset(mixed, 480).offset, 60);
});

test('agent-heavy account is read in the viewer time zone, and can be overridden', async () => {
  const { f, r } = await resultFor('demo-agent');
  assert.equal(f.tz.source, 'guess');
  assert.equal(f.tz.reason, 'ai');
  assert.equal(f.tz.offset, 480);
  assert.ok(f.time.lateNight > 0.7, `lateNight ${f.time.lateNight}`);
  assert.equal(r.code[3], 'P');
  assert.ok(r.badges.some((b) => b.id === 'ai'));

  const forced = analyze((await resultFor('demo-agent')).raw, { now: NOW, fallbackOffset: 480, forceOffset: -240 });
  assert.equal(forced.tz.source, 'manual');
  assert.ok(forced.time.lateNight < 0.1, `forced lateNight ${forced.time.lateNight}`);
  assert.ok(forced.time.hours.slice(11, 14).reduce((a, b) => a + b, 0) === forced.time.n);
});

// Chinese inputs check that commit messages written in Chinese are understood too.
test('isLazy spots low-effort commit messages', () => {
  for (const s of ['update', 'Update README.md', 'fix', '修改', '...', 'aaa', '1', 'wip', 'Add files via upload', '🎉']) {
    assert.ok(isLazy(s), s);
  }
  for (const s of ['feat(parser): support unicode escapes', 'Fix race in writeback path', '修复登录态过期后的跳转错误']) {
    assert.ok(!isLazy(s), s);
  }
});

test('parseLogin accepts usernames, @handles and profile links', () => {
  assert.equal(parseLogin('torvalds'), 'torvalds');
  assert.equal(parseLogin(' @gaearon '), 'gaearon');
  assert.equal(parseLogin('https://github.com/yyx990803/vue'), 'yyx990803');
  assert.equal(parseLogin('bad--name'), null);
  assert.equal(parseLogin('-x'), null);
  assert.equal(parseLogin(''), null);
});

const EXPECTED = {
  'demo-night-owl': 'INTP',
  'demo-vibe-coder': 'ISFP',
  'demo-maintainer': 'ESTJ',
  'demo-pit-digger': 'INFP',
  'demo-nine-to-five': 'ISTJ',
  'demo-hype': 'ENFP',
};

for (const [login, code] of Object.entries(EXPECTED)) {
  test(`${login} is typed as ${code}`, async () => {
    const { r } = await resultFor(login);
    const detail = r.axes.map((a) => `${a.letter}${a.pct}(${a.raw?.toFixed(2)})`).join(' ');
    assert.equal(r.code, code, detail);
    assert.equal(r.kind, 'persona');
    assert.ok(r.persona.name);
    for (const a of r.axes) {
      assert.ok(a.pct >= 51 && a.pct <= 99);
      assert.ok(a.evidence.length >= 1, `${a.key} has evidence`);
    }
  });
}

test('night owl: local hours come from the commit offsets', async () => {
  const { f, r } = await resultFor('demo-night-owl');
  assert.equal(f.tz.offset, 480);
  assert.ok(f.time.lateNight > 0.6, `lateNight ${f.time.lateNight}`);
  assert.ok(r.badges.some((b) => b.id === 'night' || b.id === 'vampire'));
  assert.ok(f.time.latest.hour < 5);
});

test('forged commits on famous accounts are dropped', async () => {
  const { raw, f, r } = await resultFor('demo-legend');
  assert.equal(raw.commits.length, 100, 'future-dated forgeries are excluded by the query');
  assert.equal(f.sample.commits, 40);
  assert.equal(f.tz.offset, -480);
  const ids = r.badges.map((b) => b.id);
  for (const id of ['star10k', 'followers10k', 'founder', 'signoff']) assert.ok(ids.includes(id), id);
  assert.ok(!ids.includes('star1k'), 'only the top badge of a group');
});

test('AI co-authored commits earn the AI badge', async () => {
  const { f, r } = await resultFor('demo-ai-pair');
  assert.ok(f.msgs.ai > 0.5);
  const ids = r.badges.map((b) => b.id);
  assert.ok(ids.includes('ai'));
  assert.ok(ids.includes('aidev'));
});

test('empty accounts become the ghost type', async () => {
  const { r } = await resultFor('demo-ghost');
  assert.equal(r.kind, 'ghost');
  assert.equal(r.code, 'NULL');
});

test('organizations stop after the profile request', async () => {
  const calls = mockFetch();
  const raw = await fetchProfile('demo-org', { useCache: false });
  assert.equal(raw.user.type, 'Organization');
  assert.equal(calls.length, 1);
});

test('unknown users raise not_found, rate limits raise rate_limit', async () => {
  mockFetch();
  await assert.rejects(fetchProfile('nobody-here-123', { useCache: false }), (e) => e instanceof GitHubError && e.code === 'not_found');
  mockFetch({ rateLimited: true });
  await assert.rejects(fetchProfile('demo-hype', { useCache: false }), (e) => e.code === 'rate_limit' && e.resetAt > Date.now());
});

test('request budget stays small', async () => {
  const calls = mockFetch();
  await fetchProfile('demo-maintainer', { useCache: false });
  const core = calls.filter((c) => !c.includes('/search/')).length;
  const search = calls.filter((c) => c.includes('/search/')).length;
  assert.ok(core <= 4, `core ${core}`);
  assert.equal(search, 3);
});

test('badge texts never leak undefined or NaN', async () => {
  for (const login of LOGINS) {
    const { r } = await resultFor(login);
    for (const b of r.badges) assert.doesNotMatch(b.text, /undefined|NaN|null/, `${login}:${b.id}`);
    for (const a of r.axes) for (const e of a.evidence) assert.doesNotMatch(e, /undefined|NaN|null/, `${login}:${a.key}`);
  }
});

test('all 16 personas are written and relations are consistent', () => {
  const codes = Object.keys(PERSONAS);
  assert.equal(codes.length, 16);
  for (const code of codes) {
    const p = PERSONAS[code];
    for (const k of ['name', 'tagline', 'desc', 'quote', 'power', 'weakness', 'partnerWhy', 'nemesisWhy']) {
      assert.ok(p[k], `${code}.${k}`);
    }
    assert.equal(partnerOf(partnerOf(code)), code);
    assert.equal(nemesisOf(nemesisOf(code)), code);
    assert.ok(PERSONAS[partnerOf(code)] && PERSONAS[nemesisOf(code)]);
    assert.ok(['NT', 'NF', 'SJ', 'SP'].includes(temperamentOf(code)));
  }
  assert.equal(Object.keys(AXES).length, 4);
  assert.equal(new Set(BADGES.map((b) => b.id)).size, BADGES.length);
});

test('compatibility is bounded and recognises best matches', async () => {
  const a = (await resultFor('demo-night-owl')).r;
  const b = (await resultFor('demo-maintainer')).r;
  const c = compat(a, b);
  assert.ok(c.total >= 0 && c.total <= 100);
  assert.ok(c.lines.length >= 2);
  const self = compat(a, a);
  assert.equal(self.relation, 'same');
  assert.ok(self.total > c.total);
  const fake = { ...b, code: partnerOf(a.code), persona: PERSONAS[partnerOf(a.code)] };
  assert.equal(compat(a, fake).relation, 'partner');
});

test('analysis survives sparse and malformed data', () => {
  const raw = {
    user: { login: 'x', type: 'User', followers: 0, following: 0, publicRepos: 1, createdAt: '2020-01-01T00:00:00Z' },
    repos: [{ name: 'a', fork: false, desc: '', lang: null, stars: 0, forks: 0, size: 0, createdAt: 'bad', pushedAt: null, topics: [] }],
    events: [{ type: 'PushEvent', at: 'bad', repo: 'x/a' }],
    commits: [{ sha: '1', date: 'garbage', msg: null }, { sha: '2', date: '2026-01-01T03:00:00+08:00', msg: 'fix', repo: 'x/a', owner: 'x', committer: 'x' }],
  };
  const r = buildResult(analyze(raw, { now: NOW }));
  assert.equal(r.code.length, 4);
});

test('pixel font covers the type letters and renders 7 rows', () => {
  for (const ch of 'EINSTFJPUL0123456789?') assert.ok(GLYPHS[ch], ch);
  for (const g of Object.values(GLYPHS)) {
    assert.equal(g.length, 7);
    g.forEach((row) => assert.equal(row.length, 5));
  }
  assert.equal(textColumns('INTP').length, 23);
  const grid = buildGrid('INTP', { cols: 30 });
  assert.equal(grid.length, 30);
  assert.ok(grid.every((col) => col.length === 7));
});
