// GitHub REST client. Runs in the visitor's browser: requests go straight to
// api.github.com with the visitor's own (unauthenticated) rate limit, so the site
// needs no server. A personal token can be added to raise the limit.

const API = 'https://api.github.com';
const CACHE_PREFIX = 'mabti:cache:v1:';
const CACHE_TTL = 6 * 60 * 60 * 1000;
const CACHE_MAX = 12;
const TOKEN_KEY = 'mabti:token';
const LOGIN_RE = /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i;

const DEMO = typeof document !== 'undefined' &&
  !!document.querySelector('meta[name="mabti-mode"][content="demo"]');
export const isDemo = () => DEMO;

export class GitHubError extends Error {
  constructor(code, message, extra = {}) {
    super(message || code);
    this.name = 'GitHubError';
    this.code = code;
    Object.assign(this, extra);
  }
}

// Accepts "torvalds", "@torvalds" or "https://github.com/torvalds/linux".
export function parseLogin(input) {
  let s = String(input || '').trim();
  s = s.replace(/^https?:\/\//i, '').replace(/^(www\.)?github\.com\//i, '').replace(/^@/, '');
  s = s.split(/[/?#\s]/)[0];
  return LOGIN_RE.test(s) ? s : null;
}

function store(fn, fallback = null) {
  try { return fn(globalThis.localStorage); } catch { return fallback; }
}

export const getToken = () => store((ls) => ls.getItem(TOKEN_KEY) || '', '');
export const setToken = (token) => store((ls) => {
  if (token) ls.setItem(TOKEN_KEY, token.trim());
  else ls.removeItem(TOKEN_KEY);
  return true;
}, false);

// ---- rate limit bookkeeping -------------------------------------------------

const quota = {};
const quotaListeners = new Set();
export const getQuota = () => quota;
export function onQuota(fn) {
  quotaListeners.add(fn);
  return () => quotaListeners.delete(fn);
}

function trackQuota(res) {
  const resource = res.headers.get('x-ratelimit-resource');
  const remaining = res.headers.get('x-ratelimit-remaining');
  if (!resource || remaining == null) return;
  quota[resource] = {
    limit: Number(res.headers.get('x-ratelimit-limit')) || 0,
    remaining: Number(remaining),
    reset: Number(res.headers.get('x-ratelimit-reset')) * 1000 || 0,
  };
  quotaListeners.forEach((fn) => fn(quota));
}

// ---- requests ---------------------------------------------------------------

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function request(path, { timeout = 20000 } = {}) {
  const headers = { Accept: 'application/vnd.github+json' };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  let res;
  try {
    res = await fetch(API + path, { headers, signal: ctrl.signal });
  } catch (err) {
    throw new GitHubError(err?.name === 'AbortError' ? 'timeout' : 'network', String(err?.message || err));
  } finally {
    clearTimeout(timer);
  }
  trackQuota(res);
  if (res.ok) return res.json();

  let message = '';
  try { message = (await res.json())?.message || ''; } catch { /* body was not JSON */ }
  const resource = res.headers.get('x-ratelimit-resource') || (path.startsWith('/search') ? 'search' : 'core');
  if (res.status === 404) throw new GitHubError('not_found', message);
  if (res.status === 401) throw new GitHubError('bad_token', message);
  if (res.status === 422) throw new GitHubError('unprocessable', message);
  if (res.status === 403 || res.status === 429) {
    const retryAfter = Number(res.headers.get('retry-after')) || 0;
    const reset = Number(res.headers.get('x-ratelimit-reset')) * 1000 || 0;
    if (res.headers.get('x-ratelimit-remaining') === '0' || retryAfter || /rate limit/i.test(message)) {
      throw new GitHubError('rate_limit', message, {
        resource,
        resetAt: retryAfter ? Date.now() + retryAfter * 1000 : reset || Date.now() + 60000,
      });
    }
    throw new GitHubError('forbidden', message);
  }
  throw new GitHubError('http', message || `HTTP ${res.status}`, { status: res.status });
}

// The search API allows only 10 unauthenticated requests per minute. When it runs
// out we wait for the window to reset (at most about a minute) and try once more.
async function search(path, onWait) {
  try {
    return await request(path);
  } catch (err) {
    if (err.code !== 'rate_limit' || err.resource !== 'search') throw err;
    const wait = Math.max(1000, err.resetAt - Date.now() + 1500);
    if (wait > 70000) throw err;
    onWait?.(Math.ceil(wait / 1000));
    await sleep(wait);
    return request(path);
  }
}

// ---- trimming: keep only what the analysis needs, so the cache stays small ---

const trimUser = (u) => ({
  login: u.login, id: u.id, type: u.type, name: u.name || '', avatar: u.avatar_url || '',
  url: u.html_url, bio: u.bio || '', company: u.company || '', blog: u.blog || '',
  location: u.location || '', twitter: u.twitter_username || '', publicRepos: u.public_repos || 0,
  gists: u.public_gists || 0, followers: u.followers || 0, following: u.following || 0,
  createdAt: u.created_at,
});

const trimRepo = (r) => ({
  name: r.name, fork: !!r.fork, desc: r.description || '', lang: r.language || null,
  stars: r.stargazers_count || 0, forks: r.forks_count || 0, size: r.size || 0,
  createdAt: r.created_at, pushedAt: r.pushed_at, archived: !!r.archived,
  license: r.license?.spdx_id || null, topics: r.topics || [], pages: !!r.has_pages,
  url: r.html_url,
});

// Since October 2025 event payloads no longer carry commit messages or PR titles,
// so only the type, time, repo and action are useful.
const trimEvent = (e) => ({
  type: e.type, at: e.created_at, repo: e.repo?.name || '',
  action: e.payload?.action || null,
});

const trimCommit = (c) => ({
  sha: c.sha, date: c.commit?.author?.date || '', msg: (c.commit?.message || '').slice(0, 1500),
  repo: c.repository?.full_name || '', owner: c.repository?.owner?.login || '',
  committer: c.committer?.login || '', cemail: c.commit?.committer?.email || '',
  url: c.html_url || '',
});

// ---- cache -------------------------------------------------------------------

function cacheGet(login) {
  return store((ls) => {
    const hit = JSON.parse(ls.getItem(CACHE_PREFIX + login.toLowerCase()) || 'null');
    return hit && Date.now() - hit.t < CACHE_TTL ? hit.data : null;
  });
}

function cachePut(login, data) {
  store((ls) => {
    const target = CACHE_PREFIX + login.toLowerCase();
    const keys = [];
    for (let i = 0; i < ls.length; i++) {
      const k = ls.key(i);
      if (k !== target && k?.startsWith(CACHE_PREFIX)) keys.push(k);
    }
    if (keys.length >= CACHE_MAX) {
      keys
        .map((k) => [k, JSON.parse(ls.getItem(k) || '{"t":0}').t || 0])
        .sort((a, b) => a[1] - b[1])
        .slice(0, keys.length - CACHE_MAX + 1)
        .forEach(([k]) => ls.removeItem(k));
    }
    const value = JSON.stringify({ t: Date.now(), data });
    try {
      ls.setItem(target, value);
    } catch {
      keys.forEach((k) => ls.removeItem(k));
      ls.setItem(target, value);
    }
  });
}

// ---- public API ----------------------------------------------------------------

/**
 * Fetch everything the analysis needs for one account.
 * onStep(name, info) reports progress for the loading screen.
 * Uses about 3-6 core requests and 3 search requests.
 */
export async function fetchProfile(input, { onStep = () => {}, useCache = true, light = false } = {}) {
  const login = parseLogin(input);
  if (!login) throw new GitHubError('invalid');
  if (DEMO) return loadDemo(login, onStep);

  if (useCache) {
    const hit = cacheGet(login);
    // A light bundle (used for the friend in a compatibility check) lacks a few
    // extras, so it only satisfies light requests.
    if (hit && !hit.partial?.length && (light || !hit.light)) {
      onStep('cache', hit);
      return hit;
    }
  }

  onStep('user');
  const user = trimUser(await request(`/users/${login}`));
  onStep('user:done', user);

  const bundle = {
    v: 1, fetchedAt: Date.now(), light, user,
    repos: [], events: [], commits: [], commitTotal: 0,
    firstCommit: null, mergedPRs: null, partial: [],
  };
  if (user.type !== 'User') return bundle;

  const u = user.login;
  const q = encodeURIComponent;
  // Anyone can forge a commit's author email, and pranksters date such commits
  // decades ahead to sit on top of "newest first" results. Capping the author
  // date at tomorrow keeps them out.
  const tomorrow = new Date(Date.now() + 864e5).toISOString().slice(0, 10);
  const onWait = (s) => onStep('wait', s);
  const errors = [];
  const soft = (name) => (err) => {
    bundle.partial.push(name);
    errors.push(err);
    onStep(`${name}:fail`, err);
  };

  const repoPages = Math.min(3, Math.max(1, Math.ceil(user.publicRepos / 100)));
  const tasks = [
    Promise.all(Array.from({ length: repoPages }, (_, i) =>
      request(`/users/${u}/repos?per_page=100&page=${i + 1}&sort=pushed&type=owner`)))
      .then((pages) => {
        bundle.repos = pages.flat().map(trimRepo);
        onStep('repos:done', bundle.repos);
      }, soft('repos')),

    (async () => {
      const first = await request(`/users/${u}/events/public?per_page=100`);
      const more = first.length === 100 ? await request(`/users/${u}/events/public?per_page=100&page=2`).catch(() => []) : [];
      bundle.events = first.concat(more).map(trimEvent);
      onStep('events:done', bundle.events);
    })().catch(soft('events')),

    search(`/search/commits?q=${q(`author:${u} author-date:<=${tomorrow}`)}&sort=author-date&order=desc&per_page=100`, onWait)
      .then((d) => {
        bundle.commits = (d.items || []).map(trimCommit);
        bundle.commitTotal = d.total_count || 0;
        onStep('commits:done', bundle.commits);
      }, soft('commits')),
  ];

  if (!light) {
    tasks.push(
      search(`/search/commits?q=${q(`author:${u} user:${u}`)}&sort=author-date&order=asc&per_page=1`, onWait)
        .then((d) => { bundle.firstCommit = d.items?.[0] ? trimCommit(d.items[0]) : null; }, soft('first')),
      search(`/search/issues?q=${q(`type:pr author:${u} is:merged -user:${u}`)}&per_page=1`, onWait)
        .then((d) => { bundle.mergedPRs = d.total_count ?? null; }, soft('prs')),
    );
  }

  await Promise.all(tasks);

  const core = ['repos', 'events', 'commits'];
  if (core.every((k) => bundle.partial.includes(k))) throw errors[0];
  // A transient failure must not shadow a successful retry for six hours.
  // A compatibility check also should not evict an existing full profile.
  const previous = light && cacheGet(login);
  if (!bundle.partial.length && (!previous || previous.light || previous.partial?.length)) {
    cachePut(login, bundle);
  }
  return bundle;
}

async function loadDemo(login, onStep) {
  onStep('user');
  const res = await fetch(`demo/${login.toLowerCase()}.json`);
  if (!res.ok) throw new GitHubError('demo_missing');
  const bundle = await res.json();
  onStep('user:done', bundle.user);
  for (const step of ['repos:done', 'events:done', 'commits:done']) {
    await sleep(220);
    const key = step.split(':')[0];
    onStep(step, bundle[key]);
  }
  return bundle;
}
